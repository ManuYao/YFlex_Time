import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import Reveal from '../common/Reveal';
import RollText from '../common/RollText';
import useStill from '../../hooks/useStill';
import { arrivalGroup, whenCalm, whenRevealed } from '../../lib/calmFrames';
import { MOTION, staggerDelay } from '../../lib/motionRules';

// Effets du Profil, style « Ta couleur » (08/12/2026, demande : « c'est important le visuel et il
// faut que ce soit agréable »). Que des effets JOUÉS UNE FOIS (arrivée des tuiles, chiffres qui
// défilent) : aucune boucle, rien qui tourne en fond (batterie). Tout passe par transform/opacity.
// « Réduire les animations » (Android) ou le mode allégé coupé (niveau 2, téléphone chaud ou
// batterie faible) : tout s'affiche directement à sa place, sans mouvement.

// Lot 4 (09/12/2026) : les valeurs d'arrivée et la lecture de « Réduire les animations » + mode allégé
// vivent maintenant dans lib/motionRules.js, hooks/useStill.js et components/common/Reveal.js, pour que
// TOUTE l'app ait le même rythme que le Profil (la référence). Ce fichier garde ses anciens noms.
export const REVEAL_BASE_MS = MOTION.enter.base;
export const REVEAL_STEP_MS = MOTION.enter.step;

/** Vrai = pas d'effet (réduire les animations, ou mode allégé au niveau « coupé »). */
export const useProfileStill = useStill;

/** Moment où la tuile n° `index` commence à arriver (ms). */
export const revealDelay = (index) => staggerDelay(index);

/**
 * Tuile qui arrive : elle monte de quelques pixels en apparaissant. Jouée au montage seulement
 * (donc aussi à chaque changement de rubrique, qui remonte son contenu).
 */
export const ProfileReveal = Reveal;

/**
 * Joue un petit effet d'arrivée UNE fois (barres, avatar, reflet…) quand l'écran est révélé, pas au montage : monté derrière le
 * squelette, son horloge tournait pendant le montage lourd et l'effet était fini quand on le voyait (retour du 09/12/2026 :
 * « tous les composants de la page ne prennent pas leur temps »). Même file que CountUpText : ordre 2, après la fonte du
 * squelette et la cascade ; les effets montés ensemble partent ensemble (chacun garde son propre décalage `withDelay`).
 * `claim` = durée (ms) pendant laquelle l'effet tient la scène. Rien en mode immobile (les valeurs de départ sont déjà finales).
 */
export function useArrivalPlay(play, claim = 1000) {
  const still = useProfileStill();
  useEffect(() => {
    if (still) return undefined;
    return whenCalm(play, { order: 2, claim, group: arrivalGroup(2) });
    // Joué une fois au montage de l'effet.
  }, [still]);
}

const easeOut = (k) => 1 - Math.pow(1 - k, 3);

// Les réglages de MISE EN PAGE d'un style de texte (largeur mini, alignement, marges) vont sur la boîte du
// compteur ; le reste (police, taille, couleur, hauteur de ligne) va sur chaque colonne du rouleau : sinon
// chaque chiffre prendrait la largeur mini du nombre entier (ex. `minWidth: 56` du niveau).
const BOX_KEYS = new Set([
  'minWidth', 'width', 'maxWidth', 'alignSelf', 'flex', 'flexGrow', 'flexShrink', 'flexBasis',
  'margin', 'marginTop', 'marginBottom', 'marginLeft', 'marginRight', 'marginHorizontal', 'marginVertical',
]);
const TEXT_ALIGN_TO_ITEMS = { center: 'center', right: 'flex-end', left: 'flex-start' };

function splitNumberStyle(flat) {
  const box = {};
  const text = {};
  Object.keys(flat).forEach((k) => {
    if (BOX_KEYS.has(k)) box[k] = flat[k];
    else if (k !== 'textAlign') text[k] = flat[k];
  });
  if (TEXT_ALIGN_TO_ITEMS[flat.textAlign]) box.alignItems = TEXT_ALIGN_TO_ITEMS[flat.textAlign];
  return { box, text };
}

// Même objet d'un rendu à l'autre tant que le style ne change pas : les colonnes du rouleau (mémoïsées) ne se refont pas.
function useNumberStyle(style) {
  const ref = useRef(null);
  const flat = StyleSheet.flatten(style) || {};
  const key = JSON.stringify(flat);
  if (!ref.current || ref.current.key !== key) ref.current = { key, ...splitNumberStyle(flat) };
  return ref.current;
}

/**
 * Chiffre qui défile jusqu'à sa valeur (0 → 87) à son ARRIVÉE (E7). Si la valeur change plus tard (nouvelles
 * données), il ROULE vers la nouvelle valeur (compteur à rouleau E26, validé le 09/12/2026 : l'ancien chiffre
 * monte et s'efface, le nouveau arrive du bas) au lieu de redéfiler. Dessiné par RollText : pendant l'arrivée,
 * chaque valeur intermédiaire est posée d'emblée (même `rollKey`) ; seul un changement après l'arrivée roule.
 */
// `order` : 2 = petit effet (après la cascade) ; 1 = part AVEC la cascade des blocs (le chiffre du niveau, premier bloc).
export function CountUpText({ value, delay = 0, duration: fixedDuration, order = 2, format, style }) {
  const still = useProfileStill();
  const target = Number.isFinite(value) ? Math.round(value) : 0;
  const fromRef = useRef(still ? target : 0);
  const [shown, setShown] = useState(fromRef.current);
  // Arrivé = le défilement d'arrivée est fini (ou n'avait pas lieu d'être) : un changement ensuite roule.
  const arrived = useRef(false);
  const [rollKey, setRollKey] = useState(0);
  const numberStyle = useNumberStyle(style);

  useEffect(() => {
    const from = fromRef.current;
    if (still || from === target) {
      fromRef.current = target;
      arrived.current = true;
      setShown(target);
      return undefined;
    }
    if (arrived.current) {
      fromRef.current = target;
      setRollKey((k) => k + 1);
      setShown(target);
      return undefined;
    }
    // Petit écart = défilement court ; jamais plus d'une seconde.
    // `duration` (facultatif) : imposée par l'appelant, pour que le chiffre finisse avec l'effet qui l'accompagne.
    const duration = fixedDuration ?? Math.min(1000, 420 + Math.abs(target - from) * 30);
    let raf = null;
    let start = null;
    const step = (t) => {
      if (start == null) start = t;
      const k = Math.min(1, (t - start) / duration);
      const v = Math.round(from + (target - from) * easeOut(k));
      fromRef.current = v;
      setShown(v);
      if (k < 1) raf = requestAnimationFrame(step);
      else arrived.current = true;
    };
    // Une fois l'écran révélé (file des effets d'arrivée, ordre 2 : après la fonte du squelette et la cascade) ; les
    // chiffres montés ensemble partent ensemble. Avant, ils défilaient derrière le squelette, déjà finis quand on les voyait.
    let timer = null;
    const stop = whenRevealed(
      () => {
        timer = setTimeout(() => {
          raf = requestAnimationFrame(step);
        }, delay);
      },
      { order, claim: delay + duration, group: arrivalGroup(order) }
    );
    return () => {
      stop();
      clearTimeout(timer);
      if (raf != null) cancelAnimationFrame(raf);
    };
  }, [target, still]);

  return (
    <View style={numberStyle.box}>
      <RollText text={format ? format(shown) : String(shown)} rollKey={rollKey} style={numberStyle.text} />
    </View>
  );
}
