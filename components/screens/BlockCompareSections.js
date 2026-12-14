import { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';

import AppIcon from '../common/AppIcon';
import PressTap from '../common/PressTap';
import BarChart from '../common/BarChart';
import DonutChart from '../common/DonutChart';
import BodyMap from '../common/BodyMap';
import RadarChart from '../common/RadarChart';
import DuelChart from '../common/DuelChart';
import StackBar from '../common/StackBar';
import { fonts } from '../../lib/fonts';
import { withAlpha } from '../../lib/phase-colors';
import { getCategory } from '../../lib/exercises';
import { getBlockType } from '../../lib/mix-blocks';
import { BODY_GROUP_IDS, groupDisplayName } from '../../lib/bodyMap';
import { haptic } from '../../hooks/useHaptic';
import {
  COMPARE_METRICS,
  RADAR_METRICS,
  formatCompareDuration,
  formatKg,
  formatMetric,
  metricOf,
  radarValues,
} from '../../lib/blockCompare';

/**
 * Le comparatif des blocs d'un jour, section par section (app/block-compare.js).
 *
 * Mise en page voulue par l'utilisateur (14/12/2026) : une page LONGUE qu'on
 * fait défiler, qui respire. Une idée par section, un titre et une phrase qui
 * dit quoi lire, de grands graphiques, et beaucoup d'air entre les sections
 * (rien de collé côte à côte). Chaque bloc garde sa lettre (A, B, C…) et sa
 * couleur sur tous les graphiques.
 */

// Couleur de chaque bloc, par sa position dans le jour.
export const BLOCK_COLORS = ['#FFFFFF', '#9575FF', '#4DD8E8', '#F0C954', '#FF6B8B', '#7EE0A5', '#FF9F5A', '#B8B8C8'];
export const blockColor = (index) => BLOCK_COLORS[index % BLOCK_COLORS.length];

// Couleur du repos (celle du bloc REPOS du MIX).
const REST_COLOR = getBlockType('rest').color;

const muscleName = (id) => (id === '_none' ? 'Sans groupe' : groupDisplayName(id, (x) => getCategory(x).label));
const muscleValue = (m, unit) => (unit === 'sets' ? m.sets : m.exercises);
const unitWord = (unit, n) => (unit === 'sets' ? (n > 1 ? 'séries' : 'série') : n > 1 ? 'exercices' : 'exercice');
const pct = (part, total) => (total > 0 ? Math.round((part / total) * 100) : 0);

/* --------------------------------------------------------------- briques */

export function LetterBadge({ block, size = 26 }) {
  const color = blockColor(block.index);
  return (
    <View
      style={[
        styles.badge,
        { width: size, height: size, borderRadius: size / 2, backgroundColor: withAlpha(color, 0.16), borderColor: withAlpha(color, 0.55) },
      ]}
    >
      <Text style={[styles.badgeText, { color, fontSize: size * 0.46 }]}>{block.letter}</Text>
    </View>
  );
}

function SectionHead({ number, title, lead }) {
  return (
    <View style={styles.sectionHead}>
      <View style={styles.sectionTitleRow}>
        {number ? <Text style={styles.sectionNumber}>{number}</Text> : null}
        <Text style={styles.sectionTitle}>{title}</Text>
      </View>
      {lead ? <Text style={styles.sectionLead}>{lead}</Text> : null}
    </View>
  );
}

function Section({ number, title, lead, children }) {
  return (
    <Animated.View entering={FadeIn.duration(320)} style={styles.section}>
      <SectionHead number={number} title={title} lead={lead} />
      {children}
    </Animated.View>
  );
}

function Card({ children, style }) {
  return <View style={[styles.card, style]}>{children}</View>;
}

// Rangée de pastilles de choix (blocs ou mesures), qui défile si elle déborde.
function Chips({ items, activeKey, onSelect }) {
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.chips}
      style={styles.chipsScroll}
    >
      {items.map((it) => {
        const on = it.key === activeKey;
        const color = it.color || '#FFFFFF';
        return (
          <PressTap
            key={it.key}
            tapScale={0.95}
            onPress={() => {
              if (on) return;
              haptic.selection();
              onSelect(it.key);
            }}
            accessibilityLabel={it.label}
            style={[
              styles.chip,
              on && { backgroundColor: withAlpha(color, 0.16), borderColor: withAlpha(color, 0.6) },
            ]}
          >
            {it.dot ? <View style={[styles.chipDot, { backgroundColor: it.dot }]} /> : null}
            <Text style={[styles.chipText, on && { color: '#FFFFFF' }]} numberOfLines={1}>
              {it.label}
            </Text>
          </PressTap>
        );
      })}
    </ScrollView>
  );
}

