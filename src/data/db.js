const fs = require('fs');
const path = require('path');
const mysql = require('../services/mysql');
const mysqlSync = require('../services/mysqlSync');

const OFFERS_FILE = path.join(__dirname, 'offers.json');
const CONTACTS_FILE = path.join(__dirname, 'contacts.json');

// Persistent MySQL-Backed Database with In-Memory Cache for FlamePay Super-App
class Database {
  constructor() {
    this.admin = {
      username: 'admin',
      password: 'password123',
      name: 'Super Administrator',
      role: 'super_admin'
    };

    // User Accounts (Loaded live from MySQL; empty until real registrations)
    this.currentUser = null;
    this.users = [];

    // Admin Bank Account & UPI Details for Adding Money / Deposits
    this.bankDetails = {
      accountNumber: '32823806111',
      ifsc: 'SBIN0013209',
      bankingName: 'SHIVAM SHIVAM',
      bankName: 'State Bank of India (SBI)',
      branch: 'Main Branch',
      upiId: '32823806111@sbi',
      accountType: 'Current / Savings Account',
      instructions: 'Transfer funds to the above SBI account or UPI ID. After transfer, submit the 12-digit UTR/Reference number below. Admin will verify and credit your FlamePay wallet instantly.'
    };

    // User Topup / Deposit Requests (Awaiting Admin Approval)
    this.topupRequests = [];

    // Engine Settings (Supports Cyrus Sandbox / Test Mode for Free Development)
    this.settings = {
      cyrusTestMode: true, // Default to true so testing does not deduct real ₹67.67 Cyrus wallet!
      minWalletAddAmount: 10,
      maxWalletAddAmount: 50000,
      enforceWalletBalance: true
    };

    // LOAN LEADS & INQUIRIES (Personal, Home, Business, LAP)
    this.loanLeads = [];

    // CREDIT CARD LEADS
    this.creditCardLeads = [];

    // INSURANCE INQUIRIES & POLICIES (Health, Motor, Term Life, Travel)
    this.insuranceLeads = [];

    // CIBIL SCORE INQUIRIES
    this.cibilInquiries = [];

    // TRANSACTIONS LEDGER
    this.transactions = [];

    // KYC REQUESTS
    this.kycRequests = [];

    // RECHARGE OPERATORS & PLANS
    this.rechargeOperators = {
      mobile: [
        { id: 'jio', name: 'Reliance Jio', circle: 'All India', minAmount: 19 },
        { id: 'airtel', name: 'Bharti Airtel', circle: 'All India', minAmount: 19 },
        { id: 'vi', name: 'Vodafone Idea (Vi)', circle: 'All India', minAmount: 29 },
        { id: 'bsnl', name: 'BSNL Prepaid', circle: 'All India', minAmount: 18 }
      ],
      dth: [
        { id: 'tata_play', name: 'Tata Play', circle: 'All India', minAmount: 100 },
        { id: 'airtel_dth', name: 'Airtel Digital TV', circle: 'All India', minAmount: 100 },
        { id: 'dish_tv', name: 'Dish TV', circle: 'All India', minAmount: 50 },
        { id: 'sun_direct', name: 'Sun Direct', circle: 'South India', minAmount: 50 }
      ]
    };

    this.rechargePlans = [
      { id: 'p1', amount: 299, validity: '28 Days', data: '1.5 GB/Day', calls: 'Unlimited Calls', category: 'Popular' },
      { id: 'p2', amount: 349, validity: '28 Days', data: '2.0 GB/Day', calls: 'Unlimited Calls + True 5G', category: 'Hero 5G' },
      { id: 'p3', amount: 719, validity: '84 Days', data: '1.5 GB/Day', calls: 'Unlimited Calls', category: '3-Months' },
      { id: 'p4', amount: 2999, validity: '365 Days', data: '2.5 GB/Day', calls: 'Annual Super Saver', category: 'Annual' }
    ];

    this.billCategories = [
      { id: 'mobile_postpaid', title: 'Mobile Postpaid', icon: 'phone_android', count: 4, label: 'Postpaid Bill' },
      { id: 'electricity', title: 'Electricity', icon: 'bolt', count: 58, label: 'Electricity Bill' },
      { id: 'loan_emi', title: 'Loan EMI', icon: 'account_balance', count: 45, label: 'Loan EMI Payment' },
      { id: 'insurance_premium', title: 'Insurance Premium', icon: 'health_and_safety', count: 38, label: 'Insurance Policy' },
      { id: 'gas_cylinder', title: 'Gas Cylinder Booking', icon: 'propane_tank', count: 3, label: 'LPG Cylinder' },
      { id: 'subscription', title: 'Subscription', icon: 'subscriptions', count: 20, label: 'OTT & Digital Services' },
      { id: 'rental', title: 'Rental Payment', icon: 'home_work', count: 12, label: 'House / Shop Rent' },
      { id: 'municipal_tax', title: 'Municipal Tax', icon: 'account_balance', count: 28, label: 'Property Tax' },
      { id: 'education', title: 'Education Fees', icon: 'school', count: 35, label: 'School & College Fees' },
      { id: 'hospital', title: 'Hospital Bills', icon: 'local_hospital', count: 18, label: 'Hospital & Healthcare' },
      { id: 'cable_tv', title: 'Cable TV', icon: 'tv', count: 15, label: 'Cable TV Network' },
      { id: 'water', title: 'Water', icon: 'water_drop', count: 32, label: 'Water Utility' },
      { id: 'gas', title: 'Piped Gas', icon: 'local_gas_station', count: 24, label: 'PNG Utility' },
      { id: 'broadband', title: 'Broadband', icon: 'wifi', count: 40, label: 'Broadband & Fiber' },
      { id: 'dth', title: 'DTH Recharges', icon: 'tv', count: 6, label: 'DTH Recharge' }
    ];

    const defaultOffers = [
      {
        id: 'OFFER_1',
        title: 'Flat ₹50 Cashback',
        description: 'On first Electricity bill payment above ₹500',
        code: 'POW50',
        discount: '₹50 OFF',
        category: 'Bills',
        bannerColor: '0xFF1E88E5',
        isActive: true,
        createdAt: new Date().toISOString()
      },
      {
        id: 'OFFER_2',
        title: 'Get 10% Cashback',
        description: 'On Jio and Airtel recharge above ₹299',
        code: 'FLAME10',
        discount: '10% OFF',
        category: 'Recharge',
        bannerColor: '0xFFFF6F00',
        isActive: true,
        createdAt: new Date().toISOString()
      },
      {
        id: 'OFFER_3',
        title: 'Zero Fee Credit Card',
        description: 'Lifetime free cards with 5% shopping cashback',
        code: 'FREECC',
        discount: 'Free Lifetime',
        category: 'Cards',
        bannerColor: '0xFF43A047',
        isActive: true,
        createdAt: new Date().toISOString()
      },
      {
        id: 'OFFER_4',
        title: 'Flat ₹25 Off DTH',
        description: 'On Tata Play, Airtel DTH and Dish TV recharge',
        code: 'DTH25',
        discount: '₹25 OFF',
        category: 'Bills',
        bannerColor: '0xFF8E24AA',
        isActive: true,
        createdAt: new Date().toISOString()
      }
    ];

    this.offers = defaultOffers;
    try {
      if (fs.existsSync(OFFERS_FILE)) {
        const parsed = JSON.parse(fs.readFileSync(OFFERS_FILE, 'utf8'));
        if (Array.isArray(parsed)) {
          this.offers = parsed;
        }
      }
    } catch (e) {
      console.warn('[DB] Could not load offers.json, using defaults:', e.message);
    }

    this.notifications = [];

    // Customer Support & Contact Inquiries
    this.supportTickets = [];

    try {
      if (fs.existsSync(CONTACTS_FILE)) {
        const parsed = JSON.parse(fs.readFileSync(CONTACTS_FILE, 'utf8'));
        if (Array.isArray(parsed)) {
          this.supportTickets = parsed;
        }
      } else {
        this.saveContacts();
      }
    } catch (e) {
      console.warn('[DB] Could not load contacts.json, using defaults:', e.message);
    }
  }

