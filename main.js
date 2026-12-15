import { hydrateIcons } from './icons.js';
import * as media from './media.js';
import { PeerLink } from './peer.js';
import { createTile, toast, setIcon, initialOf, formatDuration, formatSize } from './ui.js';
import { t, initLang, setLang, onLangChange } from './i18n.js';
import { startRing, stopRing } from './ringtone.js';
import { CallRecorder, recordingSupported, extensionFor } from './recorder.js';

const $ = (id) => document.getElementById(id);
const ROOM_RE = /^[a-z0-9][a-z0-9-]{2,31}$/;

const state = {
  socket: null,
  myId: null,
  token: null, // जडान टुटेर पुनः जोड्दा फेरि रिङ नगर्न
  room: null,
  name: '',
  mode: 'video',
  maxPeers: 6,
  iceServers: [{ urls: 'stun:stun.l.google.com:19302' }],

  stream: null, // लबीको पूर्वावलोकन स्ट्रिम (कलमा यसैका track चल्छन्)
  audioTrack: null,
  videoTrack: null,
  screenTrack: null,
  micOn: true,
  facing: 'user', // फोनमा 'user' = अगाडिको, 'environment' = पछाडिको क्यामेरा
  camChoice: {},
  multiCam: false,

  joined: false,
  reconnecting: false,
  links: new Map(), // id -> PeerLink
  peers: new Map(), // id -> {id,name,mode,state}
  tiles: new Map(), // id -> tile
  meters: new Map(), // id -> level meter
  connState: new Map(), // id -> RTCPeerConnection.connectionState
  localTile: null,
  localMeter: null,
  pinned: null, // 'local' | peer id | null

  previewMeter: null,
  lobbyErr: null, // () => string
  quality: null,
  startedAt: 0,
  timerId: 0,
  qualityId: 0,
  unread: 0,
  wakeLock: null,

  incoming: [], // रिङ गर्दै जोडिन खोज्नेहरू [{id,name,mode}]
  recorder: null,
  recStartedAt: 0,
  recTimerId: 0,
};

/* ═════════════ सानो सहायक ═════════════ */

function store(key, value) {
  try {
    if (value === undefined) return localStorage.getItem(key);
    localStorage.setItem(key, value);
  } catch {
    return null;
  }
}

function randomRoomCode() {
  const letters = 'abcdefghjkmnpqrstuvwxyz23456789';
  const pick = (n) =>
    Array.from(crypto.getRandomValues(new Uint8Array(n)), (b) => letters[b % letters.length]).join('');
  return `${pick(3)}-${pick(4)}-${pick(3)}`;
}

function selectedMode() {
  return document.querySelector('input[name="mode"]:checked').value;
}

function modeLabel(mode) {
  return t(mode === 'audio' ? 'lobby.audio' : 'lobby.video');
}

/** लबीको त्रुटि: भाषा बदलिँदा पनि पाठ मिलोस् भनी फङ्सनका रूपमा राखिन्छ */
function setLobbyError(fn) {
  state.lobbyErr = fn || null;
  renderLobbyError();
}

function renderLobbyError() {
  const text = state.lobbyErr ? state.lobbyErr() : '';
  const box = $('lobbyError');
  box.textContent = text;
  box.classList.toggle('hidden', !text);
}

function outgoingVideo() {
  return state.screenTrack || state.videoTrack || null;
}

/* ═════════════ लबी: पूर्वावलोकन ═════════════ */

function stopPreview() {
  state.previewMeter?.stop();
  state.previewMeter = null;
  $('meterBar').style.width = '0%';
  media.stopStream(state.stream);
  state.stream = null;
  $('previewVideo').srcObject = null;
}

function fillSelect(select, devices, currentId, fallbackLabel) {
  select.replaceChildren();
  devices.forEach((d, i) => {
    const opt = document.createElement('option');
    opt.value = d.deviceId;
    opt.textContent = d.label || `${fallbackLabel} ${i + 1}`;
    select.append(opt);
  });
  if (currentId && devices.some((d) => d.deviceId === currentId)) select.value = currentId;
}

async function refreshDevices() {
  try {
    const { mics, cams } = await media.listDevices();
    const mic = state.stream?.getAudioTracks()[0]?.getSettings().deviceId;
    const cam = state.stream?.getVideoTracks()[0]?.getSettings().deviceId;
    fillSelect($('micSelect'), mics, mic, t('lobby.mic'));
    fillSelect($('camSelect'), cams, cam, t('lobby.cam'));
  } catch {
    /* उपकरण सूची नपाए पनि कल चल्छ */
  }
}