function Tile({ label, value, caption }) {
  return (
    <View style={styles.tile}>
      <Text style={styles.tileLabel} numberOfLines={1}>
        {label}
      </Text>
      <Text style={styles.tileValue} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>
        {value}
      </Text>
      {caption ? (
        <Text style={styles.tileCaption} numberOfLines={1}>
          {caption}
        </Text>
      ) : null}
    </View>
  );
}

/* ------------------------------------------------------------ 0. le jour */

export function DayHero({ data, dayLabel }) {
  const { totals, blocks } = data;
  return (
    <View style={styles.section}>
      <Card style={styles.heroCard}>
        <Text style={styles.heroKicker}>{`TON ${dayLabel.toUpperCase()} EN UN COUP D'ŒIL`}</Text>
        <View style={styles.heroValueRow}>
          <Text style={styles.heroValue} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.6}>
            {`${totals.estimated ? '≈ ' : ''}${formatCompareDuration(totals.durationSeconds)}`}
          </Text>
        </View>
        <Text style={styles.heroCaption}>de séance au total si tu enchaînes tous tes blocs</Text>

        <View style={styles.tilesGrid}>
          <View style={styles.tilesRow}>
            <Tile label="EXERCICES" value={String(totals.exercises)} />
            <Tile label="SÉRIES" value={String(totals.sets)} />
          </View>
          <View style={styles.tilesRow}>
            <Tile label="CHARGE CUMULÉE" value={formatKg(totals.tonnage)} caption="charge × séries" />
            <Tile label="CHARGE MAX" value={formatKg(totals.maxWeight)} />
          </View>
        </View>

        <Text style={styles.subTitle}>Part de chaque bloc dans le temps</Text>
        <StackBar
          height={18}
          gap={4}
          segments={blocks.map((b) => ({ key: b.id, value: b.durationSeconds, color: blockColor(b.index) }))}
          style={styles.heroBar}
        />
        <View style={styles.legendList}>
          {blocks.map((b) => (
            <View key={b.id} style={styles.legendRow}>
              <LetterBadge block={b} size={24} />
              <Text style={styles.legendName} numberOfLines={1}>
                {b.name}
              </Text>
              <Text style={styles.legendValue}>{formatCompareDuration(b.durationSeconds)}</Text>
              <Text style={styles.legendPct}>{`${pct(b.durationSeconds, totals.durationSeconds)} %`}</Text>
            </View>
          ))}
        </View>
      </Card>
    </View>
  );
}

/* -------------------------------------------------------- 1. à retenir */

export function InsightsSection({ data }) {
  if (!data.insights.length) return null;
  return (
    <Section number="01" title="À retenir" lead="Ce que tes blocs disent de ta journée, en quelques phrases.">
      <Card>
        {data.insights.map((ins, i) => (
          <View key={`${ins.icon}-${i}`} style={[styles.insightRow, i > 0 && styles.insightSpaced]}>
            <View style={styles.insightIcon}>
              <AppIcon name={ins.icon} size={16} color="#FFFFFF" />
            </View>
            <Text style={styles.insightText}>{ins.text}</Text>
          </View>
        ))}
      </Card>
    </Section>
  );
}

/* ------------------------------------------------------------- 2. duel */

export function DuelSection({ data }) {
  const { blocks } = data;
  const [leftId, setLeftId] = useState(blocks[0].id);
  const [rightId, setRightId] = useState(blocks[1].id);
  const left = blocks.find((b) => b.id === leftId) || blocks[0];
  const right = blocks.find((b) => b.id === rightId) || blocks[1];

  // Choisir à gauche le bloc qui est à droite : les deux échangent leur place.
  const pick = (side, id) => {
    if (side === 'left') {
      if (id === right.id) setRightId(left.id);
      setLeftId(id);
    } else {
      if (id === left.id) setLeftId(right.id);
      setRightId(id);
    }
  };

  const rows = COMPARE_METRICS.map((m) => ({
    key: m.key,
    label: m.label.toUpperCase(),
    left: left[m.key] || 0,
    right: right[m.key] || 0,
    leftText: formatMetric(m.key, left[m.key]),
    rightText: formatMetric(m.key, right[m.key]),
  }));
  const wins = (a, b) => rows.filter((r) => (a === 'l' ? r.left > r.right : r.right > r.left)).length;

  const items = blocks.map((b) => ({ key: b.id, label: `${b.letter} · ${b.name}`, dot: blockColor(b.index), color: blockColor(b.index) }));

  return (
    <Section
      number="02"
      title="Le duel"
      lead="Deux blocs face à face, mesure par mesure. La barre la plus longue gagne la ligne."
    >
      <Card>
        {blocks.length > 2 ? (
          <View style={styles.duelPickers}>
            <Text style={styles.pickerLabel}>À GAUCHE</Text>
            <Chips items={items} activeKey={left.id} onSelect={(id) => pick('left', id)} />
            <Text style={[styles.pickerLabel, styles.pickerLabelSpaced]}>À DROITE</Text>
            <Chips items={items} activeKey={right.id} onSelect={(id) => pick('right', id)} />
          </View>
        ) : null}

        <View style={styles.duelHead}>
          <View style={styles.duelSide}>
            <LetterBadge block={left} size={34} />
            <Text style={styles.duelName} numberOfLines={2}>
              {left.name}
            </Text>
            <Text style={styles.duelScore}>{`${wins('l')} ligne${wins('l') > 1 ? 's' : ''} gagnée${wins('l') > 1 ? 's' : ''}`}</Text>
          </View>
          <Text style={styles.duelVs}>VS</Text>
          <View style={[styles.duelSide, styles.duelSideRight]}>
            <LetterBadge block={right} size={34} />
            <Text style={[styles.duelName, styles.duelNameRight]} numberOfLines={2}>
              {right.name}
            </Text>
            <Text style={[styles.duelScore, styles.duelNameRight]}>
              {`${wins('r')} ligne${wins('r') > 1 ? 's' : ''} gagnée${wins('r') > 1 ? 's' : ''}`}
            </Text>
          </View>
        </View>

        <DuelChart
          rows={rows}
          leftColor={blockColor(left.index)}
          rightColor={blockColor(right.index)}
          animKey={`${left.id}-${right.id}`}
        />
      </Card>
    </Section>
  );
}

