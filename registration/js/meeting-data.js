/**
 * NYDC 2.0 On-Site Meeting Room — Pure WebRTC Pairing, Room & Access Helpers (Phase 4)
 * Zero DOM or CDN dependencies so it runs identically in browser and Vitest.
 */
import { normalizeEmail } from './workspace-data.js';
import { canViewMeeting } from './workspace-meetings-data.js';

export const RTC_ICE_CONFIG = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' },
    { urls: 'stun:stun2.l.google.com:19302' }
  ]
};

export function sanitizeRoomId(raw) {
  return String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '')
    .slice(0, 64);
}

export function generatePeerId(email = '') {
  const prefix = normalizeEmail(email).replace(/[^a-z0-9]/g, '').slice(0, 10) || 'peer';
  const rand = Math.random().toString(36).slice(2, 8);
  return `${prefix}-${Date.now().toString(36)}-${rand}`;
}

/**
 * Deterministic glare-free offerer rule:
 * Exactly one side creates the initial SDP offer for any pair of peers.
 */
export function shouldInitiateOffer(localPeerId, remotePeerId) {
  if (!localPeerId || !remotePeerId || localPeerId === remotePeerId) return false;
  return String(localPeerId) < String(remotePeerId);
}

export function emailToDocKey(email) {
  return normalizeEmail(email).replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 100) || 'unknown';
}

export function canJoinMeetingRoom(access, meeting) {
  if (!access || !access.authorized) return false;
  if (!meeting) {
    // Allow Founder/Admin/Core to open an ad-hoc room even before a meeting doc exists
    return Boolean(access.canSuperviseAll);
  }
  if (meeting.status === 'cancelled') return false;
  return canViewMeeting(access, meeting);
}

export function canHostControlMeeting(access, meeting) {
  if (!access || !access.authorized) return false;
  if (access.canSuperviseAll) return true;
  if (meeting?.hostEmail && meeting.hostEmail === normalizeEmail(access.email)) return true;
  return false;
}

export function formatElapsedSeconds(totalSeconds) {
  const sec = Math.max(0, Math.floor(Number(totalSeconds) || 0));
  const hrs = Math.floor(sec / 3600);
  const mins = Math.floor((sec % 3600) / 60);
  const rem = sec % 60;
  const pad = (n) => String(n).padStart(2, '0');
  return hrs > 0 ? `${hrs}:${pad(mins)}:${pad(rem)}` : `${pad(mins)}:${pad(rem)}`;
}

export function sanitizeChatText(text) {
  return String(text || '').replace(/\r\n/g, '\n').trim().slice(0, 1000);
}

export function sortPeersList(peers = [], localPeerId = '') {
  return [...peers].sort((a, b) => {
    if (a.peerId === localPeerId) return -1;
    if (b.peerId === localPeerId) return 1;
    if (Boolean(a.handRaised) !== Boolean(b.handRaised)) return a.handRaised ? -1 : 1;
    return String(a.name || a.email || '').localeCompare(String(b.name || b.email || ''));
  });
}

export function getGridColumnClass(count) {
  const n = Math.max(1, Number(count) || 1);
  if (n === 1) return 'grid-1';
  if (n === 2) return 'grid-2';
  if (n <= 4) return 'grid-4';
  if (n <= 6) return 'grid-6';
  return 'grid-many';
}