function updatePreviewUi() {
  const hasVideo = Boolean(state.stream?.getVideoTracks().length);
  $('previewOff').classList.toggle('hidden', hasVideo);
  $('previewOffText').textContent = t(selectedMode() === 'audio' ? 'lobby.previewAudio' : 'lobby.previewVideoOff');
  $('previewAvatar').textContent = initialOf($('nameInput').value);
  $('camField').classList.toggle('hidden', selectedMode() === 'audio');
}

async function startPreview() {
  stopPreview();
  setLobbyError(null);
  $('retryMedia').classList.add('hidden');
  $('joinBtn').disabled = true;

  if (!media.mediaSupported()) {
    setLobbyError(() => t('err.secure'));
    updatePreviewUi();
    return;
  }

  const mode = selectedMode();
  const micId = $('micSelect').value || undefined;
  const camId = $('camSelect').value || undefined;

  try {
    state.stream = await media.getStream({ mode, micId, camId });
  } catch (err) {
    // भिडियो असफल भए अडियो मात्र प्रयास गर्ने
    if (mode === 'video') {
      try {
        state.stream = await media.getStream({ mode: 'audio', micId });
        document.querySelector('input[name="mode"][value="audio"]').checked = true;
        setLobbyError(() => `${media.explainMediaError(err)} ${t('err.audioFallback')}`);
      } catch (err2) {
        setLobbyError(() => media.explainMediaError(err2));
      }
    } else {
      setLobbyError(() => media.explainMediaError(err));
    }
  }

  if (!state.stream) {
    $('retryMedia').classList.remove('hidden');
    updatePreviewUi();
    return;
  }

  $('previewVideo').srcObject = state.stream;
  state.previewMeter = media.createLevelMeter(state.stream, (lvl) => {
    $('meterBar').style.width = `${Math.round(lvl * 100)}%`;
  });
  $('joinBtn').disabled = false;
  await refreshDevices();
  updatePreviewUi();
}

/* ═════════════ कलमा जोडिने (रिङ सहित) ═════════════ */

function joinErrorText(code) {
  switch (code) {
    case 'room-full':
      return t('err.roomFull', { n: state.maxPeers });
    case 'invalid-room':
      return t('err.invalidRoom');
    case 'rate-limited':
      return t('err.rateLimited');
    case 'timeout':
      return t('err.timeout');
    case 'declined':
      return t('err.declined');
    case 'no-answer':
      return t('err.noAnswer');
    case 'busy':
      return t('err.busy');
    case 'cancelled':
      return '';
    default:
      return t('err.generic');
  }
}

function showRinging(on) {
  $('ringing').classList.toggle('hidden', !on);
  if (on) {
    $('ringRoom').textContent = $('roomInput').value.trim().toLowerCase();
    $('ringAvatar').textContent = initialOf(state.name);
  }
}

/**
 * सर्भरमा join पठाउँछ। कोठामा कोही भए "ringing" आउँछ र जवाफ (उठाउने/काट्ने/समय सकिने) सम्म पर्खिन्छ।
 * कोठामा कोही नभए तुरुन्तै जवाफ आउँछ। ८ सेकेन्डमा सर्भरबाट केही नआए timeout।
 */
function emitJoin() {
  const payload = {
    room: state.room,
    name: state.name,
    mode: state.mode,
    approval: $('ringToggle').checked,
    token: state.token || undefined,
  };
  return new Promise((resolve) => {
    let done = false;
    const socket = state.socket;
    const finish = (result) => {
      if (done) return;
      done = true;
      clearTimeout(guard);
      socket.off('ringing', onRing);
      resolve(result);
    };
    const onRing = () => {
      clearTimeout(guard);
      showRinging(true);
    };
    const guard = setTimeout(() => {
      socket.emit('join-cancel');
      finish({ ok: false, error: 'timeout' });
    }, 8000);
    socket.on('ringing', onRing);
    socket.emit('join', payload, (res) => {
      showRinging(false);
      finish(res || { ok: false, error: 'timeout' });
    });
  });
}

