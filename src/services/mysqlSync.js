/**
 * FlamePay - MySQL Table Mapper & Sync Helper
 * Synchronizes all FlamePay collections (users, transactions, leads, KYC, topups, offers, tickets)
 * with Hostinger MySQL (u775573091_flamepay) so phpMyAdmin and Admin Panel stay 100% live.
 */

const mysql = require('./mysql');

const toIso = (val) => val || new Date().toISOString();
const normPhone10 = (p) => {
  const d = String(p || '').replace(/\D/g, '');
  return d.length >= 10 ? d.slice(-10) : '';
};

function rowToUser(r) {
  return {
    id: r.id,
    name: r.name || '',
    phone: r.phone || '',
    email: r.email || '',
    isVip: Boolean(r.is_vip),
    kycStatus: r.kyc_status || 'pending',
    walletBalance: Number(r.wallet_balance || 0),
    cibilScore: Number(r.cibil_score || 750),
    pan: r.pan || null,
    aadhaar: r.aadhaar || null,
    dob: r.dob || null,
    upiId: r.upi_id || '',
    upiVerifiedName: r.upi_verified_name || '',
    monthlyLimit: Number(r.monthly_limit || 50000),
    spentThisMonth: Number(r.spent_this_month || 0),
    employmentType: r.employment_type || undefined,
    companyName: r.company_name || undefined,
    monthlyIncome: r.monthly_income != null ? Number(r.monthly_income) : undefined,
    city: r.city || undefined,
    state: r.state || undefined,
    status: r.status || 'active',
    token: r.token || undefined,
    createdAt: r.created_at
  };
}

async function upsertUser(u) {
  if (!u || !u.id) return;
  await mysql.query(
    `INSERT INTO users (
      id, name, phone, email, is_vip, kyc_status, wallet_balance, cibil_score,
      pan, aadhaar, dob, upi_id, upi_verified_name, monthly_limit, spent_this_month,
      employment_type, company_name, monthly_income, city, state, status, token, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON DUPLICATE KEY UPDATE
      name = VALUES(name),
      phone = VALUES(phone),
      email = VALUES(email),
      is_vip = VALUES(is_vip),
      kyc_status = VALUES(kyc_status),
      wallet_balance = VALUES(wallet_balance),
      cibil_score = VALUES(cibil_score),
      pan = VALUES(pan),
      aadhaar = VALUES(aadhaar),
      dob = VALUES(dob),
      upi_id = VALUES(upi_id),
      upi_verified_name = VALUES(upi_verified_name),
      monthly_limit = VALUES(monthly_limit),
      spent_this_month = VALUES(spent_this_month),
      employment_type = VALUES(employment_type),
      company_name = VALUES(company_name),
      monthly_income = VALUES(monthly_income),
      city = VALUES(city),
      state = VALUES(state),
      status = VALUES(status),
      token = COALESCE(VALUES(token), token)`,
    [
      u.id,
      u.name || '',
      u.phone || '',
      u.email || '',
      u.isVip ? 1 : 0,
      u.kycStatus || 'pending',
      Number(u.walletBalance || 0),
      Number(u.cibilScore || 750),
      u.pan || null,
      u.aadhaar || null,
      u.dob || null,
      u.upiId || null,
      u.upiVerifiedName || null,
      Number(u.monthlyLimit || 50000),
      Number(u.spentThisMonth || 0),
      u.employmentType || null,
      u.companyName || null,
      u.monthlyIncome != null ? Number(u.monthlyIncome) : null,
      u.city || null,
      u.state || null,
      u.status || 'active',
      u.token || null,
      toIso(u.createdAt)
    ]
  );
}