/* --------------------------------------------------------- 3. classement */

export function RankingSection({ data }) {
  const { blocks, leaders } = data;
  const [metricKey, setMetricKey] = useState('durationSeconds');
  const metric = metricOf(metricKey);
  const values = blocks.map((b) => b[metricKey] || 0);
  const max = Math.max(1, ...values);
  const ranked = [...blocks].sort((a, b) => (b[metricKey] || 0) - (a[metricKey] || 0));
  const leader = leaders[metricKey];

  return (
    <Section
      number="03"
      title="Le classement"
      lead="Choisis une mesure : tes blocs se rangent du plus grand au plus petit. Touche une barre pour lire sa valeur."
    >
      <Chips
        items={COMPARE_METRICS.map((m) => ({ key: m.key, label: m.label }))}
        activeKey={metricKey}
        onSelect={setMetricKey}
      />
      <Card style={styles.cardAfterChips}>
        <BarChart
          key={metricKey}
          data={values}
          labels={blocks.map((b) => b.letter)}
          height={170}
          colorFor={(_, i) => blockColor(blocks[i].index)}
          formatValue={(v) => formatMetric(metricKey, v)}
          dimOpacity={0.45}
          maxBarWidth={34}
          interactive
        />

        <View style={styles.divider} />

        {ranked.map((b, rank) => {
          const v = b[metricKey] || 0;
          return (
            <View key={b.id} style={[styles.rankRow, rank > 0 && styles.rankSpaced]}>
              <Text style={styles.rankNumber}>{rank + 1}</Text>
              <LetterBadge block={b} size={24} />
              <View style={styles.rankBody}>
                <View style={styles.rankHead}>
                  <Text style={styles.rankName} numberOfLines={1}>
                    {b.name}
                  </Text>
                  {leader === b.index ? (
                    <View style={styles.leadPill}>
                      <Text style={styles.leadPillText}>EN TÊTE</Text>
                    </View>
                  ) : null}
                  <Text style={styles.rankValue}>{formatMetric(metricKey, v)}</Text>
                </View>
                <View style={styles.rankTrack}>
                  <View
                    style={[
                      styles.rankFill,
                      { width: `${v > 0 ? Math.max(3, (v / max) * 100) : 0}%`, backgroundColor: blockColor(b.index) },
                    ]}
                  />
                </View>
              </View>
            </View>
          );
        })}
        {metric.key === 'tonnage' ? (
          <Text style={styles.footnote}>Charge × séries : les répétitions ne sont pas notées dans le planning.</Text>
        ) : null}
      </Card>
    </Section>
  );
}

/* ------------------------------------------------------------ 4. profil */

const RADAR_LABELS = { durationSeconds: 'DURÉE', exercises: 'EXOS', sets: 'SÉRIES', tonnage: 'CHARGE', maxWeight: 'MAX' };

