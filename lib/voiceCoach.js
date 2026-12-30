import * as Speech from 'expo-speech';
import { Platform } from 'react-native';
import { createAudioPlayer } from 'expo-audio';
import { decideCues, voiceSnapshot } from './voiceCues';
import { VOICE_CLIPS } from './voiceClipsIndex';
import { textToClips } from './voiceLexicon';
import { conciseText, motivatingText, pickText, resetVoiceMemory, setVoiceDetail } from './voiceTexts';
import { logGameAudio } from './gameAudioLog';

// ─────────────────────────────────────────────────────────────────────────
//  RÉGLAGE DE LA VOIX — c'est ICI qu'on la rend plus grave, plus aiguë,
//  plus rapide ou plus lente. (Les phrases, elles, sont dans
//  lib/voiceTexts.js.)
// ─────────────────────────────────────────────────────────────────────────
//  pitch (hauteur) : 1 = voix normale du téléphone.
//    plus petit = plus grave (en dessous de ~0.55 ça devient robotique)
//    plus grand = plus aigu  (au-dessus de ~1.3 ça devient dessin animé)
//  rate (vitesse) : 1 = vitesse normale.
//    1.1 = un peu plus rapide, plus dynamique ; au-delà de ~1.25 on
//    commence à perdre des syllabes.
//  La voix homme est une VRAIE voix masculine du téléphone : on la laisse
//  à sa hauteur naturelle (1). Même 0.95 la rendait robotique — la moindre
//  retouche de hauteur dégrade une voix de synthèse.
const VOICE_TUNING = {
  male: { pitch: 1.0, rate: 1.05 },
  female: { pitch: 1.1, rate: 1.12 },
};

// Coach vocal : synthèse vocale (expo-speech), pas de fichiers audio.
// Module natif → ne peut pas arriver par OTA seule, un nouvel APK est
// nécessaire pour que les testeurs l'entendent réellement.
//
// Réglage vivant ici comme lib/sounds.js (module-level), tenu à jour par
// SettingsContext : les écrans n'ont pas à connaître ce détail.
let enabled = false;

let gender = 'female';

// Android : expo-speech fait `Locale(language)`, qui ne comprend que le code
// de langue seul (« fr ») — « fr-FR » donnait une langue inconnue et
// retombait sur la langue du téléphone. iOS, lui, attend « fr-FR ».
const LANGUAGE = Platform.OS === 'ios' ? 'fr-FR' : 'fr';