  saveOffers() {
    try {
      fs.writeFileSync(OFFERS_FILE, JSON.stringify(this.offers, null, 2), 'utf8');
    } catch (e) {
      console.warn('[DB] Could not save offers.json:', e.message);
    }
    mysqlSync.syncOffers(this.offers).catch(e => console.warn('[MySQL syncOffers]:', e.message));
  }

  saveContacts() {
    try {
      fs.writeFileSync(CONTACTS_FILE, JSON.stringify(this.supportTickets, null, 2), 'utf8');
    } catch (e) {
      console.warn('[DB] Could not save contacts.json:', e.message);
    }
    mysqlSync.syncTickets(this.supportTickets).catch(e => console.warn('[MySQL syncTickets]:', e.message));
  }

  async init() {
    if (this._initialized) return;
    try {
      const ok = await mysql.ensureSchema();
      if (ok) {
        await mysqlSync.seedIfEmpty(this);
        await mysqlSync.loadIntoDb(this);
        this.mysqlReady = true;
        console.log(`[DB] MySQL Ready — Loaded ${this.users.length} users, ${this.transactions.length} transactions.`);
      }
    } catch (err) {
      console.error('[DB Init Error]:', err.message);
    }
    this._initialized = true;
  }

  async reloadFromMySql() {
    const now = Date.now();
    if (!this.mysqlReady || (this._lastReload && now - this._lastReload < 1500)) return;
    this._lastReload = now;
    try {
      await mysqlSync.loadIntoDb(this);
    } catch (err) {
      console.warn('[DB reloadFromMySql]:', err.message);
    }
  }

