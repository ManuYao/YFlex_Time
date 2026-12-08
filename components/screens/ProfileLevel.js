import { StyleSheet, Text, View } from 'react-native';

import { fonts } from '../../lib/fonts';

// Carte « Niveau » du Profil. Les chiffres viennent de lib/levelShape.js
// (displayLevel) : rien n'est calculé ici. Le niveau ne se dépense pas et ne
// redescend jamais.
export default function ProfileLevel({ level, into, need, ratio }) {
  const pct = Math.round(Math.max(0, Math.min(1, ratio)) * 100);
  return (
    <View style={styles.section}>
      <Text style={styles.sectionTitle}>Niveau</Text>
      <View style={styles.card}>
        <View style={styles.levelBox}>
          <Text style={styles.levelNum}>{level}</Text>
          <Text style={styles.levelLbl}>NIVEAU</Text>
        </View>
        <View style={styles.text}>
          <View style={styles.barTrack}>
            <View style={[styles.barFill, { width: `${pct}%` }]} />
          </View>
          <Text style={styles.sub}>
            {`${into} / ${need} XP vers le niveau ${level + 1}`}
          </Text>
          <Text style={styles.hint}>
            Gagné avec tes séances terminées et ta régularité. Un niveau atteint ne se perd jamais.
          </Text>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  section: { marginBottom: 24 },
  sectionTitle: {
    fontFamily: fonts.sansBold,
    fontSize: 10,
    letterSpacing: 3,
    color: 'rgba(255,255,255,0.50)',
    textTransform: 'uppercase',
    marginBottom: 8,
    paddingHorizontal: 4,
  },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingHorizontal: 14,
    paddingVertical: 14,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
    backgroundColor: 'rgba(255,255,255,0.04)',
  },
  levelBox: { alignItems: 'center', minWidth: 64 },
  levelNum: { fontFamily: fonts.display, fontSize: 44, lineHeight: 50, color: '#FFFFFF' },
  levelLbl: {
    fontFamily: fonts.sansBold,
    fontSize: 9,
    letterSpacing: 2,
    color: 'rgba(255,255,255,0.55)',
  },
  text: { flex: 1 },
  barTrack: {
    height: 8,
    borderRadius: 4,
    backgroundColor: 'rgba(255,255,255,0.10)',
    overflow: 'hidden',
  },
  barFill: { height: 8, borderRadius: 4, backgroundColor: '#FFFFFF' },
  sub: {
    fontFamily: fonts.sansBold,
    fontSize: 11,
    letterSpacing: 1,
    color: 'rgba(255,255,255,0.75)',
    marginTop: 6,
  },
  hint: {
    fontFamily: fonts.sansMedium,
    fontSize: 11,
    lineHeight: 15,
    color: 'rgba(255,255,255,0.50)',
    marginTop: 4,
  },
});
