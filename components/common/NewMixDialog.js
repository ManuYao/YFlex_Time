import { useRef, useState } from 'react';
import { Keyboard, StyleSheet, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';

import Chip from './Chip';
import MorphDialog from './MorphDialog';
import { MIX_COLOR } from './MixPill';
import { useTimers } from '../../contexts/TimersContext';
import { fonts } from '../../lib/fonts';
import { generateMixUid } from '../../lib/mixIdentity';
import { shouldStashMix } from '../../lib/mixes';
import {
  DEFAULT_NEW_MIX_PLACE,
  MAX_NEW_MIX_NAME,
  NEW_MIX_PLACES,
  buildNewMix,
  nextPlace,
} from '../../lib/newMixShape';

/**
 * NewMixDialog — le bouton « Nouveau mix » qui s'ouvre en formulaire (effet E12, validé par l'utilisateur le
 * 10/12/2026 sur la planche de mouvement, section 11). C'est le `MorphDialog` (effet E25) avec un formulaire à la place
 * du message : le texte du bouton devient le titre, au même endroit et à la même taille.
 *
 * Le formulaire : un NOM (facultatif) et un LIEU (Salle, Extérieur, Maison : facultatif aussi, on retouche la puce
 * choisie pour la défaire). Le lieu devient la note du mix (lib/newMixShape.js). « Créer » :
 *  1. range le MIX courant dans « Mes mix » s'il n'est nulle part ailleurs (`shouldStashMix` : rien ne se perd en silence,
 *     même règle que « Tester » depuis le fil) ;
 *  2. fait du mix neuf (identifiant et clé unique neufs, aucun bloc) le MIX courant ;
 *  3. ouvre le constructeur dessus.
 * Le nom est vérifié à l'enregistrement, comme pour tout mix (le constructeur demande avant d'écraser un nom déjà pris).
 *
 * Props : label (texte du bouton, repris comme titre), color / textColor (le bouton), style.
 */
export default function NewMixDialog({ label = 'Nouveau mix', color = MIX_COLOR, textColor = '#FFFFFF', coverRef, style }) {
  const router = useRouter();
  const { currentMix, library, saveCurrentMix, saveAsLibraryEntry } = useTimers();
  const [name, setName] = useState('');
  const [place, setPlace] = useState(DEFAULT_NEW_MIX_PLACE);
  const creatingRef = useRef(false);

  const create = async () => {
    if (creatingRef.current) return;
    creatingRef.current = true;
    try {
      const mix = buildNewMix({ name, place, id: `mix_${Date.now()}`, uid: generateMixUid() });
      if (shouldStashMix(currentMix, library)) await saveAsLibraryEntry(currentMix);
      await saveCurrentMix(mix);
      router.push('/mix-builder');
    } finally {
      creatingRef.current = false;
    }
  };

  // Le formulaire repart de zéro à chaque ouverture (nom vide, Salle choisie), comme sur la planche.
  const reset = () => {
    setName('');
    setPlace(DEFAULT_NEW_MIX_PLACE);
  };

  return (
    <MorphDialog
      label={label}
      title={label}
      confirmLabel="Créer"
      cancelLabel="Annuler"
      onConfirm={create}
      onClosed={reset}
      color={color}
      textColor={textColor}
      dialogHeight={244}
      placement="top"
      coverRef={coverRef}
      style={style}
    >
      <NewMixForm name={name} onName={setName} place={place} onPlace={setPlace} />
    </MorphDialog>
  );
}

/** Le corps du formulaire : le champ du nom et les trois lieux. Exporté pour la galerie (Paramètres › Composants). */
export function NewMixForm({ name, onName, place, onPlace, color = MIX_COLOR }) {
  return (
    <>
      <TextInput
        value={name}
        onChangeText={onName}
        style={styles.field}
        maxLength={MAX_NEW_MIX_NAME}
        placeholder="Nom de la séance"
        placeholderTextColor="rgba(255,255,255,0.45)"
        selectionColor={color}
        returnKeyType="done"
        onSubmitEditing={Keyboard.dismiss}
        autoCapitalize="sentences"
        accessibilityLabel="Nom de la séance"
      />
      <View style={styles.chips}>
        {NEW_MIX_PLACES.map((p) => (
          <Chip
            key={p}
            label={p}
            color={MIX_COLOR}
            selected={place === p}
            onPress={() => onPlace((cur) => nextPlace(cur, p))}
            accessibilityLabel={place === p ? `${p}, choisi. Toucher pour retirer` : p}
          />
        ))}
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  // Mêmes mesures que la planche : champ de 44, 14 sous le titre ; puces à 12 sous le champ, 8 entre elles.
  field: {
    marginTop: 14,
    height: 44,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 0,
    backgroundColor: 'rgba(255,255,255,0.07)',
    boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.06)',
    color: '#FFFFFF',
    fontFamily: fonts.sansMedium,
    fontSize: 14,
  },
  chips: { flexDirection: 'row', gap: 8, marginTop: 12 },
});
