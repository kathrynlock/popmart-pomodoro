import { z } from 'zod';
import type { SyncedTimer } from '../src/state/types.ts';

// Web Push without a library: RFC 8291 encrypts the message for one browser, and RFC 8292 (VAPID)
// signs the request, so the push service knows it comes from this app.

export type Subscription = { auth: string; endpoint: string; p256dh: string };

export type TimerEnd = { changedAt: number; phase: 'work' | 'break'; userId: string };

// The timer the alert was scheduled for is still running, or a device just finished it. Pausing,
// ending or restarting it stamps a newer change.
export function isDue({ changedAt }: TimerEnd, timer: SyncedTimer['timer'] | undefined): boolean {
  if (!timer) return false;
  if (timer.changedAt === changedAt) return timer.running;
  return timer.changedAt === changedAt + 1 && !timer.active && timer.left === 0;
}

const PUSH_HOSTS =
  /^(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|([\w-]+\.)+push\.apple\.com|([\w-]+\.)+notify\.windows\.com)$/;

// Browsers choose the address, so check it before the server sends requests there.
export function isPushService(endpoint: string): boolean {
  if (!URL.canParse(endpoint)) return false;
  const { hostname, port, protocol } = new URL(endpoint);
  return protocol === 'https:' && !port && PUSH_HOSTS.test(hostname);
}

const bytes = (text: string) => new Uint8Array(new TextEncoder().encode(text));
const decode = (base64url: string) =>
  Uint8Array.from(atob(base64url.replaceAll('-', '+').replaceAll('_', '/')), (char) =>
    char.charCodeAt(0),
  );
const encode = (data: Uint8Array) =>
  btoa(String.fromCharCode(...data))
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replaceAll('=', '');
const join = (...parts: Uint8Array[]) => Uint8Array.from(parts.flatMap((part) => [...part]));

// The parts of VAPID_PRIVATE_KEY, which is a JSON Web Key.
const vapidKey = z.object({
  crv: z.string(),
  d: z.string(),
  kty: z.string(),
  x: z.string(),
  y: z.string(),
});
const readKey = (privateKey: string) => vapidKey.parse(JSON.parse(privateKey));

async function derive(
  secret: Uint8Array<ArrayBuffer>,
  salt: Uint8Array<ArrayBuffer>,
  info: Uint8Array<ArrayBuffer>,
  length: number,
) {
  const key = await crypto.subtle.importKey('raw', secret, 'HKDF', false, ['deriveBits']);
  const algorithm = { hash: 'SHA-256', info, name: 'HKDF', salt };
  return new Uint8Array(await crypto.subtle.deriveBits(algorithm, key, length * 8));
}

export async function encryptPush(
  { auth, p256dh }: Omit<Subscription, 'endpoint'>,
  message: string,
): Promise<Uint8Array<ArrayBuffer>> {
  const curve = { name: 'ECDH', namedCurve: 'P-256' };
  const theirs = decode(p256dh);
  const pair = await crypto.subtle.generateKey(curve, true, ['deriveBits']);
  const ours = new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey));
  const shared = await crypto.subtle.deriveBits(
    { name: 'ECDH', public: await crypto.subtle.importKey('raw', theirs, curve, false, []) },
    pair.privateKey,
    256,
  );
  const secret = await derive(
    new Uint8Array(shared),
    decode(auth),
    join(bytes('WebPush: info\0'), theirs, ours),
    32,
  );
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const key = await derive(secret, salt, bytes('Content-Encoding: aes128gcm\0'), 16);
  const iv = await derive(secret, salt, bytes('Content-Encoding: nonce\0'), 12);
  const cipher = await crypto.subtle.encrypt(
    { iv, name: 'AES-GCM' },
    await crypto.subtle.importKey('raw', key, 'AES-GCM', false, ['encrypt']),
    // 2 marks the end of the last record.
    join(bytes(message), new Uint8Array([2])),
  );
  // A 4096-byte record size, then the length of our public key.
  return join(salt, new Uint8Array([0, 0, 16, 0, ours.length]), ours, new Uint8Array(cipher));
}

// The key browsers subscribe with, from the private key in VAPID_PRIVATE_KEY.
export function publicKey(privateKey: string): string {
  const { x, y } = readKey(privateKey);
  return encode(join(new Uint8Array([4]), decode(x), decode(y)));
}

export async function signPush(endpoint: string, privateKey: string, now: number): Promise<string> {
  const jwk = readKey(privateKey);
  const claims = {
    aud: new URL(endpoint).origin,
    exp: Math.floor(now / 1000) + 12 * 3600,
    sub: 'https://focus.katelock.com',
  };
  const algorithm = { hash: 'SHA-256', name: 'ECDSA', namedCurve: 'P-256' };
  const key = await crypto.subtle.importKey('jwk', jwk, algorithm, false, ['sign']);
  const body = [{ alg: 'ES256', typ: 'JWT' }, claims]
    .map((part) => encode(bytes(JSON.stringify(part))))
    .join('.');
  const signature = await crypto.subtle.sign(algorithm, key, bytes(body));
  return `vapid t=${body}.${encode(new Uint8Array(signature))}, k=${publicKey(privateKey)}`;
}
