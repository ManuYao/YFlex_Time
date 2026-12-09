import { useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import Button from '../common/Button';
import Chip from '../common/Chip';
import IconButton from '../common/IconButton';
import MaintenanceBanner from '../common/MaintenanceBanner';
import MiniToast from '../common/MiniToast';
import PressTap from '../common/PressTap';
import Reveal from '../common/Reveal';
import Segmented from '../common/Segmented';
import { SkeletonBlock, SkeletonGroup } from '../common/Skeleton';
import SoftSurface from '../common/SoftSurface';
import Toggle from '../common/Toggle';
import useStill from '../../hooks/useStill';
import { haptic } from '../../hooks/useHaptic';
import { fonts } from '../../lib/fonts';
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
      <Demo title="Variantes" note="« Lancer » est plein (à plat) : dis-moi s'il doit passer en verre teinté.">
        <View style={styles.stack}>
          <Button variant="accent" color="#FF5454" icon="play" label="Lancer" haptic={haptic.medium} onPress={() => {}} fullWidth />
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
export function MotionPage() {
  const still = useStill();
  const [run, setRun] = useState(0);
  return (
    <>
      <Demo
        title="Immobile ?"
        note="Oui si « Réduire les animations » est actif sur le téléphone, ou si le téléphone chauffe ou manque de batterie. Alors tout s'affiche d'emblée."
      >
        <Text style={styles.lineLabel}>{still ? 'Oui : aucun effet' : 'Non : les effets jouent'}</Text>
      </Demo>
      <Demo title="Arrivée en cascade" note="Comme sur le Profil : un bloc après l'autre, 8 au plus.">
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
      <Demo title="Chargement" note="Aujourd'hui : les blocs respirent. Le reflet qui passe arrive après ton accord sur la planche Mouvement.">
        <SkeletonGroup>
          <View style={[styles.row, { gap: SPACE.md, marginBottom: SPACE.md }]}>
            <SkeletonBlock width={46} height={46} radius={23} />
            <View style={styles.flex1}>
              <SkeletonBlock width="70%" height={14} />
              <SkeletonBlock width="45%" height={12} style={{ marginTop: SPACE.sm }} />
            </View>
          </View>
          <SkeletonBlock height={92} radius={20} />
        </SkeletonGroup>
      </Demo>
      <Demo title="Appui" note="Maintiens : le bloc s'enfonce, puis revient avec un petit rebond.">
        <PressTap tapScale={0.96} onHapticIn={haptic.light} style={styles.pressBlock}>
          <Text style={styles.lineLabel}>Maintiens-moi</Text>
        </PressTap>
      </Demo>
    </>
  );
}

const styles = StyleSheet.create({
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
  pressBlock: { borderRadius: 24, paddingVertical: SPACE.xxl, alignItems: 'center', backgroundColor: 'rgba(149,117,255,0.14)' },
});
