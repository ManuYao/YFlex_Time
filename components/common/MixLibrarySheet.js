import { useEffect, useMemo, useRef, useState } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { useRouter } from 'expo-router';
import Svg, { Path } from 'react-native-svg';

import BottomSheet from './BottomSheet';
import IconButton from './IconButton';
import Button from './Button';
import AppIcon from './AppIcon';
import PressTap from './PressTap';
import { SoftFill } from './SoftSurface';
import { getMixTotalDuration, hasEstimatedDuration } from '../../lib/mix-blocks';
import { isFeedMix } from '../../lib/mixes';
import { assignPublications, FREE_PUBLISHED_MIXES } from '../../lib/publicMixShape';
import { cleanMixColor } from '../../lib/mixMeta';
import { formatMixClock } from '../../lib/formatters';
import { unpublishMix } from '../../lib/publicMixes';
import { useTimers } from '../../contexts/TimersContext';
import { fonts } from '../../lib/fonts';
import { ROUND_SIZE, TAP_SCALE } from '../../lib/buttonTokens';
import { SURFACE_HIGHLIGHT } from '../../lib/softSurface';
import { SPACE } from '../../lib/spacing';
import { useHaptic } from '../../hooks/useHaptic';
import { useMyPublications } from '../../hooks/useMyPublications';
import { usePlanningMixLink } from '../../hooks/usePlanningMixLink';
import { usePremium } from '../../hooks/usePremium';
import {
  FREE_CREATIONS,
  FREE_DOWNLOADS,
  emitMixPauseRequest,
  isPaused,
  isPlanningMix,
  limitKindOf,
  pauseGroups,
} from '../../lib/libraryLimits';
import { DAYS, addBlockWithTags, getDay, loadPlanning } from '../../lib/planning';
import { PLANNING_MIX_COLOR, buildBlockFromMix, buildPlannedMix } from '../../lib/planningMix';
import { groupOfBlockLabel } from '../../lib/exercises';
import { EXERCISES, getZone, zonesLabel } from '../../lib/homeWorkoutShape';
import { FREE_SAVED_HOME, sessionFromShared } from '../../lib/homeShareShape';
import { deleteSavedHome, loadSavedHome } from '../../lib/homeShared';

const ONLINE = '#1FC777';

/**
 * « Mes mix » : la bibliothèque des mix enregistrés. Sortie du constructeur
 * (app/mix-builder.js) pour être aussi ouverte depuis le hub Mix et Partage
 * (app/mix-hub.js) — une seule liste, un seul rendu.
 *
 * Deux familles, séparées à l'écran : MES CRÉATIONS (publiées ou non), et les
 * mix SAUVEGARDÉS (créés par d'autres : fil public ou lien d'un ami). Un mix
 * sauvegardé reste modifiable une fois dans la bibliothèque : on le charge comme
 * les autres, mais il ne rejoint jamais Mes créations.
 *
 * Un volet MAISON à part liste les séances Maison des autres qu'on a gardées (les mêmes que « Mes séances » de la page
 * Maison) : les toucher ouvre la page Maison, jamais le constructeur. Absent en mode lancement.
 *
 * Chaque création porte un repère de publication : « EN LIGNE » (publié dans le
 * fil public) ou « PRIVÉ ». Sans compte ou sans réseau on ne peut pas savoir :
 * aucun repère n'est alors affiché (jamais « privé » sur une supposition).
 *
 * `onLoad(id)` peut renvoyer `false` pour dire « pas maintenant » (une
 * confirmation s'affiche par-dessus) : la feuille reste alors ouverte.
 *
 * `hint` : ligne d'aide sous la liste (dépend de l'écran d'où on l'ouvre).
 */
