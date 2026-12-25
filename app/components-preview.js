import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ScrollView, StyleSheet, Text, TextInput, View, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import AsyncStorage from '@react-native-async-storage/async-storage';

import AppIcon from '../components/common/AppIcon';
import BottomSheet from '../components/common/BottomSheet';
import Button from '../components/common/Button';
import Chip from '../components/common/Chip';
import ChipRow from '../components/common/ChipRow';
import GradientBackground from '../components/common/GradientBackground';
import IconButton from '../components/common/IconButton';
import PageDots from '../components/common/PageDots';
import PressTap from '../components/common/PressTap';
import SoftSurface from '../components/common/SoftSurface';
import {
  BannersPage,
  ButtonsPage,
  ChipPage,
  EffectsPage,
  MotionPage,
  RulesPage,
  ScreensPage,
  SegmentedPage,
  SheetPage,
  SurfacesPage,
  TogglePage,
  EnsemblePage,
} from '../components/screens/GalleryPages';
import { haptic, useHaptic } from '../hooks/useHaptic';
import { copyToClipboard } from '../lib/clipboard';
import {
  EMPTY_GALLERY,
  GALLERY_FLAGS,
  GALLERY_PAGES,
  galleryProgress,
  pageStatus,
  sanitizeGallery,
  summaryText,
  toggleCheck,
  toggleFlag,
} from '../lib/componentGalleryShape';
import { fonts } from '../lib/fonts';
import { goBackSafe } from '../lib/navigation';
import { GAP_SIDE, SPACE } from '../lib/spacing';
import { SOFT_EDGE } from '../lib/softEdge';
import SoftScrollView from '../components/common/SoftScroll';

/**
 * Paramètres › À propos › « Composants (test) » : un carrousel qui montre, famille par famille, les
 * composants du nouveau look (branche maj/composants-d). Chaque page contient de VRAIS composants
 * qu'on touche ; en bas, « Valider cette page » ou une remarque toute faite (jamais de clavier), et
 * la dernière page rassemble tout dans un récapitulatif qu'on peut copier.
 *
 * Outil de test : à retirer avec les autres boutons de test avant la 30.0.0 (CLAUDE.md, CODE MORT).
 * Règles pures et test Node : lib/componentGalleryShape.js, test-component-gallery.mjs.
 */
const STORAGE_KEY = 'flexTimer_componentGallery';
const FLAG_COLOR = '#FF9A4D';
const RECAP = { id: 'recap', title: 'Récapitulatif', hint: 'Tout ce que tu as validé, et ce qui reste.' };
const PAGES = [...GALLERY_PAGES, RECAP];
const RECAP_INDEX = PAGES.length - 1;

const PAGE_BODIES = {
  chip: ChipPage,
  segmented: SegmentedPage,
  toggle: TogglePage,
  buttons: ButtonsPage,
  surfaces: SurfacesPage,
  banners: BannersPage,
  motion: MotionPage,
  screens: ScreensPage,
  effects: EffectsPage,
  rules: RulesPage,
  ensemble: EnsemblePage,
};

