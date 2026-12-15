// फोन बज्ने आवाज (WebAudio, कुनै अडियो फाइल चाहिँदैन) + कम्पन

let ctx = null;
let timer = null;

function pattern() {
  if (ctx) {
    const now = ctx.currentTime;
    [[0, 440], [0.38, 523]].forEach(([offset, freq]) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.0001, now + offset);
      gain.gain.exponentialRampToValueAtTime(0.22, now + offset + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + offset + 0.34);
      osc.connect(gain).connect(ctx.destination);
      osc.start(now + offset);
      osc.stop(now + offset + 0.36);
    });
  }
  if (navigator.vibrate) navigator.vibrate([300, 150, 300]);
}

export function startRing() {
  stopRing();
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (Ctx) {
    try {
      ctx = new Ctx();
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    } catch {
      ctx = null;
    }
  }
  pattern();
  timer = setInterval(pattern, 2400);
}

export function stopRing() {
  clearInterval(timer);
  timer = null;
  if (ctx) {
    ctx.close().catch(() => {});
    ctx = null;
  }
  if (navigator.vibrate) navigator.vibrate(0);
}