export default function MixLibrarySheet({
  screenH,
  library,
  onClose,
  onLoad,
  onDelete,
  onShare,
  // Mode « lancement » (Planning) : toucher un mix le LANCE ; ni partage ni
  // suppression ici, on ne fait que choisir quoi lancer.
  launchMode = false,
  // Une courte phrase (plus de « Tap = … » en majuscules) ; l'écran d'où on ouvre la feuille peut la remplacer.
  hint = launchMode ? 'Touche un mix pour le lancer.' : 'Touche un mix pour le charger.',
  emptyText = launchMode
    ? 'Aucun mix enregistré. Crée-en un dans le constructeur.'
    : 'Aucun mix enregistré. Maintiens « Enregistrer » 3 s dans le constructeur.',
}) {
  const haptic = useHaptic();
  const pubs = useMyPublications();
  const { clearPublication, saveAsLibraryEntry, saveCurrentMix, currentMix } = useTimers();
  // Message après une suppression (ex. « retiré aussi du fil public »).
  const [notice, setNotice] = useState(null);
  // Mix du Planning dont on a touché la croix : l'encadré « tout supprimer / le remettre dans mes créations »
  // s'ouvre sous sa ligne (jamais une deuxième feuille par-dessus celle-ci).
  const [askDeleteId, setAskDeleteId] = useState(null);
  // Actions communes avec la page Planning (remettre dans mes créations, tout supprimer) et réparation des mix restés
  // liés à un bloc du Planning supprimé depuis (jamais supprimés : ils retournent dans leurs créations).
  const planningMixLink = usePlanningMixLink();
  useEffect(() => {
    planningMixLink.reconcileOrphans();
  }, []);
  // Mettre un mix dans le Planning : `pickFor` = le mix (la feuille montre alors les 7 jours à la place de la
  // liste, jamais une feuille sur une autre), `pickMode` = 'send' (MON mix : il se LIE au bloc créé, le constructeur
  // remet le Planning à jour) ou 'copy' (un mix sauvegardé, lecture seule : copie sans lien). `days` = l'état du
  // Planning au moment du choix (nombre de blocs, jour archivé = verrouillé).
  const [pickFor, setPickFor] = useState(null);
  const [pickMode, setPickMode] = useState('copy');
  const [days, setDays] = useState([]);
  const copyingRef = useRef(false);
  const openCopy = async (m, mode = 'copy') => {
    const planning = await loadPlanning();
    setDays(
      DAYS.map((d) => ({
        key: d.key,
        long: d.long,
        count: planning[d.key]?.blocks?.length ?? 0,
        archived: !!planning[d.key]?.archivedAt,
      }))
    );
    setNotice(null);
    setPickMode(mode);
    setPickFor(m);
  };
  const copyTo = async (day) => {
    if (!pickFor || copyingRef.current) return;
    if (day.archived) {
      haptic.warning();
      return;
    }
    const send = pickMode === 'send';
    // Mon mix : identifiant du bloc choisi d'avance, pour que le mix s'y lie dès l'envoi.
    const blockId = `blk_${Date.now()}_${Math.floor(Math.random() * 1000)}`;
    const planned = send ? buildPlannedMix(pickFor, day.key, blockId, { categoryOf: groupOfBlockLabel }) : null;
    const block = send ? planned && { name: planned.blockName, tags: planned.tags } : buildBlockFromMix(pickFor, { categoryOf: groupOfBlockLabel });
    if (!block) {
      haptic.warning();
      setPickFor(null);
      setNotice({ ok: false, text: 'Ce mix n’a aucun exercice à mettre dans le planning.' });
      return;
    }
    copyingRef.current = true;
    try {
      const planning = await loadPlanning();
      const next = await addBlockWithTags(planning, day.key, block.name, block.tags, send ? blockId : null);
      const done = next !== planning;
      if (done && send) {
        // Le mix se lie au bloc : il passe dans la section Plannings (ou reste dans Publiés), même entrée, même nom.
        await saveAsLibraryEntry(planned.mix);
        if (currentMix?.id === pickFor.id) await saveCurrentMix(planned.mix);
      }
      if (done) haptic.success();
      else haptic.warning();
      setNotice(
        done
          ? {
              ok: true,
              text: send
                ? `Envoyé dans ton planning : ${day.long}. Il est maintenant dans Plannings.`
                : `Copié dans ton planning : ${day.long}.`,
            }
          : { ok: false, text: 'Impossible de mettre ce mix dans ce jour.' }
      );
      setPickFor(null);
    } finally {
      copyingRef.current = false;
    }
  };
  // Les séances Maison gardées (sur le téléphone). En mode lancement on ne les lit pas : ce ne sont pas des mix.
  const router = useRouter();
  const [homes, setHomes] = useState([]);
  const [askHomeKey, setAskHomeKey] = useState(null);
  useEffect(() => {
    if (launchMode) return undefined;
    let here = true;
    loadSavedHome().then((list) => here && setHomes(list));
    return () => {
      here = false;
    };
  }, [launchMode]);

  // Partager depuis la liste : cette feuille se referme d'abord, la feuille
  // de partage monte ensuite (jamais deux feuilles l'une sur l'autre).
  // Même chose pour ouvrir une séance Maison : la page s'ouvre une fois la feuille fermée.
  const shareAfterCloseRef = useRef(null);
  const openHomeRef = useRef(null);
  const handleClosed = () => {
    const m = shareAfterCloseRef.current;
    const home = openHomeRef.current;
    onClose();
    if (m) onShare(m);
    else if (home) router.push({ pathname: '/maison-apercu', params: { shared: home.key } });
  };

  // `close` (animé) n'existe que dans le rendu de BottomSheet : on le garde
  // dans une ref pour que les lignes ci-dessous s'en servent.
  const close = useRef(null);

  const { isPremium } = usePremium();
  const ownIds = useMemo(() => new Set(pubs.items.map((p) => p.id)), [pubs.items]);
  // Mix EN PAUSE (fin de Premium, lib/libraryLimits.js) : sortis des trois volets,
  // rangés à part, ni chargés ni lancés. Jamais pour un Premium.
  const { liveLibrary, pausedList } = useMemo(() => {
    const live = [];
    const parked = [];
    for (const m of library) {
      if (isPaused(m, isPremium) && limitKindOf(m)) parked.push(m);
      else live.push(m);
    }
    return { liveLibrary: live, pausedList: parked };
  }, [library, isPremium]);
  // Une proposition de choix est-elle utile (trop de mix, ou des mix en pause) ?
  const canChoose = useMemo(() => !isPremium && pauseGroups(library).length > 0, [library, isPremium]);
  // Qui est « en ligne » : chaque publication n'est attribuée qu'à UN mix.
  const assigned = useMemo(
    () => (pubs.status === 'ok' ? assignPublications(liveLibrary.filter((m) => !isFeedMix(m, ownIds)), pubs.items) : new Map()),
    [liveLibrary, pubs.status, pubs.items, ownIds]
  );
  const groups = useMemo(() => {
    // Deux volets, jamais mélangés : MES CRÉATIONS (tout ce que j'ai fabriqué ici,
    // publié ou non : le repère EN LIGNE / PRIVÉ est sur chaque ligne) et les mix
    // SAUVEGARDÉS (pris chez les autres, par le fil ou par un lien d'ami).
    // `published` / `privateCount` ne servent qu'à la ligne des limites gratuites.
    // Trois volets lisibles d'un coup d'œil : PRIVÉS (que moi), PUBLIÉS (en
    // ligne dans le fil), SAUVEGARDÉS (créés par d'autres). Sans réseau ou sans
    // compte on ne sait pas ce qui est publié : tout reste dans les privés.
    // Un quatrième volet, PLANNING : les mix liés à un bloc du Planning (jaune). Ils sortent des
    // créations : le planning est gratuit et ils ne comptent dans aucune limite.
    const known = pubs.status === 'ok';
    const mine = [];
    const published = [];
    const fromFeed = [];
    const planning = [];
    for (const m of liveLibrary) {
      if (isFeedMix(m, ownIds)) fromFeed.push(m);
      // Un mix publié reste dans PUBLIÉS même lié à un jour (repère « en ligne » gardé ; le jour est sur sa ligne).
      else if (known && assigned.get(m.id)) published.push(m);
      else if (isPlanningMix(m)) planning.push(m);
      else mine.push(m);
    }
    return { mine, published, fromFeed, planning, known };
  }, [liveLibrary, ownIds, assigned, pubs.status]);
  // Privés et publiés ouverts au départ, le reste fermé : moins de lignes à afficher.
  const [open, setOpen] = useState({ mine: true, published: true, fromFeed: false, home: false, planning: true, paused: true });
  // La vibration vient de l'élément touché (onHapticIn du PressTap), jamais d'ici : sinon la règle « une seule vibration de suite » ne la voit pas.
  const toggle = (key) => {
    setOpen((o) => ({ ...o, [key]: !o[key] }));
  };

  // Supprimer un mix de MA liste retire aussi sa publication du fil public :
  // l'un suit l'autre. Un mix pris chez quelqu'un d'autre n'a rien à retirer.
  const handleDelete = async (m, publication) => {
    onDelete(m.id);
    if (!publication) {
      setNotice(null);
      return;
    }
    const res = await unpublishMix(publication.id);
    if (res.ok) {
      await clearPublication(publication.id);
      pubs.refresh();
      setNotice({ ok: true, text: 'Supprimé, et retiré aussi du fil public.' });
    } else {
      setNotice({
        ok: false,
        text: 'Supprimé ici, mais pas retiré du fil public (connexion). Retire-le depuis Mes publications.',
      });
    }
  };

  // Un mix du Planning qu'on supprime (10/12/2026) : « supprimer complètement » efface tout, y compris de ses
  // créations ; « le remettre dans mes créations » ne fait que le sortir du Planning (le lien `planning` tombe, le mix
  // reprend sa place : créations privées, ou publiés s'il est en ligne). Dans les deux cas le planning ne change pas.
  const keepWithoutPlanning = async (m) => {
    setAskDeleteId(null);
    // Si c'est aussi le MIX courant, il perd son lien lui aussi (fait dans le hook) : sinon son prochain
    // enregistrement le re-lierait.
    await planningMixLink.keepWithoutPlanning(m);
    setNotice({ ok: true, text: m.publishedId ? 'Remis dans tes mix publiés.' : 'Remis dans tes créations.' });
  };

  const renderDeleteAsk = (m, published) => {
    // La place dans la bibliothèque gratuite : un mix non publié redevient une création (3 au plus).
    const canKeep = planningMixLink.canKeep(m);
    return (
      <PlanningDeleteAsk
        keepLabel={m.publishedId ? 'Le remettre dans mes mix publiés' : 'Le remettre dans mes créations privées'}
        canKeep={canKeep}
        fullText={`Tes ${FREE_CREATIONS} créations gratuites sont pleines.`}
        onKeep={() => keepWithoutPlanning(m)}
        onDeleteAll={async () => {
          setAskDeleteId(null);
          await planningMixLink.removeLinkedBlock(m);
          handleDelete(m, published);
        }}
        onCancel={() => setAskDeleteId(null)}
      />
    );
  };

  const renderRow = (m, { feed, parked = false }) => {
    const total = getMixTotalDuration(m.blocks || []);
    // Mix du Planning : pastille jaune, et le jour du bloc devant le détail (« Jeudi · 3 blocs… »).
    const planned = !feed && isPlanningMix(m);
    const dayLabel = planned && m.planning.dayKey ? `${getDay(m.planning.dayKey).long} · ` : '';
    // La publication à retirer avec le mix (seulement pour MES créations).
    const published = !feed && pubs.status === 'ok' ? assigned.get(m.id) ?? null : null;
    const author = feed ? m.fromFeed?.author : null;
    return (
      <View key={m.id}>
        <View style={[styles.libRow, parked && styles.libRowParked]}>
          {/* Verre doux de l'app (comme les rangées du constructeur) : aucun trait, un reflet d'un pixel en haut. */}
          <SoftFill level={2} />
          {/* Code couleur du mix (Constructeur › maintien de « Enregistrer ») :
              une petite barre sur le bord gauche de la carte. */}
          {!!cleanMixColor(m.color) && (
            <View pointerEvents="none" style={[styles.colorBar, { backgroundColor: cleanMixColor(m.color) }]} />
          )}
          <PressTap
            onPress={async () => {
              // Un mix en pause ne se charge pas : toucher ouvre le choix des mix
              // actifs, pour l'échanger contre l'un d'eux.
              if (parked) {
                emitMixPauseRequest();
                return;
              }
              const r = await onLoad(m.id);
              if (r !== false) close.current?.();
            }}
            onHapticIn={parked ? haptic.warning : undefined}
            tapScale={TAP_SCALE.md}
            accessibilityLabel={m.name}
            containerStyle={styles.libRowMainWrap}
            style={styles.libRowMain}
          >
            <View
              style={[
                styles.libDot,
                {
                  backgroundColor: published
                    ? ONLINE
                    : planned
                      ? PLANNING_MIX_COLOR
                      : feed
                        ? 'rgba(149,117,255,0.75)'
                        : 'rgba(255,255,255,0.40)',
                },
              ]}
            />
            <View style={{ flex: 1 }}>
              <View style={styles.nameLine}>
                <Text style={styles.libName} numberOfLines={1}>{m.name}</Text>
              </View>
              <Text style={styles.libMeta} numberOfLines={1}>
                {dayLabel}{(m.blocks?.length || 0)} blocs · {hasEstimatedDuration(m.blocks) ? '~' : ''}
                {formatMixClock(total)}
                {author ? ` · par ${author}` : ''}
              </Text>
              {!!m.note && (
                <Text style={styles.libNote} numberOfLines={1}>
                  {m.note}
                </Text>
              )}
            </View>
          </PressTap>
          {launchMode ? (
            <View style={[styles.libPlay, parked && styles.libPlayParked]} pointerEvents="none">
              <AppIcon name={parked ? 'pause' : 'play'} size={14} color="#FFFFFF" />
            </View>
          ) : (
            <>
              {/* Boutons ronds de l'app (taille « feuille »), plus de carrés faits à la main. */}
              {/* Un mix sauvegardé (créé par d'autres, lecture seule en gratuit) se COPIE dans le Planning :
                  un nouveau bloc au jour choisi, le mix d'origine ne bouge pas. */}
              {!parked && feed && (
                <IconButton
                  icon="calendar"
                  size={ROUND_SIZE.sheet}
                  haptic={haptic.light}
                  onPress={() => openCopy(m, 'copy')}
                  accessibilityLabel={`Copier ${m.name} dans le planning`}
                  style={styles.libAction}
                />
              )}
              {/* MON mix (privé ou publié) pas encore lié au Planning : l'envoyer crée le bloc au jour choisi et
                  le mix s'y lie (section Plannings, le constructeur remet le Planning à jour). */}
              {!parked && !feed && !planned && (
                <IconButton
                  icon="calendar"
                  size={ROUND_SIZE.sheet}
                  haptic={haptic.light}
                  onPress={() => openCopy(m, 'send')}
                  accessibilityLabel={`Envoyer ${m.name} dans le planning`}
                  style={styles.libAction}
                />
              )}
              {!parked && (
                <IconButton
                  icon="share"
                  size={ROUND_SIZE.sheet}
                  haptic={haptic.light}
                  onPress={() => {
                    shareAfterCloseRef.current = m;
                    close.current?.();
                  }}
                  accessibilityLabel={`Envoyer ${m.name}`}
                  style={styles.libAction}
                />
              )}
              <IconButton
                icon={<AppIcon name="close" size={14} color="#FF5454" />}
                size={ROUND_SIZE.sheet}
                onPress={() => {
                  // Un mix du Planning : on demande d'abord (tout supprimer, ou le remettre dans mes créations).
                  if (planned) {
                    setNotice(null);
                    setAskDeleteId((cur) => (cur === m.id ? null : m.id));
                  } else handleDelete(m, published);
                }}
                accessibilityLabel={`Supprimer ${m.name}`}
                style={styles.libAction}
              />
            </>
          )}
        </View>
        {planned && askDeleteId === m.id && renderDeleteAsk(m, published)}
      </View>
    );
  };

  // Une séance Maison gardée : la toucher ouvre sa page, la croix la retire après confirmation.
  const renderHomeRow = (entry) => {
    const session = sessionFromShared(entry);
    const n = session.items.length;
    const word = session.format === 'tours' ? 'tours' : 'séries';
    return (
      <View key={entry.key}>
        <View style={styles.libRow}>
          <SoftFill level={2} />
          <PressTap
            onPress={() => {
              openHomeRef.current = entry;
              close.current?.();
            }}
            onHapticIn={haptic.light}
            tapScale={TAP_SCALE.md}
            accessibilityLabel={entry.name}
            containerStyle={styles.libRowMainWrap}
            style={styles.libRowMain}
          >
            <View style={[styles.libDot, { backgroundColor: getZone(EXERCISES[entry.picks[0].id].zone).color }]} />
            <View style={{ flex: 1 }}>
              <View style={styles.nameLine}>
                <Text style={styles.libName} numberOfLines={1}>{entry.name}</Text>
              </View>
              <Text style={styles.libMeta} numberOfLines={1}>
                {n} exercice{n > 1 ? 's' : ''} · {session.turns} {word}
                {entry.author ? ` · par ${entry.author}` : ''}
              </Text>
              <Text style={styles.libNote} numberOfLines={1}>{zonesLabel(entry.zones)}</Text>
            </View>
          </PressTap>
          <IconButton
            icon={<AppIcon name="close" size={14} color="#FF5454" />}
            size={ROUND_SIZE.sheet}
            onPress={() => setAskHomeKey((cur) => (cur === entry.key ? null : entry.key))}
            accessibilityLabel={`Retirer ${entry.name}`}
            style={styles.libAction}
          />
        </View>
        {askHomeKey === entry.key && (
          <View style={[styles.askBox, styles.askRow]}>
            <SoftFill level={2} />
            <Button
              variant="glass"
              size="sm"
              label="Garder"
              haptic={haptic.light}
              onPress={() => setAskHomeKey(null)}
              style={styles.askHalf}
            />
            <Button
              variant="danger"
              size="sm"
              label="Retirer"
              haptic={haptic.warning}
              onPress={async () => {
                setAskHomeKey(null);
                setHomes(await deleteSavedHome(entry.key));
              }}
              style={styles.askHalf}
            />
          </View>
        )}
      </View>
    );
  };

  // Un volet : titre + compteur (n / limite en gratuit), phrase d'explication,
  // puis les lignes. Un volet vide n'est pas affiché.
  const renderGroup = ({ key, items, title, limit, sub, color, icon, feed, renderItem, parked = false, showEmpty = false }) => {
    if (items.length === 0 && !showEmpty) return null;
    const tint = color ? { color } : null;
    return (
      <View style={styles.group}>
        <PressTap
          onPress={() => toggle(key)}
          onHapticIn={haptic.light}
          tapScale={TAP_SCALE.sm}
          hitSlop={6}
          accessibilityLabel={`${title}, ${open[key] ? 'replier' : 'déplier'}`}
          style={styles.groupHead}
        >
          {!!icon && <AppIcon name={icon} size={11} color={color} />}
          <Text style={[styles.groupTitle, styles.groupTitleFlex, tint]}>
            {title} · {isPremium || limit == null ? items.length : `${items.length} / ${limit}`}
          </Text>
          <Chevron open={open[key]} />
        </PressTap>
        {open[key] && (
          <>
            {!!sub && <Text style={styles.groupSub}>{sub}</Text>}
            <View style={styles.libList}>{items.map(renderItem ?? ((m) => renderRow(m, { feed, parked })))}</View>
          </>
        )}
      </View>
    );
  };

  // Une étape à la fois : choix du jour ou question de suppression → la liste.
  const stepBack = () => {
    if (pickFor) setPickFor(null);
    else if (askDeleteId) setAskDeleteId(null);
    else if (askHomeKey) setAskHomeKey(null);
    else return false;
    return true;
  };

  // `keyboardAware` : aucun champ ici, mais c'est ce qui borne la feuille au haut de l'écran et fait défiler la liste
  // quand elle est longue (sinon le titre et la croix partent hors de l'écran).
  return (
    <BottomSheet screenH={screenH} onClose={handleClosed} onBack={stepBack} keyboardAware>
      {({ close: sheetClose }) => {
        close.current = sheetClose;
        return (
          <View>
            <View style={styles.headerRow}>
              <View>
                <Text style={styles.kicker}>{launchMode ? 'LANCER UN MIX' : 'MES MIX'}</Text>
                <Text style={styles.title}>
                  {liveLibrary.length} enregistré{liveLibrary.length > 1 ? 's' : ''}
                </Text>
              </View>
              <IconButton
                icon="close"
                size={ROUND_SIZE.sheet}
                haptic={haptic.light}
                onPress={sheetClose}
                accessibilityLabel="Fermer"
              />
            </View>

            {pickFor ? (
              <>
                <View style={styles.pickHead}>
                  <IconButton
                    icon="back"
                    size={ROUND_SIZE.sheet}
                    haptic={haptic.light}
                    onPress={() => setPickFor(null)}
                    accessibilityLabel="Retour à la liste"
                  />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.kicker}>{pickMode === 'send' ? 'ENVOYER DANS LE PLANNING' : 'COPIER DANS LE PLANNING'}</Text>
                    <Text style={styles.pickName} numberOfLines={1}>{pickFor.name}</Text>
                  </View>
                </View>
                <View style={styles.dayGrid}>
                  {days.map((d) => (
                    <View key={d.key} style={styles.dayCellWrap}>
                      <PressTap
                        onPress={() => copyTo(d)}
                        onHapticIn={d.archived ? haptic.warning : haptic.light}
                        tapScale={TAP_SCALE.md}
                        accessibilityLabel={`${d.long}${d.archived ? ', archivé' : ''}`}
                        style={[styles.dayCell, d.archived && styles.dayCellLocked]}
                      >
                        <Text style={[styles.dayCellName, d.archived && styles.dayCellNameLocked]} numberOfLines={1}>
                          {d.long}
                        </Text>
                        <Text style={styles.dayCellCount}>
                          {d.archived ? 'ARCHIVÉ' : `${d.count} ${d.count > 1 ? 'BLOCS' : 'BLOC'}`}
                        </Text>
                      </PressTap>
                    </View>
                  ))}
                </View>
                <Text style={styles.libHint}>
                  {pickMode === 'send'
                    ? 'Le mix arrive comme un nouveau bloc, à la fin du jour, et reste lié : modifie-le ici, le planning suit.'
                    : 'Le mix arrive comme un nouveau bloc, à la fin du jour. L’original ne change pas.'}
                </Text>
              </>
            ) : (
              <>
            {library.length === 0 && <Text style={styles.libEmpty}>{emptyText}</Text>}

            {/* Fin de Premium : trop de mix pour la bibliothèque gratuite, ou des mix en
                pause à échanger. Jamais affiché à un Premium. */}
            {canChoose && (
              <PressTap
                onPress={() => emitMixPauseRequest()}
                onHapticIn={haptic.light}
                tapScale={TAP_SCALE.md}
                accessibilityLabel="Choisir mes mix actifs"
                style={styles.pauseBanner}
              >
                {/* Verre doux teinté d'or : plus de contour doré dur. */}
                <SoftFill color="#F0C954" level={2} />
                <AppIcon name="pause" size={14} color="#F0C954" />
                <View style={{ flex: 1 }}>
                  <Text style={styles.pauseBannerTitle}>
                    {pausedList.length > 0
                      ? `${pausedList.length} mix en pause`
                      : 'Plus de mix que la bibliothèque gratuite'}
                  </Text>
                  <Text style={styles.pauseBannerSub}>Choisir mes mix actifs · rien n'est supprimé</Text>
                </View>
                <Text style={styles.pauseBannerChevron}>›</Text>
              </PressTap>
            )}

            {renderGroup({
              key: 'mine',
              items: groups.mine,
              title: groups.known ? 'MES CRÉATIONS PRIVÉES' : 'MES CRÉATIONS',
              limit: FREE_CREATIONS,
              feed: false,
            })}

            {renderGroup({
              key: 'published',
              items: groups.published,
              title: 'MES MIX PUBLIÉS',
              limit: FREE_PUBLISHED_MIXES,
              color: ONLINE,
              icon: 'globe',
              feed: false,
            })}

            {renderGroup({
              key: 'fromFeed',
              items: groups.fromFeed,
              title: 'SAUVEGARDÉS',
              limit: FREE_DOWNLOADS,
              color: 'rgba(149,117,255,0.9)',
              feed: true,
            })}

            {renderGroup({
              key: 'home',
              items: homes,
              title: 'MAISON',
              limit: FREE_SAVED_HOME,
              color: 'rgba(255,255,255,0.55)',
              icon: 'home',
              renderItem: renderHomeRow,
            })}

            {renderGroup({
              key: 'planning',
              items: groups.planning,
              title: 'PLANNINGS',
              limit: null,
              sub: groups.planning.length
                ? 'Modifie un mix ici : ton planning se met à jour.'
                : 'Vide pour l’instant. Touche le calendrier d’un de tes mix pour l’envoyer dans ton planning.',
              color: PLANNING_MIX_COLOR,
              icon: 'calendar',
              feed: false,
              showEmpty: !launchMode,
            })}

            {renderGroup({
              key: 'paused',
              items: pausedList,
              title: 'EN PAUSE',
              limit: null,
              sub: 'Touche-en un pour l’échanger avec un mix actif.',
              icon: 'pause',
              color: '#F0C954',
              feed: false,
              parked: true,
            })}

            {!!notice && (
              <Text style={[styles.notice, { color: notice.ok ? '#1FC777' : '#FF5454' }]}>{notice.text}</Text>
            )}

            <Text style={styles.libHint}>{hint}</Text>
              </>
            )}
          </View>
        );
      }}
    </BottomSheet>
  );
}