async function findUserLive(idOrPhoneOrToken) {
  if (!idOrPhoneOrToken) return null;
  const raw = String(idOrPhoneOrToken).trim();
  const phone10 = normPhone10(raw);

  const rows = await mysql.query(
    phone10
      ? `SELECT * FROM users WHERE id = ? OR token = ? OR REPLACE(REPLACE(phone, '+91', ''), ' ', '') LIKE ? LIMIT 1`
      : `SELECT * FROM users WHERE id = ? OR token = ? LIMIT 1`,
    phone10 ? [raw, raw, `%${phone10}`] : [raw, raw]
  );

  if (Array.isArray(rows) && rows.length > 0) {
    return rowToUser(rows[0]);
  }
  return null;
}

async function upsertTransaction(t) {
  if (!t || !t.id) return;
  await mysql.query(
    `INSERT INTO transactions (
      id, user_id, user_name, title, subtitle, amount, status, category,
      operator_name, operator_ref_number, api_trans_id, mobile, payment_mode, cf_order_id, type, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON DUPLICATE KEY UPDATE
      status = VALUES(status),
      subtitle = VALUES(subtitle),
      operator_ref_number = VALUES(operator_ref_number),
      api_trans_id = VALUES(api_trans_id)`,
    [
      t.id,
      t.userId || 'FP_USER_GUEST',
      t.userName || '',
      t.title || '',
      t.subtitle || '',
      Number(t.amount || 0),
      t.status || 'success',
      t.category || 'recharge',
      t.operatorName || null,
      t.operatorRefNumber || null,
      t.apiTransId || null,
      t.mobile || null,
      t.paymentMode || null,
      t.cfOrderId || null,
      t.type || null,
      toIso(t.timestamp)
    ]
  );
}

async function upsertKyc(k) {
  if (!k || !k.id) return;
  await mysql.query(
    `INSERT INTO kyc_requests (
      id, user_id, user_name, user_phone, pan, aadhaar, dob, address, annual_income, occupation, status, submitted_at, raw_json
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON DUPLICATE KEY UPDATE status = VALUES(status), raw_json = VALUES(raw_json)`,
    [
      k.id,
      k.userId || '',
      k.userName || '',
      k.userPhone || '',
      k.pan || null,
      k.aadhaar || null,
      k.dob || null,
      k.address || null,
      k.annualIncome || null,
      k.occupation || null,
      k.status || 'pending',
      toIso(k.submittedAt),
      JSON.stringify(k)
    ]
  );
}

async function upsertLoanLead(l) {
  if (!l || !l.id) return;
  await mysql.query(
    `INSERT INTO loan_leads (
      id, user_id, user_name, user_phone, user_email, loan_type, requested_amount, tenure_months,
      employment_type, company_name, monthly_income, cibil_score, pan, aadhaar, city, state,
      source, status, disbursal_status, already_disbursed, admin_notes, applied_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON DUPLICATE KEY UPDATE
      status = VALUES(status),
      disbursal_status = VALUES(disbursal_status),
      already_disbursed = VALUES(already_disbursed),
      admin_notes = VALUES(admin_notes)`,
    [
      l.id,
      l.userId || '',
      l.userName || '',
      l.userPhone || '',
      l.userEmail || '',
      l.loanType || 'Personal Loan',
      Number(l.requestedAmount || 0),
      Number(l.tenureMonths || 12),
      l.employmentType || null,
      l.companyName || null,
      l.monthlyIncome != null ? Number(l.monthlyIncome) : null,
      l.cibilScore != null ? Number(l.cibilScore) : null,
      l.pan || null,
      l.aadhaar || null,
      l.city || null,
      l.state || null,
      l.source || null,
      l.status || 'interested',
      l.disbursalStatus || null,
      l.alreadyDisbursed ? 1 : 0,
      l.adminNotes || null,
      toIso(l.appliedAt)
    ]
  );
}