function ensureSocket() {
  if (state.socket) return;
  const socket = io();
  state.socket = socket;

  socket.on('peer-joined', (info) => {
    addRemote(info, false);
    toast(t('toast.joined', { name: info.name }));
    chatSystem(t('toast.joined', { name: info.name }));
  });

  socket.on('peer-left', ({ id }) => {
    const info = state.peers.get(id);
    removeRemote(id);
    if (info) {
      toast(t('toast.left', { name: info.name }));
      chatSystem(t('toast.left', { name: info.name }));
    }
  });

  socket.on('signal', ({ from, data }) => {
    if (!state.joined) return;
    const link =
      state.links.get(from) ||
      addRemote({ id: from, name: '…', mode: 'video', state: { audio: true, video: true, screen: false, recording: false } }, false);
    link.handleSignal(data);
  });

  socket.on('peer-state', ({ id, state: s }) => {
    const info = state.peers.get(id);
    const tile = state.tiles.get(id);
    if (!info || !tile) return;
    const before = info.state || {};
    info.state = s;
    tile.setMuted(!s.audio);
    tile.setVideoOn(s.video);
    tile.setContain(s.screen);
    tile.setRecording(s.recording);

    if (s.recording !== before.recording) {
      toast(t(s.recording ? 'toast.recOther' : 'toast.recOtherStop', { name: info.name }), { error: s.recording });
    }
    if (s.screen && !before.screen) {
      state.pinned = id; // कसैले स्क्रिन साझा गर्दा आफैँ ठूलो देखाउने
      toast(t('toast.screenSharing', { name: info.name }));
    } else if (!s.screen && before.screen && state.pinned === id) {
      state.pinned = null;
    }
    applyLayout();
  });

  socket.on('chat', (msg) => addChatMessage(msg));

  // कोठामा भएकालाई: कसैले जोडिन खोज्दैछ → फोन बज्छ
  socket.on('join-request', (req) => {
    if (!state.joined || state.incoming.some((r) => r.id === req.id)) return;
    state.incoming.push(req);
    renderIncoming();
  });
  // अर्कोले उठाइसक्यो / रद्द भयो
  socket.on('join-resolved', ({ id }) => {
    const before = state.incoming.length;
    state.incoming = state.incoming.filter((r) => r.id !== id);
    if (state.incoming.length !== before) renderIncoming();
  });

  socket.on('disconnect', () => {
    if (!state.joined) return;
    state.reconnecting = true;
    toast(t('toast.serverLost'), { error: true });
    clearRemotes();
    state.incoming = [];
    renderIncoming();
  });

  socket.on('connect', async () => {
    if (!state.joined || !state.reconnecting) return;
    const res = await emitJoin();
    if (!res || !res.ok) {
      leaveCall();
      setLobbyError(() => joinErrorText(res && res.error));
      return;
    }
    state.reconnecting = false;
    state.myId = res.id;
    state.token = res.token || state.token;
    res.peers.forEach((p) => addRemote(p, true));
    broadcastState();
    toast(t('toast.reconnected'));
  });
}

async function onJoin(event) {
  event.preventDefault();
  setLobbyError(null);

  const name = $('nameInput').value.trim();
  const room = $('roomInput').value.trim().toLowerCase();
  if (!name) {
    setLobbyError(() => t('err.name'));
    return $('nameInput').focus();
  }
  if (!ROOM_RE.test(room)) return setLobbyError(() => joinErrorText('invalid-room'));
  if (!state.stream) return setLobbyError(() => t('err.noMedia'));

  state.name = name;
  state.room = room;
  state.mode = selectedMode();
  store('meethub.name', name);

  $('joinBtn').disabled = true;
  ensureSocket();
  const res = await emitJoin();
  $('joinBtn').disabled = false;

  if (!res || !res.ok) {
    const code = res && res.error;
    return setLobbyError(code === 'cancelled' ? null : () => joinErrorText(code));
  }

  state.myId = res.id;
  state.room = res.room;
  state.maxPeers = res.maxPeers;
  state.token = res.token || null;
  state.joined = true;
  enterCall();
  res.peers.forEach((p) => addRemote(p, true));
  broadcastState();
  renderDynamic();

  const url = new URL(location.href);
  url.searchParams.set('room', state.room);
  history.replaceState(null, '', url);
}

/* ═════════════ आउँदै गरेको कल (उठाउने / काट्ने) ═════════════ */

let ringingNow = false;