export function ProfileSection({ data }) {
  const { blocks } = data;
  const [activeId, setActiveId] = useState(blocks[0].id);
  const active = blocks.find((b) => b.id === activeId) || blocks[0];
  const series = useMemo(
    () => [
      ...blocks
        .filter((b) => b.id !== active.id)
        .map((b) => ({ key: b.id, values: radarValues(blocks, b), color: blockColor(b.index), fill: 0, dashed: true })),
      { key: active.id, values: radarValues(blocks, active), color: blockColor(active.index), fill: 0.22 },
    ],
    [blocks, active.id]
  );

  return (
    <Section
      number="04"
      title="Le profil"
      lead="La forme de chaque bloc. Chaque pointe touche le bord quand le bloc est le plus fort du jour sur cette mesure ; les autres blocs sont en pointillés."
    >
      <Chips
        items={blocks.map((b) => ({ key: b.id, label: `${b.letter} · ${b.name}`, dot: blockColor(b.index), color: blockColor(b.index) }))}
        activeKey={active.id}
        onSelect={setActiveId}
      />
      <Card style={[styles.cardAfterChips, styles.centered]}>
        <RadarChart axes={RADAR_METRICS.map((k) => RADAR_LABELS[k])} series={series} size={200} />
        <View style={styles.radarTiles}>
          {RADAR_METRICS.map((k) => (
            <View key={k} style={styles.radarTile}>
              <Text style={styles.radarTileLabel}>{RADAR_LABELS[k]}</Text>
              <Text style={styles.radarTileValue} numberOfLines={1}>
                {formatMetric(k, active[k])}
              </Text>
            </View>
          ))}
        </View>
      </Card>
    </Section>
  );
}

/* ------------------------------------------------------ 5. effort/repos */

export function EffortSection({ data }) {
  const { blocks, totals } = data;
  return (
    <Section
      number="05"
      title="Effort et repos"
      lead={`Le temps où tu travailles face au temps où tu récupères (repos entre séries et 2 min pour changer d'exercice). Sur la journée : ${pct(
        totals.workSeconds,
        totals.durationSeconds
      )} % d'effort.`}
    >
      <Card>
        <View style={styles.effortLegend}>
          <View style={styles.effortLegendItem}>
            <View style={[styles.legendSquare, { backgroundColor: '#FFFFFF' }]} />
            <Text style={styles.effortLegendText}>EFFORT</Text>
          </View>
          <View style={styles.effortLegendItem}>
            <View style={[styles.legendSquare, { backgroundColor: REST_COLOR }]} />
            <Text style={styles.effortLegendText}>REPOS</Text>
          </View>
        </View>
        {blocks.map((b, i) => (
          <View key={b.id} style={[styles.effortRow, i > 0 && styles.effortSpaced]}>
            <View style={styles.effortHead}>
              <LetterBadge block={b} size={24} />
              <Text style={styles.effortName} numberOfLines={1}>
                {b.name}
              </Text>
              <Text style={styles.effortPct}>{`${pct(b.workSeconds, b.durationSeconds)} %`}</Text>
            </View>
            <StackBar
              height={16}
              delay={i * 80}
              segments={[
                { key: 'work', value: b.workSeconds, color: '#FFFFFF' },
                { key: 'rest', value: b.restSeconds, color: REST_COLOR },
              ]}
            />
            <Text style={styles.effortCaption}>
              {`${formatCompareDuration(b.workSeconds)} d'effort · ${formatCompareDuration(b.restSeconds)} de repos`}
            </Text>
          </View>
        ))}
      </Card>
    </Section>
  );
}

/* ----------------------------------------------------------- 6. muscles */

const ALL = '__all';