async function upsertCreditCardLead(c) {
  if (!c || !c.id) return;
  await mysql.query(
    `INSERT INTO credit_card_leads (
      id, lead_id, user_id, user_name, user_phone, user_email, card_name, bank_name, card_category,
      product_id, monthly_income, cibil_score, pan, pincode, employment_type, annual_fee, status, redirect_url, applied_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON DUPLICATE KEY UPDATE
      status = VALUES(status),
      lead_id = COALESCE(VALUES(lead_id), lead_id),
      redirect_url = COALESCE(VALUES(redirect_url), redirect_url)`,
    [
      c.id,
      c.leadId ? String(c.leadId) : null,
      c.userId || '',
      c.userName || '',
      c.userPhone || '',
      c.userEmail || '',
      c.cardName || 'Credit Card',
      c.bankName || null,
      c.cardCategory || null,
      c.productId ? Number(c.productId) : null,
      c.monthlyIncome != null ? Number(c.monthlyIncome) : null,
      c.cibilScore != null ? Number(c.cibilScore) : null,
      c.pan || null,
      c.pincode || null,
      c.employmentType || null,
      c.annualFee || null,
      c.status || 'interested',
      c.redirectUrl || null,
      toIso(c.appliedAt)
    ]
  );
}

async function upsertInsuranceLead(i) {
  if (!i || !i.id) return;
  await mysql.query(
    `INSERT INTO insurance_leads (
      id, user_id, user_name, user_phone, insurance_type, sum_insured, plan_id, age,
      premium_amount, estimated_premium, vehicle_number, payment_mode, provider, status, applied_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON DUPLICATE KEY UPDATE status = VALUES(status)`,
    [
      i.id,
      i.userId || '',
      i.userName || '',
      i.userPhone || '',
      i.insuranceType || 'Health Insurance',
      i.sumInsured || null,
      i.planId || null,
      i.age != null ? Number(i.age) : null,
      i.premiumAmount != null ? Number(i.premiumAmount) : null,
      i.estimatedPremium || null,
      i.vehicleNumber || null,
      i.paymentMode || null,
      i.provider || null,
      i.status || 'interested',
      toIso(i.appliedAt)
    ]
  );
}

async function upsertCibilInquiry(c) {
  if (!c || !c.id) return;
  const safeRaw = { ...c };
  delete safeRaw.rawReport;
  await mysql.query(
    `INSERT INTO cibil_inquiries (
      id, report_id, user_id, user_name, phone, pan, pan_verified, pan_status,
      score, rating, active_credit_lines, payment_history, bureau, is_live_verified, checked_at, raw_json
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON DUPLICATE KEY UPDATE score = VALUES(score), rating = VALUES(rating)`,
    [
      c.id,
      c.reportId || c.id,
      c.userId || '',
      c.userName || '',
      c.phone || '',
      c.pan || null,
      c.panVerified ? 1 : 0,
      c.panStatus || null,
      Number(c.cibilScore || c.score || 750),
      c.rating || 'Good',
      c.activeCreditLines != null ? Number(c.activeCreditLines) : null,
      c.paymentHistory || null,
      c.bureau || null,
      c.isLiveVerified !== false ? 1 : 0,
      toIso(c.checkedAt),
      JSON.stringify(safeRaw)
    ]
  );
}

async function upsertTopupRequest(t) {
  if (!t || !t.id) return;
  await mysql.query(
    `INSERT INTO topup_requests (
      id, user_id, user_name, user_phone, amount, utr_number, payment_method, banking_name, status, admin_notes, created_at, reviewed_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON DUPLICATE KEY UPDATE status = VALUES(status), admin_notes = VALUES(admin_notes), reviewed_at = VALUES(reviewed_at)`,
    [
      t.id,
      t.userId || '',
      t.userName || '',
      t.userPhone || '',
      Number(t.amount || 0),
      t.utrNumber || null,
      t.paymentMethod || null,
      t.bankingName || null,
      t.status || 'pending',
      t.adminNotes || null,
      toIso(t.createdAt),
      t.reviewedAt || null
    ]
  );
}