// L'encadré qui s'ouvre sous un mix du Planning quand on touche sa croix : trois choix, en verre doux jaune (la
// couleur du Planning), sans trait. « Le remettre » est grisé (avec la raison) quand la bibliothèque gratuite est pleine.
function PlanningDeleteAsk({ keepLabel, canKeep, fullText, onKeep, onDeleteAll, onCancel }) {
  const haptic = useHaptic();
  return (
    <View style={styles.askBox}>
      <SoftFill color={PLANNING_MIX_COLOR} level={2} />
      <Text style={styles.askTitle}>Ce mix est dans ton planning.</Text>
      <Text style={styles.askSub}>Le supprimer retire aussi son bloc du planning.</Text>
      <Button
        variant="glass"
        size="sm"
        fullWidth
        label={keepLabel}
        disabled={!canKeep}
        haptic={haptic.light}
        onPress={onKeep}
        style={styles.askBtn}
      />
      {!canKeep && <Text style={styles.askNote}>{fullText}</Text>}
      <Button
        variant="danger"
        size="sm"
        fullWidth
        label="Tout supprimer"
        haptic={haptic.warning}
        onPress={onDeleteAll}
        style={styles.askBtn}
      />
      <Button variant="ghost" size="sm" fullWidth label="Annuler" haptic={haptic.light} onPress={onCancel} />
    </View>
  );
}