function renderIncoming() {
  const overlay = $('incoming');
  const req = state.incoming[0];
  if (!req) {
    overlay.classList.add('hidden');
    if (ringingNow) stopRing();
    ringingNow = false;
    return;
  }
  $('incAvatar').textContent = initialOf(req.name);
  $('incName').textContent = req.name;
  $('incSub').textContent = t('incoming.sub', { name: req.name, mode: modeLabel(req.mode) });
  const more = state.incoming.length - 1;
  $('incMore').textContent = more > 0 ? t('incoming.more', { n: more }) : '';
  overlay.classList.remove('hidden');
  if (!ringingNow) {
    ringingNow = true;
    startRing();
  }
}

function answerIncoming(accept) {
  const req = state.incoming.shift();
  if (req) state.socket.emit('join-response', { id: req.id, accept });
  renderIncoming();
}

/* ═════════════ कल स्क्रिन ═════════════ */

function enterCall() {
  state.previewMeter?.stop();
  state.previewMeter = null;
  $('previewVideo').srcObject = null;

  state.audioTrack = state.stream.getAudioTracks()[0] || null;
  state.videoTrack = state.stream.getVideoTracks()[0] || null;
  state.micOn = true;
  state.pinned = null;
  if (state.videoTrack) {
    state.videoTrack.onended = () => cameraEnded();
    const s = state.videoTrack.getSettings();
    state.facing = s.facingMode === 'environment' ? 'environment' : 'user';
    state.camChoice = { camId: s.deviceId || undefined };
  } else {
    state.facing = 'user';
    state.camChoice = { camId: $('camSelect').value || undefined };
  }
  media
    .listDevices()
    .then(({ cams }) => {
      state.multiCam = cams.length > 1;
      renderControls();
    })
    .catch(() => {});

  $('lobby').classList.add('hidden');
  $('call').classList.remove('hidden');
  $('roomLabel').textContent = state.room;
  $('chatLog').replaceChildren();
  state.unread = 0;
  updateChatBadge();

  state.localTile = createTile({ name: state.name, local: true, onPin: () => togglePin('local') });
  $('grid').append(state.localTile.el);
  applyLayout();
  renderLocal();

  if (state.audioTrack) {
    state.localMeter = media.createLevelMeter(new MediaStream([state.audioTrack]), (lvl) => {
      state.localTile?.setSpeaking(state.micOn && lvl > 0.12);
    });
  }

  state.startedAt = Date.now();
  $('timer').textContent = '00:00';
  state.timerId = setInterval(() => {
    $('timer').textContent = formatDuration((Date.now() - state.startedAt) / 1000);
  }, 1000);
  state.qualityId = setInterval(updateQuality, 5000);

  renderControls();
  requestWakeLock();
}

/** ग्रिड / स्पटलाइट मिलाउने */
function applyLayout() {
  const grid = $('grid');
  const count = Math.max(1, grid.children.length);
  grid.dataset.count = String(count);
  $('countText').textContent = String(count);

  const pinnedTile = state.pinned === 'local' ? state.localTile : state.tiles.get(state.pinned);
  if (state.pinned && !pinnedTile) state.pinned = null;
  const spotlight = Boolean(pinnedTile) && count >= 3;

  grid.classList.toggle('spotlight', spotlight);
  grid.style.setProperty('--others', String(Math.max(1, count - 1)));
  if (state.localTile) state.localTile.setPinned(spotlight && pinnedTile === state.localTile);
  state.tiles.forEach((tile) => tile.setPinned(spotlight && tile === pinnedTile));
}

function togglePin(key) {
  if ($('grid').children.length < 3) return; // दुई जनामा ठूलो/सानो बदल्न नपर्ने
  state.pinned = state.pinned === key ? null : key;
  applyLayout();
}

function renderLocal() {
  const tile = state.localTile;
  if (!tile) return;
  const track = outgoingVideo();
  tile.setStream(new MediaStream(track ? [track] : []));
  tile.setVideoOn(Boolean(track));
  tile.setMirror(!state.screenTrack && state.facing === 'user');
  tile.setContain(Boolean(state.screenTrack));
  tile.setMuted(!state.micOn);
}

