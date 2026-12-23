# FlamePay — Complete API & Provider Architecture Document

This document maps every user action in the **FlamePay Mobile App** to its corresponding **Backend REST Endpoint** (`https://admin.flamepay.in/api/v1`) and the **Live Third-Party API / Internal Service** powering it.

---

## 1. Third-Party Providers Overview

| Provider | Responsibility in FlamePay | Backend Service |
| :--- | :--- | :--- |
| **Fast2SMS** (DLT Route) | Dynamic 6-digit OTP SMS for Login & Registration (`Sender: ASHOUD`, `Msg ID: 233363`) | `src/services/fast2sms.js` |
| **Way2API** | Mobile Operator/Circle detection, Mobile & DTH Plans, R-Offer, DTH Info, PAN Verify, Aadhaar-PAN Link Check, Bank Verify, UPI VPA Verify, Mobile Prefill | `src/services/way2api.js` |
| **Cyrus Recharge** | Live Mobile Recharge, Live DTH Recharge, Live BBPS Utility Bill Fetch & Pay (Electricity, LIC/Insurance Premium, Gas, Water, FASTag, Broadband), Live TransUnion CIBIL Report | `src/services/cyrus.js` |
| **Cashfree PG** (UPI Only) | UPI-only Payment Gateway Checkout for low wallet balance, Order Verification & Server Webhook Auto-Execution | `src/services/cashfree.js` |
| **CheapKart B2B** | Credit Cards Catalog (40 Cards) & Credit Card Lead Submission | `src/services/cheapkart.js` |
| **FlamePay Internal / Admin** | Wallet Balance, Bank Top-up Approvals, Insurance Plans & Leads, Loan Offers & Leads, Offers, Notifications, Ledger History | `src/routes/api.js` |

---

## 2. Action-by-Action API Mapping

### A. Authentication & Security
| App Action | Backend Endpoint | API / Data Source |
| :--- | :--- | :--- |
| **Send OTP (Login / Sign Up)** | `POST /api/v1/auth/send-otp` | **Fast2SMS** (`POST https://www.fast2sms.com/dev/bulkV2`, `route=dlt`, Sender: `ASHOUD`, Template ID: `233363`) |
| **Verify OTP** | `POST /api/v1/auth/verify-otp` | **FlamePay Internal OTP Store** (`fast2sms.js` — 5 min expiry, max 5 attempts, single-use) + `db.users` |
| **Complete Registration** | `POST /api/v1/auth/register` | **FlamePay Internal** (`db.users`) |
| **Set / Verify MPIN & Logout** | `POST /api/v1/auth/set-mpin`, `/verify-mpin`, `/logout` | **FlamePay Internal** + Device Secure Storage |

---

### B. Mobile & DTH Recharge
| App Action | Backend Endpoint | API / Data Source |
| :--- | :--- | :--- |
| **Auto-Detect Mobile Operator & Circle** | `POST /api/v1/recharge/operator-check` & `/operator-circle/check` | **Way2API** (`/operator-circle/check`) |
| **Fetch Mobile Recharge Plans** | `GET /api/v1/recharge/plans` | **Way2API** (`/mobile/recharge-plans`) |
| **Fetch Personalized R-Offer (Airtel/Vi)** | `GET /api/v1/recharge/roffer` | **Way2API** (`/mobile/r-offer`) |
| **Auto-Detect DTH Operator** | `POST /api/v1/dth/operator-check` | **Way2API** (`/dth/operator-check`) |
| **Fetch DTH Customer Info** | `POST /api/v1/dth/info` | **Way2API** (`/dth/info` + `/dth/operator-check`) |
| **Fetch DTH Plans** | `GET /api/v1/dth/plans` | **Way2API** (`/dth/recharge-plans`) |
| **Execute Recharge via Wallet** | `POST /api/v1/recharge/pay` | **Cyrus API** (`cyrusrecharge.in/services_cyapi/recharge_cyapi.aspx`) + FlamePay Wallet |

---

### C. Cashfree UPI Payment + Auto Recharge Flow
| App Action | Backend Endpoint | API / Data Source |
| :--- | :--- | :--- |
| **Create UPI-Only Payment Order** | `POST /api/v1/payment/cashfree/create-order` | **Cashfree Production API** (`POST https://api.cashfree.com/pg/orders`, `payment_methods: "upi"`) |
| **Hosted UPI Checkout Page** | `GET /api/v1/payment/cashfree/checkout` | **Cashfree JS SDK v3** (`https://sdk.cashfree.com/js/v3/cashfree.js`) |
| **Verify Payment & Execute Recharge** | `POST /api/v1/payment/cashfree/verify-and-recharge` | **1. Cashfree** (`getOrder` verify `PAID`) → **2. Cyrus API** (`executeRecharge`) → Auto-refund to Wallet if operator fails |
| **Automatic Payment Webhook** | `POST /api/v1/payment/cashfree/webhook` | **Cashfree Webhook** → Atomic Lock (`processPaidCashfreeOrder`) → **Cyrus API** (`executeRecharge`) |
| **Auto-Confirm & App Redirect** | `GET /api/v1/payment/cashfree/return` | Auto-calls `/verify-and-recharge` & redirects back via `intent://` / `flamepay://payment/return` |
| **Check Cashfree Order Status** | `GET /api/v1/payment/cashfree/order/:orderId` | **Cashfree API** (`getOrder`) |

---

