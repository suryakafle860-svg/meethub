'use strict';

/**
 * Socket.IO घटनाहरू (join / रिङ / signal / chat / media-state)।
 * `io` को सानो भागमात्र चाहिन्छ (on, to, sockets.sockets.get), त्यसैले परीक्षणमा नक्कली io दिन सकिन्छ।
 */

const { RoomManager } = require('./rooms');

/** सरल token-bucket दर सीमा (प्रति सकेट) */
function createLimiter(burst, perSecond) {
  let tokens = burst;
  let last = Date.now();
  return () => {
    const now = Date.now();
    tokens = Math.min(burst, tokens + ((now - last) / 1000) * perSecond);
    last = now;
    if (tokens < 1) return false;
    tokens -= 1;
    return true;
  };
}

function attach(io, rooms, { maxPeers, ringTimeoutMs = 45000 } = {}) {
  const calls = new Map(); // requesterId -> { sock, payload, reply, timer, room }

  function finishJoin(sock, payload, reply) {
    const result = rooms.join(sock.id, payload);
    if (!result.ok) return reply(result);

    sock.join(result.room);
    sock.to(result.room).emit('peer-joined', RoomManager.publicView(result.peer));
    reply({
      ok: true,
      id: sock.id,
      room: result.room,
      peers: result.peers,
      maxPeers,
      token: rooms.issueToken(result.room),
    });
  }

  /** रिङ हुँदै गरेको अनुरोधको नतिजा तय गर्ने */
  function resolveCall(id, action, error) {
    const call = calls.get(id);
    if (!call) return;
    clearTimeout(call.timer);
    calls.delete(id);
    rooms.cancel(id);
    io.to(call.room).emit('join-resolved', { id });

    if (action === 'admit') finishJoin(call.sock, call.payload, call.reply);
    else call.reply({ ok: false, error });
  }

  function settleRoom(room) {
    for (const { id, action } of rooms.settle(room)) {
      resolveCall(id, action, 'declined');
    }
  }

  io.on('connection', (socket) => {
    const allowSignal = createLimiter(400, 200);
    const allowChat = createLimiter(5, 1);
    const allowMisc = createLimiter(30, 6);

    const roomOf = () => rooms.get(socket.id)?.room;

    function leaveRoom() {
      const peer = rooms.leave(socket.id);
      if (!peer) return;
      socket.leave(peer.room);
      socket.to(peer.room).emit('peer-left', { id: peer.id });
      settleRoom(peer.room);
    }

    socket.on('join', (payload, ack) => {
      const reply = typeof ack === 'function' ? ack : () => {};
      if (!allowMisc()) return reply({ ok: false, error: 'rate-limited' });
      const data = payload && typeof payload === 'object' ? payload : {};

      const request = rooms.requestJoin(socket.id, data);
      if (!request.ok) return reply(request);
      if (request.direct) return finishJoin(socket, data, reply);

      // कोठामा कोही छन् → उनीहरूलाई रिङ गर्ने; जवाफ (उठाउने/काट्ने/समय सकिने) सम्म ack रोकिन्छ
      const timer = setTimeout(() => resolveCall(socket.id, 'deny', 'no-answer'), ringTimeoutMs);
      calls.set(socket.id, { sock: socket, payload: data, reply, timer, room: request.room });
      for (const pid of request.ringing) io.to(pid).emit('join-request', request.requester);
      socket.emit('ringing', { room: request.room });
    });

    // कोठामा भएकाले उठाउने (accept: true) वा काट्ने (accept: false)
    socket.on('join-response', (msg) => {
      if (!msg || typeof msg.id !== 'string' || !allowMisc()) return;
      const res = rooms.respond(socket.id, msg.id, msg.accept === true);
      if (!res.ok) return;
      if (res.action === 'admit') resolveCall(msg.id, 'admit');
      else if (res.action === 'deny') resolveCall(msg.id, 'deny', 'declined');
    });

    // रिङ गर्नेले आफैँ रद्द गर्ने
    socket.on('join-cancel', () => resolveCall(socket.id, 'deny', 'cancelled'));

    // WebRTC संकेत (offer / answer / ICE) — एउटै कोठाका सदस्य बीच मात्र
    socket.on('signal', (msg) => {
      if (!allowSignal() || !msg || typeof msg.to !== 'string') return;
      if (typeof msg.data !== 'object' || msg.data === null) return;
      if (!rooms.sameRoom(socket.id, msg.to)) return;
      io.to(msg.to).emit('signal', { from: socket.id, data: msg.data });
    });

    socket.on('chat', (msg) => {
      const room = roomOf();
      if (!room || !allowChat() || !msg || typeof msg.text !== 'string') return;
      const text = msg.text.trim().slice(0, 1000);
      if (!text) return;
      io.to(room).emit('chat', {
        from: socket.id,
        name: rooms.get(socket.id).name,
        text,
        ts: Date.now(),
      });
    });

    socket.on('media-state', (state) => {
      const room = roomOf();
      if (!room || !allowMisc() || !state || typeof state !== 'object') return;
      const next = rooms.updateState(socket.id, state);
      socket.to(room).emit('peer-state', { id: socket.id, state: next });
    });

    socket.on('leave', leaveRoom);
    socket.on('disconnect', () => {
      resolveCall(socket.id, 'deny', 'cancelled');
      leaveRoom();
    });
  });

  return { calls };
}

module.exports = { attach, createLimiter };