function renderControls() {
  const mic = $('micBtn');
  setIcon(mic, state.micOn ? 'mic' : 'mic-off');
  mic.classList.toggle('off', !state.micOn);
  mic.title = t(state.micOn ? 'ctl.micOff' : 'ctl.micOn');
  mic.setAttribute('aria-label', mic.title);

  const cam = $('camBtn');
  const camOn = Boolean(state.videoTrack);
  setIcon(cam, camOn ? 'video' : 'video-off');
  cam.classList.toggle('off', !camOn);
  cam.title = t(camOn ? 'ctl.camOff' : 'ctl.camOn');
  cam.setAttribute('aria-label', cam.title);

  const flip = $('flipBtn');
  setIcon(flip, 'refresh');
  flip.title = t('ctl.flip');
  flip.setAttribute('aria-label', flip.title);
  flip.classList.toggle('hidden', !state.multiCam);

  const screen = $('screenBtn');
  setIcon(screen, 'monitor');
  screen.classList.toggle('on', Boolean(state.screenTrack));
  screen.title = t(state.screenTrack ? 'ctl.screenStop' : 'ctl.screenStart');
  screen.setAttribute('aria-label', screen.title);

  const rec = $('recBtn');
  const recording = Boolean(state.recorder && state.recorder.active);
  setIcon(rec, 'record');
  rec.classList.toggle('recording', recording);
  rec.title = t(recording ? 'ctl.recStop' : 'ctl.recStart');
  rec.setAttribute('aria-label', rec.title);

  setIcon($('chatBtn'), 'message');
  $('chatBtn').title = t('ctl.chat');
  $('chatBtn').setAttribute('aria-label', t('ctl.chat'));
  setIcon($('leaveBtn'), 'phone');
  $('leaveBtn').title = t('ctl.leave');
  $('leaveBtn').setAttribute('aria-label', t('ctl.leave'));
}

function broadcastState() {
  state.socket?.emit('media-state', {
    audio: state.micOn,
    video: Boolean(outgoingVideo()),
    screen: Boolean(state.screenTrack),
    recording: Boolean(state.recorder && state.recorder.active),
  });
}

/** सहभागी संख्या अनुसार भिडियो bitrate घटाउने (५–७ जनामा सबैको जडान टिकाउन) */
function tuneBitrate() {
  const others = state.links.size;
  const bps = others <= 1 ? 1_200_000 : others <= 3 ? 600_000 : 300_000;
  state.links.forEach((link) => link.setBitrate(bps));
}

function applyOutgoingVideo() {
  const track = outgoingVideo();
  state.links.forEach((link) => link.setOutgoing({ video: track }));
  renderLocal();
  renderControls();
  broadcastState();
}

function toggleMic() {
  if (!state.audioTrack) return toast(t('toast.noMic'), { error: true });
  state.micOn = !state.micOn;
  state.audioTrack.enabled = state.micOn;
  state.localTile?.setMuted(!state.micOn);
  renderControls();
  broadcastState();
}

function cameraEnded() {
  state.videoTrack = null;
  applyOutgoingVideo();
  toast(t('toast.camEnded'), { error: true });
}

async function toggleCamera() {
  const btn = $('camBtn');
  btn.disabled = true;
  try {
    if (state.videoTrack) {
      state.videoTrack.onended = null;
      state.videoTrack.stop();
      state.videoTrack = null;
    } else {
      state.videoTrack = await media.getCameraTrack(state.camChoice);
      state.videoTrack.onended = () => cameraEnded();
    }
    applyOutgoingVideo();
  } catch (err) {
    toast(media.explainMediaError(err), { error: true, ms: 6000 });
  } finally {
    btn.disabled = false;
  }
}

async function flipCamera() {
  const btn = $('flipBtn');
  const previous = { facing: state.facing, choice: state.camChoice };
  const next = state.facing === 'user' ? 'environment' : 'user';
  btn.disabled = true;
  try {
    state.facing = next;
    state.camChoice = { facing: next };
    if (state.videoTrack) {
      // धेरै फोनमा दुई क्यामेरा एकैपटक खुल्दैनन्, त्यसैले पहिले पुरानो बन्द गर्ने
      state.videoTrack.onended = null;
      state.videoTrack.stop();
      state.videoTrack = null;
      try {
        state.videoTrack = await media.getCameraTrack(state.camChoice);
      } catch (err) {
        state.facing = previous.facing;
        state.camChoice = previous.choice;
        state.videoTrack = await media.getCameraTrack(state.camChoice);
        toast(t('toast.otherCam'), { error: true });
      }
      state.videoTrack.onended = () => cameraEnded();
      applyOutgoingVideo();
    }
  } catch (err) {
    cameraEnded();
    toast(media.explainMediaError(err), { error: true, ms: 6000 });
  } finally {
    btn.disabled = false;
  }
}

