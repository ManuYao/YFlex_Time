import { useRef, useState } from 'react';
import { View, Text, StyleSheet, useWindowDimensions } from 'react-native';
import Animated from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';

import GradientBackground from '../components/common/GradientBackground';
import IconButton from '../components/common/IconButton';
import Button from '../components/common/Button';
import NewMixDialog from '../components/common/NewMixDialog';
import PressTap from '../components/common/PressTap';
import AppIcon from '../components/common/AppIcon';
import MixLibrarySheet from '../components/common/MixLibrarySheet';
import MixShareSheet from '../components/common/MixShareSheet';
import MixPublicSheet from '../components/common/MixPublicSheet';
import { MIX_COLOR } from '../components/common/MixPill';
import RevealBox from '../components/common/RevealBox';
import { ScrollRevealGroup, ScrollRevealScope, useScrollReveal } from '../components/common/ScrollReveal';
import { SoftFill } from '../components/common/SoftSurface';
import { SURFACE_END, SURFACE_HIGHLIGHT, SURFACE_START, tint } from '../lib/softSurface';
import { useTimers } from '../contexts/TimersContext';
import { useCooldown } from '../hooks/useCooldown';
import { usePremium } from '../hooks/usePremium';
import { useMixLauncher } from '../hooks/useMixLauncher';
import { haptic } from '../hooks/useHaptic';
import { goBackSafe } from '../lib/navigation';
import { fonts } from '../lib/fonts';
import { getBlockType, getBlockDuration, getMixTotalDuration, hasEstimatedDuration } from '../lib/mix-blocks';
import { formatMixClock } from '../lib/formatters';
import { shouldStashMix } from '../lib/mixes';
import { findLibraryMatch } from '../lib/mixIdentity';
import { SOFT_EDGE } from '../lib/softEdge';
import { SPACE } from '../lib/spacing';
import { AnimatedSoftScrollView } from '../components/common/SoftScroll';

const FALLBACK_MIX_BG = ['#9575FF', '#4B2FC9', '#1A0D52'];

/**
 * Mix et Partage (v16.2.0) — la page centrale du MIX.
 *
 * Le MIX est ce qui distingue Flex Timer d'un simple chrono : une séance
 * composée de plusieurs blocs, qui se lance, se partage entre utilisateurs et
 * coachs, et qui porte le freemium (quota hebdomadaire). Tout ce qui touche au
 * MIX est réuni ici — créer, lancer, retrouver, recevoir, envoyer — au lieu
 * d'être éparpillé entre le constructeur, le profil et l'accueil.
 *
 *   « Ton MIX »      le mix courant : Lancer / Modifier, et le quota restant
 *   Mes mix          la bibliothèque enregistrée
 *   Fil public       les mix publiés par la communauté
 *   Recevoir / Envoyer   par lien, sans compte (ou publication dans le fil)
 *   Depuis ton planning  un bloc du planning devient un MIX
 */
