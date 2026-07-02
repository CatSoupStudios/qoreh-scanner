// ══════════════════════════════════════
//   QOREH Scanner — Conexión con la PC (Q-Terminal)
// ══════════════════════════════════════
import * as SecureStore from 'expo-secure-store';

const KEY = 'qoreh_pairing';

export type Pairing = {
  host: string;
  port: number;
  token: string;
};

// Parsea el QR de emparejamiento que muestra la PC: {app:'qoreh', host, port, token}
export function parsePairingQR(data: string): Pairing | null {
  try {
    const obj = JSON.parse(data);
    if (obj && obj.app === 'qoreh' && obj.host && obj.port && obj.token) {
      return { host: String(obj.host), port: Number(obj.port), token: String(obj.token) };
    }
  } catch {
    /* no es un QR de emparejamiento válido */
  }
  return null;
}

export async function savePairing(p: Pairing): Promise<void> {
  await SecureStore.setItemAsync(KEY, JSON.stringify(p));
}

export async function loadPairing(): Promise<Pairing | null> {
  const raw = await SecureStore.getItemAsync(KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as Pairing;
  } catch {
    return null;
  }
}

export async function clearPairing(): Promise<void> {
  await SecureStore.deleteItemAsync(KEY);
}

function baseUrl(p: Pairing): string {
  return `http://${p.host}:${p.port}`;
}

// Verifica que la PC siga accesible en la red
export async function ping(p: Pairing): Promise<boolean> {
  try {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 3000);
    const res = await fetch(`${baseUrl(p)}/api/ping`, { signal: ctrl.signal });
    clearTimeout(t);
    if (!res.ok) return false;
    const json = await res.json();
    return json?.ok === true;
  } catch {
    return false;
  }
}

// Envía un SKU escaneado a la PC para que caiga en el Q-Terminal
export async function sendScan(p: Pairing, sku: string): Promise<boolean> {
  try {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 4000);
    const res = await fetch(`${baseUrl(p)}/api/scan`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sku, token: p.token }),
      signal: ctrl.signal,
    });
    clearTimeout(t);
    return res.ok;
  } catch {
    return false;
  }
}
