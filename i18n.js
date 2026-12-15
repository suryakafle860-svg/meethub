// नेपाली / English भाषा प्रणाली।
// HTML मा: data-i18n, data-i18n-placeholder, data-i18n-title, data-i18n-aria
// JS मा: t('key', {नाम: मान})

const DICT = {
  ne: {
    'app.title': 'MeetHub — Connect • Call • Share',
    'lang.label': 'भाषा',

    'lobby.sub': 'कोठाको कोड साझा गर्नुहोस्, अरूलाई जोडिन दिनुहोस्। कुनै खाता चाहिँदैन।',
    'lobby.name': 'तपाईंको नाम',
    'lobby.namePh': 'जस्तै: सीता',
    'lobby.room': 'कोठाको कोड',
    'lobby.roomHint': '३–३२ अक्षर: a–z, ० – ९ र “-” मात्र',
    'lobby.newCode': 'नयाँ कोड बनाउनुहोस्',
    'lobby.type': 'कलको प्रकार',
    'lobby.video': 'भिडियो कल',
    'lobby.audio': 'अडियो कल',
    'lobby.mic': 'माइक',
    'lobby.cam': 'क्यामेरा',
    'lobby.ring': 'रिङ गरेर जोड्ने (उठाउने / काट्ने)',
    'lobby.ringHint': 'नयाँ कोठा बनाउँदा मात्र लागू हुन्छ। पछि जोडिन आउनेलाई कोठामा भएका कसैले उठाउनुपर्छ।',
    'lobby.retry': 'पुनः प्रयास',
    'lobby.join': 'कलमा जोडिनुहोस्',
    'lobby.meter': 'माइकको आवाज',
    'lobby.previewVideoOff': 'भिडियो बन्द',
    'lobby.previewAudio': 'अडियो कल',
    'lobby.tip1': 'सुरुमा ब्राउजरले क्यामेरा/माइकको अनुमति मागेमा “अनुमति दिनुहोस्” थिच्नुहोस्।',
    'lobby.tip2': 'एउटै कोठामा अधिकतम {n} जना जोडिन सक्छन्।',
    'lobby.tip3': 'प्रतिध्वनि (echo) नआओस् भनी एउटै कोठामा हुँदा हेडफोन प्रयोग गर्नुहोस्।',

    'call.invite': 'निम्तो लिङ्क',
    'call.chat': 'च्याट',
    'call.chatPh': 'सन्देश लेख्नुहोस्…',
    'call.send': 'पठाउनुहोस्',
    'call.close': 'बन्द गर्नुहोस्',
    'call.you': 'तपाईं',
    'call.participants': 'सहभागी',
    'call.pin': 'यो टाइल ठूलो बनाउनुहोस्',
    'call.unpin': 'ग्रिडमा फर्कनुहोस्',
    'call.recording': 'रेकर्डिङ',

    'ctl.micOff': 'माइक बन्द गर्नुहोस् (म्युट)',
    'ctl.micOn': 'माइक खोल्नुहोस्',
    'ctl.camOff': 'क्यामेरा बन्द गर्नुहोस्',
    'ctl.camOn': 'क्यामेरा खोल्नुहोस्',
    'ctl.flip': 'अगाडि/पछाडिको क्यामेरा बदल्नुहोस्',
    'ctl.screenStart': 'स्क्रिन साझा गर्नुहोस्',
    'ctl.screenStop': 'स्क्रिन साझा रोक्नुहोस्',
    'ctl.recStart': 'रेकर्डिङ सुरु गर्नुहोस्',
    'ctl.recStop': 'रेकर्डिङ रोकेर सेभ गर्नुहोस्',
    'ctl.chat': 'च्याट',
    'ctl.leave': 'कल काट्नुहोस्',

    'conn.new': 'जडान हुँदैछ…',
    'conn.disconnected': 'जडान कमजोर…',
    'conn.failed': 'जडान असफल, पुनः प्रयास…',
    'net.good': 'जडान: राम्रो',
    'net.fair': 'जडान: मध्यम',
    'net.poor': 'जडान: कमजोर',

    'ring.title': 'रिङ भइरहेको छ…',
    'ring.sub': 'कोठामा भएका कसैले उठाउनुपर्छ।',
    'ring.cancel': 'रद्द गर्नुहोस्',
    'incoming.title': 'आउँदै गरेको कल',
    'incoming.sub': '{name} कोठामा जोडिन चाहन्छ ({mode})',
    'incoming.more': 'अरू {n} जना पर्खिरहेका छन्',
    'incoming.accept': 'उठाउनुहोस्',
    'incoming.decline': 'काट्नुहोस्',

    'toast.joined': '{name} कलमा जोडिनुभयो',
    'toast.left': '{name} कलबाट बाहिरिनुभयो',
    'toast.copied': 'निम्तो लिङ्क कपी भयो',
    'toast.copyPrompt': 'यो लिङ्क कपी गर्नुहोस्:',
    'toast.serverLost': 'सर्भरसँग जडान टुट्यो, पुनः जोड्दै…',
    'toast.reconnected': 'पुनः जडान भयो',
    'toast.peerFailed': '{name} सँग जडान असफल, पुनः प्रयास गर्दैछ…',
    'toast.camEnded': 'क्यामेरा बन्द भयो',
    'toast.noMic': 'माइक उपलब्ध छैन',
    'toast.otherCam': 'अर्को क्यामेरा खुलेन',
    'toast.screenFail': 'स्क्रिन साझा गर्न सकिएन',
    'toast.screenUnsupported': 'यो फोन/ब्राउजरमा स्क्रिन साझा गर्न मिल्दैन। कम्प्युटरबाट प्रयोग गर्नुहोस्।',
    'toast.screenSharing': '{name} ले स्क्रिन साझा गर्दैछ',
    'toast.recOther': '{name} ले यो कल रेकर्ड गर्दैछ',
    'toast.recOtherStop': '{name} ले रेकर्डिङ रोक्यो',
    'toast.recStarted': 'रेकर्डिङ सुरु भयो — सबैलाई देखिन्छ',
    'toast.recSaved': 'रेकर्डिङ सेभ भयो ({size})',
    'toast.recFallback': 'यो उपकरणमा पूरा स्क्रिन रेकर्ड हुँदैन, कलको दृश्य मात्र रेकर्ड हुन्छ। पूरा स्क्रिनका लागि फोनको आफ्नै स्क्रिन रेकर्डर प्रयोग गर्नुहोस्।',
    'toast.recUnsupported': 'यो ब्राउजरमा रेकर्डिङ चल्दैन।',
    'toast.recError': 'रेकर्डिङ गर्न सकिएन',
    'toast.recEmpty': 'रेकर्डिङमा केही सामग्री भेटिएन',

    'err.name': 'कृपया आफ्नो नाम लेख्नुहोस्।',
    'err.noMedia': 'पहिले क्यामेरा/माइकको अनुमति दिनुहोस्।',
    'err.secure': 'यो ब्राउजर वा ठेगानामा क्यामेरा/माइक चल्दैन। localhost वा HTTPS ठेगाना (https://…) प्रयोग गर्नुहोस्।',
    'err.roomFull': 'कोठा भरिसकेको छ (अधिकतम {n} जना)।',
    'err.invalidRoom': 'कोठाको कोड मिलेन। ३–३२ अक्षर: a–z, ० – ९ र “-” मात्र प्रयोग गर्नुहोस्।',
    'err.rateLimited': 'धेरै छिटो प्रयास भयो, केही बेरमा फेरि प्रयास गर्नुहोस्।',
    'err.timeout': 'सर्भरसँग जडान हुन सकेन। इन्टरनेट जाँचेर पुनः प्रयास गर्नुहोस्।',
    'err.declined': 'तपाईंको कल काटियो (अस्वीकार गरियो)।',
    'err.noAnswer': 'कसैले उठाएन। केही बेरपछि फेरि प्रयास गर्नुहोस्।',
    'err.busy': 'यो कोठामा धेरै जना पर्खिरहेका छन्, केही बेरमा प्रयास गर्नुहोस्।',
    'err.generic': 'कलमा जोडिन सकिएन।',
    'err.audioFallback': '(अडियो कलमा बदलियो)',
    'err.mediaDenied': 'क्यामेरा/माइकको अनुमति दिइएको छैन। ब्राउजरको ठेगाना पट्टीको ताला (🔒) आइकनबाट अनुमति दिएर “पुनः प्रयास” थिच्नुहोस्।',
    'err.mediaNotFound': 'क्यामेरा वा माइक भेटिएन। उपकरण जोडिएको छ कि जाँच्नुहोस्।',
    'err.mediaBusy': 'क्यामेरा/माइक अर्को एपले प्रयोग गरिरहेको छ। त्यो एप बन्द गरेर पुनः प्रयास गर्नुहोस्।',
    'err.mediaOther': 'क्यामेरा/माइक खोल्न सकिएन: {msg}',
    'err.unknown': 'अज्ञात त्रुटि',

    'chat.sysJoined': '{name} बाट सुरु भयो',
    'chat.me': 'तपाईं',
    'unit.mb': 'MB',
  },

  en: {
    'app.title': 'MeetHub — Connect • Call • Share',
    'lang.label': 'Language',

    'lobby.sub': 'Share the room code and let others join. No account needed.',
    'lobby.name': 'Your name',
    'lobby.namePh': 'e.g. Sita',
    'lobby.room': 'Room code',
    'lobby.roomHint': '3–32 characters: a–z, 0–9 and “-” only',
    'lobby.newCode': 'Generate a new code',
    'lobby.type': 'Call type',
    'lobby.video': 'Video call',
    'lobby.audio': 'Audio call',
    'lobby.mic': 'Microphone',
    'lobby.cam': 'Camera',
    'lobby.ring': 'Ring to join (answer / decline)',
    'lobby.ringHint': 'Applies only when you create the room. Anyone joining later must be answered by someone already inside.',
    'lobby.retry': 'Try again',
    'lobby.join': 'Join call',
    'lobby.meter': 'Microphone level',
    'lobby.previewVideoOff': 'Video off',
    'lobby.previewAudio': 'Audio call',
    'lobby.tip1': 'If your browser asks for camera/microphone permission, tap “Allow”.',
    'lobby.tip2': 'Up to {n} people can join one room.',
    'lobby.tip3': 'Use headphones when you are in the same room to avoid echo.',

    'call.invite': 'Invite link',
    'call.chat': 'Chat',
    'call.chatPh': 'Type a message…',
    'call.send': 'Send',
    'call.close': 'Close',
    'call.you': 'You',
    'call.participants': 'Participants',
    'call.pin': 'Enlarge this tile',
    'call.unpin': 'Back to grid',
    'call.recording': 'REC',

    'ctl.micOff': 'Mute microphone',
    'ctl.micOn': 'Unmute microphone',
    'ctl.camOff': 'Turn camera off',
    'ctl.camOn': 'Turn camera on',
    'ctl.flip': 'Switch front/back camera',
    'ctl.screenStart': 'Share screen',
    'ctl.screenStop': 'Stop sharing screen',
    'ctl.recStart': 'Start recording',
    'ctl.recStop': 'Stop recording and save',
    'ctl.chat': 'Chat',
    'ctl.leave': 'Hang up',

    'conn.new': 'Connecting…',
    'conn.disconnected': 'Weak connection…',
    'conn.failed': 'Connection failed, retrying…',
    'net.good': 'Connection: good',
    'net.fair': 'Connection: fair',
    'net.poor': 'Connection: poor',

    'ring.title': 'Ringing…',
    'ring.sub': 'Someone in the room has to answer.',
    'ring.cancel': 'Cancel',
    'incoming.title': 'Incoming call',
    'incoming.sub': '{name} wants to join the room ({mode})',
    'incoming.more': '{n} more waiting',
    'incoming.accept': 'Answer',
    'incoming.decline': 'Decline',

    'toast.joined': '{name} joined the call',
    'toast.left': '{name} left the call',
    'toast.copied': 'Invite link copied',
    'toast.copyPrompt': 'Copy this link:',
    'toast.serverLost': 'Lost connection to the server, reconnecting…',
    'toast.reconnected': 'Reconnected',
    'toast.peerFailed': 'Connection to {name} failed, retrying…',
    'toast.camEnded': 'Camera stopped',
    'toast.noMic': 'No microphone available',
    'toast.otherCam': 'Could not open the other camera',
    'toast.screenFail': 'Could not share the screen',
    'toast.screenUnsupported': 'Screen sharing is not supported on this phone/browser. Use a computer.',
    'toast.screenSharing': '{name} is sharing their screen',
    'toast.recOther': '{name} is recording this call',
    'toast.recOtherStop': '{name} stopped recording',
    'toast.recStarted': 'Recording started — everyone can see it',
    'toast.recSaved': 'Recording saved ({size})',
    'toast.recFallback': 'This device cannot record the whole screen, so only the call view is recorded. For a full-screen recording use your phone’s built-in screen recorder.',
    'toast.recUnsupported': 'Recording is not supported in this browser.',
    'toast.recError': 'Could not record',
    'toast.recEmpty': 'The recording was empty',

    'err.name': 'Please enter your name.',
    'err.noMedia': 'Allow camera/microphone access first.',
    'err.secure': 'Camera/microphone does not work on this browser or address. Use localhost or an HTTPS address (https://…).',
    'err.roomFull': 'The room is full (max {n} people).',
    'err.invalidRoom': 'Invalid room code. Use 3–32 characters: a–z, 0–9 and “-” only.',
    'err.rateLimited': 'Too many attempts, try again in a moment.',
    'err.timeout': 'Could not reach the server. Check your internet and try again.',
    'err.declined': 'Your call was declined.',
    'err.noAnswer': 'No one answered. Try again in a while.',
    'err.busy': 'Too many people are waiting for this room, try again shortly.',
    'err.generic': 'Could not join the call.',
    'err.audioFallback': '(switched to audio call)',
    'err.mediaDenied': 'Camera/microphone permission was denied. Allow it from the lock (🔒) icon in the address bar, then tap “Try again”.',
    'err.mediaNotFound': 'No camera or microphone found. Check that a device is connected.',
    'err.mediaBusy': 'The camera/microphone is being used by another app. Close it and try again.',
    'err.mediaOther': 'Could not open the camera/microphone: {msg}',
    'err.unknown': 'unknown error',

    'chat.sysJoined': 'Started by {name}',
    'chat.me': 'You',
    'unit.mb': 'MB',
  },
};