// ─── Trouver une vraie voix d'homme sur le téléphone ──────────────────────
// La voix femme = la voix française par défaut du téléphone (aucun choix à
// faire). Pour l'homme, on cherche parmi les voix installées. Le genre n'est
// pas une donnée fournie par Android, on le reconnaît au nom de la voix :
//  - moteur Google : fr-fr-x-frb-… et fr-fr-x-frd-… sont les voix masculines
//    (fra / frc / vlf sont féminines) — même découpage que les voix
//    Standard A-E de Google Cloud (B et D masculines) ;
//  - anciennes versions du moteur Google : « …#male_1-local » dans le nom ;
//  - iOS : « Thomas ».
// Aucune voix reconnue ⇒ pas d'option Homme dans les Paramètres, décision
// utilisateur : « s'il n'y a pas le moyen, autant l'enlever ».
const MALE_HINTS = [/#male/i, /-x-fr[bd]-/i, /thomas/i];
let maleVoiceId = null;
let voicesScanned = false;

const isMaleVoice = (v) => {
  const id = `${v.identifier || ''} ${v.name || ''}`;
  return !/female/i.test(id) && MALE_HINTS.some((re) => re.test(id));
};

// Renvoie { male: bool }. Relancée tant que la liste revient vide : le
// moteur TTS peut ne pas être prêt au tout premier appel.
export const detectVoices = async () => {
  // Voix humaine d'homme fabriquée : l'option Homme existe toujours, même si
  // le téléphone n'a pas de voix masculine.
  if (hasPack('male')) return { male: true };
  return scanPhoneVoices();
};

// Repère la voix « homme » du téléphone, même quand la voix humaine existe : les
// jeux disent des mots écrits par le joueur, qui n'ont pas de clip et passent donc
// par la voix du téléphone.
export const scanPhoneVoices = async () => {
  if (voicesScanned) return { male: !!maleVoiceId };
  let voices = [];
  for (let attempt = 0; attempt < 3 && !voices.length; attempt++) {
    if (attempt) await new Promise((r) => setTimeout(r, 700));
    try { voices = await Speech.getAvailableVoicesAsync(); } catch { voices = []; }
  }
  if (!voices.length) return { male: false };
  const french = voices.filter((v) => /^fr/i.test(v.language || ''));
  const males = french.filter(isMaleVoice);
  // France avant Canada, puis qualité « Enhanced » (moins robotique), puis
  // voix installée (« local ») avant voix en ligne (« network »), qui ne
  // marche pas sans internet à la salle.
  const score = (v) =>
    (/^fr[-_]fr/i.test(v.language) ? 4 : 0) +
    (v.quality === 'Enhanced' ? 2 : 0) +
    (/local/i.test(v.identifier) ? 1 : 0);
  males.sort((a, b) => score(b) - score(a));
  maleVoiceId = males[0]?.identifier ?? null;
  voicesScanned = true;
  return { male: !!maleVoiceId };
};

const speakOptions = (g) => {
  const useMale = g === 'male' && !!maleVoiceId;
  const tuning = VOICE_TUNING[useMale ? 'male' : 'female'];
  return {
    language: LANGUAGE,
    pitch: tuning.pitch,
    rate: tuning.rate,
    volume: 1,
    // Sans `voice`, expo-speech réapplique la langue, ce qui remet la voix
    // par défaut : la voix femme revient bien après une phrase en homme.
    ...(useMale ? { voice: maleVoiceId } : {}),
  };
};

// ─── Baisser la musique pendant que la voix parle ─────────────────────────
// expo-speech ne demande PAS le focus audio (vérifié dans son code Android,
// SpeechModule.kt) : la voix sortait à son niveau par-dessus une musique à
// fond, donc noyée — alors que les bips, joués par expo-audio en mode
// `duckOthers` (app/_layout.js), font baisser la musique. Retour
// utilisateur du 24/09/2026 : « le son de voix sort beaucoup plus faible
// que la musique, alors que les bips sont bien ».
// Parade : pendant chaque phrase, un lecteur expo-audio joue en boucle un
// fichier SILENCIEUX (assets/sounds/silence.wav). expo-audio demande alors
// le focus audio (AUDIOFOCUS_GAIN_TRANSIENT_MAY_DUCK) → Android baisse la
// musique de l'utilisateur le temps de la phrase, puis la remonte quand le
// lecteur s'arrête. Même comportement que les bips, sans rien de natif.
const DUCK_TAIL_MS = 250; // laisse finir la dernière syllabe avant de remonter
const DUCK_SAFETY_MS = 8000; // si le moteur TTS ne rappelle jamais
let duckPlayer = null;
let utteranceId = 0;
let releaseTimer = null;
// Minuterie de la libération des lecteurs après une séance (voir releaseVoiceSoon).
let releaseSoonTimer = null;

const getDuckPlayer = () => {
  if (duckPlayer) return duckPlayer;
  try {
    duckPlayer = createAudioPlayer(require('../assets/sounds/silence.wav'));
    duckPlayer.loop = true;
  } catch {
    duckPlayer = null;
  }
  return duckPlayer;
};

// Journal : après un play() du lecteur « silence », on regarde UNE fois s'il joue
// vraiment. S'il ne joue pas, quelqu'un tient le focus audio (appel en cours,
// autre appli) : c'est l'indice n° 1 pour « la voix ne sort pas pendant un appel ».
let duckCheckTimer = null;
const DUCK_CHECK_MS = 250;

const holdDuck = () => {
  const p = getDuckPlayer();
  if (!p) return;
  try {
    if (!p.playing) {
      p.seekTo(0);
      p.play();
      if (!duckCheckTimer) {
        duckCheckTimer = setTimeout(() => {
          duckCheckTimer = null;
          try {
            if (duckPlayer && !duckPlayer.playing) {
              logGameAudio('focus', `lecteur « silence » pas en lecture ${DUCK_CHECK_MS} ms après play() : le système tient peut-être le focus audio (appel, autre appli)`);
            }
          } catch {}
        }, DUCK_CHECK_MS);
      }
    }
  } catch {}
};

const releaseDuck = () => {
  clearTimeout(releaseTimer);
  releaseTimer = null;
  // Pendant une partie de jeu le focus est tenu d'un bout à l'autre (voir holdGameFocus).
  if (gameFocusHeld) return;
  try { duckPlayer?.pause(); } catch {}
};

// ─── Focus audio tenu pendant toute une partie de jeu ─────────────────────
// expo-audio n'a QU'UN focus audio pour tous ses lecteurs (AudioModule.kt) : il le
// demande à chaque play() et le RENDORT dès que plus aucun lecteur ne joue, donc entre
// deux chiffres d'un jeu (toutes les ~1,5 s). Les rappels du système (perte / regain de
// focus) arrivent alors en retard, au beau milieu du chiffre suivant, et le module met
// en pause TOUS les lecteurs qui jouent, puis ne les relance qu'au regain : « 1, silence,
// puis ça reprend au 4 », par moments, avec ou sans musique (retour du 14/11/2026, salle).
// Parade : pendant toute la partie, le lecteur « silence » (déjà utilisé pour baisser la
// musique sous la voix) tourne en boucle. Tant qu'il joue, le focus n'est jamais rendu :
// une seule demande au début, plus aucun va-et-vient entre les chiffres.
let gameFocusHeld = false;

export const holdGameFocus = () => {
  gameFocusHeld = true;
  clearTimeout(releaseSoonTimer);
  releaseSoonTimer = null;
  holdDuck();
  let state = 'ABSENT';
  try {
    if (duckPlayer) state = duckPlayer.playing ? 'en lecture' : 'PAS en lecture';
  } catch {}
  logGameAudio('partie', `début — focus audio demandé (lecteur silence : ${state})`);
};

// Rappelé avant chaque chiffre : si le lecteur « silence » a été mis en pause par un
// autre appli (appel, notification, musique qui reprend la main), on le relance.
// Un silence trouvé en pause = quelqu'un nous a pris le focus audio depuis le
// dernier chiffre : c'est l'indice n° 1 du journal (lib/gameAudioLog.js).
export const ensureGameFocus = () => {
  if (!gameFocusHeld) return;
  try {
    if (duckPlayer && !duckPlayer.playing) {
      logGameAudio('focus', 'lecteur silence trouvé en pause (focus audio perdu depuis le dernier chiffre) → relancé');
    }
  } catch {}
  holdDuck();
};

export const releaseGameFocus = () => {
  if (!gameFocusHeld) return;
  gameFocusHeld = false;
  logGameAudio('partie', 'fin — focus audio rendu');
  releaseDuck();
  releaseVoiceSoon();
};

// Dit `text` en baissant la musique pendant la phrase. Un identifiant par
// phrase : seule la DERNIÈRE phrase demandée relâche le focus en finissant.
// Par défaut les phrases s'ENCHAÎNENT (file d'attente du moteur TTS) : deux
// repères à une seconde d'écart (« Envoie ! » puis « Dernière ligne
// droite ! ») se coupaient l'un l'autre. `interrupt` ne sert qu'à l'aperçu
// des Paramètres, où chaque tap doit remplacer le précédent.
const say = (text, options, { interrupt = false, onStart, onEnd, onFinish, origin = 'voix' } = {}) => {
  const id = ++utteranceId;
  clearTimeout(releaseTimer);
  holdDuck();
  // Filet de sécurité posé AVANT la phrase : si la fin de phrase arrivait
  // avant cette ligne, elle serait écrasée et la musique resterait baissée.
  releaseTimer = setTimeout(releaseDuck, DUCK_SAFETY_MS);
  const done = () => {
    onEnd?.();
    if (id !== utteranceId) return;
    clearTimeout(releaseTimer);
    releaseTimer = setTimeout(releaseDuck, DUCK_TAIL_MS);
  };
  // Journal (lib/gameAudioLog.js) : la voix du téléphone dit-elle bien « parti » puis « finie » ?
  const t0 = Date.now();
  const note = (tag, what) => logVoice(origin, tag, `voix du téléphone ${what} (+${Date.now() - t0} ms)`);
  try {
    if (interrupt) Speech.stop();
    Speech.speak(text, {
      ...options,
      onStart: () => {
        note(origin, 'parti');
        onStart?.();
      },
      onDone: () => {
        note(origin, 'finie');
        // `onFinish` : la phrase est allée jusqu'au bout (ni coupée, ni en erreur), contrairement à `onEnd`.
        onFinish?.();
        done();
      },
      onStopped: () => {
        note('coupé', 'arrêtée');
        done();
      },
      onError: () => {
        note('échec', 'en erreur');
        done();
      },
    });
  } catch {
    releaseDuck();
  }
};

// ─── Voix humaine : clips MP3 pré-générés ─────────────────────────────────
// Les phrases du coach sont fabriquées d'avance par une voix neuronale
// (scripts/voice-pack/generate.mjs → assets/voices/, index dans
// lib/voiceClipsIndex.js) et jouées comme des sons. Une phrase est découpée en
// clips par lib/voiceLexicon.js ; si UN morceau manque (nom d'exercice écrit
// par l'utilisateur, durée hors bornes, voix pas encore fabriquée), toute la
// phrase est dite par la voix du téléphone comme avant. Rien de natif : ça
// part en mise à jour OTA.
const CLIP_CACHE_MAX = 40; // lecteurs gardés en mémoire (les plus récents)
const JOB_WATCHDOG_MS = 12000; // une phrase ne bloque jamais la file plus longtemps

const hasPack = (g) => Object.keys(VOICE_CLIPS[g] || {}).length > 0;

// Clés des clips d'une phrase, ou null si elle ne peut pas être entièrement
// dite par la voix humaine choisie.
const clipPlan = (text, g) => {
  const pack = VOICE_CLIPS[g];
  if (!pack) return null;
  const keys = textToClips(text);
  return keys && keys.every((k) => pack[k]) ? keys : null;
};

const clipPlayers = new Map(); // `${voix}:${clé}` → lecteur, du moins au plus récent

const getClipPlayer = (g, key) => {
  // Un lecteur est demandé : une libération programmée juste après une séance
  // (releaseVoiceSoon) ne doit pas retirer ce qu'on s'apprête à jouer.
  clearTimeout(releaseSoonTimer);
  releaseSoonTimer = null;
  const id = `${g}:${key}`;
  let p = clipPlayers.get(id);
  if (p) {
    clipPlayers.delete(id);
    clipPlayers.set(id, p);
    return p;
  }
  try { p = createAudioPlayer(VOICE_CLIPS[g][key]); } catch { return null; }
  clipPlayers.set(id, p);
  if (clipPlayers.size > CLIP_CACHE_MAX) {
    const oldest = clipPlayers.keys().next().value;
    try { clipPlayers.get(oldest).remove(); } catch {}
    clipPlayers.delete(oldest);
  }
  return p;
};

// File des phrases : les clips se jouent l'un APRÈS l'autre, les phrases
// s'enchaînent (comme la file d'attente du moteur TTS). `jobGen` change quand
// on coupe la parole : les rappels d'une file abandonnée se taisent.
const jobs = [];
let jobBusy = false;
let jobGen = 0;
let activePlayer = null;

const runNext = () => {
  if (jobBusy) return;
  const job = jobs.shift();
  if (!job) return;
  jobBusy = true;
  const gen = jobGen;
  let finished = false;
  let watchdog = null;
  const finish = () => {
    if (finished) return;
    finished = true;
    clearTimeout(watchdog);
    if (gen !== jobGen) return;
    jobBusy = false;
    runNext();
  };
  watchdog = setTimeout(finish, JOB_WATCHDOG_MS);
  job(finish);
};

const stopQueue = () => {
  jobGen += 1;
  jobs.length = 0;
  jobBusy = false;
  try { activePlayer?.pause(); } catch {}
  activePlayer = null;
};

// Journal (lib/gameAudioLog.js, Paramètres › Mémoire) : une ligne normale porte comme
// étiquette l'origine de la parole (« coach », « jeu »…), une anomalie porte son
// étiquette d'alerte (« muet », « coupé », « échec »…) et l'origine passe dans le texte.
const logVoice = (origin, tag, what) => logGameAudio(tag, tag === origin ? what : `${origin} · ${what}`);
const shortText = (t) => (String(t).length > 48 ? `${String(t).slice(0, 48)}…` : String(t));
const CLIP_START_CHECK_MS = 250; // un clip qui n'a pas démarré après ça = « muet »

// Joue les clips `keys` à la suite, puis appelle `done`.
const playKeys = (g, keys, gen, done, origin = 'voix') => {
  if (gen !== jobGen) return;
  const [key, ...rest] = keys;
  if (!key) {
    done();
    return;
  }
  const p = getClipPlayer(g, key);
  if (!p) {
    logVoice(origin, 'sans-clip', `clip « ${key} » : pas de lecteur, clip sauté`);
    playKeys(g, rest, gen, done, origin);
    return;
  }
  let seconds = 0;
  try { seconds = Number(p.duration) || 0; } catch {}
  const t0 = Date.now();
  let advanced = false;
  let sub = null;
  let timer = null;
  const advance = (how = 'fini') => {
    if (advanced) return;
    advanced = true;
    clearTimeout(timer);
    try { sub?.remove(); } catch {}
    if (activePlayer === p) activePlayer = null;
    if (how === 'minuterie') {
      let pos = '?';
      try { pos = p.currentTime.toFixed(2); } catch {}
      logVoice(origin, 'coupé', `clip « ${key} » : le lecteur n'a pas dit « fini » en ${Date.now() - t0} ms (position ${pos} s sur ${seconds.toFixed(2)} s), on passe au suivant`); // durée-ok
    } else if (how === 'erreur') {
      logVoice(origin, 'échec', `clip « ${key} » : play() a levé une erreur`);
    }
    playKeys(g, rest, gen, done, origin);
  };
  try {
    sub = p.addListener('playbackStatusUpdate', (status) => {
      if (status?.didJustFinish) advance('fini');
    });
  } catch {}
  timer = setTimeout(() => advance('minuterie'), seconds > 0 ? seconds * 1000 + 300 : 2500);
  activePlayer = p;
  try {
    p.volume = 1;
    p.seekTo(0);
    p.play();
  } catch {
    advance('erreur');
    return;
  }
  setTimeout(() => {
    if (advanced) return;
    try {
      if (!p.playing && p.currentTime < 0.02) {
        logVoice(origin, 'muet', `clip « ${key} » pas parti ${CLIP_START_CHECK_MS} ms après play() (chargé ${p.isLoaded === false ? 'non' : 'oui'})`);
      }
    } catch {}
  }, CLIP_START_CHECK_MS);
};

const sayClips = (keys, g, { onStart, onEnd, origin = 'voix' } = {}) => {
  const id = ++utteranceId;
  clearTimeout(releaseTimer);
  holdDuck();
  releaseTimer = setTimeout(releaseDuck, DUCK_SAFETY_MS);
  jobs.push((finish) => {
    holdDuck();
    clearTimeout(releaseTimer);
    releaseTimer = setTimeout(releaseDuck, DUCK_SAFETY_MS);
    onStart?.();
    const t0 = Date.now();
    playKeys(g, keys, jobGen, () => {
      logVoice(origin, origin, `voix humaine finie (${keys.length} clip${keys.length > 1 ? 's' : ''}, ${Date.now() - t0} ms)`);
      onEnd?.();
      if (id === utteranceId) {
        clearTimeout(releaseTimer);
        releaseTimer = setTimeout(releaseDuck, DUCK_TAIL_MS);
      }
      finish();
    }, origin);
  });
  runNext();
};

// Point d'entrée de toute parole : voix humaine si la phrase est couverte,
// sinon voix du téléphone. Une phrase du téléphone attend la fin des clips en
// cours (jamais deux voix en même temps), mais sans clips en cours elle part
// tout de suite, exactement comme avant.
const speak = (text, g, opts = {}) => {
  // Une nouvelle parole annule la libération programmée après la séance.
  clearTimeout(releaseSoonTimer);
  releaseSoonTimer = null;
  if (opts.interrupt) {
    stopQueue();
    try { Speech.stop(); } catch {}
  }
  const keys = opts.phoneOnly ? null : clipPlan(text, g);
  const origin = opts.origin || 'voix';
  logVoice(
    origin,
    origin,
    `« ${shortText(text)} » → ${keys ? `voix humaine (${keys.length} clip${keys.length > 1 ? 's' : ''})` : 'voix du téléphone'}`
  );
  if (keys) {
    sayClips(keys, g, opts);
    return;
  }
  const options = speakOptions(g);
  if (jobBusy || jobs.length) {
    jobs.push((finish) => say(text, options, { ...opts, onEnd: () => { opts.onEnd?.(); finish(); } }));
    runNext();
    return;
  }
  say(text, options, opts);
};

const silence = () => {
  utteranceId += 1;
  stopQueue();
  try { Speech.stop(); } catch {}
  releaseDuck();
};

// ─── Libération après une séance ──────────────────────────────────────────
// Chaque lecteur expo-audio garde, côté Android, un vrai lecteur (ExoPlayer),
// une session média et un canal audio, TANT QU'on ne le retire pas. Les clips
// de voix (jusqu'à CLIP_CACHE_MAX) et le lecteur « silence » restaient donc en
// vie jusqu'au redémarrage de l'app, séance après séance : une longue séance
// avec le coach en laissait une cinquantaine, inutiles une fois revenu au menu.
// Ils sont recréés au besoin (comme au premier clip d'une séance).
const RELEASE_AFTER_SESSION_MS = 6000; // laisse finir « Terminé ! »

const releaseVoiceNow = () => {
  clearTimeout(releaseSoonTimer);
  releaseSoonTimer = null;
  if (gameFocusHeld) return; // une partie est en cours : on ne retire pas le lecteur « silence »
  releaseDuck();
  for (const p of clipPlayers.values()) {
    try { p.remove(); } catch {}
  }
  clipPlayers.clear();
  activePlayer = null;
  try { duckPlayer?.remove(); } catch {}
  duckPlayer = null;
  // Un mot de jeu dit « prêt » grâce à son clip ne l'est plus : son lecteur vient
  // d'être retiré (les mots chauffés via la voix du téléphone, eux, restent prêts).
  for (const id of [...warmedWords]) {
    const cut = id.indexOf(':');
    if (clipPlan(id.slice(cut + 1), id.slice(0, cut))) warmedWords.delete(id);
  }
};

// À appeler quand l'écran de séance se ferme. Attend la fin de la parole en cours
// (jamais de coupure au milieu de « Terminé ! ») ; toute nouvelle parole ou tout
// nouveau lecteur demandé d'ici là annule la libération.
export const releaseVoiceSoon = (delay = RELEASE_AFTER_SESSION_MS, tries = 6) => {
  clearTimeout(releaseSoonTimer);
  releaseSoonTimer = setTimeout(() => {
    releaseSoonTimer = null;
    if ((jobBusy || jobs.length) && tries > 0) {
      releaseVoiceSoon(2500, tries - 1);
      return;
    }
    releaseVoiceNow();
  }, delay);
};

// Style de parole : 'essential' (« Essentiel », l'info tranchée en 1-2 s,
// PAR DÉFAUT) ou 'motivating' (« Motivant », phrases de coach, au choix).
// Même moment de parole, seule la phrase change (lib/voiceTexts.js).
let style = 'essential';
const STYLES = ['motivating', 'essential'];

export const configureVoiceCoach = ({ enabled: next, gender: nextGender, style: nextStyle, detail: nextDetail } = {}) => {
  if (typeof next === 'boolean') {
    enabled = next;
    if (!next) silence();
    // Repère la voix homme d'avance, pour qu'elle soit prête dès la
    // première phrase de la séance.
    else detectVoices().catch(() => {});
  }
  if (nextGender === 'male' || nextGender === 'female') gender = nextGender;
  if (STYLES.includes(nextStyle)) style = nextStyle;
  if (nextDetail) setVoiceDetail(nextDetail);
};

export const isVoiceCoachEnabled = () => enabled;

// Exemples joués à l'aperçu (fenêtre « Ton coach » des Paramètres), selon le
// style et le niveau d'annonces choisis.
export const STYLE_SAMPLES = {
  motivating: {
    discreet: "Allez, c'est parti !",
    detailed: "Allez, c'est parti ! 20 secondes de travail.",
  },
  essential: {
    discreet: 'Tour 3 sur 8.',
    detailed: 'Tour 3 sur 8. Travail, 20 secondes.',
  },
};

// Prévisualisation : dit un exemple dans le style, le niveau et la voix
// choisis, sans attendre que le round-trip settings→context ait mis à jour
// le module (React state async) — même principe que previewSound pour le volume.
// Renvoie une promesse résolue quand la voix COMMENCE à parler (ou finit, ou
// échoue, ou après 5 s) : la fenêtre « Ton coach » s'en sert pour montrer un
// chargement pendant que le moteur de voix se prépare.
export const previewVoice = ({ gender: g = gender, style: st = style, detail: d = 'discreet' } = {}) =>
  new Promise((resolve) => {
    if (!enabled) {
      resolve();
      return;
    }
    const samples = STYLE_SAMPLES[st] || STYLE_SAMPLES.motivating;
    const timer = setTimeout(resolve, 5000);
    const finish = () => {
      clearTimeout(timer);
      resolve();
    };
    speak(samples[d] || samples.discreet, g, {
      origin: 'aperçu',
      interrupt: true,
      onStart: finish,
      onEnd: finish,
    });
  });

// Phrases courtes, enchaînées si deux repères tombent presque ensemble.
export const speakCoach = (text) => {
  if (!enabled || !text) return;
  speak(text, gender, { origin: 'coach' });
};

// Séance Maison (lib/homeVoiceTexts.js) : toujours la voix du téléphone, pour ne pas mélanger deux
// voix d'une phrase à l'autre (ses phrases n'ont pas encore de clips). Chaque phrase remplace la
// précédente : une annonce dépassée ne s'empile pas. Suit le réglage « coach vocal ».
//
// On garde la dernière phrase et si elle est allée jusqu'au bout : une pause (retour dans l'appli,
// bouton) la coupe, et à la reprise `resumePhoneLine` la redit, sinon la fin de l'annonce est perdue
// (retour du 30/12/2026).
let phoneLine = null; // { text, finished }

export const speakPhone = (text) => {
  if (!enabled || !text) return;
  const line = { text, finished: false };
  phoneLine = line;
  const say = () =>
    speak(text, gender, {
      origin: 'maison',
      phoneOnly: true,
      interrupt: true,
      onFinish: () => {
        line.finished = true;
      },
    });
  if (gender !== 'male' || voicesScanned) {
    say();
    return;
  }
  // La voix d'homme du téléphone n'est pas encore repérée : on la cherche d'abord, et on ne dit
  // rien si la parole a été coupée entre-temps.
  const before = utteranceId;
  scanPhoneVoices().finally(() => {
    if (enabled && utteranceId === before) say();
  });
};

// À la reprise après une pause : redit la dernière phrase seulement si la pause l'a coupée en route
// (une phrase finie ne se répète pas).
export const resumePhoneLine = () => {
  const line = phoneLine;
  if (line && !line.finished) speakPhone(line.text);
};

// À la fermeture de l'écran : plus rien à reprendre.
export const forgetPhoneLine = () => {
  phoneLine = null;
};

// Phrase courte des jeux (« Repos. ») : même voix humaine que le coach, mais
// indépendante du réglage « coach vocal » (le jeu est une voix à lui seul).
// `interrupt` : coupe la parole en cours (un mot crié ne doit jamais attendre
// derrière le précédent).
export const speakGame = (text, g = gender, opts = {}) => {
  if (!text) return;
  speak(text, g === 'male' ? 'male' : 'female', { origin: 'jeu', ...opts });
};

// ─── Préchargement des mots d'un jeu ──────────────────────────────────────
// Un mot écrit par le joueur n'a pas de clip : il est dit par la voix du
// téléphone, dont le tout premier mot se fait attendre (le moteur démarre). Avant
// la partie, on lui fait donc dire chaque mot À VOLUME ZÉRO : le moteur est chaud
// et le vrai premier mot part sans délai. Un mot qui a un clip (voix humaine) a
// son lecteur créé d'avance. On n'utilise pas `say` : pas de baisse de musique.
const WARM_TIMEOUT_MS = 5000; // un moteur muet ne bloque jamais le jeu
const warmedWords = new Set(); // `${voix}:${mot}`, déjà chauffés

const warmId = (word, g) => `${g === 'male' ? 'male' : 'female'}:${word}`;

// Tous ces mots sont-ils déjà prêts ? (rien à attendre)
export const areGameWordsReady = (words, g = gender) =>
  words.every((w) => !String(w || '').trim() || warmedWords.has(warmId(String(w).trim(), g)));

// Prépare les mots, un par un. Renvoie true quand tout est prêt, false si le moteur
// n'a pas répondu à temps (l'appelant laisse alors jouer quand même : la parole ne
// dépend pas de ce préchargement).
export const prepareGameWords = async (words, g = gender) => {
  const who = g === 'male' ? 'male' : 'female';
  try { await scanPhoneVoices(); } catch {} // retrouve la voix « homme » du téléphone
  for (const raw of words) {
    const text = String(raw || '').trim();
    if (!text || warmedWords.has(warmId(text, who))) continue;
    const keys = clipPlan(text, who);
    if (keys) {
      keys.forEach((k) => getClipPlayer(who, k));
      warmedWords.add(warmId(text, who));
      continue;
    }
    const ok = await new Promise((resolve) => {
      let settled = false;
      let timer = null;
      const settle = (value) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        resolve(value);
      };
      timer = setTimeout(() => settle(false), WARM_TIMEOUT_MS);
      try {
        Speech.speak(text, {
          ...speakOptions(who),
          volume: 0,
          onDone: () => settle(true),
          onStopped: () => settle(false),
          onError: () => settle(false),
        });
      } catch {
        settle(false);
      }
    });
    if (!ok) return false;
    warmedWords.add(warmId(text, who));
  }
  return true;
};

