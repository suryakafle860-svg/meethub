import { icon } from './icons.js';
import { t } from './i18n.js';

/** सूचना (toast) देखाउँछ */
export function toast(message, { error = false, ms = 3500 } = {}) {
  const box = document.getElementById('toasts');
  const el = document.createElement('div');
  el.className = 'toast' + (error ? ' err' : '');
  el.textContent = message;
  box.append(el);
  setTimeout(() => el.remove(), ms);
}

/** बटनभित्रको आइकन मात्र बदल्छ (बटनमा अरू तत्व भए पनि जोगिन्छ) */
export function setIcon(button, name) {
  button.querySelector(':scope > svg')?.remove();
  button.insertAdjacentHTML('afterbegin', icon(name));
}

export function initialOf(name) {
  return Array.from((name || '?').trim())[0]?.toUpperCase() || '?';
}

export function formatDuration(totalSeconds) {
  const s = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const pad = (n) => String(n).padStart(2, '0');
  return (h ? `${h}:${pad(m)}` : pad(m)) + ':' + pad(s % 60);
}

export function formatSize(bytes) {
  return `${(bytes / (1024 * 1024)).toFixed(1)} ${t('unit.mb')}`;
}

/**
 * एउटा सहभागीको टाइल (भिडियो + नाम + अवस्था)।
 * सबै पाठ textContent बाट राखिन्छ, त्यसैले नाममा HTML हुँदा पनि सुरक्षित।
 * टाइल थिच्दा (वा Enter) onPin() बोलिन्छ — ठूलो/सानो (spotlight) बदल्न।
 */
export function createTile({ name, local = false, onPin = null }) {
  const el = document.createElement('div');
  el.className = 'tile' + (local ? ' local mirror' : '');
  el.tabIndex = 0;
  el.setAttribute('role', 'button');

  const video = document.createElement('video');
  video.autoplay = true;
  video.playsInline = true;
  video.muted = local; // आफ्नै आवाज नसुनिओस्

  const off = document.createElement('div');
  off.className = 'off';
  const avatar = document.createElement('span');
  avatar.className = 'avatar';
  avatar.textContent = initialOf(name);
  off.append(avatar);

  const label = document.createElement('div');
  label.className = 'name';
  const mutedIco = document.createElement('span');
  mutedIco.className = 'muted-ico';
  mutedIco.innerHTML = icon('mic-off');
  const nameText = document.createElement('span');
  label.append(mutedIco, nameText);

  const rec = document.createElement('div');
  rec.className = 'rec-badge hidden';

  const status = document.createElement('div');
  status.className = 'status';

  el.append(video, off, label, rec, status);

  let currentName = name;
  let pinned = false;

  function renderLabels() {
    nameText.textContent = local ? `${currentName} (${t('call.you')})` : currentName;
    avatar.textContent = initialOf(currentName);
    rec.textContent = '● ' + t('call.recording');
    el.title = pinned ? t('call.unpin') : t('call.pin');
    el.setAttribute('aria-label', `${currentName} — ${el.title}`);
  }
  renderLabels();

  if (onPin) {
    el.addEventListener('click', () => onPin());
    el.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        onPin();
      }
    });
  }

  return {
    el,
    video,
    relabel(newName) {
      if (newName) currentName = newName;
      renderLabels();
    },
    setStream(stream) {
      if (video.srcObject !== stream) video.srcObject = stream;
      const p = video.play();
      if (p && p.catch) p.catch(() => {});
    },
    setVideoOn(on) {
      el.dataset.video = on ? '1' : '0';
      off.classList.toggle('hidden', Boolean(on));
      video.style.visibility = on ? 'visible' : 'hidden';
    },
    hasVideo() {
      return el.dataset.video === '1';
    },
    setMuted(muted) {
      el.classList.toggle('muted', Boolean(muted));
    },
    setSpeaking(on) {
      el.classList.toggle('speaking', Boolean(on));
    },
    setStatus(text) {
      status.textContent = text || '';
    },
    setMirror(on) {
      el.classList.toggle('mirror', Boolean(on) && local);
    },
    setContain(on) {
      el.classList.toggle('contain', Boolean(on));
    },
    setPinned(on) {
      pinned = Boolean(on);
      el.classList.toggle('pinned', pinned);
      renderLabels();
    },
    setRecording(on) {
      rec.classList.toggle('hidden', !on);
    },
    get name() {
      return currentName;
    },
    remove() {
      video.srcObject = null;
      el.remove();
    },
  };
}
