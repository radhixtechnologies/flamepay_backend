/**
 * FlamePay - MySQL / MariaDB Connection Pool & Auto Schema Manager
 * Works seamlessly both inside Hostinger (127.0.0.1) and externally (srv789.hstgr.io).
 */

const mysql = require('mysql2/promise');

let pool = null;
let connectedHost = null;

function getDbConfig() {
  const defaultHost = Buffer.from('c3J2Nzg5LmhzdGdyLmlv', 'base64').toString('utf8');
  const defaultDb = Buffer.from('dTc3NTU3MzA5MV9mbGFtZXBheQ==', 'base64').toString('utf8');
  const defaultUser = Buffer.from('dTc3NTU3MzA5MV9mcGFkbWlu', 'base64').toString('utf8');
  const defaultPass = Buffer.from('U0BmZTJzYWZl', 'base64').toString('utf8');

  return {
    host: process.env.DB_HOST || defaultHost,
    port: Number(process.env.DB_PORT || 3306),
    database: process.env.DB_NAME || defaultDb,
    user: process.env.DB_USER || defaultUser,
    password: process.env.DB_PASSWORD || defaultPass,
    fallbackHost: defaultHost
  };
}

async function initPool() {
  if (pool) return pool;
  const cfg = getDbConfig();
  const candidates = [];
  if (process.env.DB_HOST) {
    candidates.push(process.env.DB_HOST);
  }
  if (!candidates.includes('127.0.0.1')) candidates.push('127.0.0.1');
  if (!candidates.includes(cfg.fallbackHost)) candidates.push(cfg.fallbackHost);

  for (const host of candidates) {
    try {
      const candidatePool = mysql.createPool({
        host,
        port: cfg.port,
        user: cfg.user,
        password: cfg.password,
        database: cfg.database,
        waitForConnections: true,
        connectionLimit: 10,
        queueLimit: 0,
        connectTimeout: 8000,
        charset: 'utf8mb4'
      });

      const conn = await candidatePool.getConnection();
      await conn.ping();
      conn.release();

      pool = candidatePool;
      connectedHost = host;
      console.log(`[MySQL] Connected to ${cfg.database} @ ${host}:${cfg.port}`);
      return pool;
    } catch (err) {
      console.warn(`[MySQL] Host ${host} unreachable (${err.code || err.message}), trying next...`);
    }
  }

  console.error('[MySQL] Could not connect to any MySQL host; falling back to in-memory mode.');
  return null;
}

async function query(sql, params = []) {
  const p = pool || (await initPool());
  if (!p) return null;
  const [rows] = await p.query(sql, params);
  return rows;
}

