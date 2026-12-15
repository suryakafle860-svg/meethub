// कल रेकर्ड गर्ने।
//  १) सम्भव भए साँचो स्क्रिन रेकर्डिङ (getDisplayMedia — कम्प्युटरका ब्राउजरमा)।
//  २) नभए (फोनमा) कलका सबै सहभागीको भिडियो canvas मा मिलाएर रेकर्ड गर्ने।
// दुवैमा आवाज: आफ्नो माइक + सबै टाढाका सहभागीको आवाज मिसाइन्छ।

export const canScreenCapture = Boolean(navigator.mediaDevices && navigator.mediaDevices.getDisplayMedia);
export const recordingSupported = typeof MediaRecorder !== 'undefined';

function pickMime() {
  const candidates = [
    'video/webm;codecs=vp9,opus',
    'video/webm;codecs=vp8,opus',
    'video/webm',
    'video/mp4;codecs=avc1,mp4a.40.2',
    'video/mp4',
  ];
  return candidates.find((m) => MediaRecorder.isTypeSupported(m)) || '';
}

export function extensionFor(mime) {
  return (mime || '').includes('mp4') ? 'mp4' : 'webm';
}

export class CallRecorder {
  /**
   * @param {object} o
   * @param {() => MediaStream[]} o.getAudioStreams  अहिले मिसाउनुपर्ने सबै आवाज स्ट्रिम
   * @param {() => Array<{video:HTMLVideoElement,name:string,hasVideo:boolean}>} o.getTiles  canvas विधिका लागि
   * @param {(result:{blob:Blob,mime:string,mode:string}) => void} o.onStop
   */
  constructor({ getAudioStreams, getTiles, onStop }) {
    this.getAudioStreams = getAudioStreams;
    this.getTiles = getTiles;
    this.onStop = onStop;
    this.mode = null; // 'screen' | 'canvas'
    this.recorder = null;
    this.chunks = [];
    this.display = null;
    this.audioCtx = null;
    this.dest = null;
    this.sources = [];
    this.drawTimer = 0;
    this.active = false;
  }

  async start({ allowScreen = true } = {}) {
    if (!recordingSupported) throw new Error('unsupported');

    let videoTrack = null;
    if (allowScreen && canScreenCapture) {
      try {
        this.display = await navigator.mediaDevices.getDisplayMedia({ video: { frameRate: 30 }, audio: false });
        videoTrack = this.display.getVideoTracks()[0];
        this.mode = 'screen';
        videoTrack.addEventListener('ended', () => this.stop());
      } catch (err) {
        if (err && err.name === 'NotAllowedError') throw err; // प्रयोगकर्ताले रद्द गर्यो
        this.display = null;
      }
    }

    const Ctx = window.AudioContext || window.webkitAudioContext;
    this.audioCtx = new Ctx();
    if (this.audioCtx.state === 'suspended') this.audioCtx.resume().catch(() => {});
    this.dest = this.audioCtx.createMediaStreamDestination();
    this.refreshAudio();

    if (!videoTrack) {
      this.mode = 'canvas';
      const canvas = document.createElement('canvas');
      canvas.width = 1280;
      canvas.height = 720;
      this.canvas = canvas;
      this.drawFrame();
      this.drawTimer = setInterval(() => this.drawFrame(), 1000 / 20);
      videoTrack = canvas.captureStream(20).getVideoTracks()[0];
    }

    const stream = new MediaStream([videoTrack, ...this.dest.stream.getAudioTracks()]);
    const mime = pickMime();
    this.mime = mime;
    this.recorder = new MediaRecorder(stream, {
      ...(mime ? { mimeType: mime } : {}),
      videoBitsPerSecond: 2_500_000,
      audioBitsPerSecond: 128_000,
    });
    this.chunks = [];
    this.recorder.ondataavailable = (e) => {
      if (e.data && e.data.size) this.chunks.push(e.data);
    };
    this.recorder.onstop = () => this.finish();
    this.recorder.start(1000);
    this.active = true;
    return this.mode;
  }

