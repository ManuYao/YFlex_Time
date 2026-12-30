import { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { ScrollRevealGroup } from '../common/ScrollReveal';
import { SkeletonBlock, SkeletonGroup, SkeletonLayer } from '../common/Skeleton';
import WipeReveal from '../common/WipeReveal';
import AnalysisTop from './AnalysisTop';
import { BodyChapter, FormatsChapter, GamesChapter, RhythmChapter, TimeChapter } from './AnalysisChapters';
import ProfileTabs from './ProfileTabs';
import useTabSwap from '../../hooks/useTabSwap';
import { GAP_STACK, SPACE } from '../../lib/spacing';
import { CARD } from '../../lib/analysisLook';
import { needsRest } from '../../lib/restSignal';

// Les rubriques de la page : une puce par chapitre (Jeux seulement s'il y a des parties).
const ANALYSIS_CHAPTERS = [
  { id: 'time', label: 'Temps' },
  { id: 'formats', label: 'Formats' },
  { id: 'rhythm', label: 'Rythme' },
  { id: 'body', label: 'Corps' },
];
const GAMES_TAB = { id: 'games', label: 'Jeux' };

// Formes des squelettes pendant un changement (hooks/useTabSwap.js) : approximatives, à quelques pixels près
// (les cartes dépendent des données). Mettre à jour si la disposition d'un chapitre change. Chaque chapitre = sa grande
// phrase puis ses cartes, 32 px entre elles (même écart que la vraie page).
const TOP_SKELETON = { sessions: 560, games: 120 };
const BODY_SKELETON = {
  time: [170, 430, 400, 560],
  formats: [190, 560, 560],
  rhythm: [170, 440, 460, 540],
  body: [190, 760],
  games: [170, 600, 120, 120, 120],
};

const CHAPTER_VIEW = { time: TimeChapter, formats: FormatsChapter, rhythm: RhythmChapter, body: BodyChapter };

/**
 * Le corps de la page « Analyse avancée » (refonte « en grand » validée le 15/12/2026) :
 *   1. un HAUT : « ANALYSE AVANCÉE », le grand titre, l'anneau de 60 graduations et trois repères ;
 *   2. des puces (Temps · Formats · Rythme · Corps · Jeux), la même pastille qui glisse que dans le Profil ;
 *   3. UN SEUL chapitre à la fois : sa grande phrase, puis ses cartes à la suite, plus aucune case dans une case.
 *
 * Changer de chapitre = LE geste commun des rubriques (règle du 15/12/2026, CLAUDE.md « Changer de rubrique ») :
 * l'ancien contenu s'efface, un squelette brille, le nouveau contenu se révèle de la droite vers la gauche
 * (hooks/useTabSwap.js). Le haut ne se renouvelle que pour aller aux jeux (et en revenir).
 * Monté seulement quand la page est prête et qu'il y a des séances ou des parties.
 */
export default function AnalysisBody({ stats, gameStats, sessions, timers, initialChapter }) {
  const tabs = useMemo(
    () => [...(stats.hasData ? ANALYSIS_CHAPTERS : []), ...(gameStats.hasData ? [GAMES_TAB] : [])],
    [stats.hasData, gameStats.hasData]
  );
  // `initialChapter` : arrivée directe sur un chapitre (« Voir mes stats » d'une séance Maison → Corps).
  const [picked, setPicked] = useState(initialChapter ?? null);
  const chapter = tabs.some((t) => t.id === picked) ? picked : tabs[0].id;
  const group = chapter === 'games' ? 'games' : 'sessions';

  const heroSwap = useTabSwap(group);
  const bodySwap = useTabSwap(chapter);
  const shown = bodySwap.shown;
  const Chapter = CHAPTER_VIEW[shown];

  return (
    <View>
      <View>
        <WipeReveal wipe={heroSwap.wipe} armed={heroSwap.armed} fade={heroSwap.fade}>
          <AnalysisTop group={heroSwap.shown} stats={stats} />
        </WipeReveal>
        {heroSwap.swapping && (
          <SkeletonLayer wipe={heroSwap.wipe} show={heroSwap.show} style={styles.swapSkeleton}>
            <SkeletonGroup>
              <SkeletonBlock height={TOP_SKELETON[group]} radius={28} />
            </SkeletonGroup>
          </SkeletonLayer>
        )}
      </View>

      {tabs.length > 1 ? (
        <View style={styles.tabs}>
          <ProfileTabs value={chapter} onChange={setPicked} tabs={tabs} compact big />
        </View>
      ) : (
        <View style={styles.noTabs} />
      )}

      {/* Le groupe ajoute la place du chapitre (sous le haut et les puces) à celle de ses cartes, qui se révèlent au
          fil du doigt (components/common/ScrollReveal.js). */}
      <ScrollRevealGroup>
        <WipeReveal wipe={bodySwap.wipe} armed={bodySwap.armed} fade={bodySwap.fade}>
          {shown === 'games' ? (
            <GamesChapter gameStats={gameStats} rest={needsRest(stats)} />
          ) : Chapter ? (
            <Chapter stats={stats} sessions={sessions} timers={timers} />
          ) : null}
        </WipeReveal>
        {bodySwap.swapping && (
          <SkeletonLayer wipe={bodySwap.wipe} show={bodySwap.show} style={styles.swapSkeleton}>
            <SkeletonGroup>
              {(BODY_SKELETON[chapter] || BODY_SKELETON.time).map((h, i) => (
                <SkeletonBlock key={i} height={h} radius={28} style={i > 0 ? styles.skeletonGap : null} />
              ))}
            </SkeletonGroup>
          </SkeletonLayer>
        )}
      </ScrollRevealGroup>
    </View>
  );
}

const styles = StyleSheet.create({
  // La grande rangée de puces n'a pas de marge sous elle : sans celle-ci, le squelette d'un changement s'y collait.
  tabs: { marginTop: GAP_STACK, marginBottom: SPACE.lg },
  noTabs: { height: GAP_STACK },
  skeletonGap: { marginTop: CARD.gap },
  // Le squelette d'un changement se pose par-dessus la zone, sans la déplacer.
  swapSkeleton: { position: 'absolute', top: 0, left: 0, right: 0 },
});
