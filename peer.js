// एक सहभागीसँगको WebRTC जडान ("perfect negotiation" ढाँचा)।
// पहिलो offer पठाउने पक्ष (initiator) ले अडियो र भिडियो transceiver सुरुमै बनाउँछ। offer पाउने
// पक्षले ती transceiver offer बाटै अपनाउँछ (आफ्ना अलग नबनाई) — यसो गर्दा दुवै पक्षबाट एकैपटक
// अनावश्यक offer जाने र जडान अधुरो अड्कने समस्या हुँदैन। पछि क्यामेरा/स्क्रिन बदल्दा
// replaceTrack() ले नयाँ negotiation बिना काम गर्छ।

export class PeerLink {
  /**
   * @param {object} o
   * @param {string} o.id           टाढाको सहभागीको id
   * @param {boolean} o.initiator   पहिलो offer पठाउने पक्ष (नयाँ आउने)
   * @param {boolean} o.polite      offer टकराउँदा पछि हट्ने पक्ष
   * @param {RTCIceServer[]} o.iceServers
   * @param {(data:object)=>void} o.sendSignal
   * @param {(stream:MediaStream)=>void} o.onTrack
   * @param {(state:string)=>void} o.onState
   */
  constructor({ id, initiator, polite, iceServers, sendSignal, onTrack, onState }) {
    this.id = id;
    this.initiator = initiator;
    this.polite = polite;
    this.sendSignal = sendSignal;
    this.onTrack = onTrack;
    this.onState = onState;

    this.makingOffer = false;
    this.allowOffer = false;
    this.ignoreOffer = false;
    this.closed = false;
    this.remoteStream = new MediaStream();
    this.restartTimer = null;

    this.pc = new RTCPeerConnection({ iceServers });
    this.audioTx = null;
    this.videoTx = null;
    this.outgoing = { audio: null, video: null };
    if (initiator) {
      this.audioTx = this.pc.addTransceiver('audio', { direction: 'sendrecv' });
      this.videoTx = this.pc.addTransceiver('video', { direction: 'sendrecv' });
    }

    this.startWatchdog();

    this.pc.ontrack = ({ track }) => {
      if (!this.remoteStream.getTracks().includes(track)) this.remoteStream.addTrack(track);
      this.onTrack(this.remoteStream, track);
    };

    this.pc.onicecandidate = ({ candidate }) => {
      if (candidate) this.sendSignal({ candidate: candidate.toJSON() });
    };

    this.pc.onnegotiationneeded = () => {
      // offer पठाउने काम initiator (पछि जोडिने) को मात्र हो — दुवैले एकैपटक offer पठाउँदा (glare)
      // धेरै जनाको कलमा जोडी अड्किन्थ्यो। गैर-initiator ले ICE पुनः सुरु गर्दा मात्र offer पठाउँछ।
      if (!this.initiator && !this.allowOffer) return;
      this.negotiate();
    };

    this.pc.onconnectionstatechange = () => {
      const state = this.pc.connectionState;
      if (state === 'connected') this.watchdogTries = 0;
      this.onState(state);
      clearTimeout(this.restartTimer);
      if (state === 'failed') {
        this.restartIce();
      } else if (state === 'disconnected') {
        // छोटो अवरोध आफैँ ठीक हुन सक्छ; ४ सेकेन्डमा नसुधिए ICE पुनः सुरु
        this.restartTimer = setTimeout(() => this.restartIce(), 4000);
      }
    };
  }

  async negotiate({ iceRestart = false } = {}) {
    if (this.closed || this.makingOffer) return;
    try {
      this.makingOffer = true;
      if (iceRestart) this.pc.restartIce();
      await this.pc.setLocalDescription();
      this.sendSignal({ description: this.pc.localDescription });
    } catch (err) {
      console.error('offer बनाउन सकिएन', err);
    } finally {
      this.makingOffer = false;
      this.allowOffer = false;
    }
  }

  /**
   * धेरै जना जोडिँदा (भारी लोडमा) कुनै जोडी अड्किन सक्छ — offer हराउने वा जवाफ ढिलो हुने।
   * १५ सेकेन्डमा जडान नबनेको भए initiator ले मात्र: offer कहिल्यै नबनेको भए बनाउँछ,
   * बनाएको तर जवाफ नआएको भए त्यही offer फेरि पठाउँछ (कुनै rollback छैन, त्यसैले सुरक्षित)।
   */
  startWatchdog() {
    this.watchdogTries = 0;
    const tick = async () => {
      if (this.closed) return;
      const pc = this.pc;
      if (this.initiator && pc.connectionState !== 'connected' && this.watchdogTries < 3 && !this.makingOffer) {
        this.watchdogTries += 1;
        try {
          if (pc.signalingState === 'stable' && !pc.remoteDescription) await this.negotiate();
          else if (pc.signalingState === 'have-local-offer' && pc.localDescription) {
            this.sendSignal({ description: pc.localDescription });
          }
        } catch (err) {
          console.error('जडान पुनः प्रयास असफल', err);
        }
      }
      this.watchdogId = setTimeout(tick, 15_000);
    };
    this.watchdogId = setTimeout(tick, 15_000);
  }