### D. Utility Bills & Insurance Premium Payment
| App Action | Backend Endpoint | API / Data Source |
| :--- | :--- | :--- |
| **Bill Categories & Operators List** | `GET /api/v1/bills/categories`, `/bills/operators` | **FlamePay Internal Catalog** (`BILLER_CATALOG` mapped to Cyrus operator codes — Electricity, Water, Gas, Broadband, FASTag, Loan EMI, Insurance Premium: LIC, HDFC Life, ICICI Pru, SBI Life, Star Health) |
| **Fetch Bill Amount & Consumer Name** | `POST /api/v1/bills/fetch` | **Cyrus API** (`BillFetch_Cyrus_BA.aspx` in live mode) |
| **Pay Utility / Insurance Premium Bill** | `POST /api/v1/bills/pay` | **Cyrus API** (`cyrus.payBill` via `recharge_cyapi.aspx`) + FlamePay Wallet |

---

### E. KYC, PAN, Aadhaar, Bank & UPI Verification
| App Action | Backend Endpoint | API / Data Source |
| :--- | :--- | :--- |
| **Verify PAN Number** | `POST /api/v1/pan/verify` | **Way2API** (`/pan/verify`) |
| **Verify Aadhaar (12-digit)** | `POST /api/v1/aadhaar/verify` | **Way2API** (`/aadhaar/aadhaar_pan_link_check` + optional `/pan/verify` & `/mobile/prefill`) |
| **Aadhaar-PAN Link Check** | `POST /api/v1/aadhaar/pan-link` | **Way2API** (`/aadhaar/aadhaar_pan_link_check`) |
| **Verify Bank Account & IFSC** | `POST /api/v1/bank/verify` | **Way2API** (`/bank/account_validation`) |
| **Verify UPI ID (VPA) & My QR** | `POST /api/v1/upi/verify`, `GET /api/v1/user/my-qr` | **Way2API** (`/upi/vpa_validation`) |
| **Full KYC Submit** | `POST /api/v1/user/kyc-submit` | **Way2API** (`/pan/verify` + `/aadhaar/aadhaar_pan_link_check`) + Admin Approval Queue |

---

### F. CIBIL Score Check
| App Action | Backend Endpoint | API / Data Source |
| :--- | :--- | :--- |
| **Live CIBIL Score Check** | `POST /api/v1/cibil/check` | **Step 1:** **Way2API** (`/pan/verify` for PAN validation)<br>**Step 2:** **Cyrus KYC API** (`POST https://cyrusrecharge.in/api/total-kyc.aspx` with `type: 'CREDIT_REPORT_CIBIL'`)<br>**Fallback:** Deterministic PAN-based calculation if Cyrus returns no numeric score |
| **Cached Report / Factors** | `GET /api/v1/cibil/report`, `/cibil/score`, `/cibil/factors` | **FlamePay Internal** (`db.cibilInquiries`) |

---

### G. Credit Cards
| App Action | Backend Endpoint | API / Data Source |
| :--- | :--- | :--- |
| **Credit Cards List (40 Cards)** | `GET /api/v1/credit-cards/list` | **CheapKart B2B API** (`GET https://cheapkart.in/api/v1/products.php` — `credit` & `secured_cards`) |
| **Apply for Credit Card** | `POST /api/v1/credit-cards/apply` | **1. CheapKart B2B API** (`POST https://cheapkart.in/api/v1/submit_lead.php` with HMAC-SHA256)<br>**2. FlamePay Admin Panel** (`db.creditCardLeads`) *(No external bank portal redirect in app UI)* |
| **My Card Applications** | `GET /api/v1/credit-cards/my-applications` | **FlamePay Internal** (`db.creditCardLeads`) |

---

### H. Insurance Plans (Buy / Inquiry) & Loans
| App Action | Backend Endpoint | API / Data Source |
| :--- | :--- | :--- |
| **Insurance Plans List (Buy)** | `GET /api/v1/insurance/plans`, `/insurance/categories` | **FlamePay Internal Static Catalog** (`INSURANCE_PLANS_CATALOG` — 3 static plans; no external insurance API connected yet. *Note: CheapKart API has 4 `insurance` products available if needed later.*) |
| **Apply / Buy Insurance Policy** | `POST /api/v1/insurance/apply`, `/insurance/inquiry` | **FlamePay Internal Admin Lead System** (`db.insuranceLeads` → Admin `/api/v1/admin/insurance`) |
| **Loans (Offers & EMI Calc)** | `GET /api/v1/loans/types`, `POST /api/v1/loans/calculate-emi` | **FlamePay Internal** |
| **Apply for Loan & Loan History** | `POST /api/v1/loans/apply`, `GET /api/v1/loans/history` | **FlamePay Internal Admin Lead System** (`db.loanLeads` → Admin `/api/v1/admin/loans`) |

---

### I. Wallet, History, Offers & Support
| App Action | Backend Endpoint | API / Data Source |
| :--- | :--- | :--- |
| **Wallet Balance & Transactions** | `GET /api/v1/wallet/balance`, `/wallet/transactions`, `/transactions/history` | **FlamePay Internal** (`db.users`, `db.transactions`) |
| **Bank Transfer / Add Money Request** | `GET /api/v1/wallet/bank-details`, `POST /api/v1/wallet/request-topup` | **FlamePay Internal** (`db.topupRequests` → Admin Approval) |
| **Wallet-to-Wallet Transfer** | `POST /api/v1/wallet/transfer` | **FlamePay Internal** (`db.users`) |
| **Offers, Notifications & Support** | `GET /api/v1/offers/list`, `/notifications/list`, `POST /api/v1/contact/submit` | **FlamePay Internal** (`offers.json`, `contacts.json`, `db.notifications`) |