export default function MixHub() {
  const router = useRouter();
  const revealScroll = useScrollReveal();
  const { height: screenH } = useWindowDimensions();
  const {
    timers,
    currentMix,
    library,
    saveCurrentMix,
    saveAsLibraryEntry,
    receiveMix,
    loadFromLibrary,
    removeFromLibrary,
  } = useTimers();
  const { isPremium } = usePremium();
  const { getStatus } = useCooldown();
  const launchMix = useMixLauncher();
  const launchingRef = useRef(false);
  // La carte « Ton MIX » : le formulaire « Nouveau mix » s'ouvre exactement dessus.
  const cardRef = useRef(null);

  // null | 'library' | 'feed' | 'mine' | { type: 'share', tab, mix }
  const [sheet, setSheet] = useState(null);

  const mixTimer = timers.find((t) => t.id === 'mix');
  const mixBg = mixTimer?.bgColors ?? FALLBACK_MIX_BG;
  const mixSoftBg = [tint(mixBg[0], 0.34), tint(mixBg[1] ?? mixBg[0], 0.16), tint(mixBg[2] ?? mixBg[0], 0.04)];
  const blocks = currentMix?.blocks ?? [];
  const hasMix = blocks.length > 0;
  const totalSec = hasMix ? getMixTotalDuration(blocks) : 0;

  // Quota hebdomadaire (lib/cooldown.js) : montré ici pour que le freemium se
  // lise AVANT d'appuyer, pas seulement quand ça refuse.
  const status = isPremium ? null : getStatus('mix');
  const locked = !!status?.isLocked;

  const handleLaunch = async () => {
    if (!hasMix || launchingRef.current) return;
    launchingRef.current = true;
    try {
      await launchMix(currentMix);
    } finally {
      launchingRef.current = false;
    }
  };

  // MIX courant resté en aperçu (venu du fil, lancé sans être enregistré) : il ne
  // m'appartient pas. On ne peut que le lancer ou l'enregistrer — ni le modifier,
  // ni l'envoyer, ni le publier. Il devient le mien à l'enregistrement.
  const notOwned = !!currentMix?.isPreview;
  const ownedCopy = (() => {
    if (!notOwned) return null;
    const { isPreview: _p, own: _o, publishedId: _pid, ...rest } = currentMix;
    return rest;
  })();
  // Déjà dans Mes mix (même clé unique) ? Jamais une deuxième copie : on ouvre
  // l'exemplaire existant, ou on propose UNIQUEMENT de le mettre à jour.
  const saveMatch = ownedCopy ? findLibraryMatch(library, ownedCopy) : null;
  const saveLabel =
    saveMatch?.status === 'same' ? 'Ouvrir le mien' : saveMatch?.status === 'update' ? 'Mettre à jour' : 'Enregistrer';

  const handleSaveCurrent = async () => {
    if (!ownedCopy) return;
    haptic.success();
    if (saveMatch?.status === 'same') {
      await saveCurrentMix(saveMatch.entry);
      return;
    }
    const res = await receiveMix(ownedCopy, { update: true });
    if (res.status === 'limit') return;
    await saveCurrentMix(res.entry);
  };

  // `focus` = 'publish' : la feuille s'ouvre sur « Publier dans le fil public ».
  const openShare = (tab, mix, focus = null) => {
    // L'onglet « Envoyer » d'un mix qui n'est pas à moi n'existe pas ; « Recevoir »
    // reste ouvert (on y colle un lien, ça ne partage rien).
    if (tab === 'send' && mix?.isPreview) {
      haptic.warning();
      return;
    }
    setSheet({ type: 'share', tab, mix, focus });
  };

  // « Tester » depuis le fil public : le mix devient le MIX courant, la carte
  // du haut se met à jour sous les yeux — sans quitter la page.
  // L'ancien MIX, s'il a été modifié et n'est pas déjà enregistré, est rangé
  // dans « Mes mix » avant d'être remplacé : rien ne se perd (même règle que
  // « Tester » depuis le profil).
  const stashCurrent = async () => {
    if (shouldStashMix(currentMix, library)) {
      await saveAsLibraryEntry(currentMix);
    }
  };

  // « Tester » = aperçu en mémoire (voir MixPublicSheet) : rien à enregistrer ici.
  const handleTestFromFeed = async () => {};

  return (
    <GradientBackground colors={[MIX_COLOR, '#0A0A0A', '#000000']} ambient textMode="light">
      <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
        <View style={styles.topBar}>
          <IconButton
            icon="back"
            haptic={haptic.light}
            onPress={() => goBackSafe(router)}
            accessibilityLabel="Retour"
          />
          <Text style={styles.topTitle}>Mix et Partage</Text>
          <IconButton
            icon="gear"
            haptic={haptic.light}
            onPress={() => router.push('/settings')}
            accessibilityLabel="Réglages"
          />
        </View>

        <AnimatedSoftScrollView
          {...revealScroll.scrollProps}
          fadingEdgeLength={SOFT_EDGE}
          style={styles.list}
          contentContainerStyle={styles.listContent}
          showsVerticalScrollIndicator={false}
        >
          {/* Les boîtes arrivent en cascade ; celles qui sont sous le bord du bas se révèlent au fil du doigt
              (components/common/RevealBox.js, effet E24, 15/12/2026). */}
          <ScrollRevealScope scroll={revealScroll}>
          {/* ── Ton MIX ── */}
          <RevealBox
            index={0}
            innerStyle={[styles.current, { boxShadow: `${SURFACE_HIGHLIGHT}, 0 14px 34px -18px ${tint(mixBg[0], 0.4)}` }]}
          >
            {/* Fond translucide (08/12/2026, « trop fort ») : la couleur du MIX se fond dans le décor
                au lieu d'un aplat saturé cerné d'un trait. */}
            <LinearGradient
              colors={mixSoftBg}
              locations={[0, 0.5, 1]}
              start={SURFACE_START}
              end={SURFACE_END}
              style={StyleSheet.absoluteFill}
            />
            <View ref={cardRef} collapsable={false} pointerEvents="none" style={StyleSheet.absoluteFill} />
            <Text style={styles.currentKicker}>{notOwned ? 'APERÇU · PAS ENCORE À TOI' : 'TON MIX'}</Text>
            <Text style={styles.currentName} numberOfLines={2}>
              {hasMix ? currentMix?.name || 'Mon mix' : 'Pas encore de mix'}
            </Text>
            <Text style={styles.currentMeta}>
              {hasMix
                ? `${blocks.length} bloc${blocks.length > 1 ? 's' : ''} · ${
                    hasEstimatedDuration(blocks) ? '~' : ''
                  }${formatMixClock(totalSec)}`
                : 'Compose ta séance bloc par bloc.'}
            </Text>

            {hasMix && (
              <View style={styles.timeline}>
                {blocks.map((b) => {
                  const type = getBlockType(b.type);
                  return (
                    <View
                      key={b.id}
                      style={[
                        styles.timelineSeg,
                        {
                          flex: Math.max(0.001, getBlockDuration(b)) / Math.max(1, totalSec),
                          backgroundColor: type?.color || '#FFFFFF',
                        },
                      ]}
                    />
                  );
                })}
              </View>
            )}

            {hasMix ? (
              <>
                <View style={styles.currentActions}>
                  {notOwned ? (
                    <Button variant="glass" icon="plus" label={saveLabel} onPress={handleSaveCurrent} />
                  ) : (
                    <Button
                      variant="glass"
                      label="Modifier"
                      haptic={haptic.light}
                      onPress={() => router.push('/mix-builder')}
                    />
                  )}
                  <Button
                    variant={locked ? 'glass' : 'accent'}
                    color={MIX_COLOR}
                    icon={locked ? 'crown' : 'play'}
                    label={locked ? 'Illimité avec Premium' : 'Lancer'}
                    onPress={handleLaunch}
                    accessibilityLabel={locked ? 'Débloquer avec Premium' : 'Lancer ce mix'}
                    style={styles.launchSlot}
                  />
                </View>
                {/* Un autre mix en plus de celui-ci : le bouton s'ouvre en formulaire (E12). Discret, pour ne pas faire
                    concurrence à « Lancer ». */}
                <NewMixDialog label="Nouveau mix" color="rgba(255,255,255,0.12)" coverRef={cardRef} style={styles.newMixSlot} />
              </>
            ) : (
              <NewMixDialog label="Créer mon premier mix" coverRef={cardRef} style={styles.createCta} />
            )}

            {status?.limited && (
              <Text style={styles.quota}>
                {locked
                  ? 'Quota atteint · retour lundi, ou Premium.'
                  : `${status.remaining} lancement${status.remaining > 1 ? 's' : ''} gratuit${
                      status.remaining > 1 ? 's' : ''
                    } cette semaine`}
              </Text>
            )}
          </RevealBox>

          {/* ── Bibliothèque et partage ── */}
          <Text style={styles.sectionTitle}>RETROUVER ET PARTAGER</Text>
          {/* Le groupe ajoute la place de la grille à celle de ses tuiles. */}
          <ScrollRevealGroup style={styles.tiles}>
            <Tile
              index={1}
              icon="list"
              title="Mes mix"
              summary={`${library.length} enregistré${library.length > 1 ? 's' : ''}`}
              onPress={() => setSheet('library')}
            />
            <Tile
              index={2}
              icon="globe"
              title="Fil public"
              summary="Teste ceux des autres"
              onPress={() => setSheet('feed')}
            />
            <Tile
              index={3}
              icon="link"
              title="Recevoir un mix"
              summary="Colle un lien reçu"
              onPress={() => openShare('receive', currentMix)}
            />
            <Tile
              index={4}
              icon="share"
              title="Envoyer mon mix"
              summary={notOwned ? "Enregistre-le d'abord" : 'Un lien pour un ami'}
              muted={notOwned}
              onPress={() => openShare('send', currentMix)}
            />
            {/* Règle des trois fois : publier a son entrée à part, qui dit ce
                qu'elle fait (avant, il fallait deviner « Envoyer »). */}
            <Tile
              index={5}
              icon="globe"
              title="Publier mon mix"
              summary={notOwned ? "Enregistre-le d'abord" : 'Dans le fil public'}
              muted={notOwned}
              onPress={() => openShare('send', currentMix, 'publish')}
            />
            {/* Ce que j'ai publié : modifier, tester, retirer — sans passer par
                la suppression du compte (v16.3.0). */}
            <Tile
              index={6}
              icon="user"
              title="Mes publications"
              summary="Tes mix en ligne"
              onPress={() => setSheet('mine')}
            />
          </ScrollRevealGroup>

          {/* ── Depuis le planning ── */}
          <RevealBox index={7}>
            <PressTap
              onPress={() => router.push({ pathname: '/history', params: { page: 'planning' } })}
              onHapticIn={haptic.light}
              quietRepeat
              tapScale={0.98}
              accessibilityLabel="Ouvrir mon planning"
              style={styles.planningRow}
            >
              <SoftFill level={2} />
              <View style={styles.planningIcon}>
                <AppIcon name="calendar" size={22} color="#FFFFFF" />
              </View>
              <View style={styles.planningText}>
                <Text style={styles.planningTitle}>Depuis ton planning</Text>
                <Text style={styles.planningSub}>
                  {isPremium ? 'Maintiens un bloc 2 s pour le lancer.' : 'Organise ta semaine.'}
                </Text>
              </View>
              {!isPremium && <AppIcon name="crown" size={14} color="#F0C954" />}
              <Text style={styles.chevron}>›</Text>
            </PressTap>
          </RevealBox>
          </ScrollRevealScope>
        </AnimatedSoftScrollView>
      </SafeAreaView>

      {/* Feuilles hors SafeAreaView : elles ajoutent elles-mêmes la zone sûre du bas. */}
      {sheet === 'library' && (
        <MixLibrarySheet
          screenH={screenH}
          library={library}
          onClose={() => setSheet(null)}
          onLoad={async (id) => {
            haptic.medium();
            // L'ancien MIX n'est jamais perdu : rangé dans Mes mix s'il n'y est pas.
            await stashCurrent();
            const loaded = await loadFromLibrary(id);
            // Toucher un mix ouvre directement le constructeur (plus besoin de le rouvrir à la main).
            if (loaded !== null) router.push('/mix-builder');
          }}
          onDelete={async (id) => {
            haptic.warning();
            await removeFromLibrary(id);
          }}
          onShare={(m) => setSheet({ type: 'share', tab: 'send', mix: m })}
          hint="Touche un mix pour en faire ton MIX."
          emptyText="Aucun mix enregistré. Maintiens « Enregistrer » 3 s dans le constructeur."
        />
      )}

      {sheet?.type === 'share' && (
        <MixShareSheet
          screenH={screenH}
          mix={sheet.mix}
          initialTab={sheet.tab}
          initialFocus={sheet.focus}
          onClose={() => setSheet(null)}
          onOpenFeed={() => setSheet('feed')}
        />
      )}

      {sheet === 'feed' && (
        <MixPublicSheet
          launchOnTest
          screenH={screenH}
          onClose={() => setSheet(null)}
          onTest={handleTestFromFeed}
        />
      )}

      {sheet === 'mine' && (
        <MixPublicSheet
          mine
          launchOnTest
          screenH={screenH}
          onClose={() => setSheet(null)}
          onTest={handleTestFromFeed}
        />
      )}
    </GradientBackground>
  );
}