export default function ComponentsPreview() {
  const router = useRouter();
  const h = useHaptic();
  const { width, height: screenH } = useWindowDimensions();
  const pagerRef = useRef(null);
  const copyTimer = useRef(null);
  const [index, setIndex] = useState(0);
  const [state, setState] = useState(EMPTY_GALLERY);
  const [loaded, setLoaded] = useState(false);
  const [sheet, setSheet] = useState(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let alive = true;
    AsyncStorage.getItem(STORAGE_KEY)
      .then((raw) => {
        if (!alive) return;
        try {
          setState(sanitizeGallery(raw ? JSON.parse(raw) : null));
        } catch {
          setState(EMPTY_GALLERY);
        }
      })
      .catch(() => {})
      .finally(() => alive && setLoaded(true));
    return () => {
      alive = false;
      clearTimeout(copyTimer.current);
    };
  }, []);

  const save = useCallback((next) => {
    setState(next);
    AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(next)).catch(() => {});
  }, []);

  const goTo = useCallback(
    (i) => {
      pagerRef.current?.scrollTo({ x: i * width, animated: true });
      setIndex(i);
    },
    [width]
  );

  const onPagerEnd = useCallback(
    (e) => {
      const i = Math.round(e.nativeEvent.contentOffset.x / Math.max(1, width));
      setIndex(Math.max(0, Math.min(PAGES.length - 1, i)));
    },
    [width]
  );

  const page = PAGES[index];
  const progress = galleryProgress(state);
  const status = pageStatus(state, page.id);
  const flags = state.flags[page.id] || [];
  const recapText = useMemo(
    () => summaryText(state, { date: new Date().toLocaleDateString('fr-FR', { day: '2-digit', month: '2-digit' }) }),
    [state]
  );

  const copyRecap = async () => {
    const ok = await copyToClipboard(recapText);
    if (!ok) return;
    setCopied(true);
    clearTimeout(copyTimer.current);
    copyTimer.current = setTimeout(() => setCopied(false), 2200);
  };

  const renderPage = (p, i) => {
    // Seules la page courante et ses voisines sont montées : le carrousel reste léger.
    if (Math.abs(i - index) > 1) return <View key={p.id} style={{ width }} />;
    const Body = PAGE_BODIES[p.id];
    return (
      <View key={p.id} style={{ width }}>
        <SoftScrollView
          fadingEdgeLength={SOFT_EDGE}
          nestedScrollEnabled
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.pageContent}
        >
          {Body ? (
            <Body onOpenSheet={setSheet} />
          ) : (
            <RecapBody
              state={state}
              text={recapText}
              copied={copied}
              onCopy={copyRecap}
              onOpen={goTo}
              onReset={() => {
                h.warning();
                save(EMPTY_GALLERY);
              }}
            />
          )}
        </SoftScrollView>
      </View>
    );
  };

  return (
    <GradientBackground colors={['#1A1A1A', '#0A0A0A', '#000000']}>
      <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
        <View style={styles.topBar}>
          <IconButton icon="back" haptic={h.light} onPress={() => goBackSafe(router)} accessibilityLabel="Retour" />
          <View style={styles.topCenter}>
            <Text style={styles.topTitle}>Composants</Text>
            <Text style={styles.topSub}>{`${progress.done} validé${progress.done > 1 ? 's' : ''} sur ${progress.total}`}</Text>
          </View>
          <View style={styles.ghost} />
        </View>

        <View style={styles.dots}>
          <PageDots count={PAGES.length} activeIndex={index} onSelect={goTo} />
        </View>

        <View style={styles.header}>
          <Text style={styles.pageTitle} numberOfLines={1}>
            {page.title}
          </Text>
          <Text style={styles.pageHint}>{page.hint}</Text>
        </View>

        <ScrollView
          ref={pagerRef}
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          onMomentumScrollEnd={onPagerEnd}
          style={styles.pager}
        >
          {PAGES.map(renderPage)}
        </ScrollView>

        {index !== RECAP_INDEX && loaded ? (
          <View style={styles.bar}>
            <View style={styles.barTop}>
              <Button
                variant={status === 'ok' ? 'accent' : 'glass'}
                color="#1FC777"
                size="md"
                icon="check"
                label={status === 'ok' ? 'Validé' : 'Valider cette page'}
                haptic={h.medium}
                onPress={() => save(toggleCheck(state, page.id))}
                style={styles.validate}
              />
              <Button
                variant="ghost"
                size="md"
                label={index === RECAP_INDEX - 1 ? 'Récap' : 'Suivant'}
                haptic={h.light}
                onPress={() => goTo(Math.min(RECAP_INDEX, index + 1))}
              />
            </View>
            <Text style={styles.barLabel}>Un souci ? Touche ce qui ne va pas :</Text>
            <ChipRow contentContainerStyle={styles.flagRow}>
              {GALLERY_FLAGS.map((f) => (
                <Chip
                  key={f}
                  label={f}
                  size="sm"
                  color={FLAG_COLOR}
                  selected={flags.includes(f)}
                  onPress={() => save(toggleFlag(state, page.id, f))}
                />
              ))}
            </ChipRow>
          </View>
        ) : null}
      </SafeAreaView>

      {sheet ? (
        <BottomSheet screenH={screenH} onClose={() => setSheet(null)} keyboardAware={sheet === 'keyboard'}>
          {({ close }) => <DemoSheetBody withInput={sheet === 'keyboard'} onClose={close} />}
        </BottomSheet>
      ) : null}
    </GradientBackground>
  );
}

function DemoSheetBody({ withInput, onClose }) {
  const [text, setText] = useState('');
  return (
    <View>
      <Text style={styles.sheetTitle}>{withInput ? 'Feuille avec un champ' : 'Feuille simple'}</Text>
      <Text style={styles.sheetBody}>
        {withInput
          ? 'Touche le champ : la feuille doit monter avec le clavier, sans cacher le champ ni le bouton.'
          : 'Regarde le haut de la feuille (un fin reflet, plus de contour) et le fond. Tire vers le bas ou touche le voile pour fermer.'}
      </Text>
      {withInput ? (
        <TextInput
          value={text}
          onChangeText={setText}
          placeholder="Écris quelque chose"
          placeholderTextColor="rgba(255,255,255,0.35)"
          style={styles.input}
        />
      ) : null}
      <View style={styles.sheetActions}>
        <Chip label="Une puce" onPress={() => {}} />
        <Chip label="Choisie" selected onPress={() => {}} />
      </View>
      <Button variant="glass" size="md" label="Fermer" haptic={haptic.light} onPress={onClose} fullWidth style={{ marginTop: SPACE.lg }} />
    </View>
  );
}

