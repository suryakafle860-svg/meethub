'use strict';

/**
 * कोठा (room) व्यवस्थापन — सकेट वा नेटवर्कबाट स्वतन्त्र शुद्ध लजिक।
 * त्यसैले यसलाई `npm test` ले सिधै परीक्षण गर्न सक्छ।
 *
 * रिङ गरेर जोड्ने प्रक्रिया (फोन उठाउने/काट्ने जस्तै):
 *   - कोठामा पहिलो व्यक्ति सिधै छिर्छ (उही होस्ट हो)।
 *   - कोठामा कोही भएको बेला नयाँ व्यक्ति आए "pending" बनेर कोठामा भएका सबैलाई रिङ हुन्छ।
 *   - कसैले उठाए (accept) भित्र छिर्छ; सबैले काटे (decline) भने अस्वीकृत हुन्छ।
 */

const crypto = require('crypto');

const ROOM_RE = /^[a-z0-9][a-z0-9-]{2,31}$/;
const MODES = new Set(['audio', 'video']);
const MAX_PENDING_PER_ROOM = 5;
const TOKEN_TTL_MS = 10 * 60 * 1000;

function normalizeRoom(value) {
  if (typeof value !== 'string') return null;
  const room = value.trim().toLowerCase();
  return ROOM_RE.test(room) ? room : null;
}

function cleanName(value) {
  const text =
    typeof value === 'string'
      ? value.replace(/[\u0000-\u001f\u007f<>]/g, '').trim().slice(0, 30)
      : '';
  return text || 'पाहुना';
}

function toBool(value, fallback) {
  return typeof value === 'boolean' ? value : fallback;
}

class RoomManager {
  constructor({ maxPeers = 6 } = {}) {
    this.maxPeers = maxPeers;
    this.rooms = new Map(); // room -> Set<peerId>
    this.peers = new Map(); // peerId -> peer
    this.settings = new Map(); // room -> { approval }
    this.pending = new Map(); // requesterId -> { room, name, mode, declines:Set }
    this.tokens = new Map(); // token -> { room, expires }
  }

  /** सार्वजनिक रूपमा अरूलाई देखाउन मिल्ने जानकारी */
  static publicView(peer) {
    return { id: peer.id, name: peer.name, mode: peer.mode, state: { ...peer.state } };
  }

  /** कोठा/नाम/मोड मान्य छ कि र ठाउँ छ कि जाँच्छ */
  check(payload = {}) {
    const room = normalizeRoom(payload.room);
    if (!room) return { ok: false, error: 'invalid-room' };
    const members = this.rooms.get(room);
    if (members && members.size >= this.maxPeers) return { ok: false, error: 'room-full' };
    return {
      ok: true,
      room,
      name: cleanName(payload.name),
      mode: MODES.has(payload.mode) ? payload.mode : 'video',
    };
  }

  join(id, payload = {}) {
    if (this.peers.has(id)) return { ok: false, error: 'already-joined' };
    const checked = this.check(payload);
    if (!checked.ok) return checked;

    const { room, name, mode } = checked;
    const members = this.rooms.get(room) || new Set();
    if (members.size === 0) {
      // कोठा बनाउने (पहिलो) व्यक्तिले रिङ चाहिने/नचाहिने तय गर्छ
      this.settings.set(room, { approval: payload.approval !== false });
    }

    const peer = {
      id,
      room,
      name,
      mode,
      state: { audio: true, video: mode === 'video', screen: false, recording: false },
    };

    const existing = [...members].map((pid) => RoomManager.publicView(this.peers.get(pid)));
    members.add(id);
    this.rooms.set(room, members);
    this.peers.set(id, peer);

    return { ok: true, room, peer, peers: existing };
  }

  leave(id) {
    const peer = this.peers.get(id);
    if (!peer) return null;
    this.peers.delete(id);
    const members = this.rooms.get(peer.room);
    if (members) {
      members.delete(id);
      if (members.size === 0) {
        this.rooms.delete(peer.room);
        this.settings.delete(peer.room);
      }
    }
    return peer;
  }

  get(id) {
    return this.peers.get(id) || null;
  }

  sameRoom(a, b) {
    const pa = this.peers.get(a);
    const pb = this.peers.get(b);
    return Boolean(pa && pb && pa.room === pb.room);
  }