// Transforme les repères en une seule phrase, dans le style choisi.
// `ctx` = { prev, cur, mode } : le style Essentiel lit les chiffres
// (tour, temps restant) dans la photo de l'état.
export const cuesToText = (cues, ctx, st = style) => {
  // `crowded` : plusieurs repères dans la même phrase → le style Motivant ne garde que
  // l'information (voir motivatingText), pour ne pas dépasser la durée d'une phase.
  const mctx = { ...ctx, crowded: cues.length > 1 };
  const texts = cues.map((c) => (st === 'essential' ? conciseText(c, ctx) : motivatingText(c, mctx)));
  return texts.filter(Boolean).join(' ');
};

export const speakCues = (cues, ctx) => {
  if (!enabled || !cues?.length) return;
  speakCoach(cuesToText(cues, ctx));
};

// ─── Sauts de phase (bouton Skip) ─────────────────────────────────────────
// Chaque appui sur Skip change de phase, donc faisait annoncer la phase d'arrivée, et ces
// annonces s'EMPILENT dans la file : retrouver sa place dans un MIX après un Reset en sautant
// dix phases d'affilée faisait parler le coach pendant une minute, sur des phases déjà
// dépassées (retour de l'utilisateur en salle, 24/11/2026). Règles :
//  - tout appui sur Skip coupe tout de suite ce qui se dit ou attend (c'est périmé) ;
//  - un saut isolé est annoncé normalement, par le tick qui suit (aucun délai) ;
//  - dès qu'un saut suit le précédent de moins de SKIP_CHAIN_MS, on est en train d'enchaîner :
//    le coach se tait pendant toute la série, puis annonce UNIQUEMENT la phase où l'on
//    atterrit (changement de phase, bloc, tours restants), jamais les repères de séance
//    (moitié, bientôt fini, passage dur…) qui auraient été traversés en route.
const SKIP_CHAIN_MS = 1200;
const SKIP_SETTLE_MS = 700;
const LANDING_CUE = /^(work|rest|last_round|block_start|last_block_start|next_block|remaining_)/;
let skipBurst = null; // { base, mode, timer } pendant une série de sauts
let lastSkipAt = 0;
let lastSnapshot = null; // dernière photo du moteur vue par tickVoiceCoach
// Juste après un saut, le prochain tick ne dit que la phase d'arrivée (pas « moitié de la
// séance » ni « bien parti » pour un repère traversé en route).
let landingOnly = false;