function RecapBody({ state, text, copied, onCopy, onOpen, onReset }) {
  return (
    <>
      <SoftSurface level={2} radius={24} style={styles.recapBox}>
        {GALLERY_PAGES.map((p, i) => {
          const st = pageStatus(state, p.id);
          const remarks = state.flags[p.id] || [];
          return (
            <PressTap key={p.id} tapScale={0.98} onHapticIn={haptic.light} onPress={() => onOpen(i)} style={styles.recapRow}>
              <View style={[styles.recapMark, st === 'ok' && styles.markOk, st === 'flag' && styles.markFlag]}>
                {st === 'ok' ? <AppIcon name="check" size={13} color="#0A0A0A" /> : null}
                {st === 'flag' ? <AppIcon name="flag" size={12} color="#0A0A0A" /> : null}
              </View>
              <View style={styles.recapText}>
                <Text style={styles.recapName}>{p.title}</Text>
                <Text style={styles.recapSub}>
                  {st === 'ok' ? 'Validé' : st === 'flag' ? remarks.join(' · ') : 'Pas encore vu'}
                </Text>
              </View>
            </PressTap>
          );
        })}
      </SoftSurface>

      <View style={styles.recapActions}>
        <Button
          variant="accent"
          color="#9575FF"
          size="md"
          icon="share"
          label={copied ? 'Copié' : 'Copier le récapitulatif'}
          haptic={haptic.medium}
          onPress={onCopy}
          fullWidth
        />
        <Text style={styles.recapNote}>Colle-le dans ton message pour me dire ce qui va et ce qui ne va pas.</Text>
        <Text style={styles.recapPreview} selectable>
          {text}
        </Text>
        <Button variant="ghost" size="md" label="Tout remettre à zéro" haptic={haptic.warning} onPress={onReset} />
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  topBar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingTop: 4 },
  topCenter: { alignItems: 'center' },
  topTitle: { fontFamily: fonts.sansBold, fontSize: 17, color: '#FFFFFF' },
  topSub: { fontFamily: fonts.monoBold, fontSize: 11, letterSpacing: 1, color: 'rgba(255,255,255,0.5)', marginTop: 2 },
  ghost: { width: 44, height: 44 },
  dots: { alignItems: 'center', marginTop: SPACE.md },
  header: { paddingHorizontal: 20, marginTop: SPACE.md, marginBottom: SPACE.sm },
  pageTitle: { fontFamily: fonts.sansExtraBold, fontSize: 24, color: '#FFFFFF' },
  pageHint: { fontFamily: fonts.sansMedium, fontSize: 13, color: 'rgba(255,255,255,0.55)', marginTop: 2 },
  pager: { flex: 1 },
  pageContent: { paddingHorizontal: 16, paddingTop: SPACE.sm, paddingBottom: SPACE.xxl, gap: SPACE.xl },
  bar: { paddingTop: SPACE.sm, paddingBottom: SPACE.sm },
  barTop: { flexDirection: 'row', alignItems: 'center', gap: GAP_SIDE, paddingHorizontal: 16 },
  validate: { flex: 1 },
  barLabel: { fontFamily: fonts.sansMedium, fontSize: 12.5, color: 'rgba(255,255,255,0.55)', paddingHorizontal: 20, marginTop: SPACE.md, marginBottom: SPACE.sm },
  flagRow: { paddingHorizontal: 16, gap: SPACE.sm },
  sheetTitle: { fontFamily: fonts.sansBold, fontSize: 17, color: '#FFFFFF' },
  sheetBody: { fontFamily: fonts.sansMedium, fontSize: 13, lineHeight: 19, color: 'rgba(255,255,255,0.55)', marginTop: 10 },
  input: {
    marginTop: SPACE.lg,
    height: 48,
    borderRadius: 24,
    paddingHorizontal: 18,
    fontFamily: fonts.sansMedium,
    fontSize: 15,
    color: '#FFFFFF',
    backgroundColor: 'rgba(255,255,255,0.08)',
  },
  sheetActions: { flexDirection: 'row', gap: SPACE.sm, marginTop: SPACE.lg },
  recapBox: { paddingVertical: SPACE.sm },
  recapRow: { flexDirection: 'row', alignItems: 'center', gap: SPACE.md, paddingVertical: SPACE.md, paddingHorizontal: SPACE.lg },
  recapMark: { width: 24, height: 24, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.12)' },
  markOk: { backgroundColor: '#1FC777' },
  markFlag: { backgroundColor: FLAG_COLOR },
  recapText: { flex: 1 },
  recapName: { fontFamily: fonts.sansBold, fontSize: 15, color: '#FFFFFF' },
  recapSub: { fontFamily: fonts.sansMedium, fontSize: 12.5, color: 'rgba(255,255,255,0.55)', marginTop: 1 },
  recapActions: { gap: SPACE.md, alignItems: 'stretch' },
  recapNote: { fontFamily: fonts.sansMedium, fontSize: 12.5, color: 'rgba(255,255,255,0.55)', textAlign: 'center' },
  recapPreview: { fontFamily: fonts.monoBold, fontSize: 11.5, lineHeight: 18, color: 'rgba(255,255,255,0.7)', paddingHorizontal: 4 },
});
