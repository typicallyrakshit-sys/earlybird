/**
 * NYDC 2.0 Unified Workspace — Firebase Auth & Firestore Entry Point (Phase 1)
 */
import { app, auth, db } from './firebase.js?v=20270102b';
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
import { collection, doc, getDoc, getDocs, setDoc, deleteDoc, onSnapshot } from 'https://www.gstatic.com/firebasejs/11.4.0/firebase-firestore.js';
import { resolveWorkspaceAccess } from './workspace-data.js?v=20270102b';
import { initWorkspaceApp } from './workspace-ui.js?v=20270102b';

const WORKSPACE_SETTINGS_DOC = doc(db, 'settings', 'workspace');
const ADMIN_SETTINGS_DOC = doc(db, 'settings', 'admins');
const SOCIAL_SETTINGS_DOC = doc(db, 'settings', 'social_media');
const TASKS_COLLECTION = collection(db, 'workspace_tasks');
const MEETINGS_COLLECTION = collection(db, 'workspace_meetings');
const PR_COLLECTION = collection(db, 'pr_outreach');
const SM_ITEMS_COLLECTION = collection(db, 'content_calendar_items');
const SM_DATES_DOC = doc(db, 'content_calendar_config', 'dates');
const PROVISIONER_APP_NAME = 'nydc-workspace-provisioner';

// Secondary Firebase App with in-memory persistence so creating a team account
// never signs out the currently logged-in Founder / Admin / Core / Dept. Head.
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
    let workspaceDoc = null;
    let adminDoc = null;
    let socialDoc = null;
    const errors = [];

    try {
      const snap = await getDoc(WORKSPACE_SETTINGS_DOC);
      if (snap.exists()) workspaceDoc = snap.data();
    } catch (e) {
      errors.push(`settings/workspace: ${e?.code || e?.message || 'error'}`);
      console.warn('Could not read settings/workspace:', e);
    }

    try {
      const snap = await getDoc(ADMIN_SETTINGS_DOC);
      if (snap.exists()) adminDoc = snap.data();
    } catch (e) {
      errors.push(`settings/admins: ${e?.code || e?.message || 'error'}`);
      console.warn('Could not read settings/admins:', e);
    }

    try {
      const snap = await getDoc(SOCIAL_SETTINGS_DOC);
      if (snap.exists()) socialDoc = snap.data();
    } catch (e) {
      errors.push(`settings/social_media: ${e?.code || e?.message || 'error'}`);
      console.warn('Could not read settings/social_media:', e);
    }

    // If every settings lookup failed with a transport/permission error, surface it
    // instead of falsely telling the user their email is unregistered.
    if (!workspaceDoc && !adminDoc && !socialDoc && errors.length === 3) {
      throw new Error(`Could not reach Firestore to verify access (${errors.join('; ')})`);
    }

    return {
      access: resolveWorkspaceAccess(email, workspaceDoc, adminDoc, socialDoc),
      workspaceDoc,
      adminDoc,
      socialDoc
    };
  },

  store: {
    subscribeWorkspaceConfig(onData, onError) {
      return onSnapshot(
        WORKSPACE_SETTINGS_DOC,
        (snap) => onData(snap.exists() ? snap.data() : null),
        onError
      );
    },
    saveWorkspaceConfig(config) {
      return setDoc(WORKSPACE_SETTINGS_DOC, config, { merge: true });
    },
    subscribeTasks(onData, onError) {
      return onSnapshot(
        TASKS_COLLECTION,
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
    saveTask(id, data) {
      return setDoc(doc(db, 'workspace_tasks', id), data, { merge: true });
    },
    deleteTask(id) {
      return deleteDoc(doc(db, 'workspace_tasks', id));
    },
    subscribeSmCalendarItems(onData, onError) {
      return onSnapshot(
        SM_ITEMS_COLLECTION,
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
    subscribeMeetings(onData, onError) {
      return onSnapshot(
        MEETINGS_COLLECTION,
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
    saveMeeting(id, data) {
      return setDoc(doc(db, 'workspace_meetings', id), data, { merge: true });
    },
    deleteMeeting(id) {
      return deleteDoc(doc(db, 'workspace_meetings', id));
    },
    subscribeMilestoneDates(onData, onError) {
      return onSnapshot(
        SM_DATES_DOC,
        (snap) => onData(snap.exists() ? snap.data() : null),
        onError
      );
    },
    async fetchMeetingAttendance(roomId) {
      const snap = await getDocs(collection(db, 'meeting_rooms', roomId, 'attendance'));
      return snap.docs.map((d) => d.data());
    },
    subscribePrLeads(onData, onError) {
      return onSnapshot(
        PR_COLLECTION,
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
    savePrLead(id, data) {
      return setDoc(doc(db, 'pr_outreach', id), data, { merge: true });
    },
    deletePrLead(id) {
      return deleteDoc(doc(db, 'pr_outreach', id));
    }
  }
};

initWorkspaceApp(firebaseAdapter);