async function toggleScreen() {
  if (state.screenTrack) return stopScreen();
  if (!navigator.mediaDevices || !navigator.mediaDevices.getDisplayMedia) {
    return toast(t('toast.screenUnsupported'), { error: true, ms: 6000 });
  }
  try {
    const track = await media.getScreenTrack();
    track.onended = () => stopScreen();
    state.screenTrack = track;
    applyOutgoingVideo();
  } catch (err) {
    if (err && err.name !== 'NotAllowedError') toast(t('toast.screenFail'), { error: true });
  }
}

function stopScreen() {
  if (!state.screenTrack) return;
  state.screenTrack.onended = null;
  state.screenTrack.stop();
  state.screenTrack = null;
  applyOutgoingVideo();
}

/* ═════════════ रेकर्डिङ ═════════════ */

function recorderAudioStreams() {
  const streams = [];
  if (state.audioTrack) streams.push(new MediaStream([state.audioTrack]));
  state.links.forEach((link) => streams.push(link.remoteStream));
  return streams;
}

function recorderTiles() {
  const list = [];
  if (state.localTile) {
    list.push({ video: state.localTile.video, name: state.localTile.name, hasVideo: state.localTile.hasVideo() });
  }
  state.tiles.forEach((tile) => list.push({ video: tile.video, name: tile.name, hasVideo: tile.hasVideo() }));
  return list;
}

function saveBlob(blob, mime) {
  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace('T', '-').slice(0, 15);
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `MeetHub-${state.room || 'call'}-${stamp}.${extensionFor(mime)}`;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 60_000);
}

function onRecorded({ blob, mime }) {
  clearInterval(state.recTimerId);
  state.recorder = null;
  $('recChip').classList.add('hidden');
  state.localTile?.setRecording(false);
  renderControls();
  broadcastState();
  if (!blob.size) return toast(t('toast.recEmpty'), { error: true });
  saveBlob(blob, mime);
  toast(t('toast.recSaved', { size: formatSize(blob.size) }), { ms: 5000 });
}

async function toggleRecord() {
  if (state.recorder && state.recorder.active) return state.recorder.stop();
  if (!recordingSupported) return toast(t('toast.recUnsupported'), { error: true });

  const rec = new CallRecorder({
    getAudioStreams: recorderAudioStreams,
    getTiles: recorderTiles,
    onStop: onRecorded,
  });
  try {
    const mode = await rec.start();
    state.recorder = rec;
    state.recStartedAt = Date.now();
    $('recChip').classList.remove('hidden');
    $('recTime').textContent = '00:00';
    state.recTimerId = setInterval(() => {
      $('recTime').textContent = formatDuration((Date.now() - state.recStartedAt) / 1000);
    }, 1000);
    state.localTile?.setRecording(true);
    renderControls();
    broadcastState(); // अरूलाई पनि "रेकर्ड भइरहेको छ" देखिन्छ
    toast(t('toast.recStarted'), { ms: 4000 });
    if (mode === 'canvas') toast(t('toast.recFallback'), { ms: 10_000 });
  } catch (err) {
    rec.cleanup();
    if (!err || err.name !== 'NotAllowedError') toast(t('toast.recError'), { error: true });
  }
}

/* ═════════════ टाढाका सहभागी ═════════════ */

function connectionLabel(s) {
  switch (s) {
    case 'connected':
    case 'closed':
      return '';
    case 'disconnected':
      return t('conn.disconnected');
    case 'failed':
      return t('conn.failed');
    default:
      return t('conn.new');
  }
}

function applyStatus(id) {
  state.tiles.get(id)?.setStatus(connectionLabel(state.connState.get(id) || 'new'));
}