  /** कोही जोडिँदा/निस्किँदा आवाज स्रोत पुनः मिलाउने */
  refreshAudio() {
    if (!this.audioCtx || !this.dest) return;
    this.sources.forEach((s) => {
      try {
        s.disconnect();
      } catch {
        /* बेवास्ता */
      }
    });
    this.sources = [];
    for (const stream of this.getAudioStreams()) {
      const tracks = stream.getAudioTracks().filter((t) => t.readyState === 'live');
      if (!tracks.length) continue;
      const src = this.audioCtx.createMediaStreamSource(new MediaStream(tracks));
      src.connect(this.dest);
      this.sources.push(src);
    }
  }

  drawFrame() {
    const canvas = this.canvas;
    if (!canvas) return;
    const g = canvas.getContext('2d');
    const W = canvas.width;
    const H = canvas.height;
    g.fillStyle = '#0e1116';
    g.fillRect(0, 0, W, H);

    const tiles = this.getTiles();
    const n = Math.max(1, tiles.length);
    const cols = Math.ceil(Math.sqrt(n * (W / H) / 1.2));
    const rows = Math.ceil(n / cols);
    const gap = 8;
    const cw = (W - gap * (cols + 1)) / cols;
    const ch = (H - gap * (rows + 1)) / rows;

    tiles.forEach((tile, i) => {
      const col = i % cols;
      const row = Math.floor(i / cols);
      const x = gap + col * (cw + gap);
      const y = gap + row * (ch + gap);
      g.save();
      g.beginPath();
      g.roundRect(x, y, cw, ch, 14);
      g.clip();
      g.fillStyle = '#1f2430';
      g.fillRect(x, y, cw, ch);

      const v = tile.video;
      if (tile.hasVideo && v && v.readyState >= 2 && v.videoWidth) {
        // object-fit: cover
        const scale = Math.max(cw / v.videoWidth, ch / v.videoHeight);
        const dw = v.videoWidth * scale;
        const dh = v.videoHeight * scale;
        g.drawImage(v, x + (cw - dw) / 2, y + (ch - dh) / 2, dw, dh);
      } else {
        const r = Math.min(cw, ch) * 0.18;
        g.fillStyle = '#2f6bff';
        g.beginPath();
        g.arc(x + cw / 2, y + ch / 2, r, 0, Math.PI * 2);
        g.fill();
        g.fillStyle = '#fff';
        g.font = `600 ${Math.round(r)}px system-ui, sans-serif`;
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.fillText(Array.from(tile.name || '?')[0].toUpperCase(), x + cw / 2, y + ch / 2);
      }

      g.fillStyle = 'rgba(0,0,0,.6)';
      g.fillRect(x + 10, y + ch - 38, Math.min(cw - 20, g.measureText(tile.name).width + 60), 28);
      g.fillStyle = '#fff';
      g.font = '16px system-ui, sans-serif';
      g.textAlign = 'left';
      g.textBaseline = 'middle';
      g.fillText(tile.name, x + 18, y + ch - 24, cw - 40);
      g.restore();
    });
  }

  stop() {
    if (!this.active) return;
    this.active = false;
    clearInterval(this.drawTimer);
    if (this.recorder && this.recorder.state !== 'inactive') this.recorder.stop();
    else this.finish();
  }

  finish() {
    const blob = new Blob(this.chunks, { type: this.mime || 'video/webm' });
    this.cleanup();
    this.onStop({ blob, mime: this.mime, mode: this.mode });
  }

  cleanup() {
    this.active = false;
    clearInterval(this.drawTimer);
    this.sources.forEach((s) => {
      try {
        s.disconnect();
      } catch {
        /* बेवास्ता */
      }
    });
    this.sources = [];
    if (this.display) this.display.getTracks().forEach((t) => t.stop());
    this.display = null;
    if (this.audioCtx) this.audioCtx.close().catch(() => {});
    this.audioCtx = null;
    this.canvas = null;
  }
}