function Tile({ icon, title, summary, onPress, index, muted = false }) {
  return (
    <RevealBox index={index} style={styles.tileWrap} innerStyle={styles.tileFill}>
      {/* La tuile grisée porte sa transparence sur sa propre vue : posée sur la boîte qui arrive, elle était
          écrasée par l'animation d'arrivée (qui finit à 1) et la tuile ne paraissait plus grisée. */}
      <View style={[styles.tileFill, muted && styles.tileMuted]}>
      <PressTap
        onPress={onPress}
        // Vibre au toucher (une seule fois de suite) ; une tuile grisée n'en a pas : openShare
        // donne alors son propre refus.
        onHapticIn={muted ? undefined : haptic.light}
        quietRepeat
        tapScale={0.97}
        accessibilityLabel={title}
        containerStyle={styles.tileContainer}
        style={styles.tile}
      >
        <SoftFill color={MIX_COLOR} level={2} />
        <View style={styles.tileIcon}>
          <AppIcon name={icon} size={22} color={MIX_COLOR} />
        </View>
        <Text style={styles.tileTitle} numberOfLines={2}>
          {title}
        </Text>
        <Text style={styles.tileSummary} numberOfLines={3}>
          {summary}
        </Text>
      </PressTap>
      </View>
    </RevealBox>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  // Tuile pas disponible pour l'instant (mix qui n'est pas encore à moi).
  tileMuted: { opacity: 0.45 },
  tileFill: { flexGrow: 1 },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: SPACE.xl,
    paddingTop: SPACE.md,
    paddingBottom: SPACE.xl,
  },
  topTitle: {
    fontFamily: fonts.sansExtraBold,
    fontSize: 20,
    color: '#FFFFFF',
    letterSpacing: -0.4,
  },
  list: { flex: 1 },
  // Échelle d'espacements (lib/spacing.js) : côté 24, blocs côte à côte 12, grandes sections 32.
  listContent: {
    paddingHorizontal: SPACE.xl,
    paddingBottom: SPACE.xxl,
  },

  // « Ton MIX » : overflow hidden pour découper le dégradé aux coins.
  current: {
    borderRadius: 28,
    overflow: 'hidden',
    padding: SPACE.xl,
  },
  currentKicker: {
    fontFamily: fonts.sansBold,
    fontSize: 10,
    letterSpacing: 3,
    color: 'rgba(255,255,255,0.78)',
    marginBottom: SPACE.md,
  },
  currentName: {
    fontFamily: fonts.sansExtraBold,
    fontSize: 26,
    lineHeight: 31,
    letterSpacing: -0.6,
    color: '#FFFFFF',
  },
  currentMeta: {
    fontFamily: fonts.monoBold,
    fontSize: 12,
    lineHeight: 18,
    letterSpacing: 0.3,
    color: 'rgba(255,255,255,0.85)',
    marginTop: SPACE.sm,
  },
  timeline: {
    flexDirection: 'row',
    height: 6,
    gap: 2,
    borderRadius: 3,
    overflow: 'hidden',
    marginTop: SPACE.xl,
  },
  timelineSeg: {
    height: 6,
    borderRadius: 2,
  },
  currentActions: {
    flexDirection: 'row',
    gap: SPACE.md,
    marginTop: SPACE.xl,
  },
  launchSlot: {
    flex: 1,
  },
  createCta: {
    marginTop: SPACE.xl,
  },
  newMixSlot: {
    marginTop: SPACE.lg,
  },
  quota: {
    fontFamily: fonts.sansSemibold,
    fontSize: 12,
    lineHeight: 17,
    color: 'rgba(255,255,255,0.72)',
    textAlign: 'center',
    marginTop: SPACE.lg,
  },

  sectionTitle: {
    fontFamily: fonts.sansBold,
    fontSize: 10,
    letterSpacing: 3,
    color: 'rgba(255,255,255,0.50)',
    marginTop: SPACE.xxl,
    marginBottom: SPACE.lg,
  },
  tiles: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: SPACE.lg,
  },
  tileWrap: {
    flexGrow: 1,
    flexBasis: '45%',
    minWidth: 140,
  },
  tileContainer: {
    flex: 1,
  },
  tile: {
    flex: 1,
    minHeight: 148,
    padding: SPACE.xl,
    borderRadius: 24,
    overflow: 'hidden',
    boxShadow: SURFACE_HIGHLIGHT,
  },
  tileIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: tint(MIX_COLOR, 0.2),
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: SPACE.lg,
  },
  tileTitle: {
    fontFamily: fonts.sansExtraBold,
    fontSize: 16,
    letterSpacing: -0.2,
    color: '#FFFFFF',
  },
  tileSummary: {
    fontFamily: fonts.sansMedium,
    fontSize: 12,
    lineHeight: 17,
    color: 'rgba(255,255,255,0.55)',
    marginTop: SPACE.sm,
  },

  planningRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACE.lg,
    marginTop: SPACE.lg,
    padding: SPACE.xl,
    borderRadius: 24,
    overflow: 'hidden',
    boxShadow: SURFACE_HIGHLIGHT,
  },
  planningIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(255,255,255,0.08)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  planningText: {
    flex: 1,
    minWidth: 0,
  },
  planningTitle: {
    fontFamily: fonts.sansBold,
    fontSize: 14,
    color: '#FFFFFF',
  },
  planningSub: {
    fontFamily: fonts.sansMedium,
    fontSize: 11.5,
    lineHeight: 16,
    color: 'rgba(255,255,255,0.55)',
    marginTop: 2,
  },
  chevron: {
    fontFamily: fonts.sansBold,
    fontSize: 22,
    color: 'rgba(255,255,255,0.45)',
  },
});