function addRemote(info, initiator) {
  if (state.links.has(info.id)) return state.links.get(info.id);

  state.peers.set(info.id, info);
  const tile = createTile({ name: info.name, onPin: () => togglePin(info.id) });
  state.tiles.set(info.id, tile);
  $('grid').append(tile.el);
  const s = info.state || {};
  tile.setMuted(!s.audio);
  tile.setVideoOn(s.video);
  tile.setContain(s.screen);
  tile.setRecording(s.recording);
  state.connState.set(info.id, 'new');
  applyStatus(info.id);

  if (s.screen) state.pinned = info.id;
  applyLayout();

  const link = new PeerLink({
    id: info.id,
    initiator,
    polite: state.myId < info.id,
    iceServers: state.iceServers,
    sendSignal: (data) => state.socket.emit('signal', { to: info.id, data }),
    onTrack: (stream, track) => {
      tile.setStream(stream);
      if (track.kind === 'audio') state.recorder?.refreshAudio();
      if (track.kind === 'audio' && !state.meters.has(info.id)) {
        state.meters.set(
          info.id,
          media.createLevelMeter(stream, (lvl) => {
            tile.setSpeaking(state.peers.get(info.id)?.state.audio && lvl > 0.12);
          })
        );
      }
    },
    onState: (cs) => {
      state.connState.set(info.id, cs);
      applyStatus(info.id);
      if (cs === 'connected') tuneBitrate();
      if (cs === 'failed') toast(t('toast.peerFailed', { name: info.name }), { error: true });
    },
  });
  state.links.set(info.id, link);
  link.setOutgoing({ audio: state.audioTrack, video: outgoingVideo() });
  tuneBitrate();
  state.recorder?.refreshAudio();
  return link;
}

function removeRemote(id) {
  state.links.get(id)?.close();
  state.links.delete(id);
  state.meters.get(id)?.stop();
  state.meters.delete(id);
  state.tiles.get(id)?.remove();
  state.tiles.delete(id);
  state.peers.delete(id);
  state.connState.delete(id);
  if (state.pinned === id) state.pinned = null;
  applyLayout();
  tuneBitrate();
  state.recorder?.refreshAudio();
}

function clearRemotes() {
  [...state.links.keys()].forEach(removeRemote);
}

async function updateQuality() {
  const badge = $('netBadge');
  const results = await Promise.all([...state.links.values()].map((l) => l.quality()));
  const known = results.filter(Boolean);
  if (!known.length) {
    state.quality = null;
    return badge.classList.add('hidden');
  }
  state.quality = known.includes('poor') ? 'poor' : known.includes('fair') ? 'fair' : 'good';
  renderQuality();
}

function renderQuality() {
  const badge = $('netBadge');
  if (!state.quality) return;
  badge.textContent = t(`net.${state.quality}`);
  badge.className = `chip net ${state.quality}`;
}

/* ═════════════ च्याट ═════════════ */

function appendChat(el) {
  const log = $('chatLog');
  const atBottom = log.scrollHeight - log.scrollTop - log.clientHeight < 60;
  log.append(el);
  if (atBottom) log.scrollTop = log.scrollHeight;
}

function chatSystem(text) {
  const el = document.createElement('div');
  el.className = 'msg sys';
  el.textContent = text;
  appendChat(el);
}

function addChatMessage({ from, name, text, ts }) {
  const mine = from === state.myId;
  const el = document.createElement('div');
  el.className = 'msg' + (mine ? ' me' : '');
  const meta = document.createElement('div');
  meta.className = 'meta';
  const time = new Date(ts).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
  meta.textContent = `${mine ? t('call.you') : name} · ${time}`;
  const body = document.createElement('div');
  body.textContent = text;
  el.append(meta, body);
  appendChat(el);

  if (!mine && $('chatPanel').classList.contains('hidden')) {
    state.unread += 1;
    updateChatBadge();
  }
}

function updateChatBadge() {
  const badge = $('chatBadge');
  badge.textContent = String(state.unread);
  badge.classList.toggle('hidden', state.unread === 0);
}

function toggleChat(force) {
  const panel = $('chatPanel');
  const open = typeof force === 'boolean' ? force : panel.classList.contains('hidden');
  panel.classList.toggle('hidden', !open);
  if (open) {
    state.unread = 0;
    updateChatBadge();
    $('chatLog').scrollTop = $('chatLog').scrollHeight;
    $('chatInput').focus();
  }
}

function onChatSubmit(event) {
  event.preventDefault();
  const input = $('chatInput');
  const text = input.value.trim();
  if (!text) return;
  state.socket.emit('chat', { text });
  input.value = '';
}

/* ═════════════ बाहिरिने ═════════════ */

async function requestWakeLock() {
  try {
    state.wakeLock = await navigator.wakeLock?.request('screen');
  } catch {
    /* समर्थन छैन वा अस्वीकार — बेवास्ता */
  }
}

