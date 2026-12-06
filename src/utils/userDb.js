import { ref, get, set, update, remove } from 'firebase/database';
import { auth, database } from '../services/firebase';

export const LEGACY_OWNER_EMAIL = 'princemaurya8879@gmail.com';
export const LEGACY_OWNER_NODE = '1001';

export const sanitizeUsername = (raw = '') =>
  String(raw).trim().replace(/[.#$[\]/\s]+/g, '_');

export const getCurrentUserId = () => {
  if (auth.currentUser?.uid) return auth.currentUser.uid;
  const cachedUid = localStorage.getItem('vault_uid');
  if (cachedUid && cachedUid.trim()) return cachedUid.trim();
  return '';
};

export const getCurrentUsername = () => {
  const stored = localStorage.getItem('vault_user');
  if (stored && stored.trim()) return sanitizeUsername(stored);
  if (auth.currentUser?.displayName) return auth.currentUser.displayName;
  if (auth.currentUser?.email) return auth.currentUser.email.split('@')[0];
  return 'User';
};

export const getCurrentUserProfile = () => {
  const uid = getCurrentUserId();
  const fallbackName =
    auth.currentUser?.displayName ||
    (auth.currentUser?.email ? auth.currentUser.email.split('@')[0] : 'User');
  const fallbackEmail = auth.currentUser?.email || '';

  try {
    const raw = localStorage.getItem('vault_user_profile');
    if (raw) {
      const parsed = JSON.parse(raw);
      return {
        uid,
        username: parsed.username || getCurrentUsername(),
        fullName: parsed.fullName || fallbackName,
        email: parsed.email || fallbackEmail,
        phone: parsed.phone || ''
      };
    }
  } catch {
    // fallback
  }

  return {
    uid,
    username: getCurrentUsername(),
    fullName: fallbackName,
    email: fallbackEmail,
    phone: ''
  };
};

export const cacheUserSessionLocally = (firebaseUser, profile = {}) => {
  if (!firebaseUser?.uid) return;
  const derivedUsername =
    profile.username ||
    sanitizeUsername(firebaseUser.email ? firebaseUser.email.split('@')[0] : 'user').toLowerCase();
  const fullName = profile.fullName || firebaseUser.displayName || derivedUsername;
  const email = profile.email || firebaseUser.email || '';
  const phone = profile.phone || '';

  localStorage.setItem('vault_uid', firebaseUser.uid);
  localStorage.setItem('vault_user', derivedUsername);
  localStorage.setItem(
    'vault_user_profile',
    JSON.stringify({
      uid: firebaseUser.uid,
      username: derivedUsername,
      fullName,
      email,
      phone
    })
  );
};

export const clearLocalUserSession = () => {
  localStorage.removeItem('vault_uid');
  localStorage.removeItem('vault_user');
  localStorage.removeItem('vault_user_profile');
  localStorage.removeItem('vault_auth_token');
};

export const userDataPath = (subPath = '') => {
  const uid = getCurrentUserId();
  const cleanSub = String(subPath).replace(/^\/+/, '');
  if (!uid) {
    return cleanSub ? `users_data/_unauthenticated/${cleanSub}` : 'users_data/_unauthenticated';
  }
  return cleanSub ? `users_data/${uid}/${cleanSub}` : `users_data/${uid}`;
};

export const userDataRef = (subPath = '') => ref(database, userDataPath(subPath));

export const userStorageKey = (baseKey) => `${baseKey}_${getCurrentUserId() || 'guest'}`;

/**
 * Safely transfers all legacy data from `users_data/1001` into `princemaurya8879@gmail.com`'s
 * verified Firebase Auth UID node (`users_data/{uid}`), verifies the copied records exist,
 * and only then cleans up `users_data/1001` and the legacy `Login` node.
 */
export const migrateLegacyOwnerDataIfNeeded = async (firebaseUser, extraProfile = {}) => {
  if (!firebaseUser?.uid) return { migrated: false };
  const email = (firebaseUser.email || '').trim().toLowerCase();

  // Always cache UID immediately so userDataRef resolves to auth.uid
  localStorage.setItem('vault_uid', firebaseUser.uid);

  const uid = firebaseUser.uid;
  const targetRef = ref(database, `users_data/${uid}`);

  // 1. If this is the legacy owner account, safely transfer users_data/1001 -> users_data/{uid}
  if (email === LEGACY_OWNER_EMAIL) {
    try {
      const legacySnap = await get(ref(database, `users_data/${LEGACY_OWNER_NODE}`));
      if (legacySnap.exists()) {
        const legacyData = legacySnap.val() || {};
        const existingTargetSnap = await get(targetRef);
        const existingTarget = existingTargetSnap.exists() ? existingTargetSnap.val() || {} : {};

        // Non-destructive merge: never overwrite existing entries in target UID
        const mergedPayload = {
          ...legacyData,
          ...existingTarget,
          expense_data_history: {
            ...(legacyData.expense_data_history || {}),
            ...(existingTarget.expense_data_history || {})
          },
          savings_fd: {
            ...(legacyData.savings_fd || {}),
            ...(existingTarget.savings_fd || {})
          },
          budget_allocations: {
            ...(legacyData.budget_allocations || {}),
            ...(existingTarget.budget_allocations || {})
          },
          keep_note: {
            ...(legacyData.keep_note || {}),
            ...(existingTarget.keep_note || {})
          },
          dashboard_settings: {
            ...(legacyData.dashboard_settings || {}),
            ...(existingTarget.dashboard_settings || {})
          },
          profile: {
            uid,
            email,
            username: extraProfile.username || existingTarget.profile?.username || 'crown_10',
            fullName:
              extraProfile.fullName ||
              existingTarget.profile?.fullName ||
              firebaseUser.displayName ||
              'Prince Maurya',
            phone: extraProfile.phone || existingTarget.profile?.phone || '',
            migratedFromLegacy: LEGACY_OWNER_NODE,
            migratedAt: new Date().toISOString()
          }
        };

        // Remove empty objects so Firebase stays clean
        ['expense_data_history', 'savings_fd', 'budget_allocations', 'keep_note'].forEach((k) => {
          if (mergedPayload[k] && Object.keys(mergedPayload[k]).length === 0) {
            delete mergedPayload[k];
          }
        });

        await set(targetRef, mergedPayload);

        // Verify copy succeeded before removing legacy 1001 node
        const verifySnap = await get(targetRef);
        const verifyVal = verifySnap.val() || {};
        const legacyTxCount = legacyData.expense_data_history
          ? Object.keys(legacyData.expense_data_history).length
          : 0;
        const verifiedTxCount = verifyVal.expense_data_history
          ? Object.keys(verifyVal.expense_data_history).length
          : 0;

        if (verifySnap.exists() && verifiedTxCount >= legacyTxCount) {
          await remove(ref(database, `users_data/${LEGACY_OWNER_NODE}`));
          // Also remove old insecure plaintext Login/1001 node if still present
          try {
            await remove(ref(database, `Login/${LEGACY_OWNER_NODE}`));
          } catch {
            // ignore if already removed or restricted
          }
        }

        // Save username lookup for convenience
        const uname = sanitizeUsername(mergedPayload.profile.username).toLowerCase();
        if (uname) {
          try {
            await set(ref(database, `usernames/${uname}`), { email, uid });
          } catch {
            // ignore if username taken
          }
        }

        cacheUserSessionLocally(firebaseUser, mergedPayload.profile);
        return { migrated: true, txCount: verifiedTxCount };
      }
    } catch (err) {
      console.error('Legacy 1001 migration check error:', err);
    }
  }

  // 2. Load existing profile from users_data/{uid}/profile and cache locally
  try {
    const profileSnap = await get(ref(database, `users_data/${uid}/profile`));
    if (profileSnap.exists()) {
      cacheUserSessionLocally(firebaseUser, profileSnap.val());
    } else {
      const defaultProfile = {
        uid,
        email,
        username:
          extraProfile.username ||
          sanitizeUsername(email ? email.split('@')[0] : 'user').toLowerCase(),
        fullName: extraProfile.fullName || firebaseUser.displayName || (email ? email.split('@')[0] : 'User'),
        phone: extraProfile.phone || '',
        createdAt: new Date().toISOString()
      };
      await update(ref(database, `users_data/${uid}/profile`), defaultProfile);
      cacheUserSessionLocally(firebaseUser, defaultProfile);
    }
  } catch (err) {
    console.error('Profile sync error:', err);
    cacheUserSessionLocally(firebaseUser, extraProfile);
  }

  return { migrated: false };
};
