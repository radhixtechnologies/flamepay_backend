const fs = require('fs');
const path = require('path');

let appModule = null;
let authModule = null;
let messagingModule = null;
try {
  appModule = require('firebase-admin/app');
  authModule = require('firebase-admin/auth');
  messagingModule = require('firebase-admin/messaging');
} catch {
  appModule = null;
}

const FIREBASE_PROJECT_ID = process.env.FIREBASE_PROJECT_ID || 'flame-pay-a85f9';
let initialized = false;
let initError = null;

function loadServiceAccount() {
  const rawEnv = process.env.FIREBASE_SERVICE_ACCOUNT_JSON;
  if (rawEnv && rawEnv.trim()) {
    try {
      const trimmed = rawEnv.trim();
      const jsonStr = trimmed.startsWith('{')
        ? trimmed
        : Buffer.from(trimmed, 'base64').toString('utf8');
      return JSON.parse(jsonStr);
    } catch (err) {
      initError = `Invalid FIREBASE_SERVICE_ACCOUNT_JSON: ${err.message}`;
      return null;
    }
  }

  const candidatePaths = [
    process.env.FIREBASE_SERVICE_ACCOUNT_PATH,
    process.env.GOOGLE_APPLICATION_CREDENTIALS,
    path.join(__dirname, '..', '..', 'firebase-service-account.json')
  ].filter(Boolean);

  for (const filePath of candidatePaths) {
    try {
      if (fs.existsSync(filePath)) {
        return JSON.parse(fs.readFileSync(filePath, 'utf8'));
      }
    } catch (err) {
      initError = `Failed reading ${filePath}: ${err.message}`;
    }
  }
  return null;
}

function ensureInitialized() {
  if (!appModule) {
    initError = 'firebase-admin package is not installed';
    return false;
  }
  if (initialized || appModule.getApps().length > 0) {
    initialized = true;
    return true;
  }

  const serviceAccount = loadServiceAccount();
  if (!serviceAccount) {
    initError = initError || 'Firebase service account JSON not configured';
    return false;
  }

  try {
    appModule.initializeApp({
      credential: appModule.cert(serviceAccount),
      projectId: serviceAccount.project_id || FIREBASE_PROJECT_ID
    });
    initialized = true;
    initError = null;
    console.log(`[Firebase Admin] Initialized for project ${serviceAccount.project_id || FIREBASE_PROJECT_ID}`);
    return true;
  } catch (err) {
    initError = err.message;
    console.error('[Firebase Admin] Init failed:', err.message);
    return false;
  }
}

/**
 * Verifies a Firebase Auth ID token using Firebase Admin SDK when configured,
 * or validates token claims against the configured Firebase project as fallback.
 */
async function verifyIdToken(idToken) {
  if (!idToken || typeof idToken !== 'string') {
    return { valid: false, error: 'Missing Firebase ID token' };
  }

  if (ensureInitialized() && authModule) {
    try {
      const decoded = await authModule.getAuth().verifyIdToken(idToken);
      return { valid: true, decoded };
    } catch (err) {
      return { valid: false, error: err.message };
    }
  }

  try {
    const parts = idToken.split('.');
    if (parts.length !== 3) {
      return { valid: false, error: 'Malformed Firebase ID token' };
    }
    const payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8'));
    const now = Math.floor(Date.now() / 1000);
    if (payload.aud !== FIREBASE_PROJECT_ID) {
      return { valid: false, error: `Token audience mismatch (${payload.aud})` };
    }
    if (payload.exp && payload.exp < now) {
      return { valid: false, error: 'Firebase ID token expired' };
    }
    return {
      valid: true,
      decoded: payload,
      warning: 'Verified without service account signature check (add firebase-service-account.json for full cryptographic verification)'
    };
  } catch (err) {
    return { valid: false, error: err.message };
  }
}

/**
 * Sends a push notification to one or multiple FCM device tokens.
 */
async function sendPushNotification({ token, tokens, title, body, data = {} }) {
  if (!ensureInitialized()) {
    return {
      success: false,
      error: initError || 'Firebase service account JSON not configured on server'
    };
  }

  const stringData = {};
  for (const [k, v] of Object.entries(data || {})) {
    stringData[String(k)] = typeof v === 'string' ? v : JSON.stringify(v);
  }

  const targetTokens = Array.isArray(tokens)
    ? tokens.filter(Boolean)
    : (token ? [token] : []);

  if (targetTokens.length === 0) {
    return { success: false, error: 'No FCM token provided' };
  }

  try {
    if (targetTokens.length === 1) {
      const messageId = await messagingModule.getMessaging().send({
        token: targetTokens[0],
        notification: {
          title: String(title || 'FlamePay'),
          body: String(body || '')
        },
        data: stringData,
        android: {
          priority: 'high',
          notification: {
            channelId: 'flamepay_default_channel',
            icon: 'ic_stat_flamepay',
            color: '#FF6B00'
          }
        },
        apns: {
          payload: {
            aps: { sound: 'default' }
          }
        }
      });
      return { success: true, messageId, successCount: 1, failureCount: 0 };
    }

    const resp = await messagingModule.getMessaging().sendEachForMulticast({
      tokens: targetTokens,
      notification: {
        title: String(title || 'FlamePay'),
        body: String(body || '')
      },
      data: stringData,
      android: {
        priority: 'high',
        notification: { channelId: 'flamepay_default_channel' }
      },
      apns: {
        payload: {
          aps: { sound: 'default' }
        }
      }
    });
    return {
      success: resp.successCount > 0,
      successCount: resp.successCount,
      failureCount: resp.failureCount
    };
  } catch (err) {
    return { success: false, error: err.message };
  }
}

module.exports = {
  ensureInitialized,
  verifyIdToken,
  sendPushNotification,
  getStatus: () => ({
    initialized: ensureInitialized(),
    projectId: FIREBASE_PROJECT_ID,
    error: initError
  })
};