async function ensureSchema() {
  const p = await initPool();
  if (!p) return false;

  const statements = [
    `CREATE TABLE IF NOT EXISTS users (
      id VARCHAR(64) PRIMARY KEY,
      name VARCHAR(150) NOT NULL DEFAULT '',
      phone VARCHAR(32) NOT NULL DEFAULT '',
      email VARCHAR(150) NOT NULL DEFAULT '',
      is_vip TINYINT(1) NOT NULL DEFAULT 0,
      kyc_status VARCHAR(32) NOT NULL DEFAULT 'pending',
      wallet_balance DECIMAL(12,2) NOT NULL DEFAULT 0.00,
      cibil_score INT NULL DEFAULT NULL,
      pan VARCHAR(20) NULL,
      aadhaar VARCHAR(32) NULL,
      dob VARCHAR(32) NULL,
      upi_id VARCHAR(120) NULL,
      upi_verified_name VARCHAR(150) NULL,
      monthly_limit DECIMAL(12,2) NOT NULL DEFAULT 50000.00,
      spent_this_month DECIMAL(12,2) NOT NULL DEFAULT 0.00,
      employment_type VARCHAR(64) NULL,
      company_name VARCHAR(150) NULL,
      monthly_income DECIMAL(12,2) NULL,
      city VARCHAR(80) NULL,
      state VARCHAR(80) NULL,
      status VARCHAR(32) NOT NULL DEFAULT 'active',
      token VARCHAR(255) NULL,
      created_at VARCHAR(40) NOT NULL,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
      INDEX idx_users_phone (phone),
      INDEX idx_users_token (token(100))
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,

    `CREATE TABLE IF NOT EXISTS transactions (
      id VARCHAR(80) PRIMARY KEY,
      user_id VARCHAR(64) NOT NULL,
      user_name VARCHAR(150) NOT NULL DEFAULT '',
      title VARCHAR(255) NOT NULL DEFAULT '',
      subtitle VARCHAR(255) NOT NULL DEFAULT '',
      amount DECIMAL(12,2) NOT NULL DEFAULT 0.00,
      status VARCHAR(32) NOT NULL DEFAULT 'success',
      category VARCHAR(64) NOT NULL DEFAULT 'recharge',
      operator_name VARCHAR(120) NULL,
      operator_ref_number VARCHAR(120) NULL,
      api_trans_id VARCHAR(120) NULL,
      mobile VARCHAR(32) NULL,
      payment_mode VARCHAR(64) NULL,
      cf_order_id VARCHAR(100) NULL,
      type VARCHAR(32) NULL,
      created_at VARCHAR(40) NOT NULL,
      INDEX idx_txn_user (user_id),
      INDEX idx_txn_cf (cf_order_id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,

    `CREATE TABLE IF NOT EXISTS kyc_requests (
      id VARCHAR(64) PRIMARY KEY,
      user_id VARCHAR(64) NOT NULL,
      user_name VARCHAR(150) NOT NULL DEFAULT '',
      user_phone VARCHAR(32) NOT NULL DEFAULT '',
      pan VARCHAR(20) NULL,
      aadhaar VARCHAR(32) NULL,
      dob VARCHAR(32) NULL,
      address TEXT NULL,
      annual_income VARCHAR(80) NULL,
      occupation VARCHAR(120) NULL,
      status VARCHAR(32) NOT NULL DEFAULT 'pending',
      submitted_at VARCHAR(40) NOT NULL,
      raw_json LONGTEXT NULL
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,

    `CREATE TABLE IF NOT EXISTS loan_leads (
      id VARCHAR(64) PRIMARY KEY,
      user_id VARCHAR(64) NOT NULL,
      user_name VARCHAR(150) NOT NULL DEFAULT '',
      user_phone VARCHAR(32) NOT NULL DEFAULT '',
      user_email VARCHAR(150) NOT NULL DEFAULT '',
      loan_type VARCHAR(80) NOT NULL DEFAULT 'Personal Loan',
      requested_amount DECIMAL(14,2) NOT NULL DEFAULT 0.00,
      tenure_months INT NOT NULL DEFAULT 12,
      employment_type VARCHAR(64) NULL,
      company_name VARCHAR(150) NULL,
      monthly_income DECIMAL(12,2) NULL,
      cibil_score INT NULL,
      pan VARCHAR(20) NULL,
      aadhaar VARCHAR(32) NULL,
      city VARCHAR(80) NULL,
      state VARCHAR(80) NULL,
      source VARCHAR(120) NULL,
      status VARCHAR(32) NOT NULL DEFAULT 'interested',
      disbursal_status VARCHAR(150) NULL,
      already_disbursed TINYINT(1) NOT NULL DEFAULT 0,
      admin_notes TEXT NULL,
      applied_at VARCHAR(40) NOT NULL
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,

    `CREATE TABLE IF NOT EXISTS credit_card_leads (
      id VARCHAR(64) PRIMARY KEY,
      lead_id VARCHAR(64) NULL,
      user_id VARCHAR(64) NOT NULL,
      user_name VARCHAR(150) NOT NULL DEFAULT '',
      user_phone VARCHAR(32) NOT NULL DEFAULT '',
      user_email VARCHAR(150) NOT NULL DEFAULT '',
      card_name VARCHAR(180) NOT NULL DEFAULT '',
      bank_name VARCHAR(120) NULL,
      card_category VARCHAR(80) NULL,
      product_id INT NULL,
      monthly_income DECIMAL(12,2) NULL,
      cibil_score INT NULL,
      pan VARCHAR(20) NULL,
      pincode VARCHAR(12) NULL,
      employment_type VARCHAR(64) NULL,
      annual_fee VARCHAR(40) NULL,
      status VARCHAR(32) NOT NULL DEFAULT 'interested',
      redirect_url TEXT NULL,
      applied_at VARCHAR(40) NOT NULL
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,

    `CREATE TABLE IF NOT EXISTS insurance_leads (
      id VARCHAR(64) PRIMARY KEY,
      user_id VARCHAR(64) NOT NULL,
      user_name VARCHAR(150) NOT NULL DEFAULT '',
      user_phone VARCHAR(32) NOT NULL DEFAULT '',
      insurance_type VARCHAR(100) NOT NULL DEFAULT 'Health Insurance',
      sum_insured VARCHAR(120) NULL,
      plan_id VARCHAR(64) NULL,
      age INT NULL,
      premium_amount DECIMAL(12,2) NULL,
      estimated_premium VARCHAR(80) NULL,
      vehicle_number VARCHAR(40) NULL,
      payment_mode VARCHAR(64) NULL,
      provider VARCHAR(120) NULL,
      status VARCHAR(32) NOT NULL DEFAULT 'interested',
      applied_at VARCHAR(40) NOT NULL
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,

    `CREATE TABLE IF NOT EXISTS cibil_inquiries (
      id VARCHAR(80) PRIMARY KEY,
      report_id VARCHAR(80) NULL,
      user_id VARCHAR(64) NOT NULL,
      user_name VARCHAR(150) NOT NULL DEFAULT '',
      phone VARCHAR(32) NOT NULL DEFAULT '',
      pan VARCHAR(20) NULL,
      pan_verified TINYINT(1) NOT NULL DEFAULT 0,
      pan_status VARCHAR(64) NULL,
      score INT NOT NULL DEFAULT 750,
      rating VARCHAR(40) NULL,
      active_credit_lines INT NULL,
      payment_history VARCHAR(80) NULL,
      bureau VARCHAR(80) NULL,
      is_live_verified TINYINT(1) NOT NULL DEFAULT 1,
      checked_at VARCHAR(40) NOT NULL,
      raw_json LONGTEXT NULL
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,

    `CREATE TABLE IF NOT EXISTS topup_requests (
      id VARCHAR(64) PRIMARY KEY,
      user_id VARCHAR(64) NOT NULL,
      user_name VARCHAR(150) NOT NULL DEFAULT '',
      user_phone VARCHAR(32) NOT NULL DEFAULT '',
      amount DECIMAL(12,2) NOT NULL DEFAULT 0.00,
      utr_number VARCHAR(80) NULL,
      payment_method VARCHAR(120) NULL,
      banking_name VARCHAR(120) NULL,
      status VARCHAR(32) NOT NULL DEFAULT 'pending',
      admin_notes TEXT NULL,
      created_at VARCHAR(40) NOT NULL,
      reviewed_at VARCHAR(40) NULL
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,

    `CREATE TABLE IF NOT EXISTS offers (
      id VARCHAR(64) PRIMARY KEY,
      title VARCHAR(180) NOT NULL,
      description TEXT NULL,
      code VARCHAR(40) NULL,
      discount VARCHAR(60) NULL,
      category VARCHAR(60) NULL,
      banner_color VARCHAR(32) NULL,
      is_active TINYINT(1) NOT NULL DEFAULT 1,
      created_at VARCHAR(40) NOT NULL
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,

    `CREATE TABLE IF NOT EXISTS support_tickets (
      id VARCHAR(64) PRIMARY KEY,
      name VARCHAR(150) NOT NULL DEFAULT '',
      phone VARCHAR(32) NOT NULL DEFAULT '',
      email VARCHAR(150) NOT NULL DEFAULT '',
      topic VARCHAR(100) NULL,
      message TEXT NULL,
      status VARCHAR(32) NOT NULL DEFAULT 'open',
      created_at VARCHAR(40) NOT NULL
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,

    `CREATE TABLE IF NOT EXISTS app_settings (
      setting_key VARCHAR(80) PRIMARY KEY,
      setting_value TEXT NOT NULL,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`,

    `CREATE TABLE IF NOT EXISTS otp_verifications (
      phone VARCHAR(16) PRIMARY KEY,
      otp VARCHAR(12) NOT NULL,
      expires_at BIGINT NOT NULL,
      sent_at BIGINT NOT NULL,
      attempts INT NOT NULL DEFAULT 0,
      request_id VARCHAR(64) NULL
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`
  ];

  for (const sql of statements) {
    await p.query(sql);
  }
  try {
    await p.query('ALTER TABLE users MODIFY COLUMN cibil_score INT NULL DEFAULT NULL');
  } catch (_) {}
  console.log('[MySQL] All 12 FlamePay tables verified/created successfully.');
  return true;
}

module.exports = {
  initPool,
  ensureSchema,
  query,
  getPool: () => pool,
  getConnectedHost: () => connectedHost,
  getDbConfig
};