const clearSkipBurst = () => {
  if (skipBurst) clearTimeout(skipBurst.timer);
  skipBurst = null;
  lastSkipAt = 0;
  landingOnly = false;
};

const settleSkip = () => {
  const burst = skipBurst;
  skipBurst = null;
  landingOnly = false;
  const cur = lastSnapshot;
  if (!burst || !enabled || !cur || cur.isComplete) return;
  const cues = decideCues(burst.base, cur, { mode: burst.mode }).filter((c) => LANDING_CUE.test(c));
  if (cues.length) speakCues(cues, { prev: burst.base, cur, mode: burst.mode });
};

// À appeler à CHAQUE saut effectif (après le seek). `prevSnapshotRef` = celui de tickVoiceCoach.
export const noteVoiceSkip = (prevSnapshotRef, mode) => {
  if (!enabled) return;
  const now = Date.now();
  const chaining = !!skipBurst || now - lastSkipAt < SKIP_CHAIN_MS;
  lastSkipAt = now;
  landingOnly = true;
  silence();
  if (!chaining) return;
  if (!skipBurst) skipBurst = { base: prevSnapshotRef.current, mode, timer: null };
  clearTimeout(skipBurst.timer);
  skipBurst.timer = setTimeout(settleSkip, SKIP_SETTLE_MS);
};

