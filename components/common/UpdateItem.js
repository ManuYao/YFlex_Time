import { View, Text, StyleSheet } from 'react-native';

import AppIcon from './AppIcon';
import { fonts } from '../../lib/fonts';

// Les quatre couleurs des modes, à tour de rôle : en blanc sur une pastille
// blanche, les icônes s'effaçaient (retour utilisateur).
const COLORS = ['#FF5454', '#FFC933', '#1FC777', '#9575FF'];

/**
 * Une nouveauté : pastille colorée, titre court en gras (facultatif), explication.
 * Partagée par la feuille « Quoi de neuf » (UpdateSheet, chacune dans sa carte via
 * `style`) et l'historique par saison (app/update-history.js, à plat).
 *
 * `index` : rang dans la liste, qui choisit la couleur de la pastille.
 */
export default function UpdateItem({ item, index, style }) {
  const color = COLORS[index % COLORS.length];
  return (
    <View style={[styles.row, style]}>
      {/* Même pastille que HowToSheet (fond teinté passé en ligne). */}
      {!!item.icon && (
        <View style={[styles.iconBox, { backgroundColor: `${color}26` }]}>
          <AppIcon name={item.icon} size={18} color={color} />
        </View>
      )}
      <View style={styles.body}>
        {!!item.title && <Text style={styles.title}>{item.title}</Text>}
        <Text style={item.title ? styles.text : styles.textAlone}>{item.text}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 13,
  },
  iconBox: {
    width: 34,
    height: 34,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: {
    flex: 1,
    gap: 3,
  },
  // Le titre court : c'est lui qu'on parcourt des yeux ; l'icône (34 de haut)
  // et sa première ligne (20) sont centrées l'une sur l'autre.
  title: {
    fontFamily: fonts.sansBold,
    fontSize: 15.5,
    lineHeight: 20,
    color: '#FFFFFF',
    paddingTop: 7,
  },
  text: {
    fontFamily: fonts.sansMedium,
    fontSize: 13,
    lineHeight: 19,
    color: 'rgba(255,255,255,0.64)',
  },
  // Sans titre : le texte porte seul le message, donc plus clair et plus
  // grand, avec le même décalage que le titre pour rester aligné sur l'icône.
  textAlone: {
    fontFamily: fonts.sansMedium,
    fontSize: 13.5,
    lineHeight: 20,
    color: 'rgba(255,255,255,0.90)',
    paddingTop: 7,
  },
});
