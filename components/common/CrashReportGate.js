import { useEffect, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import * as Clipboard from 'expo-clipboard';

import { clearCrash, readCrash } from '../../lib/crashLog';
import { describeTrail, readMemoryTrail } from '../../lib/memoryTrail';

// Rapport de plantage (outil de maintenance, gardé le 10/12/2026 sur sa demande) : pendant une maintenance, si l'app s'est arrêtée sur une erreur la fois d'avant, on la montre
// avec un bouton « Copier ». Volontairement en vues de base (aucun composant maison) : il doit marcher même si le
// reste de l'app est cassé. Ne s'affiche que s'il y a vraiment une erreur enregistrée.
export function CrashReport({ crash, onClose }) {
  const [copied, setCopied] = useState(false);
  // Derniers relevés de la mémoire Java (lib/memoryTrail.js) : montrent QUAND le tas se remplit.
  const [trail, setTrail] = useState(null);
  useEffect(() => {
    let cancelled = false;
    readMemoryTrail().then((list) => {
      if (!cancelled) setTrail(describeTrail(list));
    });
    return () => {
      cancelled = true;
    };
  }, []);
  const text = `${crash.at} [${crash.source}]\n${crash.message}\n\n${crash.stack}${
    trail ? `\n\n--- Mémoire (relevés avant l'arrêt) ---\n${trail}` : ''
  }`;
  const copy = async () => {
    try {
      await Clipboard.setStringAsync(text);
      setCopied(true);
    } catch {
      // rien
    }
  };
  return (
    <View style={styles.root}>
      <Text style={styles.title}>L'application s'est arrêtée</Text>
      <Text style={styles.hint}>Appuie sur « Copier » puis colle ce texte dans la conversation.</Text>
      <ScrollView style={styles.box} contentContainerStyle={styles.boxContent}>
        <Text selectable style={styles.mono}>
          {text}
        </Text>
      </ScrollView>
      <View style={styles.row}>
        <Pressable style={[styles.btn, styles.primary]} onPress={copy}>
          <Text style={styles.primaryText}>{copied ? 'Copié ✓' : 'Copier'}</Text>
        </Pressable>
        <Pressable style={styles.btn} onPress={onClose}>
          <Text style={styles.btnText}>Fermer</Text>
        </Pressable>
      </View>
    </View>
  );
}

export default function CrashReportGate({ enabled = true }) {
  const [crash, setCrash] = useState(null);
  useEffect(() => {
    if (!enabled) return undefined;
    let cancelled = false;
    readCrash().then((c) => {
      if (!cancelled && c) setCrash(c);
    });
    return () => {
      cancelled = true;
    };
  }, [enabled]);
  if (!enabled || !crash) return null;
  return (
    <Modal visible transparent={false} animationType="none" onRequestClose={() => {}} statusBarTranslucent>
      <CrashReport
        crash={crash}
        onClose={() => {
          clearCrash();
          setCrash(null);
        }}
      />
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#101010', paddingTop: 56, paddingHorizontal: 18, paddingBottom: 24 },
  title: { color: '#FFFFFF', fontSize: 20, fontWeight: '800' },
  hint: { color: 'rgba(255,255,255,0.65)', fontSize: 14, marginTop: 8, marginBottom: 12 },
  box: { flex: 1, backgroundColor: '#1A1A1A', borderRadius: 12 },
  boxContent: { padding: 12 },
  mono: { color: '#FFD0D0', fontSize: 11, lineHeight: 16, fontFamily: 'monospace' },
  row: { flexDirection: 'row', gap: 12, marginTop: 14 },
  btn: {
    flex: 1,
    height: 48,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255,255,255,0.10)',
  },
  btnText: { color: '#FFFFFF', fontSize: 16, fontWeight: '700' },
  primary: { backgroundColor: '#FFFFFF' },
  primaryText: { color: '#000000', fontSize: 16, fontWeight: '800' },
});
