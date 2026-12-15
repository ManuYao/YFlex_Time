import { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { SummaryHero } from '../common/FoldGroup';
import { ScrollRevealGroup } from '../common/ScrollReveal';
import { SkeletonBlock, SkeletonGroup, SkeletonLayer } from '../common/Skeleton';
import WipeReveal from '../common/WipeReveal';
import GameStatsCards from './GameStatsCards';
import { ANALYSIS_CHAPTERS, AdvancedChapter } from './ProfileAnalytics';
import ProfileTabs from './ProfileTabs';
import useTabSwap from '../../hooks/useTabSwap';
import { GOLD } from '../../lib/buttonTokens';
import { GAP_STACK } from '../../lib/spacing';

// Couleur des jeux : celle du chef d'orchestre, le premier jeu.
const GAMES_ACCENT = '#4DD8E8';
const GAMES_TAB = { id: 'games', label: 'Jeux' };

// Le résumé du haut change de visage selon qu'on regarde les séances ou les jeux.
const HERO_LOOK = {
  sessions: { icon: 'sessions', title: 'Tes chronos', subtitle: 'Temps, formats et rythme', accent: GOLD },
  games: { icon: 'puzzle', title: 'Tes jeux', subtitle: 'Parties, records et progression', accent: GAMES_ACCENT },
};

// Formes des squelettes pendant un changement (hooks/useTabSwap.js) : approximatives, à quelques pixels près
// (les cartes dépendent des données). Mettre à jour si la disposition d'un chapitre change.
const HERO_SKELETON_HEIGHT = 292;
const BODY_SKELETON = {
  time: [184, 236, 430],
  formats: [262, 360],
  rhythm: [470, 520, 430], // chaque graphique porte sa note « Ce que tu vois / Ce que je remarque » (ChartNote.js)
  body: [620],
  games: [150, 76, 76],
};

/**
 * Le corps de la page « Analyse avancée » (disposition validée le 10/12/2026, lot 7 du plan composants/effets) :
 *   1. un RÉSUMÉ en haut (le chiffre clé, un petit graphique, trois repères) ;
 *   2. des puces (Temps · Formats · Rythme · Jeux), la même pastille qui glisse que dans le Profil ;
 *   3. UN SEUL chapitre à la fois, ses cartes ouvertes à la suite : plus aucune case dans une case (règle du 18/11).
 *
 * Le résumé ne bouge pas quand on passe d'un chapitre de séances à un autre : il ne se renouvelle que pour aller aux
 * jeux (et en revenir). Chacune des deux zones change en douceur avec son squelette (même mécanique que les rubriques du Profil).
 * Monté seulement quand la page est prête et qu'il y a des séances ou des parties.
 */
export default function AnalysisBody({ stats, gameStats, sessionsHero, gamesHero, sessions, timers }) {
  const tabs = useMemo(
    () => [...(stats.hasData ? ANALYSIS_CHAPTERS : []), ...(gameStats.hasData ? [GAMES_TAB] : [])],
    [stats.hasData, gameStats.hasData]
  );
  const [picked, setPicked] = useState(null);
  const chapter = tabs.some((t) => t.id === picked) ? picked : tabs[0].id;
  const group = chapter === 'games' ? 'games' : 'sessions';

  const heroSwap = useTabSwap(group);
  const bodySwap = useTabSwap(chapter);
  const heroGroup = heroSwap.shown;
  const shown = bodySwap.shown;
  const hero = heroGroup === 'games' ? gamesHero : sessionsHero;

  return (
    <View>
      <View>
        <WipeReveal wipe={heroSwap.wipe} armed={heroSwap.armed} fade={heroSwap.fade}>
          {hero ? <SummaryHero {...HERO_LOOK[heroGroup]} hero={hero} /> : null}
        </WipeReveal>
        {heroSwap.swapping && (
          <SkeletonLayer wipe={heroSwap.wipe} show={heroSwap.show} style={styles.swapSkeleton}>
            <SkeletonGroup>
              <SkeletonBlock height={HERO_SKELETON_HEIGHT} radius={26} />
            </SkeletonGroup>
          </SkeletonLayer>
        )}
      </View>

      {tabs.length > 1 ? (
        <View style={styles.tabs}>
          <ProfileTabs value={chapter} onChange={setPicked} tabs={tabs} compact />
        </View>
      ) : (
        <View style={styles.noTabs} />
      )}

      {/* Le groupe ajoute la place du chapitre (sous le résumé et les puces) à celle de ses cartes, qui se révèlent au
          fil du doigt (components/common/ScrollReveal.js). */}
      <ScrollRevealGroup>
        <WipeReveal wipe={bodySwap.wipe} armed={bodySwap.armed} fade={bodySwap.fade}>
          {shown === 'games' ? (
            <View style={styles.chapter}>
              <GameStatsCards stats={gameStats} />
            </View>
          ) : (
            <AdvancedChapter stats={stats} chapter={shown} sessions={sessions} timers={timers} />
          )}
        </WipeReveal>
        {bodySwap.swapping && (
          <SkeletonLayer wipe={bodySwap.wipe} show={bodySwap.show} style={styles.swapSkeleton}>
            <SkeletonGroup>
              {(BODY_SKELETON[chapter] || BODY_SKELETON.time).map((h, i) => (
                <SkeletonBlock key={i} height={h} radius={22} style={i > 0 ? styles.skeletonGap : null} />
              ))}
            </SkeletonGroup>
          </SkeletonLayer>
        )}
      </ScrollRevealGroup>
    </View>
  );
}

const styles = StyleSheet.create({
  tabs: { marginTop: GAP_STACK },
  noTabs: { height: GAP_STACK },
  chapter: { gap: 12 },
  skeletonGap: { marginTop: 12 },
  // Le squelette d'un changement se pose par-dessus la zone, sans la déplacer.
  swapSkeleton: { position: 'absolute', top: 0, left: 0, right: 0 },
});
