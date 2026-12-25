import { useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import BottomSheet from './BottomSheet';
import Button from './Button';
import { fonts } from '../../lib/fonts';
import { SPACE } from '../../lib/spacing';
import { FREE_CREATIONS } from '../../lib/libraryLimits';
import { useHaptic } from '../../hooks/useHaptic';

/**
 * La question posée quand on supprime un bloc du Planning qui a son mix dans « Mes mix » (demande du 10/12/2026 :
 * « remettre dans mes créations, ou supprimer complètement de toute l'application ») :
 *  - « Le remettre dans mes créations » : le bloc disparaît du Planning, le mix reste dans « Mes mix » ;
 *  - « Tout supprimer » : le bloc ET le mix disparaissent (et le mix du fil public s'il y était) ;
 *  - « Annuler » : rien ne bouge.
 * Le premier choix est grisé, avec la raison, quand les créations gratuites sont pleines.
 * `onReturn` : « Annuler » et le retour ramènent à la feuille d'où l'on vient (celle du bloc).
 * `onKeep` / `onDeleteAll` font le travail (et suppriment le bloc) ; la feuille se referme ensuite.
 */
export default function PlanningLinkedMixSheet({ screenH, blockName, mix, canKeep, onKeep, onDeleteAll, onClose, onReturn }) {
  const haptic = useHaptic();
  const busyRef = useRef(false);
  // Les textes sont figés à l'ouverture : pendant la fermeture le bloc et le mix n'existent déjà plus.
  const [snap] = useState(() => ({
    block: blockName || 'Ce bloc',
    mixName: mix?.name || '',
    keepLabel: mix?.publishedId ? 'Le remettre dans mes mix publiés' : 'Le remettre dans mes créations',
  }));

  // La feuille reste touchable pendant sa fermeture : un seul choix compte.
  const run = async (action, close) => {
    if (busyRef.current) return;
    busyRef.current = true;
    try {
      await action();
    } finally {
      close();
    }
  };

  const stepBack = () => {
    if (!busyRef.current) onReturn?.();
    return false;
  };

  return (
    <BottomSheet screenH={screenH} onClose={onClose} onBack={stepBack} zIndex={95}>
      {({ close }) => (
        <View>
          <Text style={styles.kicker}>SUPPRIMER LE BLOC</Text>
          <Text style={styles.title} numberOfLines={2}>
            {snap.block}
          </Text>
          <Text style={styles.body}>
            Son mix{snap.mixName ? ` « ${snap.mixName} »` : ''} est dans « Mes mix ». Que veux-tu en faire ?
          </Text>

          <Button
            variant="glass"
            fullWidth
            label={snap.keepLabel}
            disabled={!canKeep}
            haptic={haptic.light}
            onPress={() => run(onKeep, close)}
            style={styles.first}
          />
          {!canKeep && <Text style={styles.note}>{`Tes ${FREE_CREATIONS} créations gratuites sont pleines.`}</Text>}
          <Button
            variant="danger"
            fullWidth
            label="Tout supprimer de l'application"
            haptic={haptic.warning}
            onPress={() => run(onDeleteAll, close)}
            style={styles.button}
          />
          <Button variant="ghost" size="md" fullWidth label="Annuler" haptic={haptic.light} onPress={() => {
              stepBack();
              close();
            }} />
        </View>
      )}
    </BottomSheet>
  );
}

const styles = StyleSheet.create({
  kicker: {
    fontFamily: fonts.sansBold,
    fontSize: 10,
    letterSpacing: 3,
    color: 'rgba(255,255,255,0.50)',
    marginBottom: 6,
  },
  title: {
    fontFamily: fonts.sansExtraBold,
    fontSize: 22,
    color: '#FFFFFF',
    letterSpacing: -0.5,
  },
  body: {
    fontFamily: fonts.sansMedium,
    fontSize: 13,
    lineHeight: 19,
    color: 'rgba(255,255,255,0.60)',
    marginTop: SPACE.md,
    marginBottom: SPACE.lg,
  },
  first: {
    marginBottom: SPACE.sm,
  },
  note: {
    fontFamily: fonts.sansMedium,
    fontSize: 11.5,
    color: 'rgba(255,255,255,0.55)',
    marginBottom: SPACE.sm,
  },
  button: {
    marginBottom: SPACE.xs,
  },
});
