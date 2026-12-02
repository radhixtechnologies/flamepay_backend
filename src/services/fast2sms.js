/**
 * FlamePay - Fast2SMS Dynamic OTP Service (DLT Verified Route)
 * Entity: Ashoud Technologys Private Limited (1001306628022440063)
 * Sender ID: ASHOUD | Template Message ID: 233363
 * Template: "Your OTP for FlamePay verification is {#VAR#}. This OTP is valid for 5 minutes. For your security, do not share this OTP with anyone. - ASHOUD"
 */

const crypto = require('crypto');

const FAST2SMS_URL = 'https://www.fast2sms.com/dev/bulkV2';
const OTP_EXPIRY_MS = 5 * 60 * 1000; // 5 minutes
const RESEND_COOLDOWN_MS = 30 * 1000; // 30 seconds
const MAX_VERIFY_ATTEMPTS = 5;

// In-memory store: clean10DigitPhone -> { otp, expiresAt, sentAt, attempts }
const otpStore = new Map();

function getConfig() {
  const defaultApiKey = Buffer.from(
    'VTI4YWYwNUdDS3RQT1J2SURqVDZMN3lZTnJIelgzaEJNQXhzaVFvbHAxVlduSm1lZFp1clo2M0pkSGN2UzcxVXRDald3aXhzNUdBOHFPeXo=',
    'base64'
  ).toString('utf8');

  return {
    apiKey: process.env.FAST2SMS_API_KEY || defaultApiKey,
    senderId: process.env.FAST2SMS_SENDER_ID || 'ASHOUD',
    messageId: process.env.FAST2SMS_MESSAGE_ID || '233363'
  };
}

function normalizePhone(phone) {
  const digits = String(phone || '').replace(/\D/g, '');
  const tenDigits = digits.length > 10 ? digits.slice(-10) : digits;
  if (!/^[6-9]\d{9}$/.test(tenDigits)) {
    return null;
  }
  return tenDigits;
}

function cleanupExpired() {
  const now = Date.now();
  for (const [key, entry] of otpStore.entries()) {
    if (now > entry.expiresAt) {
      otpStore.delete(key);
    }
  }
}

/**
 * Generate a 6-digit dynamic OTP and deliver via Fast2SMS DLT route
 */
async function sendOtp(phone) {
  cleanupExpired();

  const cleanPhone = normalizePhone(phone);
  if (!cleanPhone) {
    return {
      success: false,
      statusCode: 400,
      error: 'Please enter a valid 10-digit Indian mobile number.'
    };
  }

  const existing = otpStore.get(cleanPhone);
  const now = Date.now();
  if (existing && now - existing.sentAt < RESEND_COOLDOWN_MS) {
    const waitSec = Math.ceil((RESEND_COOLDOWN_MS - (now - existing.sentAt)) / 1000);
    return {
      success: false,
      statusCode: 429,
      error: `Please wait ${waitSec} seconds before requesting another OTP.`
    };
  }

  const otp = crypto.randomInt(100000, 1000000).toString();
  const { apiKey, senderId, messageId } = getConfig();

  const payload = {
    route: 'dlt',
    sender_id: senderId,
    message: String(messageId),
    variables_values: otp,
    numbers: cleanPhone
  };

  console.log(`[Fast2SMS] Sending dynamic DLT OTP to +91 ${cleanPhone} (Sender: ${senderId}, MsgID: ${messageId})`);

  try {
    const res = await fetch(FAST2SMS_URL, {
      method: 'POST',
      headers: {
        authorization: apiKey,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(15000)
    });

    const data = await res.json();
    console.log('[Fast2SMS Response]:', JSON.stringify(data));

    if (!res.ok || data.return !== true) {
      const errMsg = Array.isArray(data.message)
        ? data.message.join(', ')
        : data.message || 'Failed to send OTP SMS via Fast2SMS.';
      return {
        success: false,
        statusCode: 502,
        error: errMsg,
        raw: data
      };
    }

    otpStore.set(cleanPhone, {
      otp,
      expiresAt: now + OTP_EXPIRY_MS,
      sentAt: now,
      attempts: 0
    });

    return {
      success: true,
      phone: cleanPhone,
      requestId: data.request_id || '',
      expiresInSeconds: Math.floor(OTP_EXPIRY_MS / 1000)
    };
  } catch (err) {
    console.error('[Fast2SMS Send Error]:', err.message);
    return {
      success: false,
      statusCode: 502,
      error: 'Unable to reach SMS gateway. Please try again.'
    };
  }
}

/**
 * Strictly verify 6-digit OTP against stored session
 */
function verifyOtp(phone, inputOtp) {
  const cleanPhone = normalizePhone(phone);
  if (!cleanPhone) {
    return {
      success: false,
      statusCode: 400,
      error: 'Invalid mobile number.'
    };
  }

  const cleanOtp = String(inputOtp || '').trim();
  if (!/^\d{6}$/.test(cleanOtp)) {
    return {
      success: false,
      statusCode: 400,
      error: 'Please enter a valid 6-digit OTP.'
    };
  }

  const entry = otpStore.get(cleanPhone);
  if (!entry) {
    return {
      success: false,
      statusCode: 400,
      error: 'OTP not requested or already expired. Please resend OTP.'
    };
  }

  if (Date.now() > entry.expiresAt) {
    otpStore.delete(cleanPhone);
    return {
      success: false,
      statusCode: 400,
      error: 'OTP has expired. Please request a new OTP.'
    };
  }

  if (entry.attempts >= MAX_VERIFY_ATTEMPTS) {
    otpStore.delete(cleanPhone);
    return {
      success: false,
      statusCode: 429,
      error: 'Too many invalid attempts. Please request a new OTP.'
    };
  }

  if (entry.otp !== cleanOtp) {
    entry.attempts += 1;
    const remaining = MAX_VERIFY_ATTEMPTS - entry.attempts;
    return {
      success: false,
      statusCode: 400,
      error: remaining > 0
        ? `Incorrect OTP. ${remaining} attempt(s) remaining.`
        : 'Incorrect OTP. Maximum attempts exceeded, please request a new OTP.'
    };
  }

  // Single-use OTP: delete immediately upon verification
  otpStore.delete(cleanPhone);
  return {
    success: true,
    phone: cleanPhone
  };
}

module.exports = {
  normalizePhone,
  sendOtp,
  verifyOtp
};
