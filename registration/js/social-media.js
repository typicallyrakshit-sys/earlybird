/**
 * NYDC 2.0 Social Media Portal — Firebase Auth & Firestore Entry Point
 */
import { app, auth, db } from './firebase.js';
import { initializeApp, getApps } from 'https://www.gstatic.com/firebasejs/11.4.0/firebase-app.js';
import {
  getAuth,
  initializeAuth,
  inMemoryPersistence,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  sendPasswordResetEmail,
  signOut,
  onAuthStateChanged
} from 'https://www.gstatic.com/firebasejs/11.4.0/firebase-auth.js';
import {
  collection,
  doc,
  getDoc,
  setDoc,
  onSnapshot
} from 'https://www.gstatic.com/firebasejs/11.4.0/firebase-firestore.js';
import {
  resolveSocialAccess,
  normalizeTeamConfig
} from './social-calendar-data.js';
import { initSocialMediaApp } from './social-media-ui.js';

const SOCIAL_SETTINGS_DOC = doc(db, 'settings', 'social_media');
const ADMIN_SETTINGS_DOC = doc(db, 'settings', 'admins');
const DATES_DOC = doc(db, 'content_calendar_config', 'dates');
const ITEMS_COLLECTION = collection(db, 'content_calendar_items');
const PROVISIONER_APP_NAME = 'nydc-sm-provisioner';

// Secondary Firebase App with in-memory persistence so creating a team member
// never signs out the currently logged-in Founder / SM Dept. Head / Admin.
function getProvisionerAuth() {
  const existing = getApps().find((a) => a.name === PROVISIONER_APP_NAME);
  if (existing) return getAuth(existing);
  const secondaryApp = initializeApp(app.options, PROVISIONER_APP_NAME);
  return initializeAuth(secondaryApp, { persistence: inMemoryPersistence });
}

const firebaseAdapter = {
  auth: {
    signIn: (email, password) => signInWithEmailAndPassword(auth, email, password),
    signOut: () => signOut(auth),
    onAuthChange: (callback) => onAuthStateChanged(auth, callback),
    async createMemberAccount(email, password) {
      const secondaryAuth = getProvisionerAuth();
      try {
        await createUserWithEmailAndPassword(secondaryAuth, email, password);
        return { created: true, alreadyExists: false };
      } catch (err) {
        if (err?.code === 'auth/email-already-in-use') {
          return { created: false, alreadyExists: true };
        }
        throw err;
      } finally {
        try {
          await signOut(secondaryAuth);
        } catch (_) {}
      }
    },
    sendPasswordReset: (email) => sendPasswordResetEmail(auth, email)
  },

  async resolveAccess(email) {
    let socialData = null;
    let adminData = null;

    try {
      const socialSnap = await getDoc(SOCIAL_SETTINGS_DOC);
      if (socialSnap.exists()) socialData = socialSnap.data();
    } catch (e) {
      console.warn('Could not read settings/social_media:', e);
    }

    try {
      const adminSnap = await getDoc(ADMIN_SETTINGS_DOC);
      if (adminSnap.exists()) adminData = adminSnap.data();
    } catch (e) {
      console.warn('Could not read settings/admins:', e);
    }

    const access = resolveSocialAccess(email, socialData, adminData);
    return {
      access,
      teamConfig: normalizeTeamConfig(socialData)
    };
  },

  store: {
    subscribeDates(onData, onError) {
      return onSnapshot(
        DATES_DOC,
        (snap) => onData(snap.exists() ? snap.data() : null),
        onError
      );
    },
    subscribeItems(onData, onError) {
      return onSnapshot(
        ITEMS_COLLECTION,
        (snap) => {
          const map = {};
          snap.docs.forEach((d) => {
            const val = d.data();
            map[val.id || d.id] = { ...val, id: val.id || d.id };
          });
          onData(map);
        },
        onError
      );
    },
    saveDates(dates) {
      return setDoc(DATES_DOC, dates, { merge: true });
    },
    saveItem(id, data) {
      return setDoc(doc(db, 'content_calendar_items', id), data, { merge: true });
    },
    saveTeamConfig(config) {
      return setDoc(SOCIAL_SETTINGS_DOC, config, { merge: true });
    }
  }
};

initSocialMediaApp(firebaseAdapter);