  restartIce() {
    if (this.closed) return;
    try {
      this.allowOffer = true;
      this.pc.restartIce();
    } catch (err) {
      console.error('ICE पुनः सुरु गर्न सकिएन', err);
    }
  }

  /** आउने संकेत ({description} वा {candidate}) सम्हाल्छ */
  async handleSignal({ description, candidate }) {
    if (this.closed) return;
    const pc = this.pc;
    try {
      if (description) {
        const collision =
          description.type === 'offer' && (this.makingOffer || pc.signalingState !== 'stable');
        this.ignoreOffer = !this.polite && collision;
        if (this.ignoreOffer) return;

        await pc.setRemoteDescription(description); // polite ले आफ्नो offer स्वतः rollback गर्छ
        if (description.type === 'offer') {
          await this.adoptTransceivers();
          await pc.setLocalDescription();
          this.sendSignal({ description: pc.localDescription });
        }
      } else if (candidate) {
        try {
          await pc.addIceCandidate(candidate);
        } catch (err) {
          if (!this.ignoreOffer) throw err;
        }
      }
    } catch (err) {
      console.error('संकेत सम्हाल्न सकिएन', err);
    }
  }

  /** offer बाट बनेका transceiver लाई आफ्नै बनाउने: दुई-तर्फी गर्ने र पठाउने track राख्ने */
  async adoptTransceivers() {
    if (this.audioTx && this.videoTx) return;
    for (const tx of this.pc.getTransceivers()) {
      const kind = tx.receiver.track && tx.receiver.track.kind;
      if (kind === 'audio' && !this.audioTx) this.audioTx = tx;
      if (kind === 'video' && !this.videoTx) this.videoTx = tx;
    }
    for (const tx of [this.audioTx, this.videoTx]) {
      if (tx && tx.direction !== 'stopped') tx.direction = 'sendrecv';
    }
    await this.applyOutgoing();
  }

  async applyOutgoing() {
    if (this.audioTx) await this.audioTx.sender.replaceTrack(this.outgoing.audio);
    if (this.videoTx) await this.videoTx.sender.replaceTrack(this.outgoing.video);
  }

  /** पठाउने अडियो/भिडियो track राख्ने (null = पठाउन बन्द) */
  async setOutgoing({ audio, video }) {
    if (this.closed) return;
    if (audio !== undefined) this.outgoing.audio = audio || null;
    if (video !== undefined) this.outgoing.video = video || null;
    await this.applyOutgoing(); // transceiver अझै नबनेको भए पछि adoptTransceivers() ले लगाउँछ
  }

  /** पठाउने भिडियोको अधिकतम bitrate (धेरै जना हुँदा घटाएर सबैको जडान जोगाउने) */
  async setBitrate(bps) {
    const sender = this.videoTx && this.videoTx.sender;
    if (!sender || this.closed) return;
    try {
      const params = sender.getParameters();
      if (!params.encodings || !params.encodings.length) return; // negotiation पछि मात्र उपलब्ध
      params.encodings[0].maxBitrate = bps;
      await sender.setParameters(params);
    } catch {
      /* सबै ब्राउजरले मान्दैनन्, बेवास्ता */
    }
  }

  /** जडानको गुणस्तर: 'good' | 'fair' | 'poor' | null */
  async quality() {
    try {
      const stats = await this.pc.getStats();
      let rtt = null;
      let lossRatio = 0;
      stats.forEach((r) => {
        if (r.type === 'candidate-pair' && r.nominated && r.currentRoundTripTime != null) {
          rtt = r.currentRoundTripTime * 1000;
        }
        if (r.type === 'inbound-rtp' && r.packetsReceived > 0) {
          lossRatio = Math.max(lossRatio, r.packetsLost / (r.packetsLost + r.packetsReceived));
        }
      });
      if (rtt === null) return null;
      if (rtt > 400 || lossRatio > 0.08) return 'poor';
      if (rtt > 200 || lossRatio > 0.03) return 'fair';
      return 'good';
    } catch {
      return null;
    }
  }

  close() {
    this.closed = true;
    clearTimeout(this.restartTimer);
    clearTimeout(this.watchdogId);
    this.pc.onicecandidate = null;
    this.pc.ontrack = null;
    this.pc.onnegotiationneeded = null;
    this.pc.onconnectionstatechange = null;
    this.pc.close();
  }
}