const STORE_KEY = 'meethub.lang';
let lang = 'ne';
const listeners = new Set();

export function t(key, vars) {
  let s = DICT[lang][key] ?? DICT.ne[key] ?? key;
  if (vars) s = s.replace(/\{(\w+)\}/g, (m, k) => (vars[k] !== undefined ? String(vars[k]) : m));
  return s;
}

export function getLang() {
  return lang;
}

export function onLangChange(fn) {
  listeners.add(fn);
}

export function applyI18n(root = document) {
  root.querySelectorAll('[data-i18n]').forEach((el) => (el.textContent = t(el.dataset.i18n)));
  root.querySelectorAll('[data-i18n-placeholder]').forEach((el) => (el.placeholder = t(el.dataset.i18nPlaceholder)));
  root.querySelectorAll('[data-i18n-title]').forEach((el) => (el.title = t(el.dataset.i18nTitle)));
  root.querySelectorAll('[data-i18n-aria]').forEach((el) => el.setAttribute('aria-label', t(el.dataset.i18nAria)));
}

function render() {
  document.documentElement.lang = lang;
  document.title = t('app.title');
  applyI18n();
  document.querySelectorAll('[data-lang]').forEach((btn) => {
    btn.setAttribute('aria-pressed', String(btn.dataset.lang === lang));
  });
}

export function setLang(next) {
  if (next !== 'ne' && next !== 'en') return;
  lang = next;
  try {
    localStorage.setItem(STORE_KEY, next);
  } catch {
    /* बेवास्ता */
  }
  render();
  listeners.forEach((fn) => fn(lang));
}

export function initLang() {
  let saved = null;
  try {
    saved = localStorage.getItem(STORE_KEY);
  } catch {
    /* बेवास्ता */
  }
  // सेभ नगरेको भए पूर्वनिर्धारित नेपाली
  lang = saved === 'en' || saved === 'ne' ? saved : 'ne';
  render();
}

/** परीक्षणका लागि: दुवै भाषामा उही कुञ्जी छन् कि */
export function missingKeys() {
  const ne = Object.keys(DICT.ne);
  const en = Object.keys(DICT.en);
  return { onlyNe: ne.filter((k) => !en.includes(k)), onlyEn: en.filter((k) => !ne.includes(k)) };
}