async function syncOffers(offers) {
  if (!Array.isArray(offers)) return;
  const ids = offers.map(o => o.id).filter(Boolean);
  for (const o of offers) {
    await mysql.query(
      `INSERT INTO offers (id, title, description, code, discount, category, banner_color, is_active, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE
         title = VALUES(title), description = VALUES(description), code = VALUES(code),
         discount = VALUES(discount), category = VALUES(category), banner_color = VALUES(banner_color), is_active = VALUES(is_active)`,
      [
        o.id,
        o.title || '',
        o.description || '',
        o.code || '',
        o.discount || '',
        o.category || 'Recharge',
        String(o.bannerColor || '0xFF1E88E5'),
        o.isActive !== false ? 1 : 0,
        toIso(o.createdAt)
      ]
    );
  }
  if (ids.length > 0) {
    await mysql.query(`DELETE FROM offers WHERE id NOT IN (${ids.map(() => '?').join(',')})`, ids);
  } else {
    await mysql.query(`DELETE FROM offers`);
  }
}

async function syncTickets(tickets) {
  if (!Array.isArray(tickets)) return;
  const ids = tickets.map(t => t.id).filter(Boolean);
  for (const t of tickets) {
    await mysql.query(
      `INSERT INTO support_tickets (id, name, phone, email, topic, message, status, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE status = VALUES(status)`,
      [t.id, t.name || '', t.phone || '', t.email || '', t.topic || '', t.message || '', t.status || 'open', toIso(t.createdAt)]
    );
  }
  if (ids.length > 0) {
    await mysql.query(`DELETE FROM support_tickets WHERE id NOT IN (${ids.map(() => '?').join(',')})`, ids);
  }
}

async function seedIfEmpty(db) {
  const tables = [
    ['users', db.users, upsertUser],
    ['transactions', db.transactions, upsertTransaction],
    ['kyc_requests', db.kycRequests, upsertKyc],
    ['loan_leads', db.loanLeads, upsertLoanLead],
    ['credit_card_leads', db.creditCardLeads, upsertCreditCardLead],
    ['insurance_leads', db.insuranceLeads, upsertInsuranceLead],
    ['cibil_inquiries', db.cibilInquiries, upsertCibilInquiry],
    ['topup_requests', db.topupRequests, upsertTopupRequest]
  ];

  for (const [table, arr, fn] of tables) {
    const cntRows = await mysql.query(`SELECT COUNT(*) AS cnt FROM ${table}`);
    if (cntRows && Number(cntRows[0]?.cnt || 0) === 0 && Array.isArray(arr) && arr.length > 0) {
      for (const item of arr) {
        await fn(item);
      }
      console.log(`[MySQL] Seeded ${arr.length} rows into ${table}`);
    }
  }

  const offerCnt = await mysql.query(`SELECT COUNT(*) AS cnt FROM offers`);
  if (offerCnt && Number(offerCnt[0]?.cnt || 0) === 0 && db.offers.length > 0) {
    await syncOffers(db.offers);
    console.log(`[MySQL] Seeded ${db.offers.length} rows into offers`);
  }

  const ticketCnt = await mysql.query(`SELECT COUNT(*) AS cnt FROM support_tickets`);
  if (ticketCnt && Number(ticketCnt[0]?.cnt || 0) === 0 && db.supportTickets.length > 0) {
    await syncTickets(db.supportTickets);
    console.log(`[MySQL] Seeded ${db.supportTickets.length} rows into support_tickets`);
  }
}