export function MusclesSection({ data, bodyHeight = 210 }) {
  const { blocks, muscles, muscleUnit } = data;
  const [scope, setScope] = useState(ALL);
  const [activeMuscle, setActiveMuscle] = useState(null);
  const scoped = scope === ALL ? muscles : blocks.find((b) => b.id === scope)?.muscles || [];
  const list = scoped.filter((m) => muscleValue(m, muscleUnit) > 0);
  const total = list.reduce((s, m) => s + muscleValue(m, muscleUnit), 0);
  const lit = list.map((m) => m.id).filter((id) => BODY_GROUP_IDS.includes(id));
  const others = list.filter((m) => !BODY_GROUP_IDS.includes(m.id));
  const donut = list.map((m) => ({ id: m.id, color: getCategory(m.id).color, count: muscleValue(m, muscleUnit) }));
  const active = list.find((m) => m.id === activeMuscle) || null;

  return (
    <Section
      number="06"
      title="Les muscles"
      lead={`Ce que tu travailles, sur toute la journée ou bloc par bloc. Compté en ${
        muscleUnit === 'sets' ? 'séries' : 'exercices (aucune série réglée pour l\'instant)'
      }.`}
    >
      <Chips
        items={[
          { key: ALL, label: 'Toute la journée' },
          ...blocks.map((b) => ({ key: b.id, label: `${b.letter} · ${b.name}`, dot: blockColor(b.index), color: blockColor(b.index) })),
        ]}
        activeKey={scope}
        onSelect={(k) => {
          setScope(k);
          setActiveMuscle(null);
        }}
      />
      <Card style={styles.cardAfterChips}>
        <View style={styles.bodyRow}>
          <View style={styles.bodyFigure}>
            <BodyMap side="front" height={bodyHeight} selected={lit} />
            <Text style={styles.bodySide}>FACE</Text>
          </View>
          <View style={styles.bodyFigure}>
            <BodyMap side="back" height={bodyHeight} selected={lit} />
            <Text style={styles.bodySide}>DOS</Text>
          </View>
        </View>
        {others.length > 0 ? (
          <View style={styles.otherChips}>
            {others.map((m) => (
              <View
                key={m.id}
                style={[styles.otherChip, { backgroundColor: withAlpha(getCategory(m.id).color, 0.16), borderColor: withAlpha(getCategory(m.id).color, 0.45) }]}
              >
                <Text style={[styles.otherChipText, { color: getCategory(m.id).text }]}>{muscleName(m.id)}</Text>
              </View>
            ))}
          </View>
        ) : null}

        <View style={styles.divider} />

        {list.length === 0 ? (
          <Text style={styles.emptyNote}>Aucun exercice dans ce bloc pour l'instant.</Text>
        ) : (
          <View style={styles.donutBlock}>
            <DonutChart data={donut} activeId={activeMuscle} size={168} thickness={18}>
              <Text style={styles.donutValue}>{active ? muscleValue(active, muscleUnit) : total}</Text>
              <Text style={styles.donutCaption} numberOfLines={2}>
                {active ? muscleName(active.id).toUpperCase() : unitWord(muscleUnit, total).toUpperCase()}
              </Text>
            </DonutChart>
            <View style={styles.donutLegend}>
              {list.map((m) => {
                const v = muscleValue(m, muscleUnit);
                const dimmed = activeMuscle != null && activeMuscle !== m.id;
                return (
                  <PressTap
                    key={m.id}
                    tapScale={0.98}
                    onPress={() => {
                      haptic.selection();
                      setActiveMuscle((cur) => (cur === m.id ? null : m.id));
                    }}
                    accessibilityLabel={muscleName(m.id)}
                  >
                    <View style={[styles.muscleRow, dimmed && styles.dimmed]}>
                      <View style={[styles.muscleDot, { backgroundColor: getCategory(m.id).color }]} />
                      <Text style={styles.muscleName} numberOfLines={1}>
                        {muscleName(m.id)}
                      </Text>
                      <Text style={styles.muscleValue}>{v}</Text>
                      <Text style={styles.musclePct}>{`${pct(v, total)} %`}</Text>
                    </View>
                  </PressTap>
                );
              })}
            </View>
          </View>
        )}
      </Card>
    </Section>
  );
}

/* --------------------------------------------- 7. muscles bloc par bloc */

