/**
 * NYDC 2.0 On-Site Meeting Room — Firebase Auth & Firestore WebRTC Signaling Adapter
 */
import { auth, db } from './firebase.js';
import {
  signInWithEmailAndPassword,
  signOut,
  onAuthStateChanged
} from 'https://www.gstatic.com/firebasejs/11.4.0/firebase-auth.js';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  deleteDoc,
  query,
  where,
  orderBy,
  onSnapshot
} from 'https://www.gstatic.com/firebasejs/11.4.0/firebase-firestore.js';
import { resolveWorkspaceAccess } from './workspace-data.js';
import { normalizeMeetingRecord } from './workspace-meetings-data.js';
import { initMeetingApp } from './meeting-ui.js';

const firebaseMeetingAdapter = {
  auth: {
    signIn: (email, password) => signInWithEmailAndPassword(auth, email, password),
    signOut: () => signOut(auth),
    onAuthChange: (callback) => onAuthStateChanged(auth, callback)
  },

  media: {
    getUserMedia: (constraints) =>
      navigator.mediaDevices?.getUserMedia
        ? navigator.mediaDevices.getUserMedia(constraints)
        : Promise.reject(new Error('MediaDevices unavailable')),
    getDisplayMedia: (constraints) =>
      navigator.mediaDevices?.getDisplayMedia
        ? navigator.mediaDevices.getDisplayMedia(constraints)
        : Promise.reject(new Error('Screen share unavailable'))
  },

  async resolveAccess(email) {
    let workspaceDoc = null;
    let adminDoc = null;
    let socialDoc = null;
    try {
      const snap = await getDoc(doc(db, 'settings', 'workspace'));
      if (snap.exists()) workspaceDoc = snap.data();
    } catch (_) {}
    try {
      const snap = await getDoc(doc(db, 'settings', 'admins'));
      if (snap.exists()) adminDoc = snap.data();
    } catch (_) {}
    try {
      const snap = await getDoc(doc(db, 'settings', 'social_media'));
      if (snap.exists()) socialDoc = snap.data();
    } catch (_) {}
    return {
      access: resolveWorkspaceAccess(email, workspaceDoc, adminDoc, socialDoc)
    };
  },

  async findMeetingByRoom(roomId) {
    const q = query(collection(db, 'workspace_meetings'), where('roomId', '==', roomId));
    const snap = await getDocs(q);
    if (snap.empty) return null;
    const d = snap.docs[0];
    return normalizeMeetingRecord(d.data(), d.id);
  },

  async markMeetingEnded(meetingId) {
    return setDoc(
      doc(db, 'workspace_meetings', meetingId),
      { status: 'ended', updatedAt: new Date().toISOString() },
      { merge: true }
    );
  },

  signaling: {
    upsertRoom(roomId, data) {
      return setDoc(doc(db, 'meeting_rooms', roomId), data, { merge: true });
    },
    subscribeRoom(roomId, onData) {
      return onSnapshot(doc(db, 'meeting_rooms', roomId), (snap) => {
        onData(snap.exists() ? snap.data() : null);
      });
    },
    upsertPeer(roomId, peerId, data) {
      return setDoc(doc(db, 'meeting_rooms', roomId, 'peers', peerId), data, { merge: true });
    },
    removePeer(roomId, peerId) {
      return deleteDoc(doc(db, 'meeting_rooms', roomId, 'peers', peerId));
    },
    subscribePeers(roomId, onData) {
      return onSnapshot(collection(db, 'meeting_rooms', roomId, 'peers'), (snap) => {
        onData(snap.docs.map((d) => ({ ...d.data(), peerId: d.data().peerId || d.id })));
      });
    },
    sendSignal(roomId, signal) {
      const id = `sig-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
      return setDoc(doc(db, 'meeting_rooms', roomId, 'signals', id), { ...signal, id });
    },
    deleteSignal(roomId, signalId) {
      return deleteDoc(doc(db, 'meeting_rooms', roomId, 'signals', signalId));
    },
    subscribeSignals(roomId, myPeerId, onData) {
      const q = query(collection(db, 'meeting_rooms', roomId, 'signals'), where('to', '==', myPeerId));
      return onSnapshot(q, (snap) => {
        onData(snap.docs.map((d) => ({ ...d.data(), id: d.data().id || d.id })));
      });
    },
    sendChat(roomId, msg) {
      return setDoc(doc(db, 'meeting_rooms', roomId, 'chat', msg.id), msg);
    },
    subscribeChat(roomId, onData) {
      const q = query(collection(db, 'meeting_rooms', roomId, 'chat'), orderBy('sentAt', 'asc'));
      return onSnapshot(q, (snap) => {
        onData(snap.docs.map((d) => ({ ...d.data(), id: d.data().id || d.id })));
      });
    },
    recordAttendance(roomId, emailKey, data) {
      return setDoc(doc(db, 'meeting_rooms', roomId, 'attendance', emailKey), data, { merge: true });
    }
  }
};

initMeetingApp(firebaseMeetingAdapter);
