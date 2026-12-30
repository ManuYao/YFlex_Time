import { useCallback, useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  FlatList,
  InteractionManager,
  StyleSheet,
  useWindowDimensions,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import AsyncStorage from '@react-native-async-storage/async-storage';

import GradientBackground from '../components/common/GradientBackground';
import TickRing from '../components/common/TickRing';
import Button from '../components/common/Button';
import MaxLoadSheet from '../components/common/MaxLoadSheet';
import OnboardingGender from '../components/screens/OnboardingGender';
import OnboardingMaxLoad from '../components/screens/OnboardingMaxLoad';
import OnboardingSetup from '../components/screens/OnboardingSetup';
import { fonts } from '../lib/fonts';
import { useUiScale, useUsableHeight, scaled } from '../lib/responsive';
import { useHaptic } from '../hooks/useHaptic';
import PermissionPrimer from '../components/common/PermissionPrimer';
import { shouldShowPermissionPrimer } from '../lib/permissionPrimer';
import { markAppReady } from '../lib/appReady';
import { markGamesNudgeNewUser } from '../lib/gamesNudge';
import { loadMaxLoad, saveMaxLoad } from '../lib/maxLoad';
import { stepMaxLoad } from '../lib/maxLoadShape';
import { useBodyGenderChoice } from '../hooks/useBodyGender';
import { chooseBodyGender, getBodyGenderState, markBodyGenderAsked } from '../lib/bodyGender';

const SLIDES = [
  {
    id: 'welcome',
    tag: 'BIENVENUE',
    title: 'FLEX',
    subtitle: 'TIMER',
    description: 'Le chronomètre sportif pensé pour tes vrais entraînements.',
    bgColors: ['#1A1A1A', '#0A0A0A', '#000000'],
    textMode: 'light',
  },
  {
    id: 'modes',
    tag: '5 MODES',
    title: 'AMRAP',
    subtitle: 'EMOM · TABATA · BASIC · MIX',
    description: 'Du HIIT pur au WOD CrossFit, chaque format est pris en charge avec sa logique propre.',
    bgColors: ['#FF5454', '#B81818', '#4A0606'],
    textMode: 'light',
  },
  {
    id: 'custom',
    tag: 'PERSONNALISE',
    title: 'TON',
    subtitle: 'TEMPO',
    description: 'Paramètre chaque timer à la seconde près. Crée ton MIX pour enchaîner plusieurs phases.',
    bgColors: ['#1FC777', '#047442', '#022A18'],
    textMode: 'light',
  },
  // Femme ou homme (components/screens/OnboardingGender.js) : le corps montré dans toute l'app.
  // Sans réponse : homme, et la question revient une fois par mois (lib/bodyGenderShape.js).
  {
    id: 'gender',
    bgColors: ['#2A2A35', '#14141A', '#000000'],
    textMode: 'light',
  },
  // Étape de réglages guidés (components/screens/OnboardingSetup.js) : ambiance
  // de saison, coach, vibrations, mode pluie. « PASSER » et « Garder les
  // réglages par défaut » sautent à la dernière page sans rien changer.
  {
    id: 'setup',
    tag: 'TES RÉGLAGES',
    bgColors: ['#2A2A35', '#14141A', '#000000'],
    textMode: 'light',
  },
  // Charge maximale (components/screens/OnboardingMaxLoad.js) : un seul chiffre, facultatif.
  {
    id: 'maxload',
    tag: 'TA CHARGE MAXIMALE',
    bgColors: ['#2A2A35', '#14141A', '#000000'],
    textMode: 'light',
  },
  {
    id: 'ready',
    tag: 'PRÊT ?',
    title: "C'EST",
    subtitle: 'PARTI',
    description: 'Aucun compte requis. Lance ton premier chrono dès maintenant.',
    bgColors: ['#FFC933', '#E08500', '#5C2E00'],
    textMode: 'dark',
  },
];

export default function Onboarding() {
  const router = useRouter();
  // Premier écran d'un nouvel utilisateur : l'intro de démarrage peut se refermer dessus.
  useEffect(() => {
    const task = InteractionManager.runAfterInteractions(() => markAppReady());
    return () => task.cancel?.();
  }, []);
  const haptic = useHaptic();
  const flatListRef = useRef(null);
  const [index, setIndex] = useState(0);
  const [primer, setPrimer] = useState(false);
  // Largeur relue en direct : en multi-fenetres l'utilisateur redimensionne
  // pendant que l'app tourne, une largeur figee au demarrage desynchroniserait
  // le carrousel (mauvaise page detectee, slides mal calees).
  const { width: screenW, height: screenH } = useWindowDimensions();
  const ui = useUiScale();
  // L'anneau cède de la hauteur sur un écran court : tout le texte de la page reste visible.
  const usable = useUsableHeight();
  const ringFull = scaled(280, ui);
  const ring = Math.round(Math.min(ringFull, Math.max(180, usable * 0.4)));
  const inRing = ring / ringFull;

  const slide = SLIDES[index];
  const isLast = index === SLIDES.length - 1;
  const bodyChoice = useBodyGenderChoice();
  // Sur la page « Femme ou homme », le bouton dit « Plus tard » tant que rien n'est choisi.
  const isLater = slide.id === 'gender' && !bodyChoice;
  const isDark = slide.textMode === 'dark';
  const textColor = isDark ? '#0A0A0A' : '#FFFFFF';
  const mutedColor = isDark ? 'rgba(10,10,10,0.55)' : 'rgba(255,255,255,0.65)';
  const dimColor = isDark ? 'rgba(10,10,10,0.20)' : 'rgba(255,255,255,0.20)';

  // Charge maximale : `maxRef` = la valeur du moment (les crans d'un doigt maintenu la lisent sans
  // attendre l'affichage), `storedMaxRef` = ce qui est déjà noté. Écrite une seule fois, dans `finish`.
  const [maxKg, setMaxKg] = useState(null);
  const [maxSheet, setMaxSheet] = useState(false);
  const maxRef = useRef(null);
  const storedMaxRef = useRef(null);
  const setMax = useCallback((kg) => {
    maxRef.current = kg;
    setMaxKg(kg);
  }, []);
  useEffect(() => {
    let alive = true;
    loadMaxLoad().then((entry) => {
      if (!alive || !entry) return;
      storedMaxRef.current = entry.kg;
      if (maxRef.current == null) setMax(entry.kg);
    });
    return () => {
      alive = false;
    };
  }, [setMax]);
  const stepMax = useCallback(
    (dir) => {
      const next = stepMaxLoad(maxRef.current, dir);
      if (next === maxRef.current) return false;
      setMax(next);
      return true;
    },
    [setMax]
  );
  const openMaxSheet = useCallback(() => setMaxSheet(true), []);

  const goNext = () => {
    haptic.light();
    if (isLast) return finish();
    flatListRef.current?.scrollToIndex({ index: index + 1, animated: true });
  };

  const skip = () => {
    haptic.selection();
    // « PASSER » sur la page de la charge maximale : ce qui vient d'y être réglé n'est pas noté.
    if (slide.id === 'maxload') setMax(storedMaxRef.current);
    flatListRef.current?.scrollToIndex({ index: SLIDES.length - 1, animated: true });
  };

  const finish = async () => {
    if (primer) return;
    haptic.success();
    try {
      await AsyncStorage.setItem('flexTimer_onboarded', '1');
    } catch {}
    if (maxRef.current !== storedMaxRef.current) {
      await saveMaxLoad(maxRef.current);
      storedMaxRef.current = maxRef.current;
    }
    // Femme ou homme sans réponse : la question reviendra dans un mois, pas dès l'accueil.
    if (!getBodyGenderState().choice) await markBodyGenderAsked();
    // Nouvelle personne : la proposition des jeux viendra à sa 5ᵉ ouverture (lib/gamesNudge.js).
    await markGamesNudgeNewUser();
    // Page "chrono fiable" (lib/permissionPrimer.js) au lieu de la fenêtre
    // système brute : Android ne la montre que deux fois, on ne la
    // déclenche qu'après un "Activer" sur notre page.
    if (await shouldShowPermissionPrimer('onboarding')) {
      setPrimer(true);
      return;
    }
    router.replace('/home');
  };

  const handleMomentumEnd = (e) => {
    const i = Math.round(e.nativeEvent.contentOffset.x / screenW);
    if (i !== index) {
      setIndex(i);
      haptic.selection();
    }
  };

  return (
    <GradientBackground colors={slide.bgColors} textMode={slide.textMode}>
      <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
        <View style={styles.topBar}>
          <View style={styles.topGhost} />
          {!isLast ? (
            <Button
              variant="ghost"
              size="sm"
              tone={slide.textMode}
              label="PASSER"
              labelStyle={styles.skip}
              onPress={skip}
            />
          ) : (
            <View style={styles.topGhost} />
          )}
        </View>

        <FlatList
          ref={flatListRef}
          data={SLIDES}
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          onMomentumScrollEnd={handleMomentumEnd}
          keyExtractor={(item) => item.id}
          getItemLayout={(_, i) => ({
            length: screenW,
            offset: screenW * i,
            index: i,
          })}
          renderItem={({ item, index: i }) => {
            if (item.id === 'gender') {
              return <OnboardingGender width={screenW} value={bodyChoice} onPick={chooseBodyGender} />;
            }
            if (item.id === 'setup') {
              return <OnboardingSetup width={screenW} onSkip={skip} />;
            }
            if (item.id === 'maxload') {
              return <OnboardingMaxLoad width={screenW} kg={maxKg} onStep={stepMax} onType={openMaxSheet} />;
            }
            const slideIsDark = item.textMode === 'dark';
            const slideText = slideIsDark ? '#0A0A0A' : '#FFFFFF';
            const slideMuted = slideIsDark ? 'rgba(10,10,10,0.55)' : 'rgba(255,255,255,0.65)';
            const slideDim = slideIsDark ? 'rgba(10,10,10,0.20)' : 'rgba(255,255,255,0.20)';
            const slideBody = slideIsDark ? 'rgba(10,10,10,0.75)' : 'rgba(255,255,255,0.80)';

            return (
              <View style={[styles.slide, { width: screenW }]}>
                <Text style={[styles.tag, { color: slideMuted }]}>{item.tag}</Text>

                <View
                  style={[
                    styles.ringWrap,
                    { width: ring, height: ring, marginBottom: scaled(32, ui) },
                  ]}
                >
                  <TickRing
                    progress={(i + 1) / SLIDES.length}
                    size={ring}
                    colorActive={slideText}
                    colorInactive={slideDim}
                  />
                  <View style={styles.ringCenter} pointerEvents="none">
                    <Text
                      style={[
                        styles.title,
                        {
                          color: slideText,
                          fontSize: scaled(item.title.length > 4 ? 72 : 92, ui) * inRing,
                          lineHeight: scaled(item.title.length > 4 ? 72 : 92, ui) * inRing,
                        },
                      ]}
                    >
                      {item.title}
                    </Text>
                    <Text
                      style={[
                        styles.subtitle,
                        {
                          color: slideMuted,
                          fontSize: item.subtitle.length > 12 ? 10 : 14,
                          letterSpacing: item.subtitle.length > 12 ? 2 : 0.7,
                        },
                      ]}
                    >
                      {item.subtitle}
                    </Text>
                  </View>
                </View>

                <Text style={[styles.description, { color: slideBody }]}>
                  {item.description}
                </Text>

                {item.id === 'welcome' && (
                  <View style={[styles.betaBadge, { backgroundColor: slideDim }]}>
                    <Text style={[styles.betaBadgeText, { color: slideMuted }]}>VERSION BÊTA</Text>
                  </View>
                )}
              </View>
            );
          }}
        />

        <View style={styles.bottom}>
          <View style={styles.dots}>
            {SLIDES.map((s, i) => (
              <View
                key={s.id}
                style={[
                  styles.dot,
                  {
                    width: i === index ? 28 : 5,
                    backgroundColor:
                      i === index
                        ? textColor
                        : i < index
                        ? mutedColor
                        : dimColor,
                  },
                ]}
              />
            ))}
          </View>

          {/* Porcelaine (lib/buttonTokens.js) ; noire sur la dernière slide,
              au fond jaune TABATA. La flèche « suivant » reste à droite (elle
              indique le sens), le triangle de lancement à gauche comme sur
              le bouton Lancer de l'accueil. */}
          <Button
            variant={isLater ? 'glass' : 'solid'}
            tone={slide.textMode}
            fullWidth
            label={isLast ? 'Lancer mon premier chrono' : isLater ? 'Plus tard' : 'Suivant'}
            icon={isLast ? 'play' : isLater ? undefined : 'arrow'}
            iconPosition={isLast ? 'left' : 'right'}
            onPress={goNext}
          />
        </View>
      </SafeAreaView>
      {maxSheet && (
        <MaxLoadSheet screenH={screenH} initial={maxKg} onSubmit={setMax} onClose={() => setMaxSheet(false)} />
      )}
      {primer && (
        <PermissionPrimer
          moment="onboarding"
          accent={SLIDES[SLIDES.length - 1].bgColors[0]}
          onDone={() => router.replace('/home')}
        />
      )}
    </GradientBackground>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },

  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 24,
    paddingTop: 8,
    height: 36,
  },
  topGhost: { width: 60, height: 24 },
  skip: {
    fontFamily: fonts.sansBold,
    fontSize: 11,
    letterSpacing: 2.2,
  },

  slide: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 32,
    paddingTop: 24,
  },
  tag: {
    fontFamily: fonts.sansBold,
    fontSize: 11,
    letterSpacing: 4.4,
    textTransform: 'uppercase',
    marginBottom: 32,
  },
  ringWrap: {
    width: 280,
    height: 280,
    marginBottom: 32,
  },
  ringCenter: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    fontFamily: fonts.display,
    letterSpacing: -3.7,
    includeFontPadding: false,
    textAlign: 'center',
  },
  subtitle: {
    fontFamily: fonts.sansBold,
    textTransform: 'uppercase',
    marginTop: 6,
    textAlign: 'center',
  },
  description: {
    fontFamily: fonts.sansMedium,
    fontSize: 15,
    lineHeight: 22,
    textAlign: 'center',
    maxWidth: 320,
  },
  betaBadge: {
    marginTop: 20,
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 999,
  },
  betaBadgeText: {
    fontFamily: fonts.sansBold,
    fontSize: 10,
    letterSpacing: 2.2,
  },

  bottom: {
    paddingHorizontal: 24,
    paddingBottom: 16,
    paddingTop: 8,
  },
  dots: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    marginBottom: 20,
    height: 8,
  },
  dot: {
    height: 6,
    borderRadius: 3,
  },
});