export function MuscleSplitSection({ data }) {
  const { blocks, muscleUnit } = data;
  return (
    <Section
      number="07"
      title="Muscles bloc par bloc"
      lead="Chaque barre est un bloc, découpée selon les groupes qu'il travaille. Pratique pour repérer deux blocs qui tapent au même endroit."
    >
      <Card>
        {blocks.map((b, i) => {
          const list = b.muscles.filter((m) => muscleValue(m, muscleUnit) > 0);
          const total = list.reduce((s, m) => s + muscleValue(m, muscleUnit), 0);
          return (
            <View key={b.id} style={i > 0 ? styles.splitSpaced : null}>
              <View style={styles.effortHead}>
                <LetterBadge block={b} size={24} />
                <Text style={styles.effortName} numberOfLines={1}>
                  {b.name}
                </Text>
                <Text style={styles.effortPct}>{`${total} ${unitWord(muscleUnit, total)}`}</Text>
              </View>
              <StackBar
                height={16}
                delay={i * 80}
                segments={list.map((m) => ({ key: m.id, value: muscleValue(m, muscleUnit), color: getCategory(m.id).color }))}
              />
              <View style={styles.splitLegend}>
                {list.map((m) => (
                  <View key={m.id} style={styles.splitLegendItem}>
                    <View style={[styles.muscleDot, { backgroundColor: getCategory(m.id).color }]} />
                    <Text style={styles.splitLegendText}>{`${muscleName(m.id)} · ${pct(muscleValue(m, muscleUnit), total)} %`}</Text>
                  </View>
                ))}
                {list.length === 0 ? <Text style={styles.splitLegendText}>Pas encore d'exercice</Text> : null}
              </View>
            </View>
          );
        })}
      </Card>
    </Section>
  );
}

/* ---------------------------------------------------------- 8. fiches */

const TIMER_LABEL = { amrap: 'AMRAP', emom: 'EMOM', tabata: 'TABATA', basic: 'BASIC' };

const tagLine = (t) => {
  const parts = [];
  if (t.sets) parts.push(`${t.sets} séries`);
  if (t.weight === 0) parts.push('PDC');
  else if (t.weight > 0) parts.push(formatKg(t.weight));
  return parts.join(' · ') || 'à régler';
};

export function BlockCardsSection({ data }) {
  const { blocks } = data;
  return (
    <Section number="08" title="Fiche de chaque bloc" lead="Le détail, bloc par bloc, avec ses exercices.">
      {blocks.map((b, i) => {
        const color = blockColor(b.index);
        return (
          <View
            key={b.id}
            style={[styles.card, styles.blockCard, i > 0 && styles.blockCardSpaced, { borderColor: withAlpha(color, 0.3) }]}
          >
            <View style={styles.blockCardHead}>
              <LetterBadge block={b} size={34} />
              <View style={styles.blockCardTitleWrap}>
                <Text style={styles.blockCardTitle} numberOfLines={2}>
                  {b.name}
                </Text>
                <Text style={styles.blockCardSub}>
                  {`${b.exercises} exercice${b.exercises > 1 ? 's' : ''}${b.archived ? ' · archivé' : ''}`}
                </Text>
              </View>
            </View>

            <View style={styles.tilesGrid}>
              <View style={styles.tilesRow}>
                <Tile label="DURÉE" value={`${b.estimated ? '≈ ' : ''}${formatCompareDuration(b.durationSeconds)}`} />
                <Tile label="SÉRIES" value={String(b.sets)} />
              </View>
              <View style={styles.tilesRow}>
                <Tile label="CHARGE CUMULÉE" value={formatKg(b.tonnage)} />
                <Tile label="CHARGE MAX" value={formatKg(b.maxWeight)} />
              </View>
            </View>

            {b.tags.length > 0 ? (
              <View style={styles.exerciseList}>
                {b.tags.map((t, k) => {
                  const cat = getCategory(t.category);
                  const timer = t.timerType ? getBlockType(t.timerType) : null;
                  return (
                    <View key={t.id ?? k} style={[styles.exerciseRow, k > 0 && styles.exerciseSpaced]}>
                      <View style={[styles.exerciseDot, { backgroundColor: cat.color }]} />
                      <View style={styles.exerciseText}>
                        <Text style={styles.exerciseName} numberOfLines={1}>
                          {t.label}
                        </Text>
                        <Text style={styles.exerciseMeta} numberOfLines={1}>
                          {tagLine(t)}
                        </Text>
                      </View>
                      {timer ? (
                        <View style={[styles.timerPill, { backgroundColor: withAlpha(timer.color, 0.16), borderColor: withAlpha(timer.color, 0.5) }]}>
                          <Text style={[styles.timerPillText, { color: timer.color }]}>{TIMER_LABEL[t.timerType]}</Text>
                        </View>
                      ) : null}
                    </View>
                  );
                })}
              </View>
            ) : (
              <Text style={styles.emptyNote}>Aucun exercice pour l'instant.</Text>
            )}
          </View>
        );
      })}
    </Section>
  );
}

/* --------------------------------------------------------------- styles */

const CARD = {
  backgroundColor: 'rgba(255,255,255,0.04)',
  borderWidth: 1,
  borderColor: 'rgba(255,255,255,0.10)',
  borderRadius: 22,
  padding: 20,
};

const styles = StyleSheet.create({
  // Beaucoup d'air entre les sections : la page se lit en descendant.
  section: { marginBottom: 48 },
  sectionHead: { marginBottom: 18, paddingHorizontal: 4 },
  sectionTitleRow: { flexDirection: 'row', alignItems: 'baseline', gap: 10 },
  sectionNumber: { fontFamily: fonts.monoBold, fontSize: 12, letterSpacing: 1, color: 'rgba(255,255,255,0.35)' },
  sectionTitle: { fontFamily: fonts.sansExtraBold, fontSize: 21, letterSpacing: -0.4, color: '#FFFFFF' },
  sectionLead: {
    marginTop: 8,
    fontFamily: fonts.sansMedium,
    fontSize: 13.5,
    lineHeight: 20,
    color: 'rgba(255,255,255,0.58)',
  },

  card: CARD,
  cardAfterChips: { marginTop: 14 },
  centered: { alignItems: 'center' },
  divider: { height: 1, alignSelf: 'stretch', backgroundColor: 'rgba(255,255,255,0.08)', marginVertical: 24 },
  footnote: {
    marginTop: 20,
    fontFamily: fonts.sansMedium,
    fontSize: 11.5,
    lineHeight: 17,
    color: 'rgba(255,255,255,0.42)',
  },
  emptyNote: { fontFamily: fonts.sansMedium, fontSize: 13, color: 'rgba(255,255,255,0.5)', textAlign: 'center' },
  dimmed: { opacity: 0.35 },

  badge: { borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  badgeText: { fontFamily: fonts.monoBold, includeFontPadding: false },

  chipsScroll: { flexGrow: 0, marginHorizontal: -4 },
  chips: { gap: 8, paddingHorizontal: 4 },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
    backgroundColor: 'rgba(255,255,255,0.03)',
    maxWidth: 220,
  },
  chipDot: { width: 8, height: 8, borderRadius: 4 },
  chipText: { fontFamily: fonts.sansBold, fontSize: 12, color: 'rgba(255,255,255,0.6)', flexShrink: 1 },

  tilesGrid: { gap: 10, marginTop: 24 },
  tilesRow: { flexDirection: 'row', gap: 10 },
  tile: {
    flexGrow: 1,
    flexBasis: 0,
    minWidth: 0,
    paddingVertical: 14,
    paddingHorizontal: 14,
    borderRadius: 16,
    backgroundColor: 'rgba(255,255,255,0.05)',
  },
  tileLabel: { fontFamily: fonts.monoRegular, fontSize: 9, letterSpacing: 1, color: 'rgba(255,255,255,0.48)' },
  tileValue: { marginTop: 6, fontFamily: fonts.display, fontSize: 24, color: '#FFFFFF', includeFontPadding: false },
  tileCaption: { marginTop: 3, fontFamily: fonts.monoRegular, fontSize: 9.5, color: 'rgba(255,255,255,0.4)' },

  heroCard: { paddingTop: 24, paddingBottom: 24 },
  heroKicker: { fontFamily: fonts.monoBold, fontSize: 10, letterSpacing: 2, color: 'rgba(255,255,255,0.5)' },
  heroValueRow: { marginTop: 12 },
  heroValue: { fontFamily: fonts.display, fontSize: 56, color: '#FFFFFF', includeFontPadding: false },
  heroCaption: { marginTop: 4, fontFamily: fonts.sansMedium, fontSize: 13, color: 'rgba(255,255,255,0.55)' },
  subTitle: { marginTop: 28, marginBottom: 12, fontFamily: fonts.sansBold, fontSize: 13, color: 'rgba(255,255,255,0.85)' },
  heroBar: {},
  legendList: { marginTop: 18, gap: 12 },
  legendRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  legendName: { flex: 1, fontFamily: fonts.sansBold, fontSize: 14, color: '#FFFFFF' },
  legendValue: { fontFamily: fonts.monoBold, fontSize: 12.5, color: '#FFFFFF' },
  legendPct: { width: 44, textAlign: 'right', fontFamily: fonts.monoRegular, fontSize: 12, color: 'rgba(255,255,255,0.5)' },

  insightRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 14 },
  insightSpaced: { marginTop: 18 },
  insightIcon: {
    width: 34,
    height: 34,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.08)',
  },
  insightText: { flex: 1, paddingTop: 7, fontFamily: fonts.sansSemibold, fontSize: 14, lineHeight: 21, color: 'rgba(255,255,255,0.88)' },

  duelPickers: { marginBottom: 24 },
  pickerLabel: { fontFamily: fonts.monoBold, fontSize: 9, letterSpacing: 1.5, color: 'rgba(255,255,255,0.45)', marginBottom: 8 },
  pickerLabelSpaced: { marginTop: 14 },
  duelHead: { flexDirection: 'row', alignItems: 'flex-start', marginBottom: 28 },
  duelSide: { flex: 1, gap: 8 },
  duelSideRight: { alignItems: 'flex-end' },
  duelVs: { fontFamily: fonts.monoBold, fontSize: 12, letterSpacing: 2, color: 'rgba(255,255,255,0.35)', marginTop: 9, marginHorizontal: 12 },
  duelName: { fontFamily: fonts.sansBold, fontSize: 15, color: '#FFFFFF' },
  duelNameRight: { textAlign: 'right' },
  duelScore: { fontFamily: fonts.monoRegular, fontSize: 10.5, color: 'rgba(255,255,255,0.5)' },

  rankRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  rankSpaced: { marginTop: 18 },
  rankNumber: { width: 14, fontFamily: fonts.monoBold, fontSize: 12, color: 'rgba(255,255,255,0.4)' },
  rankBody: { flex: 1 },
  rankHead: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  rankName: { flexShrink: 1, fontFamily: fonts.sansBold, fontSize: 14, color: '#FFFFFF' },
  rankValue: { marginLeft: 'auto', fontFamily: fonts.monoBold, fontSize: 12.5, color: '#FFFFFF' },
  rankTrack: { height: 8, borderRadius: 4, marginTop: 8, overflow: 'hidden', backgroundColor: 'rgba(255,255,255,0.07)' },
  rankFill: { height: '100%', borderRadius: 4 },
  leadPill: { paddingHorizontal: 7, paddingVertical: 2, borderRadius: 8, backgroundColor: 'rgba(255,255,255,0.12)' },
  leadPillText: { fontFamily: fonts.monoBold, fontSize: 8.5, letterSpacing: 1, color: '#FFFFFF' },

  radarTiles: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 10, marginTop: 20 },
  radarTile: {
    minWidth: 92,
    alignItems: 'center',
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 14,
    backgroundColor: 'rgba(255,255,255,0.05)',
  },
  radarTileLabel: { fontFamily: fonts.monoRegular, fontSize: 9, letterSpacing: 1, color: 'rgba(255,255,255,0.45)' },
  radarTileValue: { marginTop: 4, fontFamily: fonts.monoBold, fontSize: 13, color: '#FFFFFF' },

  effortLegend: { flexDirection: 'row', gap: 18, marginBottom: 20 },
  effortLegendItem: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  legendSquare: { width: 10, height: 10, borderRadius: 3 },
  effortLegendText: { fontFamily: fonts.monoBold, fontSize: 9.5, letterSpacing: 1.2, color: 'rgba(255,255,255,0.6)' },
  effortRow: {},
  effortSpaced: { marginTop: 24 },
  effortHead: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 10 },
  effortName: { flex: 1, fontFamily: fonts.sansBold, fontSize: 14, color: '#FFFFFF' },
  effortPct: { fontFamily: fonts.monoBold, fontSize: 12, color: 'rgba(255,255,255,0.75)' },
  effortCaption: { marginTop: 8, fontFamily: fonts.monoRegular, fontSize: 10.5, color: 'rgba(255,255,255,0.45)' },

  bodyRow: { flexDirection: 'row', justifyContent: 'center', gap: 32, paddingTop: 4 },
  bodyFigure: { alignItems: 'center' },
  bodySide: { marginTop: 8, fontFamily: fonts.monoBold, fontSize: 9, letterSpacing: 1.6, color: 'rgba(255,255,255,0.35)' },
  otherChips: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 8, marginTop: 18 },
  otherChip: { borderWidth: 1, borderRadius: 20, paddingHorizontal: 12, paddingVertical: 6 },
  otherChipText: { fontFamily: fonts.sansBold, fontSize: 11 },
  donutBlock: { alignItems: 'center' },
  donutValue: { fontFamily: fonts.display, fontSize: 34, color: '#FFFFFF', includeFontPadding: false },
  donutCaption: {
    marginTop: 2,
    maxWidth: 110,
    textAlign: 'center',
    fontFamily: fonts.monoBold,
    fontSize: 8.5,
    letterSpacing: 0.8,
    color: 'rgba(255,255,255,0.55)',
  },
  donutLegend: { alignSelf: 'stretch', marginTop: 22 },
  muscleRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 9 },
  muscleDot: { width: 9, height: 9, borderRadius: 5, marginRight: 10 },
  muscleName: { flex: 1, fontFamily: fonts.sansBold, fontSize: 13.5, color: '#FFFFFF' },
  muscleValue: { fontFamily: fonts.monoBold, fontSize: 13, color: '#FFFFFF' },
  musclePct: { width: 48, textAlign: 'right', fontFamily: fonts.monoRegular, fontSize: 12, color: 'rgba(255,255,255,0.5)' },

  splitSpaced: { marginTop: 26 },
  splitLegend: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginTop: 10 },
  splitLegendItem: { flexDirection: 'row', alignItems: 'center' },
  splitLegendText: { fontFamily: fonts.sansMedium, fontSize: 11.5, color: 'rgba(255,255,255,0.6)' },

  blockCard: { borderWidth: 1 },
  blockCardSpaced: { marginTop: 20 },
  blockCardHead: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  blockCardTitleWrap: { flex: 1 },
  blockCardTitle: { fontFamily: fonts.sansExtraBold, fontSize: 17, color: '#FFFFFF' },
  blockCardSub: { marginTop: 3, fontFamily: fonts.monoRegular, fontSize: 10.5, color: 'rgba(255,255,255,0.45)' },
  exerciseList: { marginTop: 22 },
  exerciseRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  exerciseSpaced: { marginTop: 14 },
  exerciseDot: { width: 9, height: 9, borderRadius: 5 },
  exerciseText: { flex: 1 },
  exerciseName: { fontFamily: fonts.sansBold, fontSize: 14, color: '#FFFFFF' },
  exerciseMeta: { marginTop: 2, fontFamily: fonts.monoRegular, fontSize: 11, color: 'rgba(255,255,255,0.5)' },
  timerPill: { borderWidth: 1, borderRadius: 10, paddingHorizontal: 8, paddingVertical: 3 },
  timerPillText: { fontFamily: fonts.monoBold, fontSize: 9, letterSpacing: 1 },
});
