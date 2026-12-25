import { useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Animated, {
  runOnJS,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated';

import AppIcon from '../common/AppIcon';
import Button from '../common/Button';
import CopyButton from '../common/CopyButton';
import EmptyState from '../common/EmptyState';
import MorphDialog from '../common/MorphDialog';
import { NewMixForm } from '../common/NewMixDialog';
import { DEFAULT_NEW_MIX_PLACE } from '../../lib/newMixShape';
import RollingNumber from '../common/RollingNumber';
import RollText from '../common/RollText';
import ScrollReveal, { ScrollRevealScope, useScrollReveal } from '../common/ScrollReveal';
import WaveGrid from '../common/WaveGrid';
import WipeReveal from '../common/WipeReveal';
import Chip from '../common/Chip';
import IconButton from '../common/IconButton';
import MaintenanceBanner from '../common/MaintenanceBanner';
import MiniToast from '../common/MiniToast';
import PressTap from '../common/PressTap';
import Reveal from '../common/Reveal';
import Segmented from '../common/Segmented';
import { SkeletonBlock, SkeletonGroup, SkeletonLayer } from '../common/Skeleton';
import SoftSurface from '../common/SoftSurface';
import Toggle from '../common/Toggle';
import ProfileTabs from './ProfileTabs';
import { VisitorLevel, VisitorWeek } from './VisitorBlocks';
import useStill from '../../hooks/useStill';
import useTabSwap from '../../hooks/useTabSwap';
import { playCurtainDemo } from '../../lib/pageCurtain';
import { curtainColor } from '../../lib/pageCurtainShape';
import { haptic } from '../../hooks/useHaptic';
import { easeCalm } from '../../lib/animations';
import { fonts } from '../../lib/fonts';
import { MOTION } from '../../lib/motionRules';
import { SOFT_EDGE_SHEET } from '../../lib/softEdge';
import {
  SOFT_FIELD,
  SURFACE_HIGHLIGHT,
  SURFACE_RADIUS,
  SURFACE_SELECTED,
  getSurfacePreview,
  setSurfacePreview,
} from '../../lib/softSurface';
import { GAP_SIDE, GAP_STACK, SPACE, SPACE_STEPS } from '../../lib/spacing';
import { pushTrophyNotices } from '../../lib/trophyNotices';
import { AnimatedSoftScrollView } from '../common/SoftScroll';

/**
 * Les pages de la galerie des composants (Paramètres › À propos › « Composants (test) »,
 * app/components-preview.js). Chaque page montre une famille de composants du plan composants/effets,
 * avec de VRAIS composants qu'on touche, pas des images. Outil de test : à retirer avant la 30.0.0.
 *
 * Les feuilles du bas ne s'ouvrent pas ici (elles couvrent tout l'écran, pas une page du carrousel) :
 * la page appelle `onOpenSheet('plain' | 'keyboard')` et l'écran les affiche.
 */

const MODES = [
  { id: 'amrap', label: 'AMRAP', color: '#FF5454' },
  { id: 'emom', label: 'EMOM', color: '#1FC777' },
  { id: 'tabata', label: 'TABATA', color: '#FFC933' },
  { id: 'mix', label: 'MIX', color: '#9575FF' },
];

function Demo({ title, note, children }) {
  return (
    <View>
      <Text style={styles.demoTitle}>{title}</Text>
      {note ? <Text style={styles.demoNote}>{note}</Text> : null}
      <SoftSurface level={2} radius={24} style={styles.demoBox}>
        {children}
      </SoftSurface>
    </View>
  );
}

const Wrap = ({ children, gap = 8 }) => <View style={[styles.wrap, { gap }]}>{children}</View>;

/* ───────────── Puces ───────────── */
export function ChipPage() {
  const [pick, setPick] = useState('tous');
  const [modes, setModes] = useState({ mix: true });
  const [loading, setLoading] = useState(false);
  const timer = useRef(null);
  useEffect(() => () => clearTimeout(timer.current), []);
  const FILTERS = [
    ['tous', 'Tous'],
    ['corps', 'Poids du corps'],
    ['halteres', 'Haltères'],
    ['cardio', 'Cardio'],
  ];
  return (
    <>
      <Demo title="Normal et choisi" note="Une puce déjà choisie ne revibre pas.">
        <Wrap>
          {FILTERS.map(([id, label]) => (
            <Chip key={id} label={label} selected={pick === id} onPress={() => setPick(id)} />
          ))}
        </Wrap>
      </Demo>
      <Demo title="Teintée par mode" note="La couleur du mode ne change jamais : seule la teinte de la pastille suit.">
        <Wrap>
          {MODES.map((m) => (
            <Chip
              key={m.id}
              label={m.label}
              color={m.color}
              selected={!!modes[m.id]}
              onPress={() => setModes((s) => ({ ...s, [m.id]: !s[m.id] }))}
            />
          ))}
        </Wrap>
      </Demo>
      <Demo title="Avec icône, petite taille">
        <Wrap>
          <Chip icon="plus" label="Groupe" size="sm" onPress={() => {}} />
          <Chip icon="flame" label="Série" onPress={() => {}} />
          <Chip icon="clock" label="Temps" size="sm" onPress={() => {}} />
        </Wrap>
      </Demo>
      <Demo title="Désactivée et chargement" note="Touche « Charger » : trois points pendant 1,4 s, la taille ne bouge pas.">
        <Wrap>
          <Chip label="Désactivée" disabled />
          <Chip
            label="Charger"
            loading={loading}
            onPress={() => {
              setLoading(true);
              timer.current = setTimeout(() => setLoading(false), 1400);
            }}
          />
        </Wrap>
      </Demo>
    </>
  );
}

/* ───────────── Sélecteurs ───────────── */
export function SegmentedPage() {
  const [a, setA] = useState('me');
  const [b, setB] = useState('week');
  const [c, setC] = useState('mix');
  const pick = (set) => (v) => {
    haptic.selection();
    set(v);
  };
  return (
    <>
      <Demo title="Trois choix, sans couleur" note="La pastille glisse en ressort (Profil › Moi / Stats / Communauté).">
        <Segmented
          options={[
            { value: 'me', label: 'Moi' },
            { value: 'stats', label: 'Stats' },
            { value: 'community', label: 'Communauté' },
          ]}
          value={a}
          onChange={pick(setA)}
        />
      </Demo>
      <Demo title="Deux choix">
        <Segmented
          options={[
            { value: 'week', label: 'Semaine' },
            { value: 'month', label: 'Mois' },
          ]}
          value={b}
          onChange={pick(setB)}
        />
      </Demo>
      <Demo title="Teinté (couleur MIX)">
        <Segmented
          color="#9575FF"
          options={[
            { value: 'amrap', label: 'AMRAP' },
            { value: 'emom', label: 'EMOM' },
            { value: 'mix', label: 'MIX' },
          ]}
          value={c}
          onChange={pick(setC)}
        />
      </Demo>
    </>
  );
}

/* ───────────── Interrupteurs ───────────── */
function ToggleLine({ label, sub, children }) {
  return (
    <View style={styles.toggleLine}>
      <View style={styles.toggleText}>
        <Text style={styles.lineLabel}>{label}</Text>
        {sub ? <Text style={styles.lineSub}>{sub}</Text> : null}
      </View>
      {children}
    </View>
  );
}

export function TogglePage() {
  const [on1, setOn1] = useState(true);
  const [on2, setOn2] = useState(false);
  const [on3, setOn3] = useState(true);
  return (
    <>
      <Demo title="Vert (par défaut)" note="La pastille rebondit, un petit anneau entoure l'interrupteur allumé.">
        <ToggleLine label="Vibrations" sub="Un petit retour au toucher">
          <Toggle value={on1} onChange={(v) => { haptic.light(); setOn1(v); }} />
        </ToggleLine>
        <ToggleLine label="Éteint au départ">
          <Toggle value={on2} onChange={(v) => { haptic.light(); setOn2(v); }} />
        </ToggleLine>
      </Demo>
      <Demo title="Teinté (couleur MIX)">
        <ToggleLine label="Coach vocal">
          <Toggle color="#9575FF" value={on3} onChange={(v) => { haptic.light(); setOn3(v); }} />
        </ToggleLine>
      </Demo>
      <Demo title="Désactivé">
        <ToggleLine label="Pas disponible" sub="Il ne réagit pas au toucher">
          <Toggle value disabled onChange={() => {}} />
        </ToggleLine>
      </Demo>
    </>
  );
}

/* ───────────── Boutons ───────────── */
export function ButtonsPage() {
  const [loading, setLoading] = useState(false);
  const timer = useRef(null);
  useEffect(() => () => clearTimeout(timer.current), []);
  return (
    <>
      <Demo
        title="Boutons pleins (Lancer, Repos)"
        note="Ils restent pleins, avec une finition : dégradé discret de la même couleur, fin liseré clair en haut, ombre teintée. Touche-les : un reflet de lumière passe une fois (le bouton ne bouge pas plus qu'avant). Le verre teinté est gardé pour le menu de choix du chrono."
      >
        <View style={styles.stack}>
          <Button variant="accent" color="#FF5454" icon="play" label="Lancer AMRAP" haptic={haptic.medium} onPress={() => {}} fullWidth />
          <Button variant="accent" color="#1FC777" icon="play" label="Lancer EMOM" haptic={haptic.medium} onPress={() => {}} fullWidth />
          <Button variant="accent" color="#FFC933" tone="dark" icon="play" label="Lancer TABATA" haptic={haptic.medium} onPress={() => {}} fullWidth />
          <Button variant="accent" color="#9575FF" icon="play" label="Lancer MIX" haptic={haptic.medium} onPress={() => {}} fullWidth />
          <Button variant="accent" color="#9A9A9A" size="md" label="Repos" haptic={haptic.light} onPress={() => {}} />
        </View>
      </Demo>
      <Demo title="Autres variantes">
        <View style={styles.stack}>
          <Button variant="solid" label="Solide" haptic={haptic.light} onPress={() => {}} fullWidth />
          <Button variant="glass" label="Verre" haptic={haptic.light} onPress={() => {}} fullWidth />
          <Button variant="glass" color="#9575FF" label="Verre teinté MIX" haptic={haptic.light} onPress={() => {}} fullWidth />
          <Button variant="danger" label="Supprimer" haptic={haptic.warning} onPress={() => {}} fullWidth />
          <Button variant="premium" icon="crown" label="Premium" haptic={haptic.light} onPress={() => {}} fullWidth />
          <Button variant="spectrum" label="Spectre" haptic={haptic.light} onPress={() => {}} fullWidth />
          <Button variant="ghost" label="Discret" haptic={haptic.light} onPress={() => {}} fullWidth />
        </View>
      </Demo>
      <Demo title="Tailles">
        <View style={styles.stack}>
          <Button variant="glass" size="lg" label="Grand" haptic={haptic.light} onPress={() => {}} />
          <Button variant="glass" size="md" label="Moyen" haptic={haptic.light} onPress={() => {}} />
          <Button variant="glass" size="sm" label="Petit" haptic={haptic.light} onPress={() => {}} />
        </View>
      </Demo>
      <Demo title="Chargement et désactivé">
        <Wrap>
          <Button
            variant="accent"
            color="#1FC777"
            size="md"
            label="Envoyer"
            loading={loading}
            haptic={haptic.medium}
            onPress={() => {
              setLoading(true);
              timer.current = setTimeout(() => setLoading(false), 1400);
            }}
          />
          <Button variant="glass" size="md" label="Éteint" disabled onPress={() => {}} />
        </Wrap>
      </Demo>
      <Demo title="Boutons ronds" note="Retour, fermer, partager, liste.">
        <Wrap gap={12}>
          <IconButton icon="back" haptic={haptic.light} onPress={() => {}} accessibilityLabel="Retour" />
          <IconButton icon="close" haptic={haptic.light} onPress={() => {}} accessibilityLabel="Fermer" />
          <IconButton icon="share" variant="solid" haptic={haptic.light} onPress={() => {}} accessibilityLabel="Partager" />
          <IconButton icon="list" variant="ghost" haptic={haptic.light} onPress={() => {}} accessibilityLabel="Liste" />
          <IconButton icon="plus" disabled onPress={() => {}} accessibilityLabel="Désactivé" />
        </Wrap>
      </Demo>
    </>
  );
}

/* ───────────── Surfaces et espacements ───────────── */
export function SurfacesPage() {
  return (
    <>
      <Demo title="Trois niveaux, sans couleur" note="Le niveau 1 est la carte principale, le 3 le plus marqué.">
        <View style={{ gap: GAP_STACK }}>
          {[1, 2, 3].map((lv) => (
            <SoftSurface key={lv} level={lv} radius={24} style={styles.sample}>
              <Text style={styles.lineLabel}>{`Niveau ${lv}`}</Text>
            </SoftSurface>
          ))}
        </View>
      </Demo>
      <Demo title="Teintées par mode" note="Deux blocs côte à côte : 12.">
        <View style={{ gap: GAP_SIDE }}>
          {[MODES.slice(0, 2), MODES.slice(2, 4)].map((row, i) => (
            <View key={i} style={[styles.row, { gap: GAP_SIDE }]}>
              {row.map((m) => (
                <SoftSurface key={m.id} color={m.color} level={1} radius={24} style={[styles.sample, styles.flex1]}>
                  <Text style={styles.lineLabel}>{m.label}</Text>
                </SoftSurface>
              ))}
            </View>
          ))}
        </View>
      </Demo>
      <Demo title="Espacement" note="Empilés : 24. Côte à côte : 12. Entre deux grandes sections : 32.">
        <View style={{ gap: GAP_STACK }}>
          <SoftSurface level={2} radius={20} style={styles.sampleSmall}>
            <Text style={styles.lineSub}>Bloc du dessus</Text>
          </SoftSurface>
          <SoftSurface level={2} radius={20} style={styles.sampleSmall}>
            <Text style={styles.lineSub}>Bloc du dessous (24 plus bas)</Text>
          </SoftSurface>
        </View>
        <View style={[styles.row, { gap: GAP_SIDE, marginTop: SPACE.xxl }]}>
          <SoftSurface level={2} radius={20} style={[styles.sampleSmall, styles.flex1]}>
            <Text style={styles.lineSub}>Gauche</Text>
          </SoftSurface>
          <SoftSurface level={2} radius={20} style={[styles.sampleSmall, styles.flex1]}>
            <Text style={styles.lineSub}>Droite (12)</Text>
          </SoftSurface>
        </View>
      </Demo>
      <Demo title="L'échelle" note="Les seules valeurs permises pour une marge ou un écart.">
        <View style={{ gap: SPACE.sm }}>
          {SPACE_STEPS.map((s) => (
            <View key={s} style={[styles.row, { gap: SPACE.md }]}>
              <Text style={styles.scaleNum}>{s}</Text>
              <View style={[styles.scaleBar, { width: s * 4 }]} />
            </View>
          ))}
        </View>
      </Demo>
    </>
  );
}

/* ───────────── Bandeaux ───────────── */
export function BannersPage() {
  const [toast, setToast] = useState(null);
  const [bannerKey, setBannerKey] = useState(0);
  const [bannerOn, setBannerOn] = useState(true);
  const timer = useRef(null);
  useEffect(() => () => clearTimeout(timer.current), []);
  const showToast = () => {
    clearTimeout(timer.current);
    setToast((t) => ({ id: (t?.id || 0) + 1 }));
    timer.current = setTimeout(() => setToast(null), 3200);
  };
  return (
    <>
      <Demo title="Petit message" note="Il apparaît puis disparaît tout seul, en bas de sa zone.">
        <View style={styles.toastZone}>
          {toast ? (
            <MiniToast key={toast.id} text="Connecte-toi pour enregistrer ce mix." icon="lock" actionLabel="Connexion" onAction={() => {}} />
          ) : null}
        </View>
        <Button variant="glass" size="sm" label="Afficher le message" haptic={haptic.light} onPress={showToast} />
      </Demo>
      <Demo title="Notification de trophée" note="La vraie carte, en haut de l'écran : balaye-la de côté ou vers le haut. « Voir » ouvre les trophées.">
        <Button
          variant="glass"
          size="sm"
          icon="medal"
          label="Faire apparaître une notification"
          haptic={haptic.light}
          onPress={() => pushTrophyNotices([{ id: 'foreman', tier: 'done' }])}
        />
      </Demo>
      <Demo title="Bandeau de maintenance" note="Dans la vraie app il glisse du haut de l'écran ; ici il est montré dans une zone.">
        <View style={styles.bannerZone}>
          {bannerOn ? (
            <MaintenanceBanner
              key={bannerKey}
              message="Maintenance en cours : de petits ajustements arrivent."
              onPress={() => {}}
              onDismiss={() => setBannerOn(false)}
            />
          ) : null}
        </View>
        <Button
          variant="glass"
          size="sm"
          label="Rejouer"
          haptic={haptic.light}
          onPress={() => {
            setBannerOn(true);
            setBannerKey((k) => k + 1);
          }}
        />
      </Demo>
    </>
  );
}

/* ───────────── Feuille du bas ───────────── */
export function SheetPage({ onOpenSheet }) {
  return (
    <>
      <Demo title="Feuille simple" note="Le contour du haut est devenu un fin reflet. Touche le voile ou tire vers le bas pour fermer.">
        <Button variant="glass" size="md" label="Ouvrir une feuille" haptic={haptic.light} onPress={() => onOpenSheet('plain')} />
      </Demo>
      <Demo title="Feuille avec clavier" note="Le champ doit rester visible quand le clavier monte.">
        <Button variant="glass" size="md" label="Ouvrir avec un champ" haptic={haptic.light} onPress={() => onOpenSheet('keyboard')} />
      </Demo>
    </>
  );
}

/* ───────────── Mouvement ───────────── */
const SWAP_TABS = [
  { value: 'me', label: 'Moi' },
  { value: 'stats', label: 'Stats' },
  { value: 'community', label: 'Communauté' },
];
// Hauteurs des blocs de chaque rubrique : la forme change d'une rubrique à l'autre, comme sur le Profil.
const SWAP_SHAPES = { me: [64, 110, 84], stats: [88, 88, 130], community: [70, 120, 70] };

function MiniBlocks({ kind }) {
  return (
    <View style={{ gap: GAP_SIDE }}>
      {SWAP_SHAPES[kind].map((h, i) => (
        <Reveal key={`${kind}-${i}`} index={i}>
          <SoftSurface level={2} radius={20} style={{ height: h, justifyContent: 'center', paddingHorizontal: SPACE.lg }}>
            <Text style={styles.lineLabel}>{`${SWAP_TABS.find((t) => t.value === kind).label} · bloc ${i + 1}`}</Text>
          </SoftSurface>
        </Reveal>
      ))}
    </View>
  );
}

function MiniSkeleton({ kind }) {
  return (
    <SkeletonGroup>
      <View style={{ gap: GAP_SIDE }}>
        {SWAP_SHAPES[kind].map((h, i) => (
          <SkeletonBlock key={i} height={h} radius={20} />
        ))}
      </View>
    </SkeletonGroup>
  );
}

// Le VRAI mécanisme du Profil (hooks/useTabSwap.js) dans une petite zone.
function TabSwapDemo() {
  const [tab, setTab] = useState('me');
  const swap = useTabSwap(tab);
  return (
    <>
      <Segmented
        options={SWAP_TABS}
        value={tab}
        onChange={(v) => {
          haptic.selection();
          setTab(v);
        }}
      />
      <View style={styles.swapZone}>
        <WipeReveal wipe={swap.wipe} armed={swap.armed} fade={swap.fade}>
          <MiniBlocks kind={swap.shown} />
        </WipeReveal>
        {swap.swapping ? (
          <SkeletonLayer wipe={swap.wipe} show={swap.show} style={styles.swapSkeleton}>
            <MiniSkeleton kind={tab} />
          </SkeletonLayer>
        ) : null}
      </View>
    </>
  );
}

// Un bloc gris de la maquette (planche : « .mini ») : dégradé blanc très doux.
function MiniBar({ height = 54, radius = 18 }) {
  return (
    <LinearGradient
      colors={['rgba(255,255,255,0.09)', 'rgba(255,255,255,0.01)']}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={{ height, borderRadius: radius, marginBottom: 10 }}
    />
  );
}

// La VRAIE lame du rideau (components/common/PageCurtainHost.js, section 5 de la planche) : elle balaie tout l'écran,
// la page change derrière elle à mi-course. Le téléphone ci-dessous est celui de la planche (Menu → Profil, onglets
// Moi / Stats) ; dans l'app, c'est chaque changement de page. La lame prend la couleur de la page d'arrivée.
function CurtainDemo() {
  const still = useStill();
  const [page, setPage] = useState('menu');
  const play = () => {
    const next = page === 'menu' ? 'profil' : 'menu';
    if (still) {
      setPage(next);
      return;
    }
    playCurtainDemo(curtainColor(next === 'profil' ? '/profile' : '/hub'), () => setPage(next));
  };
  return (
    <>
      <View style={styles.phone}>
        {page === 'menu' ? (
          <View>
            <Text style={styles.phoneTitle}>Menu</Text>
            <MiniBar />
            <MiniBar />
            <MiniBar />
            <MiniBar />
          </View>
        ) : (
          <View>
            <Text style={styles.phoneTitle}>Profil</Text>
            <View style={styles.phoneTabs}>
              <Text style={[styles.phoneTab, styles.phoneTabOn]}>Moi</Text>
              <Text style={styles.phoneTab}>Stats</Text>
            </View>
            <MiniBar />
            <MiniBar />
            <MiniBar />
          </View>
        )}
      </View>
      <View style={styles.phoneButton}>
        <Button variant="glass" size="sm" label="Rideau en biais ↔" haptic={haptic.light} onPress={play} />
      </View>
    </>
  );
}

// Un cycle de chargement comme sur les vrais écrans : le squelette brille (`loading`), puis il FOND de la droite
// vers la gauche pendant que le contenu arrive dessous (`revealing`), puis il disparaît (`idle`).
function useLoadCycle(loadMs = 2600) {
  const still = useStill();
  const [phase, setPhase] = useState('idle');
  const wipe = useSharedValue(1);
  const timer = useRef(null);
  useEffect(() => () => clearTimeout(timer.current), []);
  const start = () => {
    clearTimeout(timer.current);
    wipe.value = 0;
    setPhase('loading');
    timer.current = setTimeout(() => {
      if (still) {
        wipe.value = 1;
        setPhase('idle');
        return;
      }
      const w = MOTION.wipe;
      setPhase('revealing');
      wipe.value = 0.0001;
      wipe.value = withDelay(
        w.delay,
        withTiming(1, { duration: w.duration, easing: easeCalm }, (finished) => {
          if (finished) runOnJS(setPhase)('idle');
        })
      );
    }, loadMs);
  };
  return { phase, start, wipe };
}

// Un chargement : le squelette brille, puis il fond pendant que le contenu arrive en cascade.
function LoadDemo() {
  const { phase, start, wipe } = useLoadCycle();
  const [run, setRun] = useState(0);
  const loading = phase === 'loading';
  return (
    <>
      <View style={styles.swapZone}>
        {!loading ? (
          <WipeReveal wipe={wipe}>
            <MiniBlocks key={run} kind="me" />
          </WipeReveal>
        ) : null}
        {phase !== 'idle' ? (
          <SkeletonLayer wipe={wipe} style={styles.swapSkeleton}>
            <MiniSkeleton kind="me" />
          </SkeletonLayer>
        ) : null}
      </View>
      <Button
        variant="glass"
        size="sm"
        label={phase === 'idle' ? 'Lancer un chargement' : 'Chargement…'}
        disabled={phase !== 'idle'}
        haptic={haptic.light}
        onPress={() => {
          setRun((r) => r + 1);
          start();
        }}
      />
    </>
  );
}

// La carte de l'exemple Motion : un profil qui se charge. Le squelette a la forme de la vraie carte.
const CARD_STATS = [
  ['127', 'Chronos'],
  ['11', 'Séries'],
  ['5', 'Trophées'],
];
function ProfileCardReal() {
  return (
    <View>
      <LinearGradient colors={['#6E4FE0', '#9575FF']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.cardCover} />
      <View style={styles.cardBody}>
        <View style={styles.cardAvatar}>
          <Text style={styles.cardAvatarText}>FT</Text>
        </View>
        <Text style={styles.lineLabel}>Flex Timer</Text>
        <Text style={styles.lineSub}>@flextimer</Text>
        <Text style={[styles.lineSub, { marginTop: SPACE.sm }]}>Des chronos simples pour s'entraîner, sans pub.</Text>
        <View style={styles.cardStats}>
          {CARD_STATS.map(([n, l]) => (
            <View key={l} style={styles.cardStat}>
              <Text style={styles.cardStatValue}>{n}</Text>
              <Text style={styles.cardStatLabel}>{l}</Text>
            </View>
          ))}
        </View>
      </View>
    </View>
  );
}
function ProfileCardSkeleton() {
  return (
    <SkeletonGroup>
      <SkeletonBlock height={110} radius={0} />
      <View style={styles.cardBody}>
        <SkeletonBlock width={56} height={56} radius={28} style={{ marginTop: -28, marginBottom: SPACE.md }} />
        <SkeletonBlock width={120} height={16} radius={8} />
        <SkeletonBlock width={84} height={12} radius={6} style={{ marginTop: 8 }} />
        <SkeletonBlock height={36} radius={10} style={{ marginTop: SPACE.md }} />
        <View style={styles.cardStats}>
          {CARD_STATS.map(([, l]) => (
            <SkeletonBlock key={l} width="31%" height={54} radius={12} />
          ))}
        </View>
      </View>
    </SkeletonGroup>
  );
}
// Le voile de la fonte doit avoir la couleur du plan qui est derrière le squelette : ici la carte (blanc à 4 % sur le
// fond des pages ≈ #141414), sinon un trait net se voit à la jonction. Sur un écran sans carte, le voile par défaut va.
const CARD_VEIL = '#141414';
function CardLoadDemo() {
  const { phase, start, wipe } = useLoadCycle(2400);
  return (
    <>
      <View style={styles.cardFrame}>
        {phase !== 'loading' ? (
          <WipeReveal wipe={wipe} veil={CARD_VEIL}>
            <ProfileCardReal />
          </WipeReveal>
        ) : null}
        {phase !== 'idle' ? (
          <SkeletonLayer wipe={wipe} style={StyleSheet.absoluteFill}>
            <ProfileCardSkeleton />
          </SkeletonLayer>
        ) : null}
      </View>
      <Button
        variant="glass"
        size="sm"
        label={phase === 'idle' ? 'Recharger la carte' : 'Chargement…'}
        disabled={phase !== 'idle'}
        haptic={haptic.light}
        onPress={start}
        style={{ marginTop: SPACE.lg }}
      />
    </>
  );
}


// Les six blocs de la planche (section 2) : deux « larges », quatre petits.
const CASCADE_TILES = [
  { title: 'Niveau 7', sub: 'encore 3 chronos pour le suivant', wide: true },
  { title: 'Ta semaine', sub: '4 sur 5' },
  { title: 'Série', sub: '12 j' },
  { title: 'Chronos', sub: '148' },
  { title: 'Temps', sub: '96 h' },
  { title: 'Trophées', sub: '3 nouveaux ce mois-ci', wide: true },
];

// Le bouton « Nouveau mix » qui s'ouvre en formulaire (planche section 11, effet E12) : le vrai formulaire de
// `NewMixDialog`, mais « Créer » ne crée rien ici (simple vibration de réussite).
function NewMixDemo() {
  const [name, setName] = useState('');
  const [place, setPlace] = useState(DEFAULT_NEW_MIX_PLACE);
  return (
    <MorphDialog
      label="Nouveau mix"
      title="Nouveau mix"
      confirmLabel="Créer"
      cancelLabel="Annuler"
      onConfirm={() => haptic.success()}
      onClosed={() => {
        setName('');
        setPlace(DEFAULT_NEW_MIX_PLACE);
      }}
      color="rgba(255,255,255,0.12)"
      dialogHeight={264}
      placement="top"
    >
      <NewMixForm name={name} onName={setName} place={place} onPlace={setPlace} />
    </MorphDialog>
  );
}

// Appui (planche section 3) : un grand bouton, une puce, un bouton rond, le bouton qui s'ouvre.
function PressDemo() {
  return (
    <>
      <View style={[styles.wrap, { gap: 12, alignItems: 'center' }]}>
        <Button variant="accent" color="#9575FF" label="Lancer" haptic={haptic.medium} onPress={() => {}} />
        <Chip label="Puce" onPress={() => {}} />
        <IconButton icon="back" haptic={haptic.light} onPress={() => {}} accessibilityLabel="Retour" />
        <MorphDialog
          label="Recevoir"
          title="Confirmer"
          message="Veux-tu vraiment recevoir cette séance dans Mes mix ?"
          confirmLabel="Recevoir"
          cancelLabel="Annuler"
          onConfirm={() => haptic.success()}
        />
        <NewMixDemo />
      </View>
      <Text style={[styles.lineSub, { marginTop: SPACE.lg }]}>
        {`appui : grand ${Math.round(MOTION.press.scale * 100)} % · petit ${Math.round(MOTION.press.scaleSmall * 100)} % · rond ${Math.round(MOTION.press.scaleRound * 100)} % · ressort doux · une seule vibration de suite sur le même élément`}
      </Text>
      <Text style={styles.lineSub}>
        {`bouton qui s'ouvre : le texte du bouton VOYAGE avec la fenêtre jusqu'à la place exacte du titre (il grossit en route : rien ne se replace après coup) · la fenêtre grandit en ${secs(MOTION.morph.duration)}, PUIS le titre et le message (ou le formulaire « Nouveau mix », avec son champ et ses lieux) prennent sa suite sur place en ${secs(MOTION.morph.textIn)} · retour : ils s'effacent en ${secs(MOTION.morph.textOut)}, PUIS la fenêtre rétrécit en ${secs(MOTION.morph.closeDuration)} et le texte revient au centre du bouton · fond assombri à ${Math.round(MOTION.morph.scrim * 100)} %`}
      </Text>
    </>
  );
}

function SegmentedDemo() {
  const [v, setV] = useState('me');
  return (
    <>
      <Segmented
        options={SWAP_TABS}
        value={v}
        onChange={(next) => {
          haptic.selection();
          setV(next);
        }}
      />
      <Text style={[styles.lineSub, { marginTop: SPACE.md }]}>
        {`ressort doux · ${secs(MOTION.select.slide)} · la couleur du texte change en fondu`}
      </Text>
    </>
  );
}

// Durée en secondes, sans zéro inutile : 520 → « 0,52 s », 1000 → « 1 s », 1800 → « 1,8 s ».
const secs = (ms) => `${String(Number((ms / 1000).toFixed(2))).replace(".", ",")} s`;

// PLANCHE, sections 1 à 4 — dans le même ordre, avec les mêmes éléments.
export function MotionPage() {
  const still = useStill();
  const [run, setRun] = useState(0);
  return (
    <>
      <Demo
        title="Immobile ?"
        note="Oui si « Réduire les animations » est actif sur le téléphone, ou si le téléphone chauffe ou manque de batterie. Alors tout s'affiche d'emblée, sans effet."
      >
        <Text style={styles.lineLabel}>{still ? 'Oui : aucun effet' : 'Non : les effets jouent'}</Text>
      </Demo>
      <Demo
        title="1 · Squelette : reflet, puis fonte"
        note="Pendant le chargement, une bande de lumière douce traverse CHAQUE bloc, de la droite vers la gauche (le même sens que la fonte qui suit), sans arrêt. Quand c'est prêt, le squelette se dissout de la droite vers la gauche avec un bord très doux, et la vraie carte apparaît par le même bord : elle se découvre en même temps, dans le même sens, et les deux finissent à la même seconde. C'est le même mouvement sur le Profil, l'Accueil, les Trophées…"
      >
        <CardLoadDemo />
        <Text style={[styles.lineSub, { marginTop: SPACE.md }]}>
          {`reflet : ${secs(MOTION.shimmer.period)} par passage, droite → gauche, sans pause · fonte : ${secs(MOTION.wipe.duration)}, bord = ${Math.round(MOTION.wipe.soft * 100)} % de la largeur, départ après ${secs(MOTION.wipe.delay)} · le squelette reste visible au moins ${secs(MOTION.skeleton.minShow)} · ralenti ×2 si le téléphone chauffe · immobile si « réduire les animations »`}
        </Text>
      </Demo>
      <Demo
        title="2 · Arrivée des blocs"
        note="À l'ouverture d'un écran : les blocs arrivent l'un après l'autre (8 au plus), sans se presser."
      >
        <View key={run} style={styles.tiles}>
          {CASCADE_TILES.map((tile, i) => (
            <Reveal key={tile.title} index={i} style={tile.wide ? styles.tileWide : styles.tile}>
              <SoftSurface color="#9575FF" level={2} radius={24} style={styles.tileBody}>
                <Text style={styles.lineLabel}>{tile.title}</Text>
                <Text style={styles.lineSub}>{tile.sub}</Text>
              </SoftSurface>
            </Reveal>
          ))}
        </View>
        <Button variant="glass" size="sm" label="Rejouer la cascade" haptic={haptic.light} onPress={() => setRun((r) => r + 1)} style={{ marginTop: SPACE.lg }} />
        <Text style={[styles.lineSub, { marginTop: SPACE.md }]}>
          {`cascade : départ ${secs(MOTION.enter.base)} · écart ${secs(MOTION.enter.step)} · durée ${secs(MOTION.enter.duration)} · monte de ${MOTION.enter.rise} · courbe calme`}
        </Text>
      </Demo>
      <Demo
        title="2 · Défilement"
        note="En défilant vers le bas : chaque ligne ou bloc monte et s'éclaircit en entrant par le bas de l'écran, au rythme du doigt. Fais défiler le texte dans la boîte."
      >
        <ScrollRevealDemo />
        <Text style={[styles.lineSub, { marginTop: SPACE.md }]}>
          {`monte de ${MOTION.scrollReveal.rise} · fondu · zone de ${Math.round(MOTION.scrollReveal.zone * 100)} % de la hauteur au-dessus du bord du bas · ce qui est déjà à l'écran à l'ouverture est posé d'emblée`}
        </Text>
      </Demo>
      <Demo
        title="3 · Appui"
        note="Maintiens le doigt : l'objet s'enfonce doucement, puis revient. Le lancement d'une séance garde SA transition « FLEX » (intro et transition de lancement ne sont jamais touchées). Certains boutons peuvent s'ouvrir en fenêtre de confirmation : touche « Recevoir »."
      >
        <PressDemo />
      </Demo>
      <Demo title="4 · Pastille qui glisse" note="Le choix actif est une pastille qui glisse d'un onglet à l'autre (Profil, Historique, Sportifs).">
        <SegmentedDemo />
      </Demo>
      <Demo
        title="4 bis · Rubriques serrées"
        note="Page « Analyse avancée » (10/12) : quatre rubriques sur une ligne, la même pastille qui glisse en version serrée (marges et texte réduits d'un cran)."
      >
        <CompactTabsDemo />
      </Demo>
      <Demo
        title="4 ter · Carte agrandie"
        note="Profil › Stats › Activité (10/12) : touche le CENTRE d'une carte : elle grossit de 6 % sur un fond flouté et assombri ; on touche les barres pour lire les valeurs ; on referme en touchant le fond ou avec le retour d'Android. Les bords changent de vue (gauche : avant, droite : suivante). À essayer sur le vrai Profil."
      >
        <Text style={styles.lineSub}>
          {`grossit de ${Math.round((MOTION.focus.lift - 1) * 100)} % en ${secs(MOTION.focus.duration)} · retour en ${secs(MOTION.focus.closeDuration)} · fond assombri à ${Math.round(MOTION.focus.scrim * 100)} % · flou bas (${MOTION.focus.blur}) : un flou fort fait ressortir des bandes`}
        </Text>
      </Demo>
    </>
  );
}

const COMPACT_TABS = [
  { id: 'time', label: 'Temps' },
  { id: 'formats', label: 'Formats' },
  { id: 'rhythm', label: 'Rythme' },
  { id: 'games', label: 'Jeux' },
];

function CompactTabsDemo() {
  const [v, setV] = useState('time');
  return <ProfileTabs value={v} onChange={setV} tabs={COMPACT_TABS} compact />;
}

// PLANCHE, section 5 — la page « Entre les écrans » : le rideau en biais pour tous les changements de page, puis le
// changement de rubrique et le chargement d'un écran entier (les mêmes mécanismes que sur le Profil).
export function ScreensPage() {
  return (
    <>
      <Demo
        title="5 · Transitions entre écrans"
        note="Le rideau en biais : une lame en parallélogramme balaie l'écran pendant que la page change derrière, puis elle repart. Dans l'app il joue à CHAQUE changement de page, avec la couleur de la page d'arrivée (rubrique, mode…), sauf l'intro, la transition de lancement « FLEX », le décompte et la séance, qui restent intacts. Les glissements de la planche (entrer, revenir, rubrique) ont laissé la place au rideau : tu as validé « rideau en biais pour tous les changements de page »."
      >
        <CurtainDemo />
        <Text style={[styles.lineSub, { marginTop: SPACE.md }]}>
          {`rideau en biais ${secs(MOTION.curtain.cover + MOTION.curtain.holdMin + MOTION.curtain.exit)} (la page change à mi-course, cachée derrière la lame) · immobile : fondu de 0,12 s seulement`}
        </Text>
      </Demo>
      <Demo
        title="Changer de rubrique"
        note="Le vrai mécanisme du Profil : l'ancien contenu s'efface, un squelette qui brille tient la place (au moins un reflet complet), puis il fond de la droite vers la gauche pendant que le nouveau se découvre par le même bord. Touche Moi, Stats, Communauté."
      >
        <TabSwapDemo />
      </Demo>
      <Demo title="Un chargement d'écran" note="Le squelette brille, puis il fond de la droite vers la gauche et le contenu arrive dessous.">
        <LoadDemo />
      </Demo>
      <Demo
        title="Fiche d'un sportif"
        note="Ce que tu vois sur le profil d'un autre sportif (10/12) : le chiffre du niveau défile jusqu'à sa valeur, les barres de la semaine poussent l'une après l'autre. Même rythme que ton Profil. Sur la vraie fiche, tout arrive derrière un squelette sur mesure, et les rubriques changent en douceur."
      >
        <VisitorDemo />
      </Demo>
    </>
  );
}

const VISITOR_DAYS = [60, 0, 100, 40, 0, 80, 0];

function VisitorDemo() {
  const [run, setRun] = useState(0);
  return (
    <>
      <View key={run}>
        <VisitorLevel level={12} pct={64} />
        <VisitorWeek days={VISITOR_DAYS} target={4} />
      </View>
      <Button
        variant="glass"
        size="sm"
        label="Rejouer"
        haptic={haptic.light}
        onPress={() => setRun((k) => k + 1)}
        style={{ marginTop: SPACE.sm }}
      />
    </>
  );
}
/* ───────────── Effets (tes idées du 09/12) ───────────── */
const COUNTER_TEXT = { fontFamily: fonts.display, fontSize: 64, color: '#FFFFFF' };

// Compteur à rouleau : le chiffre qui change monte et s'efface, le nouveau monte du bas.
function CounterDemo() {
  const [n, setN] = useState(22);
  const gap = { marginRight: SPACE.sm, marginBottom: SPACE.sm };
  return (
    <>
      <View style={styles.counterBox}>
        <RollingNumber value={n} style={COUNTER_TEXT} lineHeight={78} />
      </View>
      <View style={styles.wrap}>
        <Button variant="glass" size="sm" label="22 → 33" haptic={haptic.light} onPress={() => setN((v) => (v === 33 ? 22 : 33))} style={gap} />
        <Button variant="glass" size="sm" label="+1" haptic={haptic.light} onPress={() => setN((v) => v + 1)} style={gap} />
        <Button variant="glass" size="sm" label="−1" haptic={haptic.light} onPress={() => setN((v) => Math.max(0, v - 1))} style={gap} />
        <Button variant="glass" size="sm" label="Au hasard" haptic={haptic.light} onPress={() => setN(Math.floor(Math.random() * 1000))} style={gap} />
      </View>
    </>
  );
}

// Le temps du chrono (15/12/2026) : chaque seconde se pose d'emblée, le temps ROULE seulement quand la phase change
// (travail 0:08 ↔ repos 0:05 ici, pour voir le passage vite). Démo seulement : la vraie séance garde son moteur.
const CHRONO_PHASES = [
  { label: 'TRAVAIL', secs: 8 },
  { label: 'REPOS', secs: 5 },
];
const chronoText = (s) => `00:${String(s).padStart(2, '0')}`;
function ChronoRollDemo() {
  const [step, setStep] = useState({ phase: 0, left: CHRONO_PHASES[0].secs, round: 1 });
  useEffect(() => {
    const id = setInterval(() => {
      setStep((s) => {
        if (s.left > 1) return { ...s, left: s.left - 1 };
        const phase = (s.phase + 1) % CHRONO_PHASES.length;
        return { phase, left: CHRONO_PHASES[phase].secs, round: phase === 0 ? (s.round % 8) + 1 : s.round };
      });
    }, 1000);
    return () => clearInterval(id);
  }, []);
  const p = CHRONO_PHASES[step.phase];
  return (
    <View style={styles.counterBox}>
      <Text style={styles.lineSub}>{p.label}</Text>
      <RollText text={chronoText(step.left)} rollKey={`${p.label}#${step.round}`} style={COUNTER_TEXT} lineHeight={78} />
      <RollText text={`${step.round}/8`} style={[COUNTER_TEXT, { fontSize: 20 }]} lineHeight={26} />
    </View>
  );
}

// Vague de cases : la grille de l'activité, case du jour en jaune.
// Le chiffre d'une case (de démonstration : un nombre de séances entre 0 et 9, toujours le même pour une même case).
const waveValue = (r, c) => (r * 7 + c * 3 + ((r * c) % 4)) % 10;
function WaveDemo() {
  const [run, setRun] = useState(0);
  return (
    <>
      <View style={styles.waveBox}>
        <WaveGrid rows={7} cols={10} size={24} gap={5} highlight={{ row: 0, col: 0 }} replayKey={run} values={waveValue} />
      </View>
      <Button variant="glass" size="sm" label="Rejouer la vague" haptic={haptic.light} onPress={() => setRun((r) => r + 1)} style={{ marginTop: SPACE.lg }} />
    </>
  );
}

// Texte qui se révèle quand on descend : chaque ligne monte et s'éclaircit en entrant par le bas.
const REVEAL_LINES = [
  'Chaque séance commence par un premier pas.',
  'Respire, installe-toi, le chrono s’occupe du reste.',
  'Un effort, puis un repos : le rythme fait le travail.',
  'Tu n’as pas besoin d’aller vite, seulement de revenir.',
  'Les petites séries d’aujourd’hui font les grosses d’après-demain.',
  'Quand ça pique, ralentis la fin, jamais le début.',
  'Le repos aussi fait partie de la séance.',
  'Note ce que tu as fait : ton futur toi dira merci.',
  'Un jour sans envie compte quand même s’il finit en séance.',
  'Et demain, on recommence, tranquillement.',
];
function ScrollRevealDemo() {
  const scroll = useScrollReveal();
  return (
    <View style={styles.revealBox}>
      <AnimatedSoftScrollView
        {...scroll.scrollProps}
        nestedScrollEnabled
        showsVerticalScrollIndicator={false}
        fadingEdgeLength={SOFT_EDGE_SHEET}
        contentContainerStyle={styles.revealContent}
      >
        <ScrollRevealScope scroll={scroll}>
          {REVEAL_LINES.map((line) => (
            <ScrollReveal key={line} byZone>
              <Text style={styles.revealLine}>{line}</Text>
            </ScrollReveal>
          ))}
        </ScrollRevealScope>
      </AnimatedSoftScrollView>
    </View>
  );
}

// En-tête qui se replie (planche section 6) : le grand titre rétrécit, la ligne d'explication disparaît.

// PLANCHE, sections 6 à 8.
export function EffectsPage() {
  return (
    <>
      <Demo
        title="6 · En-tête qui se replie"
        note="Le grand titre qui rétrécit quand la liste défile. En pause : il faisait planter le téléphone."
      >
        <Text style={styles.lineSub}>
          Démo retirée le 15/12 : cet en-tête faisait planter le téléphone (manque de mémoire), comme dans l'Historique. Il sera réécrit puis testé avant de revenir.
        </Text>
      </Demo>
      <Demo
        title="7 · Compteur à rouleau"
        note="Quand un chiffre change, l'ancien monte et s'efface pendant que le nouveau arrive du bas ; seule la colonne qui change roule, les unités d'abord. Garde-fou défilement rapide : si une valeur change plus vite que son rouleau, le chiffre est posé d'emblée au lieu d'empiler des animations. Touche « 22 → 33 »."
      >
        <CounterDemo />
        <Text style={[styles.lineSub, { marginTop: SPACE.md }]}>
          {`${secs(MOTION.counter.duration)} par chiffre · colonnes décalées de ${secs(MOTION.counter.step)} · parcourt ${String(MOTION.counter.travel).replace('.', ',')} ligne · immobile : le chiffre change d'emblée`}
        </Text>
      </Demo>
      <Demo
        title="7 bis · Le temps du chrono"
        note="Ta décision du 15/12 : chaque seconde se pose d'emblée (chiffre net, lisible de loin) ; le temps roule seulement quand la phase change, et le petit compteur de tours roule quand il change. Ici le travail dure 8 s et le repos 5 s pour voir le passage."
      >
        <ChronoRollDemo />
      </Demo>
      <Demo
        title="8 · Vague de cases"
        note="Pour la grille d'activité du Profil : les cases arrivent en diagonale depuis le coin en haut à gauche (la case du jour en jaune), chacune grossit en s'éclaircissant. Touche une case : son chiffre s'écrit dedans (un seul à la fois, jamais une bulle par-dessus les voisines) ; retouche-la pour l'éteindre."
      >
        <WaveDemo />
        <Text style={[styles.lineSub, { marginTop: SPACE.md }]}>
          {`écart ${MOTION.gridWave.step} ms par diagonale (réduit pour tenir dans ${secs(MOTION.gridWave.maxTotal)}) · ${secs(MOTION.gridWave.duration)} par case · grossit de ${Math.round(MOTION.gridWave.scaleFrom * 100)} % à 100 %`}
        </Text>
      </Demo>
    </>
  );
}

// Un bloc « Niveau » (planche section 9). `reserved` : la place du décor est RÉSERVÉE (marge du bas de la hauteur du
// calque + un souffle) ; sinon les graduations passent sur la ligne « 285 / 400 XP ».
const NIVEAU_TICKS = Array.from({ length: 25 }, (_, i) => i);
function LevelBlock({ reserved }) {
  return (
    <View style={[styles.nv, { paddingBottom: reserved ? 34 : 18 }]}>
      <View style={styles.nvRow}>
        <Text style={styles.nvBig}>8</Text>
        <View style={styles.nvText}>
          <Text style={styles.nvLine}>
            {'Encore '}
            <Text style={styles.nvBold}>environ 11 chronos</Text>
            {' avant le niveau 9'}
          </Text>
          <Text style={styles.nvXp}>285 / 400 XP</Text>
        </View>
      </View>
      <View pointerEvents="none" style={[styles.nvTicks, { bottom: reserved ? 8 : 16 }]}>
        {NIVEAU_TICKS.map((i) => (
          <View key={i} style={[styles.nvTick, i % 5 === 0 && styles.nvTickMajor]} />
        ))}
      </View>
    </View>
  );
}

// Le tableau des règles (planche section 10) : mouvement, durée, quand.
const RULE_ROWS = [
  ['Appui', 'ressort doux', 'chaque toucher, jamais bloquant'],
  ['Arrivée en cascade', '0,7 s · écart 0,11 s', "à l'ouverture d'un écran, 8 blocs au plus"],
  ['Apparition au défilement', 'suit le doigt', 'blocs et lignes qui entrent par le bas'],
  ['Changement de choix', '0,26 s (fondu) · 0,48 s (pastille)', 'puces, onglets'],
  ['Transition d\'écran', '0,9 s (rideau en biais)', 'chaque changement de page'],
  ['Reflet des squelettes', '1,8 s en continu', 'seule boucle permise (avec l\'ambiance)'],
  ['Squelette visible', 'au moins 1,8 s (1,4 s pour une rubrique)', 'avant de fondre : il joue son reflet complet'],
  ['Fonte du squelette', '1 s, bord très doux, droite → gauche', 'quand l\'écran est prêt'],
  ['Un effet à la fois', 'fonte → cascade → chiffres, barres, vague', 'jamais deux animations qui se chevauchent'],
  ['Bouton qui s\'ouvre', '0,52 s (retour 0,42 s)', 'confirmations choisies, un seul effet important à la fois'],
  ['Compteur à rouleau', '0,65 s par chiffre', 'un chiffre qui change ; le chrono : seulement au changement de phase'],
  ['Vague de cases', '1,1 s au plus en tout', 'grille d\'activité'],
  ['Immobile', '0', '« Réduire les animations », ou téléphone chaud / batterie faible (niveau 2)'],
  ['Jamais touché', '—', 'intro, transition de lancement « FLEX », décompte 3-2-1, moteur de la séance'],
  ['Jamais deux éléments l\'un sur l\'autre', '—', 'tout calque ajouté dans un bloc réserve sa place'],
];

// PLANCHE, sections 9 et 10 — la règle « jamais l'un sur l'autre » et le tableau des règles.
export function RulesPage() {
  return (
    <>
      <Demo
        title="9 · Jamais deux éléments l'un sur l'autre"
        note="Sur le bloc « Niveau » en mode partage, les graduations violettes du décor passaient sur « 285 / 400 XP ». Règle : chaque élément a SA zone ; un calque ajouté dans un bloc RÉSERVE sa place (marge de la hauteur du calque + un souffle)."
      >
        <View style={{ gap: SPACE.lg }}>
          <View>
            <Text style={styles.nvTag}>AVANT · SE CHEVAUCHE</Text>
            <LevelBlock reserved={false} />
          </View>
          <View>
            <Text style={styles.nvTag}>APRÈS · PLACE RÉSERVÉE</Text>
            <LevelBlock reserved />
          </View>
        </View>
        <Text style={[styles.lineSub, { marginTop: SPACE.md }]}>
          test avant livraison : texte le plus long · plus grande police du téléphone · plus petite fenêtre · 3 lignes au lieu de 2 · mode partage ouvert · avec et sans effet
        </Text>
      </Demo>
      <Demo title="10 · Les règles" note="Ce qu'on retient. Les durées sont celles de lib/motionRules.js.">
        <View style={styles.rules}>
          <View style={styles.ruleRow}>
            <Text style={[styles.ruleHead, styles.ruleA]}>MOUVEMENT</Text>
            <Text style={[styles.ruleHead, styles.ruleB]}>DURÉE</Text>
            <Text style={[styles.ruleHead, styles.ruleC]}>QUAND</Text>
          </View>
          {RULE_ROWS.map(([a, b, c]) => (
            <View key={a} style={styles.ruleRow}>
              <Text style={[styles.ruleCell, styles.ruleA, styles.ruleName]}>{a}</Text>
              <Text style={[styles.ruleCell, styles.ruleB]}>{b}</Text>
              <Text style={[styles.ruleCell, styles.ruleC]}>{c}</Text>
            </View>
          ))}
        </View>
      </Demo>
    </>
  );
}
/* ───────────── Ensemble et textures (lot 10 bis) ───────────── */
const TEXTURES = [
  { value: 'actuel', label: 'Actuelle' },
  { value: 'leger', label: 'Légère' },
  { value: 'marque', label: 'Marquée' },
  { value: 'mat', label: 'Mate' },
];
const ALL_MODES = [...MODES.slice(0, 2), { id: 'basic', label: 'BASIC', color: '#9A9A9A' }, ...MODES.slice(2)];

export function EnsemblePage() {
  const [texture, setTexture] = useState(getSurfacePreview);
  // En partant de la page, tout le reste de l'app reprend la texture actuelle.
  useEffect(() => () => setSurfacePreview('actuel'), []);
  const pick = (v) => {
    haptic.selection();
    setSurfacePreview(v);
    setTexture(v);
  };
  return (
    <>
      <Demo title="Texture du verre" note="Change d'un coup tout le verre doux de cette page. Les autres écrans gardent la texture actuelle.">
        <Segmented options={TEXTURES} value={texture} onChange={pick} />
      </Demo>
      {/* La clé remonte le contenu : chaque surface relit la texture choisie. */}
      <View key={texture} style={{ gap: GAP_STACK }}>
        <EnsembleBody />
      </View>
    </>
  );
}

function EnsembleBody() {
  const [row, setRow] = useState('b');
  const [checked, setChecked] = useState(true);
  const [chip, setChip] = useState('tous');
  const [copied, setCopied] = useState(false);
  const timer = useRef(null);
  useEffect(() => () => clearTimeout(timer.current), []);
  const copy = () => {
    setCopied(true);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setCopied(false), 2200);
  };
  return (
    <>
      <Demo title="Cartes par mode" note="Niveau 1 : la carte principale, teintée par le mode.">
        <View style={[styles.row, styles.ensWrap, { gap: GAP_SIDE }]}>
          {ALL_MODES.map((m) => (
            <SoftSurface key={m.id} color={m.color} level={1} radius={SURFACE_RADIUS.tile} style={styles.ensModeCard}>
              <Text style={styles.lineLabel}>{m.label}</Text>
            </SoftSurface>
          ))}
        </View>
      </Demo>
      <Demo title="Surfaces neutres" note="Niveaux 1, 2 et 3, sans couleur.">
        <View style={[styles.row, { gap: GAP_SIDE }]}>
          {[1, 2, 3].map((lv) => (
            <SoftSurface key={lv} level={lv} radius={SURFACE_RADIUS.tile} style={[styles.sampleSmall, styles.flex1]}>
              <Text style={styles.lineSub}>{`Niveau ${lv}`}</Text>
            </SoftSurface>
          ))}
        </View>
      </Demo>
      <Demo title="Champ, choix et cases" note="Champ de saisie, ligne choisie (anneau intérieur), case cochée, refusée.">
        <TextInput editable={false} value="Ton pseudo" style={styles.ensField} />
        <View style={{ gap: SPACE.sm, marginTop: SPACE.md }}>
          {[
            ['a', 'Musculation'],
            ['b', 'Street workout'],
          ].map(([id, label]) => (
            <PressTap
              key={id}
              selected={row === id}
              onHapticIn={haptic.selection}
              onPress={() => setRow(id)}
              style={[styles.ensRow, row === id && styles.ensRowOn]}
            >
              <Text style={styles.lineLabel}>{label}</Text>
            </PressTap>
          ))}
        </View>
        <View style={[styles.row, { gap: SPACE.lg, marginTop: SPACE.md }]}>
          <PressTap onHapticIn={haptic.light} onPress={() => setChecked((v) => !v)} style={[styles.ensBox, checked && styles.ensBoxOn]}>
            {checked ? <AppIcon name="check" size={14} color="#0A0A0A" /> : null}
          </PressTap>
          <View style={[styles.ensBox, styles.ensBoxDenied]} />
          <Text style={styles.lineSub}>Cochée (touche), refusée</Text>
        </View>
      </Demo>
      <Demo title="Pastilles et puces" note="Pastille d'icône des propositions, puces normale et choisie.">
        <View style={[styles.row, { gap: SPACE.md }]}>
          <View style={styles.ensPastille}>
            <AppIcon name="season" size={20} color="#FFFFFF" />
          </View>
          <View style={[styles.ensPastille, { backgroundColor: 'rgba(149,117,255,0.15)' }]}>
            <AppIcon name="calendar" size={20} color="#FFFFFF" />
          </View>
        </View>
        <Wrap>
          {[
            ['tous', 'Tous'],
            ['corps', 'Poids du corps'],
          ].map(([id, label]) => (
            <Chip key={id} label={label} selected={chip === id} onPress={() => setChip(id)} />
          ))}
        </Wrap>
      </Demo>
      <Demo title="Boutons" note="Principal coloré, plein, verre, discret.">
        <View style={{ gap: SPACE.sm }}>
          <Button variant="accent" color="#9575FF" label="Lancer" haptic={haptic.medium} onPress={() => {}} fullWidth />
          <Button variant="solid" label="Enregistrer" haptic={haptic.medium} onPress={() => {}} fullWidth />
          <Button variant="glass" label="Plus tard" haptic={haptic.light} onPress={() => {}} fullWidth />
          <Button variant="ghost" label="Annuler" haptic={haptic.light} onPress={() => {}} fullWidth />
        </View>
      </Demo>
      <Demo title="État vide et copie" note="Une liste encore vide, et le bouton qui confirme la copie.">
        <EmptyState compact icon="history" title="Rien pour l'instant" hint="Lance un chrono depuis l'accueil." />
        <CopyButton
          copied={copied}
          color="#9575FF"
          fullWidth
          label="Copier le lien"
          copiedLabel="Lien copié"
          haptic={haptic.light}
          onPress={copy}
          style={{ marginTop: SPACE.lg }}
        />
      </Demo>
    </>
  );
}

const styles = StyleSheet.create({
  counterBox: { height: 96, alignItems: 'flex-start', justifyContent: 'center', marginBottom: SPACE.md },
  waveBox: { minHeight: 7 * 22 + 6 * 6, alignItems: 'flex-start' },
  revealBox: { height: 280, borderRadius: 20, overflow: 'hidden' },
  revealContent: { paddingVertical: SPACE.md, gap: SPACE.xl },
  revealLine: { fontFamily: fonts.sansExtraBold, fontSize: 22, lineHeight: 30, color: 'rgba(255,255,255,0.92)' },
  cardFrame: { width: '100%', maxWidth: 360, minHeight: 318, borderRadius: 24, overflow: 'hidden', backgroundColor: 'rgba(255,255,255,0.04)' },
  cardCover: { height: 110 },
  cardBody: { paddingHorizontal: SPACE.lg, paddingBottom: SPACE.lg },
  cardAvatar: { width: 56, height: 56, borderRadius: 28, marginTop: -28, marginBottom: SPACE.md, alignItems: 'center', justifyContent: 'center', backgroundColor: '#FFC933', borderWidth: 3, borderColor: '#14111B' },
  cardAvatarText: { fontFamily: fonts.sansExtraBold, fontSize: 17, color: '#000000' },
  cardStats: { flexDirection: 'row', justifyContent: 'space-between', marginTop: SPACE.lg },
  cardStat: { width: '31%', alignItems: 'center', paddingVertical: SPACE.sm, borderRadius: 12, backgroundColor: 'rgba(255,255,255,0.05)' },
  cardStatValue: { fontFamily: fonts.sansExtraBold, fontSize: 16, color: '#FFFFFF' },
  cardStatLabel: { fontFamily: fonts.sansMedium, fontSize: 11, color: 'rgba(255,255,255,0.45)', marginTop: 2 },
  demoTitle: { fontFamily: fonts.sansExtraBold, fontSize: 16, color: '#FFFFFF', marginBottom: 4, paddingHorizontal: 4 },
  demoNote: { fontFamily: fonts.sansMedium, fontSize: 12.5, lineHeight: 17, color: 'rgba(255,255,255,0.55)', marginBottom: SPACE.md, paddingHorizontal: 4 },
  demoBox: { padding: SPACE.lg },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center' },
  stack: { gap: SPACE.md, alignItems: 'flex-start' },
  row: { flexDirection: 'row', alignItems: 'center' },
  flex1: { flex: 1 },
  toggleLine: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: SPACE.sm },
  toggleText: { flex: 1, paddingRight: SPACE.md },
  lineLabel: { fontFamily: fonts.sansBold, fontSize: 15, color: '#FFFFFF' },
  lineSub: { fontFamily: fonts.sansMedium, fontSize: 12.5, color: 'rgba(255,255,255,0.6)', marginTop: 2 },
  sample: { paddingVertical: SPACE.xl, paddingHorizontal: SPACE.lg },
  sampleSmall: { paddingVertical: SPACE.lg, paddingHorizontal: SPACE.lg },
  ensWrap: { flexWrap: 'wrap' },
  ensModeCard: { width: '47%', paddingVertical: SPACE.xl, paddingHorizontal: SPACE.lg },
  ensField: { ...SOFT_FIELD, paddingHorizontal: SPACE.lg, paddingVertical: SPACE.lg, fontFamily: fonts.sansSemibold, fontSize: 15, color: '#FFFFFF' },
  ensRow: { paddingHorizontal: SPACE.lg, paddingVertical: SPACE.lg, borderRadius: SURFACE_RADIUS.tile, backgroundColor: 'rgba(255,255,255,0.055)', boxShadow: SURFACE_HIGHLIGHT },
  ensRowOn: { backgroundColor: 'rgba(255,255,255,0.10)', boxShadow: SURFACE_SELECTED },
  ensBox: { width: 22, height: 22, borderRadius: 7, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.12)', boxShadow: SURFACE_HIGHLIGHT },
  ensBoxOn: { backgroundColor: '#FFFFFF' },
  ensBoxDenied: { boxShadow: 'inset 0 0 0 1.5px #FF5454' },
  ensPastille: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.10)', boxShadow: SURFACE_HIGHLIGHT, marginBottom: SPACE.md },
  scaleNum: { width: 28, fontFamily: fonts.monoBold, fontSize: 12, color: 'rgba(255,255,255,0.7)' },
  scaleBar: { height: 10, borderRadius: 5, backgroundColor: 'rgba(149,117,255,0.55)' },
  toastZone: { height: 70, marginBottom: SPACE.sm, justifyContent: 'flex-end' },
  bannerZone: { height: 150, marginBottom: SPACE.sm, overflow: 'hidden', borderRadius: 20 },
  swapZone: { minHeight: 290, marginVertical: SPACE.md },
  swapSkeleton: { position: 'absolute', top: 0, left: 0, right: 0 },
  pressBlock: { borderRadius: 24, paddingVertical: SPACE.xxl, alignItems: 'center', backgroundColor: 'rgba(149,117,255,0.14)' },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  tile: { flexBasis: '45%', flexGrow: 1 },
  tileWide: { width: '100%' },
  tileBody: { minHeight: 84, padding: 16 },
  phone: { width: 250, height: 340, alignSelf: 'center', borderRadius: 34, overflow: 'hidden', backgroundColor: '#0A0A0A', borderWidth: 1, borderColor: 'rgba(255,255,255,0.14)', paddingTop: 30, paddingHorizontal: 16 },
  phoneTitle: { fontFamily: fonts.sansExtraBold, fontSize: 20, color: '#FFFFFF', marginBottom: 12 },
  phoneTabs: { flexDirection: 'row', gap: 8, marginBottom: 12 },
  phoneTab: { fontFamily: fonts.sansBold, fontSize: 12, color: 'rgba(255,255,255,0.6)', paddingVertical: 5, paddingHorizontal: 12, borderRadius: 14, overflow: 'hidden', backgroundColor: 'rgba(255,255,255,0.07)' },
  phoneTabOn: { color: '#0B0B0E', backgroundColor: '#FFFFFF' },
  phoneButton: { alignItems: 'center', marginTop: SPACE.lg },
  nv: { borderRadius: 28, padding: 18, backgroundColor: 'rgba(149,117,255,0.14)', borderWidth: 1.5, borderColor: 'rgba(183,163,255,0.7)' },
  nvRow: { flexDirection: 'row', alignItems: 'flex-start' },
  nvBig: { width: 56, fontFamily: fonts.display, fontSize: 64, lineHeight: 76, color: '#B7A3FF', marginRight: 14 },
  nvText: { width: 170 },
  nvLine: { fontFamily: fonts.sansMedium, fontSize: 14.5, lineHeight: 20, color: 'rgba(255,255,255,0.75)' },
  nvBold: { fontFamily: fonts.sansBold, color: '#FFFFFF' },
  nvXp: { fontFamily: fonts.monoBold, fontSize: 10.5, color: 'rgba(255,255,255,0.42)', marginTop: 6 },
  nvTicks: { position: 'absolute', left: 18, right: 18, height: 9, flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between' },
  nvTick: { width: 1.5, height: 5, backgroundColor: 'rgba(183,163,255,0.55)' },
  nvTickMajor: { height: 9, backgroundColor: '#B7A3FF' },
  nvTag: { fontFamily: fonts.monoBold, fontSize: 10, letterSpacing: 2, color: 'rgba(255,255,255,0.42)', marginBottom: 10 },
  rules: { gap: 0 },
  ruleRow: { flexDirection: 'row', alignItems: 'flex-start', paddingVertical: 9, borderBottomWidth: 1, borderBottomColor: 'rgba(255,255,255,0.07)', gap: 10 },
  ruleHead: { fontFamily: fonts.monoBold, fontSize: 10, letterSpacing: 1.5, color: 'rgba(255,255,255,0.42)' },
  ruleCell: { fontFamily: fonts.sansMedium, fontSize: 12.5, lineHeight: 17, color: 'rgba(255,255,255,0.72)' },
  ruleName: { fontFamily: fonts.sansBold, color: '#FFFFFF' },
  ruleA: { flex: 1.1 },
  ruleB: { flex: 1.2 },
  ruleC: { flex: 1.4 },
});