// Coupe tout ce que le coach dit ou garde en attente, et oublie une série de sauts en cours
// (Reset : on recommence, rien de ce qui était prévu n'a plus de sens).
export const cutVoice = () => {
  clearSkipBurst();
  silence();
};

// Point d'entrée par tick depuis l'écran Running : compare deux photos de
// l'état du moteur, dit ce qu'il faut dire. `prevSnapshotRef` est tenu par
// l'appelant (une ref React) pour survivre aux re-renders sans state.
export const tickVoiceCoach = (prevSnapshotRef, state, elapsed, mode) => {
  const cur = voiceSnapshot(state, elapsed);
  lastSnapshot = cur;
  // Série de sauts en cours : on ne dit rien de ce qu'on traverse. Le repère suit le moteur
  // pour que le prochain tick compare avec l'endroit où l'on est ; l'annonce de la phase où
  // l'on atterrit est faite par settleSkip, une fois les appuis terminés.
  if (skipBurst) {
    prevSnapshotRef.current = cur;
    return;
  }
  const prev = prevSnapshotRef.current;
  // Sans photo précédente, decideCues ne répond qu'au tout premier instant
  // d'un MIX (annonce du premier bloc).
  if (enabled) {
    let cues = decideCues(prev, cur, { mode });
    if (landingOnly) {
      cues = cues.filter((c) => LANDING_CUE.test(c));
      landingOnly = false;
    }
    if (cues.length) speakCues(cues, { prev, cur, mode });
  }
  prevSnapshotRef.current = cur;
};

// Fin de séance : phrase dédiée, indépendante du tick (l'écran l'appelle une
// seule fois, au moment de state.isComplete).
export const speakEnd = () =>
  speakCoach(style === 'essential' ? conciseText('end', { cur: {} }) : pickText('end'));

export const resetCoachForNewSession = () => {
  clearSkipBurst();
  lastSnapshot = null;
  resetVoiceMemory();
};

export const stopVoiceCoach = () => {
  clearSkipBurst();
  silence();
};
