/**
 * NYDC 2.0 On-Site Meeting Room — WebRTC Mesh & UI Controller (Phase 4)
 * Uses an injected adapter so both browser (Firebase Firestore) and Vitest/jsdom run cleanly.
 */
import { normalizeEmail, getMemberInitials } from './workspace-data.js';
import { formatMeetingDateTime } from './workspace-meetings-data.js';
import {
  RTC_ICE_CONFIG,
  sanitizeRoomId,
  generatePeerId,
  shouldInitiateOffer,
  emailToDocKey,
  canJoinMeetingRoom,
  canHostControlMeeting,
  formatElapsedSeconds,
  sanitizeChatText,
  sortPeersList,
  getGridColumnClass
} from './meeting-data.js';

function createEl(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text != null) node.textContent = text;
  return node;
}

export function initMeetingApp(adapter) {
  const $ = (id) => document.getElementById(id);

  // Views
  const loadingView = $('mtg-loading');
  const spinner = $('mtg-spinner');
  const loadingTitle = $('mtg-loading-title');
  const loadingText = $('mtg-loading-text');
  const loadingBack = $('mtg-loading-back');

  const loginView = $('mtg-login');
  const loginForm = $('mtg-login-form');
  const emailInput = $('mtg-email');
  const passwordInput = $('mtg-password');
  const loginBtn = $('mtg-login-btn');
  const loginError = $('mtg-login-error');

  const lobbyView = $('mtg-lobby');
  const lobbyRoomId = $('mtg-lobby-room-id');
  const previewVideo = $('mtg-preview-video');
  const previewFallback = $('mtg-preview-fallback');
  const previewInitials = $('mtg-preview-initials');
  const previewName = $('mtg-preview-name');
  const preMicBtn = $('mtg-pre-mic-btn');
  const preCamBtn = $('mtg-pre-cam-btn');
  const mediaNote = $('mtg-media-note');
  const lobbyTitle = $('mtg-lobby-title');
  const lobbyMeta = $('mtg-lobby-meta');
  const lobbyAgenda = $('mtg-lobby-agenda');
  const lobbyUser = $('mtg-lobby-user');
  const joinBtn = $('mtg-join-btn');

  const roomView = $('mtg-room');
  const roomTitle = $('mtg-room-title');
  const roomSub = $('mtg-room-sub');
  const timerEl = $('mtg-timer');
  const peerCountPill = $('mtg-peer-count-pill');
  const copyLinkBtn = $('mtg-copy-link-btn');
  const videoGrid = $('mtg-video-grid');

  const sidePanel = $('mtg-side-panel');
  const sideCloseBtn = $('mtg-side-close');
  const paneChat = $('mtg-pane-chat');
  const panePeople = $('mtg-pane-people');
  const chatMessagesEl = $('mtg-chat-messages');
  const chatForm = $('mtg-chat-form');
  const chatInput = $('mtg-chat-input');
  const peopleListEl = $('mtg-people-list');

  const toastEl = $('mtg-toast');
  const micBtn = $('mtg-mic-btn');
  const camBtn = $('mtg-cam-btn');
  const screenBtn = $('mtg-screen-btn');
  const handBtn = $('mtg-hand-btn');
  const chatToggleBtn = $('mtg-chat-toggle-btn');
  const chatBadge = $('mtg-chat-badge');
  const peopleToggleBtn = $('mtg-people-toggle-btn');
  const endAllBtn = $('mtg-end-all-btn');
  const leaveBtn = $('mtg-leave-btn');

  const endedView = $('mtg-ended');
  const endedTitle = $('mtg-ended-title');
  const endedText = $('mtg-ended-text');
  const rejoinBtn = $('mtg-rejoin-btn');

  const params = new URLSearchParams(window.location.search);
  const roomId = sanitizeRoomId(params.get('room'));

  const state = {
    access: null,
    meeting: null,
    peerId: '',
    isHost: false,
    localStream: null,
    screenStream: null,
    micOn: true,
    camOn: true,
    handRaised: false,
    screenSharing: false,
    inRoom: false,
    sideMode: null, // null | 'chat' | 'people'
    unreadChat: 0,
    peers: new Map(), // peerId -> peer doc
    remoteStreams: new Map(), // peerId -> MediaStream
    peerConnections: new Map(), // peerId -> RTCPeerConnection
    videoSenders: new Map(), // peerId -> RTCRtpSender (for reliable screen share switching)
    pendingCandidates: new Map(), // peerId -> RTCIceCandidateInit[]
    processedSignals: new Set(),
    chatIds: new Set(),
    joinedAtMs: 0,
    timerHandle: null,
    unsubs: [],
    toastTimer: null
  };

  function showView(view) {
    if (loadingView) loadingView.style.display = view === 'loading' ? 'flex' : 'none';
    if (loginView) loginView.style.display = view === 'login' ? 'flex' : 'none';
    if (lobbyView) lobbyView.style.display = view === 'lobby' ? 'block' : 'none';
    if (roomView) roomView.style.display = view === 'room' ? 'flex' : 'none';
    if (endedView) endedView.style.display = view === 'ended' ? 'flex' : 'none';
  }

  function showError(title, message) {
    if (spinner) spinner.style.display = 'none';
    if (loadingTitle) loadingTitle.textContent = title;
    if (loadingText) loadingText.textContent = message;
    if (loadingBack) loadingBack.style.display = 'inline-flex';
    showView('loading');
  }

  function showToast(msg) {
    if (!toastEl) return;
    toastEl.textContent = msg;
    toastEl.style.display = 'block';
    if (state.toastTimer) clearTimeout(state.toastTimer);
    state.toastTimer = setTimeout(() => {
      toastEl.style.display = 'none';
    }, 2800);
  }

  function updateToggleBtn(btn, isOn, onLabel, offLabel, activeStyle = false) {
    if (!btn) return;
    btn.textContent = isOn ? onLabel : offLabel;
    btn.setAttribute('aria-pressed', String(isOn));
    btn.classList.toggle('is-on', !activeStyle && isOn);
    btn.classList.toggle('is-off', !activeStyle && !isOn);
    btn.classList.toggle('is-active', activeStyle && isOn);
  }

  function syncMediaButtons() {
    updateToggleBtn(preMicBtn, state.micOn, 'Mic On', 'Mic Off');
    updateToggleBtn(preCamBtn, state.camOn, 'Camera On', 'Camera Off');
    updateToggleBtn(micBtn, state.micOn, 'Mic On', 'Mic Off');
    updateToggleBtn(camBtn, state.camOn, 'Cam On', 'Cam Off');
    updateToggleBtn(screenBtn, state.screenSharing, 'Stop Share', 'Share Screen', true);
    updateToggleBtn(handBtn, state.handRaised, 'Lower Hand', 'Raise Hand', true);

    if (previewFallback) {
      const hasLiveVideo =
        state.camOn && state.localStream && state.localStream.getVideoTracks().some((t) => t.readyState === 'live');
      previewFallback.style.display = hasLiveVideo ? 'none' : 'flex';
    }
  }

  async function initLocalPreviewMedia() {
    if (!adapter.media?.getUserMedia) {
      if (mediaNote) mediaNote.textContent = 'Camera/mic unavailable in this browser — joining in listen/chat mode.';
      state.micOn = false;
      state.camOn = false;
      syncMediaButtons();
      return;
    }

    try {
      const stream = await adapter.media.getUserMedia({ video: true, audio: true });
      state.localStream = stream;
      if (previewVideo) previewVideo.srcObject = stream;
      if (mediaNote) mediaNote.textContent = '';
    } catch (_) {
      // Graceful audio-only fallback
      try {
        const audioOnly = await adapter.media.getUserMedia({ video: false, audio: true });
        state.localStream = audioOnly;
        state.camOn = false;
        if (mediaNote) mediaNote.textContent = 'No camera detected — ready with audio only.';
      } catch (__) {
        state.micOn = false;
        state.camOn = false;
        if (mediaNote) mediaNote.textContent = 'No camera or mic access — you can still join for audio & chat.';
      }
    }
    syncMediaButtons();
  }

  function applyTrackEnabledState() {
    if (!state.localStream) return;
    state.localStream.getAudioTracks().forEach((t) => {
      t.enabled = state.micOn;
    });
    state.localStream.getVideoTracks().forEach((t) => {
      t.enabled = state.camOn;
    });
  }

  async function publishLocalPeerState() {
    if (!state.inRoom || !state.peerId) return;
    const payload = {
      peerId: state.peerId,
      email: state.access.email,
      name: state.access.displayName || state.access.email,
      roleLabel: state.access.roleLabel,
      micOn: state.micOn,
      camOn: state.camOn,
      handRaised: state.handRaised,
      screenSharing: state.screenSharing,
      lastSeen: new Date().toISOString()
    };
    state.peers.set(state.peerId, payload);
    try {
      await adapter.signaling.upsertPeer(roomId, state.peerId, payload);
    } catch (_) {}
    renderVideoGrid();
    renderPeopleList();
  }

  function cleanupSubscriptions() {
    state.unsubs.forEach((fn) => {
      try {
        if (typeof fn === 'function') fn();
      } catch (_) {}
    });
    state.unsubs = [];
  }

  function closePeerConnection(remotePeerId) {
    const pc = state.peerConnections.get(remotePeerId);
    if (pc) {
      try {
        pc.close();
      } catch (_) {}
      state.peerConnections.delete(remotePeerId);
    }
    state.videoSenders.delete(remotePeerId);
    state.remoteStreams.delete(remotePeerId);
    state.pendingCandidates.delete(remotePeerId);
  }

  function createLocalOutgoingVideoTrack() {
    if (state.screenSharing && state.screenStream) {
      return state.screenStream.getVideoTracks()[0] || null;
    }
    if (state.localStream) {
      return state.localStream.getVideoTracks()[0] || null;
    }
    return null;
  }

  function getOrCreatePeerConnection(remotePeerId) {
    if (state.peerConnections.has(remotePeerId)) {
      return state.peerConnections.get(remotePeerId);
    }

    const factory =
      adapter.createPeerConnection || ((cfg) => new window.RTCPeerConnection(cfg));
    const pc = factory(RTC_ICE_CONFIG);
    state.peerConnections.set(remotePeerId, pc);

    if (state.localStream) {
      state.localStream.getAudioTracks().forEach((track) => {
        try {
          pc.addTrack(track, state.localStream);
        } catch (_) {}
      });
    }
    const videoTrack = createLocalOutgoingVideoTrack();
    if (videoTrack) {
      const sourceStream = state.screenSharing && state.screenStream ? state.screenStream : state.localStream;
      try {
        const sender = pc.addTrack(videoTrack, sourceStream);
        if (sender) state.videoSenders.set(remotePeerId, sender);
      } catch (_) {}
    }

    pc.onicecandidate = (evt) => {
      if (evt?.candidate && state.inRoom) {
        const candidatePayload =
          typeof evt.candidate.toJSON === 'function' ? evt.candidate.toJSON() : evt.candidate;
        adapter.signaling
          .sendSignal(roomId, {
            from: state.peerId,
            to: remotePeerId,
            type: 'candidate',
            payload: candidatePayload,
            createdAt: new Date().toISOString()
          })
          .catch(() => {});
      }
    };

    pc.ontrack = (evt) => {
      let stream = evt?.streams?.[0] || null;
      if (evt?.track && typeof window.MediaStream === 'function') {
        const existing = state.remoteStreams.get(remotePeerId);
        if (!stream) {
          stream = existing || new window.MediaStream();
          const alreadyHas =
            typeof stream.getTracks === 'function' && stream.getTracks().some((t) => t.id === evt.track.id);
          if (!alreadyHas && typeof stream.addTrack === 'function') {
            stream.addTrack(evt.track);
          }
        } else if (existing && existing !== stream && evt.track.kind === 'video') {
          // Ensure latest video track replaces any stale one
          try {
            existing.getVideoTracks().forEach((oldTrack) => {
              if (oldTrack.id !== evt.track.id) existing.removeTrack(oldTrack);
            });
            existing.addTrack(evt.track);
            stream = existing;
          } catch (_) {}
        }
      }
      if (stream) {
        state.remoteStreams.set(remotePeerId, stream);
        renderVideoGrid();
      }
    };

    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'failed' || pc.connectionState === 'closed') {
        closePeerConnection(remotePeerId);
        renderVideoGrid();
      }
    };

    return pc;
  }

  async function flushPendingCandidates(remotePeerId, pc) {
    const queue = state.pendingCandidates.get(remotePeerId) || [];
    state.pendingCandidates.delete(remotePeerId);
    for (const candidate of queue) {
      try {
        await pc.addIceCandidate(candidate);
      } catch (_) {}
    }
  }

  async function handleIncomingSignal(signal) {
    if (!signal || !signal.id || state.processedSignals.has(signal.id)) return;
    if (signal.to !== state.peerId || !signal.from) return;
    state.processedSignals.add(signal.id);

    const remoteId = signal.from;
    const pc = getOrCreatePeerConnection(remoteId);

    try {
      if (signal.type === 'offer') {
        await pc.setRemoteDescription(signal.payload);
        await flushPendingCandidates(remoteId, pc);
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        await adapter.signaling.sendSignal(roomId, {
          from: state.peerId,
          to: remoteId,
          type: 'answer',
          payload: { type: answer.type, sdp: answer.sdp },
          createdAt: new Date().toISOString()
        });
      } else if (signal.type === 'answer') {
        const canAcceptAnswer =
          pc.signalingState === 'have-local-offer' || !pc.currentRemoteDescription;
        if (canAcceptAnswer) {
          await pc.setRemoteDescription(signal.payload);
          await flushPendingCandidates(remoteId, pc);
        }
      } else if (signal.type === 'candidate' && signal.payload) {
        if (pc.remoteDescription) {
          await pc.addIceCandidate(signal.payload);
        } else {
          const queue = state.pendingCandidates.get(remoteId) || [];
          queue.push(signal.payload);
          state.pendingCandidates.set(remoteId, queue);
        }
      }
    } catch (_) {}

    if (adapter.signaling.deleteSignal) {
      adapter.signaling.deleteSignal(roomId, signal.id).catch(() => {});
    }
  }

  async function syncPeerConnections(activePeersList) {
    const liveIds = new Set(activePeersList.map((p) => p.peerId));
    for (const existingId of Array.from(state.peerConnections.keys())) {
      if (!liveIds.has(existingId)) {
        closePeerConnection(existingId);
      }
    }

    for (const peer of activePeersList) {
      if (!peer.peerId || peer.peerId === state.peerId) continue;
      const alreadyConnected = state.peerConnections.has(peer.peerId);
      const pc = getOrCreatePeerConnection(peer.peerId);
      if (!alreadyConnected && shouldInitiateOffer(state.peerId, peer.peerId)) {
        try {
          const offer = await pc.createOffer();
          await pc.setLocalDescription(offer);
          await adapter.signaling.sendSignal(roomId, {
            from: state.peerId,
            to: peer.peerId,
            type: 'offer',
            payload: { type: offer.type, sdp: offer.sdp },
            createdAt: new Date().toISOString()
          });
        } catch (_) {}
      }
    }
  }

  function renderVideoGrid() {
    if (!videoGrid) return;
    const peersList = sortPeersList(Array.from(state.peers.values()), state.peerId);
    const total = Math.max(1, peersList.length);
    videoGrid.className = `mtg-video-grid ${getGridColumnClass(total)}`;
    if (peerCountPill) {
      peerCountPill.textContent = `${total} ${total === 1 ? 'participant' : 'participants'}`;
    }

    videoGrid.replaceChildren();
    peersList.forEach((peer) => {
      const isLocal = peer.peerId === state.peerId;
      const tile = createEl('div', 'mtg-tile');
      if (isLocal) tile.classList.add('is-local');
      if (peer.handRaised) tile.classList.add('is-hand-raised');
      if (peer.screenSharing) tile.classList.add('is-screen');

      const stream = isLocal
        ? state.screenSharing && state.screenStream
          ? state.screenStream
          : state.localStream
        : state.remoteStreams.get(peer.peerId) || null;
      const hasVideo = Boolean(
        stream &&
          (peer.camOn || peer.screenSharing) &&
          typeof stream.getVideoTracks === 'function' &&
          stream.getVideoTracks().length > 0
      );

      if (hasVideo) {
        const video = document.createElement('video');
        video.autoplay = true;
        video.playsInline = true;
        video.muted = isLocal;
        video.srcObject = stream;
        if (typeof video.play === 'function') {
          try {
            const p = video.play();
            if (p && typeof p.catch === 'function') p.catch(() => {});
          } catch (_) {}
        }
        tile.append(video);
      } else {
        const stage = createEl('div', 'mtg-avatar-stage');
        stage.append(createEl('span', 'mtg-avatar-circle', getMemberInitials(peer.name, peer.email)));
        tile.append(stage);
      }

      const overlay = createEl('div', 'mtg-tile-overlay');
      const displayLabel = isLocal
        ? `${peer.name || 'You'} (You)`
        : peer.name || peer.email || 'Participant';
      overlay.append(createEl('span', 'mtg-tile-label', peer.screenSharing ? `${displayLabel} · Presenting` : displayLabel));

      const flags = createEl('div', 'mtg-tile-flags');
      if (!peer.micOn) flags.append(createEl('span', 'mtg-flag is-muted', 'Muted'));
      if (peer.handRaised) flags.append(createEl('span', 'mtg-flag is-hand', '✋ Hand'));
      overlay.append(flags);

      tile.append(overlay);
      videoGrid.append(tile);
    });
  }

  function renderPeopleList() {
    if (!peopleListEl) return;
    const peersList = sortPeersList(Array.from(state.peers.values()), state.peerId);
    peopleListEl.replaceChildren();
    peersList.forEach((peer) => {
      const row = createEl('div', 'mtg-person-row');
      const left = document.createElement('div');
      const label = peer.peerId === state.peerId ? `${peer.name || peer.email} (You)` : peer.name || peer.email;
      left.append(createEl('div', '', label), createEl('div', 'mtg-person-sub', peer.roleLabel || 'Team Member'));
      const right = createEl('div', 'mtg-tile-flags');
      if (!peer.micOn) right.append(createEl('span', 'mtg-flag is-muted', 'Muted'));
      if (peer.handRaised) right.append(createEl('span', 'mtg-flag is-hand', '✋'));
      row.append(left, right);
      peopleListEl.append(row);
    });
  }

  function appendChatMessage(msg) {
    if (!chatMessagesEl || !msg || !msg.id || state.chatIds.has(msg.id)) return;
    state.chatIds.add(msg.id);
    const box = createEl('div', 'mtg-chat-msg');
    box.append(createEl('strong', '', msg.senderName || msg.senderEmail || 'Member'), createEl('div', '', msg.text || ''));
    chatMessagesEl.append(box);
    chatMessagesEl.scrollTop = chatMessagesEl.scrollHeight;

    if (state.sideMode !== 'chat' && msg.senderEmail !== state.access?.email) {
      state.unreadChat += 1;
      if (chatBadge) {
        chatBadge.textContent = String(state.unreadChat);
        chatBadge.style.display = 'inline-block';
      }
    }
  }

  function setSidePanel(mode) {
    state.sideMode = state.sideMode === mode ? null : mode;
    if (sidePanel) sidePanel.style.display = state.sideMode ? 'flex' : 'none';
    if (paneChat) paneChat.style.display = state.sideMode === 'chat' ? 'flex' : 'none';
    if (panePeople) panePeople.style.display = state.sideMode === 'people' ? 'flex' : 'none';

    document.querySelectorAll('.mtg-side-tab').forEach((btn) => {
      btn.classList.toggle('is-active', btn.dataset.side === state.sideMode);
    });
    if (chatToggleBtn) chatToggleBtn.setAttribute('aria-pressed', String(state.sideMode === 'chat'));
    if (peopleToggleBtn) peopleToggleBtn.setAttribute('aria-pressed', String(state.sideMode === 'people'));

    if (state.sideMode === 'chat') {
      state.unreadChat = 0;
      if (chatBadge) chatBadge.style.display = 'none';
    }
  }

  async function renegotiateWithPeer(remotePeerId, pc) {
    try {
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      await adapter.signaling.sendSignal(roomId, {
        from: state.peerId,
        to: remotePeerId,
        type: 'offer',
        payload: { type: offer.type, sdp: offer.sdp },
        createdAt: new Date().toISOString()
      });
    } catch (_) {}
  }

  function findVideoSenderForPeer(remotePeerId, pc) {
    const tracked = state.videoSenders.get(remotePeerId);
    if (tracked) return tracked;
    if (typeof pc.getSenders !== 'function') return null;
    const senders = pc.getSenders();
    const byKind = senders.find((s) => s?.track && s.track.kind === 'video');
    if (byKind) {
      state.videoSenders.set(remotePeerId, byKind);
      return byKind;
    }
    return null;
  }

  async function replaceOutgoingVideoTrack(nextTrack, sourceStream = null) {
    for (const [remotePeerId, pc] of state.peerConnections.entries()) {
      const sender = findVideoSenderForPeer(remotePeerId, pc);
      if (sender && typeof sender.replaceTrack === 'function') {
        try {
          await sender.replaceTrack(nextTrack);
          continue;
        } catch (_) {}
      }

      // No existing video sender (e.g. presenter joined without camera / audio-only):
      // attach the screen track directly and renegotiate with the remote participant.
      if (nextTrack && typeof pc.addTrack === 'function') {
        try {
          const added = pc.addTrack(nextTrack, sourceStream || state.screenStream || state.localStream);
          if (added) state.videoSenders.set(remotePeerId, added);
          await renegotiateWithPeer(remotePeerId, pc);
        } catch (_) {}
      }
    }
  }

  async function stopScreenShare() {
    if (!state.screenSharing) return;
    if (state.screenStream) {
      state.screenStream.getTracks().forEach((t) => t.stop());
      state.screenStream = null;
    }
    state.screenSharing = false;
    const camTrack = state.localStream?.getVideoTracks()?.[0] || null;
    await replaceOutgoingVideoTrack(camTrack, state.localStream);
    syncMediaButtons();
    await publishLocalPeerState();
  }

  async function toggleScreenShare() {
    if (state.screenSharing) {
      await stopScreenShare();
      return;
    }
    if (!adapter.media?.getDisplayMedia) {
      showToast('Screen sharing is not supported in this browser.');
      return;
    }
    try {
      const stream = await adapter.media.getDisplayMedia({ video: true, audio: false });
      state.screenStream = stream;
      state.screenSharing = true;
      const track = stream.getVideoTracks()[0];
      if (track) {
        track.onended = () => {
          stopScreenShare();
        };
        await replaceOutgoingVideoTrack(track, stream);
      }
      syncMediaButtons();
      await publishLocalPeerState();
      showToast('You are now sharing your screen.');
    } catch (_) {
      showToast('Screen sharing was cancelled.');
    }
  }

  async function leaveRoom({ endedByHost = false } = {}) {
    if (!state.inRoom && !endedByHost) return;
    state.inRoom = false;
    if (state.timerHandle) {
      clearInterval(state.timerHandle);
      state.timerHandle = null;
    }
    await stopScreenShare();
    cleanupSubscriptions();

    for (const remoteId of Array.from(state.peerConnections.keys())) {
      closePeerConnection(remoteId);
    }

    if (state.peerId && state.access) {
      adapter.signaling.removePeer(roomId, state.peerId).catch(() => {});
      adapter.signaling
        .recordAttendance(roomId, emailToDocKey(state.access.email), {
          email: state.access.email,
          name: state.access.displayName || state.access.email,
          roleLabel: state.access.roleLabel,
          leftAt: new Date().toISOString()
        })
        .catch(() => {});
    }

    if (endedTitle) {
      endedTitle.textContent = endedByHost ? 'The host ended this meeting' : 'You left the meeting';
    }
    if (endedText) {
      endedText.textContent = endedByHost
        ? 'Thank you for joining! Attendance has been saved to the workspace.'
        : 'Your attendance has been recorded automatically in the NYDC workspace.';
    }
    if (rejoinBtn) rejoinBtn.style.display = endedByHost ? 'none' : 'inline-flex';
    showView('ended');
  }

  async function joinRoom() {
    if (!state.access || !roomId) return;
    state.peerId = generatePeerId(state.access.email);
    state.inRoom = true;
    state.peers.clear();
    state.processedSignals.clear();
    state.joinedAtMs = Date.now();

    if (roomTitle) roomTitle.textContent = state.meeting?.title || `NYDC Room: ${roomId}`;
    if (roomSub) {
      roomSub.textContent = state.meeting ? formatMeetingDateTime(state.meeting) : 'On-site WebRTC session';
    }
    if (endAllBtn) endAllBtn.style.display = state.isHost ? 'inline-flex' : 'none';

    showView('room');
    applyTrackEnabledState();
    syncMediaButtons();

    await adapter.signaling.upsertRoom(roomId, {
      roomId,
      meetingId: state.meeting?.id || '',
      title: state.meeting?.title || roomId,
      hostEmail: state.meeting?.hostEmail || state.access.email,
      status: 'live',
      startedAt: new Date().toISOString()
    });

    await adapter.signaling.recordAttendance(roomId, emailToDocKey(state.access.email), {
      email: state.access.email,
      name: state.access.displayName || state.access.email,
      roleLabel: state.access.roleLabel,
      joinedAt: new Date().toISOString(),
      lastActiveAt: new Date().toISOString()
    });

    await publishLocalPeerState();

    state.timerHandle = setInterval(() => {
      if (timerEl) {
        timerEl.textContent = formatElapsedSeconds((Date.now() - state.joinedAtMs) / 1000);
      }
    }, 1000);

    cleanupSubscriptions();
    state.unsubs.push(
      adapter.signaling.subscribeRoom(roomId, (roomDoc) => {
        if (roomDoc?.status === 'ended' && state.inRoom) {
          leaveRoom({ endedByHost: true });
        }
      })
    );
    state.unsubs.push(
      adapter.signaling.subscribePeers(roomId, async (peersArr) => {
        state.peers.clear();
        (peersArr || []).forEach((p) => {
          if (p?.peerId) state.peers.set(p.peerId, p);
        });
        await syncPeerConnections(Array.from(state.peers.values()));
        renderVideoGrid();
        renderPeopleList();
      })
    );
    state.unsubs.push(
      adapter.signaling.subscribeSignals(roomId, state.peerId, (signals) => {
        (signals || []).forEach((sig) => handleIncomingSignal(sig));
      })
    );
    state.unsubs.push(
      adapter.signaling.subscribeChat(roomId, (msgs) => {
        (msgs || []).forEach((m) => appendChatMessage(m));
      })
    );
  }

  async function enterForUser(user) {
    if (!roomId) {
      showError('Missing room code', 'Open a meeting from your NYDC Workspace Calendar to join a valid room.');
      return;
    }
    if (!user?.email) {
      showView('login');
      return;
    }

    showView('loading');
    try {
      const resolved = await adapter.resolveAccess(user.email);
      if (!resolved?.access?.authorized) {
        await adapter.auth.signOut();
        showView('login');
        if (loginError) loginError.textContent = 'Access denied. Use your authorized NYDC workspace email.';
        return;
      }

      const meeting = await adapter.findMeetingByRoom(roomId);
      if (!canJoinMeetingRoom(resolved.access, meeting)) {
        showError('Access restricted', 'You are not invited to this meeting, or the meeting has been cancelled.');
        return;
      }

      state.access = resolved.access;
      state.meeting = meeting;
      state.isHost = canHostControlMeeting(resolved.access, meeting);

      if (lobbyRoomId) lobbyRoomId.textContent = `Room: ${roomId}`;
      if (lobbyTitle) lobbyTitle.textContent = meeting?.title || `NYDC Meeting (${roomId})`;
      if (lobbyMeta) lobbyMeta.textContent = meeting ? formatMeetingDateTime(meeting) : 'Direct room session';
      if (lobbyAgenda) {
        lobbyAgenda.textContent = meeting?.agenda || '';
        lobbyAgenda.style.display = meeting?.agenda ? 'block' : 'none';
      }
      if (lobbyUser) lobbyUser.textContent = `${resolved.access.displayName || resolved.access.email} (${resolved.access.roleLabel})`;
      if (previewName) previewName.textContent = resolved.access.displayName || 'You';
      if (previewInitials) previewInitials.textContent = getMemberInitials(resolved.access.displayName, resolved.access.email);

      showView('lobby');
      await initLocalPreviewMedia();
    } catch (err) {
      showError('Could not open meeting room', err?.message || 'Check your connection and Firestore permissions.');
    }
  }

  // Event bindings
  if (loginForm) {
    loginForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (loginError) loginError.textContent = '';
      if (loginBtn) loginBtn.disabled = true;
      try {
        await adapter.auth.signIn(normalizeEmail(emailInput?.value), passwordInput?.value || '');
      } catch (err) {
        if (loginError) {
          loginError.textContent =
            err?.code === 'auth/invalid-credential' ? 'Invalid email or password.' : err?.message || 'Sign-in failed.';
        }
      } finally {
        if (loginBtn) loginBtn.disabled = false;
      }
    });
  }

  [preMicBtn, micBtn].forEach((btn) => {
    if (btn) {
      btn.addEventListener('click', () => {
        state.micOn = !state.micOn;
        applyTrackEnabledState();
        syncMediaButtons();
        publishLocalPeerState();
      });
    }
  });

  [preCamBtn, camBtn].forEach((btn) => {
    if (btn) {
      btn.addEventListener('click', () => {
        state.camOn = !state.camOn;
        applyTrackEnabledState();
        syncMediaButtons();
        publishLocalPeerState();
      });
    }
  });

  if (joinBtn) joinBtn.addEventListener('click', joinRoom);
  if (screenBtn) screenBtn.addEventListener('click', toggleScreenShare);
  if (handBtn) {
    handBtn.addEventListener('click', () => {
      state.handRaised = !state.handRaised;
      syncMediaButtons();
      publishLocalPeerState();
      showToast(state.handRaised ? 'You raised your hand.' : 'Hand lowered.');
    });
  }

  if (chatToggleBtn) chatToggleBtn.addEventListener('click', () => setSidePanel('chat'));
  if (peopleToggleBtn) peopleToggleBtn.addEventListener('click', () => setSidePanel('people'));
  if (sideCloseBtn) {
    sideCloseBtn.addEventListener('click', () => {
      state.sideMode = null;
      if (sidePanel) sidePanel.style.display = 'none';
    });
  }
  document.querySelectorAll('.mtg-side-tab').forEach((btn) => {
    btn.addEventListener('click', () => {
      state.sideMode = null;
      setSidePanel(btn.dataset.side);
    });
  });

  if (chatForm) {
    chatForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      const text = sanitizeChatText(chatInput?.value);
      if (!text || !state.inRoom) return;
      if (chatInput) chatInput.value = '';
      const msg = {
        id: `msg-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
        senderEmail: state.access.email,
        senderName: state.access.displayName || state.access.email,
        text,
        sentAt: new Date().toISOString()
      };
      appendChatMessage(msg);
      try {
        await adapter.signaling.sendChat(roomId, msg);
      } catch (_) {
        showToast('Could not deliver chat message.');
      }
    });
  }

  if (copyLinkBtn) {
    copyLinkBtn.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(window.location.href);
        showToast('Meeting room link copied.');
      } catch (_) {
        showToast('Copy URL from address bar to invite teammates.');
      }
    });
  }

  if (leaveBtn) leaveBtn.addEventListener('click', () => leaveRoom({ endedByHost: false }));
  if (endAllBtn) {
    endAllBtn.addEventListener('click', async () => {
      if (!state.isHost) return;
      try {
        await adapter.signaling.upsertRoom(roomId, { status: 'ended', endedAt: new Date().toISOString() });
        if (state.meeting?.id && adapter.markMeetingEnded) {
          await adapter.markMeetingEnded(state.meeting.id);
        }
      } catch (_) {}
      await leaveRoom({ endedByHost: true });
    });
  }
  if (rejoinBtn) rejoinBtn.addEventListener('click', () => showView('lobby'));

  window.addEventListener('beforeunload', () => {
    if (state.inRoom && state.peerId) {
      adapter.signaling.removePeer(roomId, state.peerId).catch(() => {});
    }
  });

  adapter.auth.onAuthChange((user) => enterForUser(user));
}