// Petite flèche de volet : vers le bas = ouvert.
const Chevron = ({ open }) => (
  <Svg width={12} height={12} viewBox="0 0 12 12" fill="none" style={{ transform: [{ rotate: open ? '0deg' : '-90deg' }] }}>
    <Path d="M2.5 4.5L6 8l3.5-3.5" stroke="rgba(255,255,255,0.55)" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" />
  </Svg>
);

const styles = StyleSheet.create({
  groupTitleFlex: { flex: 1 },
  // Choix du jour (copie dans le Planning) : trois jours par rangée, comme le menu d'un bloc.
  pickHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: SPACE.lg,
  },
  pickName: {
    fontFamily: fonts.sansExtraBold,
    fontSize: 18,
    color: '#FFFFFF',
    letterSpacing: -0.4,
  },
  dayGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 14,
  },
  // Wrapper obligatoire : sur PressTap, `style` va sur la vue interne, pas sur la zone d'appui.
  dayCellWrap: {
    flexBasis: '31%',
    flexGrow: 1,
  },
  dayCell: {
    paddingVertical: 14,
    paddingHorizontal: 8,
    alignItems: 'center',
    borderRadius: 14,
    backgroundColor: 'rgba(255,255,255,0.055)',
    boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.06)',
  },
  dayCellLocked: {
    backgroundColor: 'rgba(255,255,255,0.02)',
  },
  dayCellName: {
    fontFamily: fonts.sansBold,
    fontSize: 13,
    color: '#FFFFFF',
  },
  dayCellNameLocked: {
    color: 'rgba(255,255,255,0.45)',
  },
  dayCellCount: {
    fontFamily: fonts.monoBold,
    fontSize: 9,
    letterSpacing: 1,
    color: 'rgba(255,255,255,0.40)',
    marginTop: 5,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    marginBottom: SPACE.xl,
  },
  kicker: {
    fontFamily: fonts.sansBold,
    fontSize: 10,
    letterSpacing: 3,
    color: 'rgba(255,255,255,0.50)',
    marginBottom: SPACE.sm,
  },
  title: {
    fontFamily: fonts.sansExtraBold,
    fontSize: 22,
    color: '#FFFFFF',
    letterSpacing: -0.5,
  },
  // Groupes empilés : 24 entre eux (échelle de lib/spacing.js).
  group: {
    marginBottom: SPACE.xxl,
  },
  groupHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACE.sm,
    marginBottom: SPACE.md,
  },
  groupTitle: {
    fontFamily: fonts.sansBold,
    fontSize: 10,
    letterSpacing: 2.4,
    color: 'rgba(255,255,255,0.55)',
  },
  groupNote: {
    fontFamily: fonts.sansMedium,
    fontSize: 11,
    lineHeight: 15,
    color: 'rgba(255,255,255,0.40)',
    marginTop: SPACE.md,
    paddingHorizontal: 2,
  },
  libList: {
    gap: SPACE.lg,
  },
  libEmpty: {
    fontFamily: fonts.sansMedium,
    fontSize: 13,
    color: 'rgba(255,255,255,0.45)',
    textAlign: 'center',
    paddingVertical: SPACE.xl,
  },
  // Verre doux (SoftFill posé dedans) : ni fond plein ni contour ; le rayon découpe le dégradé.
  libRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 24,
    overflow: 'hidden',
    paddingRight: SPACE.sm,
    boxShadow: SURFACE_HIGHLIGHT,
  },
  libRowParked: {
    opacity: 0.55,
  },
  libPlayParked: {
    backgroundColor: 'rgba(255,255,255,0.10)',
  },
  // Bandeau sans contour : le verre teinté d'or (SoftFill) remplace le trait doré dur et le fond plein.
  pauseBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACE.md,
    paddingHorizontal: SPACE.xl,
    paddingVertical: SPACE.lg,
    marginBottom: SPACE.xxl,
    borderRadius: 24,
    overflow: 'hidden',
    boxShadow: SURFACE_HIGHLIGHT,
  },
  pauseBannerTitle: {
    fontFamily: fonts.sansBold,
    fontSize: 13,
    color: '#FFFFFF',
  },
  pauseBannerSub: {
    fontFamily: fonts.sansMedium,
    fontSize: 11,
    color: 'rgba(255,255,255,0.55)',
    marginTop: 2,
  },
  pauseBannerChevron: {
    fontSize: 20,
    color: 'rgba(255,255,255,0.5)',
  },
  libRowMainWrap: {
    flex: 1,
  },
  libRowMain: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACE.md,
    paddingHorizontal: SPACE.xl,
    paddingVertical: SPACE.lg,
  },
  libDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  nameLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  libName: {
    flexShrink: 1,
    fontFamily: fonts.sansBold,
    fontSize: 15,
    color: '#FFFFFF',
    letterSpacing: -0.2,
  },
  groupSub: {
    fontFamily: fonts.sansMedium,
    fontSize: 12,
    lineHeight: 17,
    color: 'rgba(255,255,255,0.45)',
    marginTop: -SPACE.xs,
    marginBottom: SPACE.lg,
    paddingHorizontal: 2,
  },
  libMeta: {
    fontFamily: fonts.monoRegular,
    fontSize: 11,
    color: 'rgba(255,255,255,0.55)',
    marginTop: SPACE.xs,
  },
  colorBar: {
    position: 'absolute',
    left: 6,
    top: 10,
    bottom: 10,
    width: 3,
    borderRadius: 2,
  },
  libNote: {
    fontFamily: fonts.sansMedium,
    fontSize: 11,
    color: 'rgba(255,255,255,0.45)',
    marginTop: 3,
  },
  // Encadré « tout supprimer / le remettre dans mes créations » d'un mix du Planning.
  askBox: {
    marginTop: SPACE.sm,
    padding: SPACE.lg,
    borderRadius: 20,
    overflow: 'hidden',
    gap: SPACE.sm,
    boxShadow: SURFACE_HIGHLIGHT,
  },
  askTitle: {
    fontFamily: fonts.sansBold,
    fontSize: 14,
    color: '#FFFFFF',
  },
  askSub: {
    fontFamily: fonts.sansMedium,
    fontSize: 12,
    color: 'rgba(255,255,255,0.60)',
    marginBottom: SPACE.xs,
  },
  askBtn: {
    marginTop: SPACE.xs,
  },
  // Confirmation d'une séance Maison : deux boutons côte à côte, sans phrase.
  askRow: {
    flexDirection: 'row',
  },
  askHalf: {
    flex: 1,
  },
  askNote: {
    fontFamily: fonts.sansMedium,
    fontSize: 11.5,
    color: 'rgba(255,255,255,0.55)',
  },
  // Les boutons d'action sont des IconButton ronds de l'app (ROUND_SIZE.sheet) ; seul l'écart est réglé ici.
  libAction: {
    marginRight: SPACE.sm,
  },
  libPlay: {
    width: ROUND_SIZE.sheet,
    height: ROUND_SIZE.sheet,
    borderRadius: ROUND_SIZE.sheet / 2,
    backgroundColor: 'rgba(149,117,255,0.55)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  notice: {
    fontFamily: fonts.sansSemibold,
    fontSize: 12,
    lineHeight: 17,
    textAlign: 'center',
    marginBottom: SPACE.md,
  },
  libHint: {
    fontFamily: fonts.sansMedium,
    fontSize: 12,
    color: 'rgba(255,255,255,0.45)',
    textAlign: 'center',
  },
});
