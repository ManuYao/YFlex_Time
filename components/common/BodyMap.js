import { memo } from 'react';
import { Pressable, View } from 'react-native';
import Svg, { G, Path } from 'react-native-svg';

import { BODY_OUTLINE, BODY_PARTS, BODY_VIEWBOX } from '../../lib/bodyMapPaths';
import { BODY_OUTLINE_FEMALE, BODY_PARTS_FEMALE, BODY_VIEWBOX_FEMALE } from '../../lib/bodyMapPathsFemale';
import { HIT_CELL, HIT_GRID, HIT_LETTERS } from '../../lib/bodyMapHit';
import { HIT_GRID_FEMALE } from '../../lib/bodyMapHitFemale';
import useBodyGender from '../../hooks/useBodyGender';
import { groupOfSlug, hitGroupAt, toViewBoxPoint } from '../../lib/bodyMap';
import { getCategory } from '../../lib/exercises';

// Couleurs du corps au repos : sombres, juste au-dessus du fond de la feuille
// (#0A0A0A), pour que seul ce qui est choisi ressorte. Un muscle se distingue
// un peu de ce qui n'en est pas (tête, mains, pieds, genoux, avant-bras), qui
// n'est pas touchable. Hex opaques uniquement : react-native-svg ignore
// l'alpha d'un rgba() (piège n° 12 de CLAUDE.md).
const MUSCLE_IDLE = '#2C2C37';
const MUSCLE_STROKE = '#0A0A0A';
const NEUTRAL_FILL = '#18181F';
const OUTLINE = '#3A3A46';

// La place prise à l'écran est la même pour les deux corps (proportions de celui d'homme) : celui de
// femme, plus élancé, est centré dedans. Aucun écran n'a à changer sa mise en page.
const [, , VB_W, VB_H] = BODY_VIEWBOX.front.split(' ').map(Number);
export const BODY_RATIO = VB_H / VB_W;

const DRAWINGS = {
  homme: { viewBox: BODY_VIEWBOX, parts: BODY_PARTS, outline: BODY_OUTLINE, hit: HIT_GRID },
  // `tintedHair` : son chignon afro (zones « hair… ») prend la teinte du contour, pour se lire en petit.
  femme: { viewBox: BODY_VIEWBOX_FEMALE, parts: BODY_PARTS_FEMALE, outline: BODY_OUTLINE_FEMALE, hit: HIT_GRID_FEMALE, tintedHair: true },
};

/**
 * Une silhouette (face ou dos). `selected` = ids de groupes allumés (dans la
 * couleur de leur groupe), `onToggle(groupId)` au toucher d'une zone. Rien
 * d'animé : un simple changement de couleur, la vibration vient de l'appelant.
 * Sans `onToggle`, le corps ne se touche pas (il montre seulement).
 *
 * `fills` (facultatif) = une couleur imposée par groupe (séance Maison, stats) ;
 * `idle` = la couleur d'un muscle au repos ; `stroke` = le trait entre les muscles,
 * à la couleur du fond de la page. `neutral` = ce qui n'est pas un muscle, `edge` = le contour.
 * Le corps (homme ou femme) suit le réglage de la personne (hooks/useBodyGender.js) ; `gender` l'impose
 * (écrans où l'on choisit).
 *
 * Le toucher n'est PAS confié à react-native-svg (ses tests d'appui sur des
 * petites zones ratent souvent, 08/11/2026) : tout le dessin est un seul
 * Pressable, et le groupe touché se lit dans la carte des touchers
 * (lib/bodyMapHit.js, avec tolérance autour des muscles).
 */
function BodyMap({
  side = 'front',
  height,
  selected = [],
  onToggle,
  fills,
  idle = MUSCLE_IDLE,
  stroke = MUSCLE_STROKE,
  neutral = NEUTRAL_FILL,
  edge = OUTLINE,
  gender,
}) {
  const chosen = useBodyGender();
  const body = DRAWINGS[gender || chosen] || DRAWINGS.homme;
  const width = height / BODY_RATIO;
  const onPress = (e) => {
    const { locationX, locationY } = e.nativeEvent;
    const p = toViewBoxPoint(body.viewBox[side], width, height, locationX, locationY);
    if (!p) return;
    const group = hitGroupAt(body.hit[side], HIT_CELL, HIT_LETTERS, p.x, p.y);
    if (group) onToggle?.(group);
  };
  const colorOf = (group) => {
    if (!group) return neutral;
    if (fills?.[group]) return fills[group];
    return selected.includes(group) ? getCategory(group).color : idle;
  };
  const label = side === 'front' ? 'Corps vu de face' : 'Corps vu de dos';
  const drawing = (
    <View pointerEvents="none">
      <Svg width={width} height={height} viewBox={body.viewBox[side]}>
        {body.parts[side].map((part) => {
          const fill = body.tintedHair && part.slug.startsWith('hair') ? edge : colorOf(groupOfSlug(part.slug));
          return (
            <G key={part.slug}>
              {part.d.map((d, i) => (
                <Path key={i} d={d} fill={fill} stroke={stroke} strokeWidth={3} />
              ))}
            </G>
          );
        })}
        <Path d={body.outline[side]} fill="none" stroke={edge} strokeWidth={4} />
      </Svg>
    </View>
  );
  if (!onToggle) {
    return (
      <View style={{ width, height }} accessible accessibilityLabel={label}>
        {drawing}
      </View>
    );
  }
  return (
    <Pressable onPress={onPress} style={{ width, height }} accessibilityRole="button" accessibilityLabel={label}>
      {drawing}
    </Pressable>
  );
}

export default memo(BodyMap);