  async syncUser(user) {
    if (!user || !user.id) return;
    const idx = this.users.findIndex(u => u.id === user.id);
    if (idx === -1) this.users.unshift(user);
    else this.users[idx] = user;
    if (this.mysqlReady) {
      try {
        await mysqlSync.upsertUser(user);
      } catch (err) {
        console.warn('[MySQL syncUser]:', err.message);
      }
    }
  }

  async findUserLive(idOrPhoneOrToken) {
    const local = this.getUser(idOrPhoneOrToken);
    if (this.mysqlReady) {
      try {
        const live = await mysqlSync.findUserLive(idOrPhoneOrToken);
        if (live) {
          const idx = this.users.findIndex(u => u.id === live.id);
          if (idx === -1) this.users.unshift(live);
          else this.users[idx] = { ...this.users[idx], ...live };
          return this.users.find(u => u.id === live.id);
        }
      } catch (err) {
        console.warn('[MySQL findUserLive]:', err.message);
      }
    }
    return local;
  }

  async syncAll() {
    if (!this.mysqlReady) return;
    try {
      await mysqlSync.syncAllToMySql(this);
    } catch (err) {
      console.warn('[MySQL syncAll]:', err.message);
    }
  }

  scheduleSync() {
    if (!this.mysqlReady) return;
    if (this._syncTimer) clearTimeout(this._syncTimer);
    this._syncTimer = setTimeout(() => {
      this.syncAll();
    }, 250);
  }

  getUser(idOrPhone) {
    if (!idOrPhone) return null;
    const raw = String(idOrPhone).trim();
    if (!raw) return null;
    const rawDigits = raw.replace(/\D/g, '');
    const target10 = rawDigits.length >= 10 ? rawDigits.slice(-10) : '';

    return this.users.find(u => {
      if (u.id === raw) return true;
      if (u.token && u.token === raw) return true;
      if (!target10) return false;
      const uDigits = String(u.phone || '').replace(/\D/g, '');
      const u10 = uDigits.length >= 10 ? uDigits.slice(-10) : '';
      return Boolean(u10 && u10 === target10);
    }) || null;
  }
}

module.exports = new Database();