function leaveCall() {
  if (state.recorder && state.recorder.active) state.recorder.stop(); // रेकर्डिङ सेभ गरेर मात्र बन्द
  if (state.joined) state.socket?.emit('leave');
  state.joined = false;
  state.reconnecting = false;
  state.token = null;
  state.pinned = null;
  state.incoming = [];
  renderIncoming();
  showRinging(false);

  clearInterval(state.timerId);
  clearInterval(state.qualityId);
  clearRemotes();
  state.localMeter?.stop();
  state.localMeter = null;
  state.localTile?.remove();
  state.localTile = null;
  $('grid').replaceChildren();
  $('grid').classList.remove('spotlight');

  state.screenTrack?.stop();
  state.videoTrack?.stop();
  media.stopStream(state.stream);
  state.stream = state.audioTrack = state.videoTrack = state.screenTrack = null;

  state.wakeLock?.release().catch(() => {});
  state.wakeLock = null;

  toggleChat(false);
  state.quality = null;
  $('netBadge').classList.add('hidden');
  $('call').classList.add('hidden');
  $('lobby').classList.remove('hidden');
  startPreview();
}

async function copyInvite() {
  const url = `${location.origin}/?room=${encodeURIComponent(state.room)}`;
  try {
    await navigator.clipboard.writeText(url);
    toast(t('toast.copied'));
  } catch {
    window.prompt(t('toast.copyPrompt'), url);
  }
}

/* ═════════════ भाषा बदल्दा बाँकी पाठ मिलाउने ═════════════ */

function renderDynamic() {
  $('tipMax').textContent = t('lobby.tip2', { n: state.maxPeers });
  updatePreviewUi();
  renderLobbyError();
  renderControls();
  renderQuality();
  state.localTile?.relabel();
  state.tiles.forEach((tile, id) => {
    tile.relabel();
    applyStatus(id);
  });
  if (state.incoming.length) renderIncoming();
}

/* ═════════════ सुरुआत ═════════════ */

async function loadConfig() {
  try {
    const res = await fetch('/api/config', { cache: 'no-store' });
    const cfg = await res.json();
    if (Array.isArray(cfg.iceServers) && cfg.iceServers.length) state.iceServers = cfg.iceServers;
    if (cfg.maxPeers) state.maxPeers = cfg.maxPeers;
  } catch {
    /* पूर्वनिर्धारित STUN प्रयोग हुन्छ */
  }
  renderDynamic();
}

function init() {
  initLang();
  hydrateIcons();
  onLangChange(renderDynamic);

  const params = new URLSearchParams(location.search);
  const urlRoom = (params.get('room') || '').toLowerCase();
  $('roomInput').value = ROOM_RE.test(urlRoom) ? urlRoom : randomRoomCode();
  $('nameInput').value = store('meethub.name') || '';

  document.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-lang]');
    if (btn) setLang(btn.dataset.lang);
  });

  $('genRoom').addEventListener('click', () => ($('roomInput').value = randomRoomCode()));
  $('joinForm').addEventListener('submit', onJoin);
  $('retryMedia').addEventListener('click', startPreview);
  $('nameInput').addEventListener('input', updatePreviewUi);
  document.querySelectorAll('input[name="mode"]').forEach((r) => r.addEventListener('change', startPreview));
  $('micSelect').addEventListener('change', startPreview);
  $('camSelect').addEventListener('change', startPreview);
  navigator.mediaDevices?.addEventListener?.('devicechange', () => {
    if (!state.joined) refreshDevices();
  });

  $('micBtn').addEventListener('click', toggleMic);
  $('camBtn').addEventListener('click', toggleCamera);
  $('screenBtn').addEventListener('click', toggleScreen);
  $('flipBtn').addEventListener('click', flipCamera);
  $('recBtn').addEventListener('click', toggleRecord);
  $('chatBtn').addEventListener('click', () => toggleChat());
  $('closeChat').addEventListener('click', () => toggleChat(false));
  $('leaveBtn').addEventListener('click', leaveCall);
  $('copyLink').addEventListener('click', copyInvite);
  $('chatForm').addEventListener('submit', onChatSubmit);

  $('acceptBtn').addEventListener('click', () => answerIncoming(true));
  $('declineBtn').addEventListener('click', () => answerIncoming(false));
  $('ringCancel').addEventListener('click', () => state.socket?.emit('join-cancel'));

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible' && state.joined) requestWakeLock();
  });
  window.addEventListener('beforeunload', (e) => {
    if (state.recorder && state.recorder.active) {
      e.preventDefault(); // रेकर्डिङ हराउन सक्छ भनी चेतावनी
      e.returnValue = '';
    }
  });

  renderDynamic();
  loadConfig();
  startPreview();
  if (urlRoom) $('nameInput').focus();
}

init();
