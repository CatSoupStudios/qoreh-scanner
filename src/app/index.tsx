import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Animated, StyleSheet, Text, View, TouchableOpacity, Platform,
} from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { useAudioPlayer } from 'expo-audio';
import * as Haptics from 'expo-haptics';
import { Colors } from '@/constants/theme';
import {
  Pairing, parsePairingQR, savePairing, loadPairing, clearPairing, sendScan, ping,
} from '@/lib/scanner';

const C = Colors.dark;
// Si la cámara deja de ver CUALQUIER código por más de este tiempo, consideramos
// que es una "nueva presentación" y se vuelve a aceptar. Mientras sostienes el
// mismo QR, la cámara lo ve sin parar (huecos chiquitos) → NO se vuelve a contar.
const RELEASE_GAP = 600;
// Anti-ráfaga mínima entre dos escaneos aceptados (incluso de productos distintos)
const MIN_GAP = 350;

export default function ScannerScreen() {
  const [permission, requestPermission] = useCameraPermissions();
  const [pairing, setPairing] = useState<Pairing | null>(null);
  const [ready, setReady] = useState(false);
  const [connected, setConnected] = useState(false);
  const [feedback, setFeedback] = useState<{ text: string; ok: boolean } | null>(null);

  const lastScan = useRef<{ value: string; t: number }>({ value: '', t: 0 }); // último ACEPTADO
  const lastFire = useRef(0); // última vez que la cámara vio CUALQUIER código
  const flash = useRef(new Animated.Value(0)).current;

  const beep = useAudioPlayer(require('../../assets/beep.wav'));

  // Cargar emparejamiento guardado al abrir
  useEffect(() => {
    (async () => {
      const p = await loadPairing();
      setPairing(p);
      setReady(true);
    })();
  }, []);

  // Revisar conexión con la PC cada 8s
  useEffect(() => {
    if (!pairing) { setConnected(false); return; }
    let activo = true;
    const check = async () => {
      const ok = await ping(pairing);
      if (activo) setConnected(ok);
    };
    check();
    const id = setInterval(check, 8000);
    return () => { activo = false; clearInterval(id); };
  }, [pairing]);

  const playBeep = useCallback(() => {
    try { beep.seekTo(0); beep.play(); } catch { /* sin sonido, no pasa nada */ }
  }, [beep]);

  const flashScreen = useCallback((color: string) => {
    flash.setValue(0);
    Animated.sequence([
      Animated.timing(flash, { toValue: 1, duration: 90, useNativeDriver: true }),
      Animated.timing(flash, { toValue: 0, duration: 220, useNativeDriver: true }),
    ]).start();
  }, [flash]);

  const onScan = useCallback(async ({ data }: { data: string }) => {
    const now = Date.now();
    // Tiempo desde que la cámara vio un código por última vez. Mientras sostienes
    // el QR, la cámara lo ve sin parar (huecos chiquitos); si lo quitas, el hueco crece.
    const gap = now - lastFire.current;
    lastFire.current = now;

    // ¿Es el QR de emparejamiento de la PC? Si sí, (re)conectamos — funcione o no
    // hubiera conexión antes. Así, si algo falla, basta apuntar de nuevo al QR.
    const p = parsePairingQR(data);
    if (p) {
      await savePairing(p);
      setPairing(p);
      setConnected(true);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      playBeep();
      flashScreen(C.green);
      setFeedback({ text: '✓ Conectado a la PC', ok: true });
      setTimeout(() => setFeedback(null), 2200);
      return;
    }

    // Si todavía no está emparejado e ignoramos cualquier QR que no sea el de la PC
    if (!pairing) return;

    // Modo escaneo: el dato es el SKU del producto.
    // "fresco" = la cámara dejó de ver código un momento (lo quitaste y volviste).
    // "distinto" = es otro producto diferente al último aceptado.
    const fresco = gap >= RELEASE_GAP;
    const distinto = data !== lastScan.current.value;
    if (!fresco && !distinto) return;                 // mismo QR sostenido → no recontar
    if (now - lastScan.current.t < MIN_GAP) return;   // anti-ráfaga
    lastScan.current = { value: data, t: now };

    playBeep();
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    flashScreen(C.green);
    setFeedback({ text: `Enviando: ${data}`, ok: true });

    const ok = await sendScan(pairing, data);
    setConnected(ok);
    setFeedback(ok
      ? { text: `✓ ${data}`, ok: true }
      : { text: 'Sin conexión con la PC', ok: false });
    if (!ok) Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
    setTimeout(() => setFeedback(null), 2200);
  }, [pairing, playBeep, flashScreen]);

  const reEmparejar = useCallback(async () => {
    await clearPairing();
    setPairing(null);
    setFeedback(null);
  }, []);

  // ── Permisos de cámara ──
  if (!permission || !ready) return <View style={styles.container} />;

  if (!permission.granted) {
    return (
      <View style={[styles.container, styles.center]}>
        <Text style={styles.title}>Qoreh Scanner</Text>
        <Text style={styles.message}>Necesitamos permiso para usar la cámara</Text>
        <TouchableOpacity style={styles.button} onPress={requestPermission}>
          <Text style={styles.buttonText}>Permitir cámara</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const emparejando = !pairing;

  return (
    <View style={styles.container}>
      <CameraView
        style={StyleSheet.absoluteFillObject}
        facing="back"
        onBarcodeScanned={onScan}
        barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
      />

      {/* Destello al escanear */}
      <Animated.View
        pointerEvents="none"
        style={[StyleSheet.absoluteFillObject, { backgroundColor: C.green, opacity: flash.interpolate({ inputRange: [0, 1], outputRange: [0, 0.25] }) }]}
      />

      {/* Barra superior */}
      <View style={styles.topBar}>
        <Text style={styles.brand}>Qoreh<Text style={{ color: C.purple400 }}> Scanner</Text></Text>
        {!emparejando && (
          <View style={[styles.statusPill, { borderColor: connected ? C.green : C.rose }]}>
            <View style={[styles.statusDot, { backgroundColor: connected ? C.green : C.rose }]} />
            <Text style={[styles.statusText, { color: connected ? C.green : C.rose }]}>
              {connected ? 'Conectado' : 'Sin conexión'}
            </Text>
          </View>
        )}
      </View>

      {/* Overlay con marco de escaneo */}
      <View style={styles.overlayTop} />
      <View style={styles.overlayMiddleRow}>
        <View style={styles.overlaySide} />
        <View style={styles.scanFrame}>
          <View style={[styles.corner, styles.topLeft]} />
          <View style={[styles.corner, styles.topRight]} />
          <View style={[styles.corner, styles.bottomLeft]} />
          <View style={[styles.corner, styles.bottomRight]} />
        </View>
        <View style={styles.overlaySide} />
      </View>
      <View style={styles.overlayBottom}>
        {emparejando ? (
          <>
            <Text style={styles.bigText}>Conecta tu PC</Text>
            <Text style={styles.scanText}>Abre el Q-Terminal en la computadora, dale a{'\n'}“Conectar escáner” y apunta aquí al código QR.</Text>
          </>
        ) : (
          <>
            <Text style={styles.bigText}>{connected ? 'Escanea un producto' : 'Sin conexión con la PC'}</Text>
            {feedback ? (
              <Text style={[styles.feedback, { color: feedback.ok ? C.green : C.rose }]}>{feedback.text}</Text>
            ) : connected ? (
              <Text style={styles.scanText}>Apunta al código QR de la etiqueta</Text>
            ) : (
              <Text style={styles.scanText}>Apunta al QR de la PC (botón “Conectar escáner”){'\n'}para reconectar.</Text>
            )}
            <TouchableOpacity style={styles.linkBtn} onPress={reEmparejar}>
              <Text style={styles.linkText}>Cambiar de PC</Text>
            </TouchableOpacity>
          </>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: C.background },
  center: { justifyContent: 'center', alignItems: 'center', padding: 24 },
  title: { color: C.text, fontSize: 24, fontWeight: '800', marginBottom: 12 },
  message: { textAlign: 'center', paddingBottom: 20, color: C.textSecondary, fontSize: 15 },
  button: {
    backgroundColor: C.purple600, paddingVertical: 14, paddingHorizontal: 28, borderRadius: 14,
    shadowColor: C.purple600, shadowOpacity: 0.5, shadowRadius: 14, shadowOffset: { width: 0, height: 6 },
  },
  buttonText: { color: '#fff', fontSize: 16, fontWeight: '700' },

  topBar: {
    position: 'absolute', top: Platform.select({ ios: 56, android: 36 }), left: 0, right: 0,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingHorizontal: 20, zIndex: 10,
  },
  brand: { color: C.text, fontSize: 18, fontWeight: '800' },
  statusPill: {
    flexDirection: 'row', alignItems: 'center', gap: 6,
    paddingHorizontal: 12, paddingVertical: 6, borderRadius: 20, borderWidth: 1,
    backgroundColor: 'rgba(8,8,16,0.6)',
  },
  statusDot: { width: 8, height: 8, borderRadius: 4 },
  statusText: { fontSize: 12, fontWeight: '700' },

  overlayTop: { flex: 1, backgroundColor: 'rgba(8, 8, 16, 0.72)' },
  overlayMiddleRow: { flexDirection: 'row', height: 260 },
  overlaySide: { flex: 1, backgroundColor: 'rgba(8, 8, 16, 0.72)' },
  scanFrame: { width: 260, height: 260, backgroundColor: 'transparent', position: 'relative' },
  overlayBottom: { flex: 1, backgroundColor: 'rgba(8, 8, 16, 0.72)', alignItems: 'center', paddingTop: 32, paddingHorizontal: 24 },

  bigText: { color: C.text, fontSize: 20, fontWeight: '800', marginBottom: 8 },
  scanText: { color: C.textSecondary, fontSize: 14, textAlign: 'center', lineHeight: 20 },
  feedback: { fontSize: 16, fontWeight: '700', textAlign: 'center' },
  linkBtn: { marginTop: 22, paddingVertical: 8, paddingHorizontal: 16 },
  linkText: { color: C.purple400, fontSize: 13, fontWeight: '600' },

  corner: {
    position: 'absolute', width: 42, height: 42, borderColor: C.purple500,
    shadowColor: C.purple600, shadowOpacity: 1, shadowRadius: 15, shadowOffset: { width: 0, height: 0 },
  },
  topLeft: { top: 0, left: 0, borderTopWidth: 4, borderLeftWidth: 4, borderTopLeftRadius: 18 },
  topRight: { top: 0, right: 0, borderTopWidth: 4, borderRightWidth: 4, borderTopRightRadius: 18 },
  bottomLeft: { bottom: 0, left: 0, borderBottomWidth: 4, borderLeftWidth: 4, borderBottomLeftRadius: 18 },
  bottomRight: { bottom: 0, right: 0, borderBottomWidth: 4, borderRightWidth: 4, borderBottomRightRadius: 18 },
});