  updateState(id, next = {}) {
    const peer = this.peers.get(id);
    if (!peer) return null;
    peer.state = {
      audio: toBool(next.audio, peer.state.audio),
      video: toBool(next.video, peer.state.video),
      screen: toBool(next.screen, peer.state.screen),
      recording: toBool(next.recording, peer.state.recording),
    };
    return { ...peer.state };
  }

  /* ───────── रिङ गरेर जोड्ने ───────── */

  /** छोटो समयका लागि "फेरि जोडिन" टोकन (जडान टुटेर पुनः जोड्दा फेरि रिङ नहोस् भनेर) */
  issueToken(room) {
    const now = Date.now();
    for (const [token, info] of this.tokens) if (info.expires < now) this.tokens.delete(token);
    const token = crypto.randomBytes(16).toString('hex');
    this.tokens.set(token, { room, expires: now + TOKEN_TTL_MS });
    return token;
  }

  validToken(room, token) {
    const info = typeof token === 'string' ? this.tokens.get(token) : null;
    return Boolean(info && info.room === room && info.expires > Date.now());
  }

  /**
   * जोड्ने अनुरोध। नतिजा:
   *   {ok:false,error}                      — अमान्य/भरिएको
   *   {ok:true, direct:true}                — सिधै छिर्न मिल्छ (join() बोलाउनुहोस्)
   *   {ok:true, direct:false, requester, ringing:[ids]} — कोठामा भएकालाई रिङ गर्नुपर्छ
   */
  requestJoin(id, payload = {}) {
    if (this.peers.has(id) || this.pending.has(id)) return { ok: false, error: 'already-joined' };
    const checked = this.check(payload);
    if (!checked.ok) return checked;

    const members = this.rooms.get(checked.room);
    const approval = this.settings.get(checked.room)?.approval;
    if (!members || members.size === 0 || !approval || this.validToken(checked.room, payload.token)) {
      return { ok: true, direct: true };
    }

    let waiting = 0;
    for (const req of this.pending.values()) if (req.room === checked.room) waiting += 1;
    if (waiting >= MAX_PENDING_PER_ROOM) return { ok: false, error: 'busy' };

    this.pending.set(id, { room: checked.room, name: checked.name, mode: checked.mode, declines: new Set() });
    return {
      ok: true,
      direct: false,
      room: checked.room,
      requester: { id, name: checked.name, mode: checked.mode },
      ringing: [...members],
    };
  }

  /** कोठामा भएको कसैले उठायो/काट्यो। action: 'admit' | 'deny' | 'waiting' */
  respond(responderId, requesterId, accept) {
    const req = this.pending.get(requesterId);
    const responder = this.peers.get(responderId);
    if (!req || !responder || responder.room !== req.room) return { ok: false };

    if (accept) {
      this.pending.delete(requesterId);
      return { ok: true, action: 'admit', request: req };
    }
    req.declines.add(responderId);
    const members = this.rooms.get(req.room) || new Set();
    if ([...members].every((m) => req.declines.has(m))) {
      this.pending.delete(requesterId);
      return { ok: true, action: 'deny', request: req };
    }
    return { ok: true, action: 'waiting' };
  }

  cancel(id) {
    const req = this.pending.get(id) || null;
    this.pending.delete(id);
    return req;
  }

  /**
   * कोही कोठाबाट निस्किएपछि बाँकी अनुरोध फेरि जाँच्छ:
   * कोठा खाली भए पहिलो व्यक्तिका रूपमा छिर्न दिने, बाँकी सबैले पहिल्यै काटेका भए अस्वीकार।
   */
  settle(room) {
    const out = [];
    const members = this.rooms.get(room) || new Set();
    for (const [id, req] of [...this.pending]) {
      if (req.room !== room) continue;
      if (members.size === 0) {
        this.pending.delete(id);
        out.push({ id, action: 'admit' });
      } else if ([...members].every((m) => req.declines.has(m))) {
        this.pending.delete(id);
        out.push({ id, action: 'deny' });
      }
    }
    return out;
  }

  stats() {
    return { rooms: this.rooms.size, peers: this.peers.size, ringing: this.pending.size };
  }
}

module.exports = { RoomManager, normalizeRoom, cleanName };