async function loadIntoDb(db) {
  const users = await mysql.query(`SELECT * FROM users ORDER BY updated_at DESC`);
  if (Array.isArray(users) && users.length > 0) {
    db.users = users.map(rowToUser);
  }

  const txns = await mysql.query(`SELECT * FROM transactions ORDER BY created_at DESC LIMIT 500`);
  if (Array.isArray(txns)) {
    db.transactions = txns.map(r => ({
      id: r.id,
      userId: r.user_id,
      userName: r.user_name,
      title: r.title,
      subtitle: r.subtitle,
      amount: Number(r.amount || 0),
      timestamp: r.created_at,
      status: r.status,
      category: r.category,
      operatorName: r.operator_name || '',
      operatorRefNumber: r.operator_ref_number || '',
      apiTransId: r.api_trans_id || '',
      mobile: r.mobile || '',
      paymentMode: r.payment_mode || '',
      cfOrderId: r.cf_order_id || '',
      type: r.type || undefined
    }));
  }

  const kycs = await mysql.query(`SELECT * FROM kyc_requests ORDER BY submitted_at DESC`);
  if (Array.isArray(kycs)) {
    db.kycRequests = kycs.map(r => {
      try {
        if (r.raw_json) {
          const obj = JSON.parse(r.raw_json);
          obj.status = r.status;
          return obj;
        }
      } catch (_) {}
      return {
        id: r.id,
        userId: r.user_id,
        userName: r.user_name,
        userPhone: r.user_phone,
        pan: r.pan,
        aadhaar: r.aadhaar,
        dob: r.dob,
        address: r.address,
        annualIncome: r.annual_income,
        occupation: r.occupation,
        status: r.status,
        submittedAt: r.submitted_at
      };
    });
  }

  const loans = await mysql.query(`SELECT * FROM loan_leads ORDER BY applied_at DESC`);
  if (Array.isArray(loans)) {
    db.loanLeads = loans.map(r => ({
      id: r.id,
      userId: r.user_id,
      userName: r.user_name,
      userPhone: r.user_phone,
      userEmail: r.user_email,
      loanType: r.loan_type,
      requestedAmount: Number(r.requested_amount || 0),
      tenureMonths: Number(r.tenure_months || 12),
      employmentType: r.employment_type || 'Salaried',
      companyName: r.company_name || '',
      monthlyIncome: Number(r.monthly_income || 0),
      cibilScore: Number(r.cibil_score || 750),
      pan: r.pan || '',
      aadhaar: r.aadhaar || '',
      city: r.city || '',
      state: r.state || '',
      source: r.source || '',
      status: r.status,
      disbursalStatus: r.disbursal_status || '',
      alreadyDisbursed: Boolean(r.already_disbursed),
      adminNotes: r.admin_notes || '',
      appliedAt: r.applied_at
    }));
  }

  const cards = await mysql.query(`SELECT * FROM credit_card_leads ORDER BY applied_at DESC`);
  if (Array.isArray(cards)) {
    db.creditCardLeads = cards.map(r => ({
      id: r.id,
      leadId: r.lead_id || null,
      userId: r.user_id,
      userName: r.user_name,
      userPhone: r.user_phone,
      userEmail: r.user_email,
      cardName: r.card_name,
      bankName: r.bank_name || '',
      cardCategory: r.card_category || '',
      productId: r.product_id || null,
      monthlyIncome: Number(r.monthly_income || 0),
      cibilScore: Number(r.cibil_score || 750),
      pan: r.pan || '',
      pincode: r.pincode || '',
      employmentType: r.employment_type || '',
      annualFee: r.annual_fee || '',
      status: r.status,
      redirectUrl: r.redirect_url || '',
      appliedAt: r.applied_at
    }));
  }

  const ins = await mysql.query(`SELECT * FROM insurance_leads ORDER BY applied_at DESC`);
  if (Array.isArray(ins)) {
    db.insuranceLeads = ins.map(r => ({
      id: r.id,
      userId: r.user_id,
      userName: r.user_name,
      userPhone: r.user_phone,
      insuranceType: r.insurance_type,
      sumInsured: r.sum_insured || '',
      planId: r.plan_id || null,
      age: r.age || 30,
      premiumAmount: r.premium_amount != null ? Number(r.premium_amount) : undefined,
      estimatedPremium: r.estimated_premium || '',
      vehicleNumber: r.vehicle_number || '',
      paymentMode: r.payment_mode || '',
      provider: r.provider || '',
      status: r.status,
      appliedAt: r.applied_at
    }));
  }

  const cibil = await mysql.query(`SELECT * FROM cibil_inquiries ORDER BY checked_at DESC LIMIT 200`);
  if (Array.isArray(cibil)) {
    db.cibilInquiries = cibil.map(r => {
      try {
        if (r.raw_json) return JSON.parse(r.raw_json);
      } catch (_) {}
      return {
        id: r.id,
        reportId: r.report_id,
        userId: r.user_id,
        userName: r.user_name,
        phone: r.phone,
        pan: r.pan,
        panVerified: Boolean(r.pan_verified),
        panStatus: r.pan_status,
        cibilScore: Number(r.score || 750),
        score: Number(r.score || 750),
        rating: r.rating,
        activeCreditLines: r.active_credit_lines,
        paymentHistory: r.payment_history,
        bureau: r.bureau,
        isLiveVerified: Boolean(r.is_live_verified),
        checkedAt: r.checked_at
      };
    });
  }

  const topups = await mysql.query(`SELECT * FROM topup_requests ORDER BY created_at DESC`);
  if (Array.isArray(topups)) {
    db.topupRequests = topups.map(r => ({
      id: r.id,
      userId: r.user_id,
      userName: r.user_name,
      userPhone: r.user_phone,
      amount: Number(r.amount || 0),
      utrNumber: r.utr_number,
      paymentMethod: r.payment_method,
      bankingName: r.banking_name,
      status: r.status,
      adminNotes: r.admin_notes,
      createdAt: r.created_at,
      reviewedAt: r.reviewed_at
    }));
  }

  const offers = await mysql.query(`SELECT * FROM offers ORDER BY created_at DESC`);
  if (Array.isArray(offers) && offers.length > 0) {
    db.offers = offers.map(r => ({
      id: r.id,
      title: r.title,
      description: r.description,
      code: r.code,
      discount: r.discount,
      category: r.category,
      bannerColor: r.banner_color,
      isActive: Boolean(r.is_active),
      createdAt: r.created_at
    }));
  }

  const tickets = await mysql.query(`SELECT * FROM support_tickets ORDER BY created_at DESC`);
  if (Array.isArray(tickets)) {
    db.supportTickets = tickets.map(r => ({
      id: r.id,
      name: r.name,
      phone: r.phone,
      email: r.email,
      topic: r.topic,
      message: r.message,
      status: r.status,
      createdAt: r.created_at
    }));
  }

  const settings = await mysql.query(`SELECT * FROM app_settings`);
  if (Array.isArray(settings)) {
    for (const s of settings) {
      if (s.setting_key === 'cyrusTestMode') {
        db.settings.cyrusTestMode = s.setting_value === 'true';
      }
    }
  }
}

async function syncAllToMySql(db) {
  if (!mysql.getPool()) return;
  for (const u of db.users || []) await upsertUser(u);
  for (const t of (db.transactions || []).slice(0, 100)) await upsertTransaction(t);
  for (const k of db.kycRequests || []) await upsertKyc(k);
  for (const l of db.loanLeads || []) await upsertLoanLead(l);
  for (const c of db.creditCardLeads || []) await upsertCreditCardLead(c);
  for (const i of db.insuranceLeads || []) await upsertInsuranceLead(i);
  for (const q of (db.cibilInquiries || []).slice(0, 50)) await upsertCibilInquiry(q);
  for (const tp of db.topupRequests || []) await upsertTopupRequest(tp);
  if (typeof db.settings?.cyrusTestMode === 'boolean') {
    await mysql.query(
      `INSERT INTO app_settings (setting_key, setting_value) VALUES ('cyrusTestMode', ?)
       ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value)`,
      [String(db.settings.cyrusTestMode)]
    );
  }
}

module.exports = {
  upsertUser,
  findUserLive,
  upsertTransaction,
  syncOffers,
  syncTickets,
  seedIfEmpty,
  loadIntoDb,
  syncAllToMySql
};
