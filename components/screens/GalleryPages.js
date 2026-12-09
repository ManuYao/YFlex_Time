import { useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Animated, {
  runOnJS,
  useSharedValue,
  withDelay,
  withTiming,
} from 'react-native-reanimated';

import Button from '../common/Button';
import MorphDialog from '../common/MorphDialog';
import RollingNumber from '../common/RollingNumber';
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
import useStill from '../../hooks/useStill';
import useTabSwap from '../../hooks/useTabSwap';
import { playCurtainDemo } from '../../lib/pageCurtain';
import { curtainColor } from '../../lib/pageCurtainShape';
import { haptic } from '../../hooks/useHaptic';
import { easeCalm } from '../../lib/animations';
import { fonts } from '../../lib/fonts';
import { MOTION } from '../../lib/motionRules';
import { SOFT_EDGE_SHEET } from '../../lib/softEdge';
import { GAP_SIDE, GAP_STACK, SPACE, SPACE_STEPS } from '../../lib/spacing';
import { pushTrophyNotices } from '../../lib/trophyNotices';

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

// La VRAIE lame du rideau (components/common/PageCurtainHost.js, section 5 de la planche) : elle balaie tout l'écran,
// la page change derrière elle à mi-course. Ici deux pages factices ; dans l'app, c'est chaque changement de page.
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
      <SoftSurface level={2} radius={20} style={styles.sampleSmall}>
        <Text style={styles.lineLabel}>{page === 'menu' ? 'Menu' : 'Profil'}</Text>
      </SoftSurface>
      <Button variant="glass" size="sm" label="Jouer le rideau" haptic={haptic.light} onPress={play} style={{ marginTop: SPACE.lg }} />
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
  ['127', 'Séances'],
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
function CardLoadDemo() {
  const { phase, start, wipe } = useLoadCycle(2400);
  return (
    <>
      <View style={styles.cardFrame}>
        {phase !== 'loading' ? (
          <WipeReveal wipe={wipe}>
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

const secs = (ms) => `${(ms / 1000).toFixed(1).replace('.', ',')} s`;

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
        title="Changer de rubrique"
        note="Le vrai mécanisme du Profil : l'ancien contenu s'efface, un squelette qui brille tient la place, puis il fond de la droite vers la gauche pendant que le nouveau arrive bloc après bloc. Touche Moi, Stats, Communauté."
      >
        <TabSwapDemo />
      </Demo>
      <Demo
        title="Changer de page"
        note="Le rideau en biais de la planche (section 5, validée) : une lame balaie l'écran, la page change derrière, puis la lame repart. Sa couleur est celle de la page d'arrivée. Dans l'app, il joue à CHAQUE changement de page, sauf l'intro, le lancement, le décompte et la séance."
      >
        <CurtainDemo />
      </Demo>
      <Demo title="Un chargement" note="Le squelette brille pendant 2,6 s, puis il fond de la droite vers la gauche et le contenu arrive dessous.">
        <LoadDemo />
      </Demo>
      <Demo title="Arrivée en cascade" note="Un bloc après l'autre, 8 au plus, sans se presser.">
        <View key={run} style={{ gap: GAP_SIDE }}>
          {['Niveau', 'Ta semaine', 'Série', 'Séances', 'Trophées', 'Bilan de saison'].map((label, i) => (
            <Reveal key={label} index={i}>
              <SoftSurface level={2} radius={20} style={styles.sampleSmall}>
                <Text style={styles.lineLabel}>{label}</Text>
              </SoftSurface>
            </Reveal>
          ))}
        </View>
        <Button
          variant="glass"
          size="sm"
          label="Rejouer la cascade"
          haptic={haptic.light}
          onPress={() => setRun((r) => r + 1)}
          style={{ marginTop: SPACE.lg }}
        />
      </Demo>
      <Demo title="Appui" note="Maintiens : le bloc s'enfonce doucement, puis revient. Plus ou moins ferme selon la taille.">
        <PressTap tapScale={0.96} onHapticIn={haptic.light} style={styles.pressBlock}>
          <Text style={styles.lineLabel}>Maintiens-moi</Text>
        </PressTap>
      </Demo>
      <Demo title="Les vitesses du moment" note="Dis-moi si c'est encore trop vif ou trop lent : touche « Trop rapide » ou « Trop lent » en bas.">
        <View style={{ gap: SPACE.sm }}>
          <Text style={styles.lineSub}>{`Arrivée d'un bloc : ${secs(MOTION.enter.duration)}, un bloc toutes les ${secs(MOTION.enter.step)}`}</Text>
          <Text style={styles.lineSub}>{`Changement de rubrique : ${secs(MOTION.swap.out)} pour effacer, puis le squelette fond en ${secs(MOTION.wipe.duration)}`}</Text>
          <Text style={styles.lineSub}>{`Pastille qui glisse : ${secs(MOTION.select.slide)}`}</Text>
          <Text style={styles.lineSub}>{`Reflet du squelette : un passage toutes les ${secs(MOTION.shimmer.period + MOTION.shimmer.pause)}`}</Text>
          <Text style={styles.lineSub}>{`Compteur à rouleau : ${secs(MOTION.counter.duration)} par chiffre`}</Text>
          <Text style={styles.lineSub}>{`Bouton qui s'ouvre : ${secs(MOTION.morph.duration)}`}</Text>
        </View>
      </Demo>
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
      <Animated.ScrollView
        {...scroll.scrollProps}
        nestedScrollEnabled
        showsVerticalScrollIndicator={false}
        fadingEdgeLength={SOFT_EDGE_SHEET}
        contentContainerStyle={styles.revealContent}
      >
        <ScrollRevealScope scroll={scroll}>
          {REVEAL_LINES.map((line) => (
            <ScrollReveal key={line}>
              <Text style={styles.revealLine}>{line}</Text>
            </ScrollReveal>
          ))}
        </ScrollRevealScope>
      </Animated.ScrollView>
    </View>
  );
}

export function EffectsPage() {
  return (
    <>
      <Demo
        title="Carte qui se charge"
        note="Le squelette brille, puis il fond de la droite vers la gauche et la vraie carte apparaît dessous (exemple Motion). C'est ce qui se passe sur les vrais écrans."
      >
        <CardLoadDemo />
      </Demo>
      <Demo title="Compteur à rouleau" note="Le chiffre qui change monte et s'efface pendant que le nouveau arrive du bas, les unités d'abord. Touche « 22 → 33 ».">
        <CounterDemo />
      </Demo>
      <Demo title="Vague de cases" note="Les cases arrivent en diagonale depuis le coin, la case du jour en jaune. Touche une case : son chiffre s'écrit dedans (un seul à la fois). Pensé pour la grille d'activité du Profil.">
        <WaveDemo />
      </Demo>
      <Demo title="Texte qui se révèle" note="Fais défiler le texte dans la boîte : chaque ligne monte et s'éclaircit en entrant par le bas, au rythme de ton doigt.">
        <ScrollRevealDemo />
      </Demo>
      <Demo title="Bouton qui s'ouvre" note="Touche « Recevoir » : le bouton devient la fenêtre de confirmation, puis redevient le bouton quand tu la fermes.">
        <MorphDialog
          label="Recevoir"
          title="Confirmer"
          message="Veux-tu vraiment recevoir cette séance dans Mes mix ?"
          confirmLabel="Recevoir"
          cancelLabel="Annuler"
          onConfirm={() => haptic.success()}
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
  cardFrame: { minHeight: 318, borderRadius: 26, overflow: 'hidden', backgroundColor: 'rgba(255,255,255,0.04)' },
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
  scaleNum: { width: 28, fontFamily: fonts.monoBold, fontSize: 12, color: 'rgba(255,255,255,0.7)' },
  scaleBar: { height: 10, borderRadius: 5, backgroundColor: 'rgba(149,117,255,0.55)' },
  toastZone: { height: 70, marginBottom: SPACE.sm, justifyContent: 'flex-end' },
  bannerZone: { height: 150, marginBottom: SPACE.sm, overflow: 'hidden', borderRadius: 20 },
  swapZone: { minHeight: 290, marginVertical: SPACE.md },
  swapSkeleton: { position: 'absolute', top: 0, left: 0, right: 0 },
  pressBlock: { borderRadius: 24, paddingVertical: SPACE.xxl, alignItems: 'center', backgroundColor: 'rgba(149,117,255,0.14)' },
});
