import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { usePathname } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, { useAnimatedStyle, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';

import AppIcon from './AppIcon';
import PressTap from './PressTap';
import CarriedBlockSheet from './CarriedBlockSheet';
import { fonts } from '../../lib/fonts';
import { easeImpact } from '../../lib/animations';
import { useCarriedBlock } from '../../hooks/useCarriedBlock';
import { getCachedPremium, loadIsPremium, subscribePremium } from '../../lib/premium';
import { refreshCarried } from '../../lib/carriedBlock';
import {
  DOT_DIM_MS,
  LABEL_AFTER_CLOSE_MS,
  LABEL_IDLE_MS,
  PILL_DOT_SIZE,
  PILL_RAISED_FRACTION,
  isPillHiddenRoute,
  isPillRaisedRoute,
  nextStage,
  pillExpandedWidth,
  pillSubText,
} from '../../lib/carriedBlockShape';

const SIDE = 16;
const DIM_OPACITY = 0.5;

/**
 * La pastille du bloc emporté (demande du 11/12/2026) : un bloc du Planning qu'on garde avec soi
 * sur tous les écrans, en bas à droite. Montée UNE fois à la racine (app/_layout.js).
 *
 *  1. l'épingle seule — plus discrète après un moment sans y toucher ;
 *  2. un toucher : elle se déplie (nom du bloc, « 7 exos · jeudi »), et se replie sur l'épingle après 10 s ;
 *  3. un toucher sur le nom : la fiche s'ouvre (CarriedBlockSheet) ; en la fermant on retrouve l'étape 2.
 *
 * Premium seulement (porte 'planning.carry', lib/premiumFeatures.js). Cachée sur le Profil, les
 * Paramètres, dans le Planning lui-même (la fiche du bloc y est déjà), à la fin de séance et sur les
 * écrans d'accueil d'une nouvelle personne ; PRÉSENTE pendant le décompte et la séance (au centre,
 * au-dessus des commandes) (lib/carriedBlockShape.js). Disparaît quand l'application est fermée.
 */
export default function CarriedBlockPill() {
  const { carried, planningInView } = useCarriedBlock();
  const pathname = usePathname();
  const insets = useSafeAreaInsets();
  const { width: winW, height: winH } = useWindowDimensions();

  // Statut lu dans lib/premium.js (copie partagée), pas via hooks/usePremium : ce hook s'appuie sur
  // useFocusEffect, qui n'a pas de sens hors d'un écran (même choix que MixPauseGate).
  const [isPremium, setIsPremium] = useState(getCachedPremium() === true);
  useEffect(() => {
    let alive = true;
    loadIsPremium().then((v) => alive && setIsPremium(v === true));
    const off = subscribePremium((v) => setIsPremium(v === true));
    return () => {
      alive = false;
      off();
    };
  }, []);

  const [stage, setStage] = useState('dot');
  const [dim, setDim] = useState(false);
  // Vrai quand le nom vient de réapparaître parce qu'on a fermé la fiche : il se replie alors plus vite.
  const [afterClose, setAfterClose] = useState(false);

  const visible = !!carried && isPremium && !planningInView && !isPillHiddenRoute(pathname);
  const blockId = carried?.blockId;

  // Elle repart de l'épingle à chaque réapparition (autre écran, autre bloc).
  useEffect(() => {
    if (!visible) return;
    setStage('dot');
    setDim(false);
    setAfterClose(false);
  }, [visible, blockId]);

  // Sans interaction : le nom se replie après 10 s (3 s si on vient de fermer la fiche) ; l'épingle
  // seule devient discrète après 8 s.
  useEffect(() => {
    if (!visible || stage === 'card') return undefined;
    const t =
      stage === 'label'
        ? setTimeout(
            () => setStage((s) => nextStage(s, 'idle')),
            afterClose ? LABEL_AFTER_CLOSE_MS : LABEL_IDLE_MS
          )
        : setTimeout(() => setDim(true), DOT_DIM_MS);
    return () => clearTimeout(t);
  }, [visible, stage, afterClose]);

  const maxW = Math.max(PILL_DOT_SIZE + 60, winW - SIDE * 2);
  const sub = carried ? pillSubText(carried.count, carried.dayLong) : '';
  const expandedW = carried ? pillExpandedWidth(carried.name, sub, maxW) : PILL_DOT_SIZE;

  const width = useSharedValue(PILL_DOT_SIZE);
  const textOpacity = useSharedValue(0);
  const alpha = useSharedValue(1);
  const expanded = stage !== 'dot';
  useEffect(() => {
    width.value = withTiming(expanded ? expandedW : PILL_DOT_SIZE, { duration: 300, easing: easeImpact });
    textOpacity.value = expanded
      ? withDelay(120, withTiming(1, { duration: 220 }))
      : withTiming(0, { duration: 120 });
  }, [expanded, expandedW, width, textOpacity]);
  useEffect(() => {
    alpha.value = withTiming(dim && stage === 'dot' ? DIM_OPACITY : 1, { duration: 600 });
  }, [dim, stage, alpha]);

  const shellStyle = useAnimatedStyle(() => ({ width: width.value, opacity: alpha.value }));
  const textStyle = useAnimatedStyle(() => ({ opacity: textOpacity.value }));

  const press = useCallback(() => {
    setDim(false);
    setAfterClose(false);
    setStage((s) => nextStage(s, 'tap'));
    // Met le nom et le nombre d'exercices à jour (bloc renommé, déplacé, supprimé depuis).
    refreshCarried();
  }, []);

  const closeCard = useCallback(() => {
    setAfterClose(true);
    setStage((s) => nextStage(s, 'closeCard'));
  }, []);

  if (!visible || !carried) return null;

  // Sur l'écran de séance : centrée, au-dessus des commandes ; ailleurs : en bas à droite.
  const layerPlace = isPillRaisedRoute(pathname)
    ? { left: 0, right: 0, alignItems: 'center', bottom: Math.round(winH * PILL_RAISED_FRACTION) }
    : { bottom: insets.bottom + 28 };

  return (
    <>
      <View pointerEvents="box-none" style={[styles.layer, layerPlace]}>
        <Animated.View style={[styles.shell, shellStyle]}>
          <PressTap
            tapScale={0.97}
            onPress={press}
            accessibilityLabel={
              stage === 'dot'
                ? `Bloc emporté : ${carried.name}`
                : `Ouvrir le bloc ${carried.name}, ${sub}`
            }
            containerStyle={styles.hit}
            style={styles.pressInner}
          >
            <View style={styles.iconBox}>
              <AppIcon name="pin" size={20} color="#FFFFFF" />
            </View>
            <Animated.View style={[styles.texts, textStyle]} pointerEvents="none">
              <Text style={styles.name} numberOfLines={1}>
                {carried.name}
              </Text>
              <Text style={styles.sub} numberOfLines={1}>
                {sub}
              </Text>
            </Animated.View>
          </PressTap>
        </Animated.View>
      </View>

      {stage === 'card' && winH > 0 && (
        <CarriedBlockSheet screenH={winH} carried={carried} onClose={closeCard} />
      )}
    </>
  );
}

const styles = StyleSheet.create({
  layer: {
    position: 'absolute',
    right: SIDE,
    zIndex: 80,
    alignItems: 'flex-end',
  },
  shell: {
    height: PILL_DOT_SIZE,
    borderRadius: PILL_DOT_SIZE / 2,
    overflow: 'hidden',
    backgroundColor: 'rgba(14,14,14,0.94)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.14)',
    boxShadow: '0 8px 24px rgba(0,0,0,0.45)',
  },
  hit: { height: '100%' },
  pressInner: {
    height: '100%',
    flexDirection: 'row',
    alignItems: 'center',
  },
  iconBox: {
    width: PILL_DOT_SIZE - 2,
    height: PILL_DOT_SIZE - 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  texts: {
    flexShrink: 1,
    paddingRight: 16,
    justifyContent: 'center',
  },
  name: {
    fontFamily: fonts.sansBold,
    fontSize: 15,
    lineHeight: 19,
    color: '#FFFFFF',
  },
  sub: {
    fontFamily: fonts.monoRegular,
    fontSize: 11,
    lineHeight: 14,
    color: 'rgba(255,255,255,0.55)',
  },
});
