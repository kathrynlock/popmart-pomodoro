import assert from 'node:assert/strict';
import {
  createDecipheriv,
  createECDH,
  createPublicKey,
  generateKeyPairSync,
  hkdfSync,
  verify,
} from 'node:crypto';
import test from 'node:test';
import { encryptPush, isDue, isPushService, publicKey, signPush } from '../server/push.ts';

// The receiver and message from RFC 8291, section 5.
const receiver = {
  auth: 'BTBZMqHH6r4Tts7J_aSIgg',
  p256dh: 'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4',
  private: 'q1dXpw3UpT5VOmu_cf_v6ih07Aems3njxI-JWgLcM94',
};
const example =
  'DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN';

// What a browser does with a push message.
function decrypt(body) {
  const data = Buffer.from(body);
  const [salt, sender, cipher] = [data.subarray(0, 16), data.subarray(21, 86), data.subarray(86)];
  assert.deepEqual([...data.subarray(16, 21)], [0, 0, 16, 0, 65]);
  const ecdh = createECDH('prime256v1');
  ecdh.setPrivateKey(receiver.private, 'base64url');
  const hkdf = (secret, from, info, length) =>
    Buffer.from(hkdfSync('sha256', secret, from, info, length));
  const info = Buffer.concat([
    Buffer.from('WebPush: info\0'),
    Buffer.from(receiver.p256dh, 'base64url'),
    sender,
  ]);
  const secret = hkdf(
    ecdh.computeSecret(sender),
    Buffer.from(receiver.auth, 'base64url'),
    info,
    32,
  );
  const key = hkdf(secret, salt, 'Content-Encoding: aes128gcm\0', 16);
  const decipher = createDecipheriv(
    'aes-128-gcm',
    key,
    hkdf(secret, salt, 'Content-Encoding: nonce\0', 12),
  );
  decipher.setAuthTag(cipher.subarray(-16));
  const text = Buffer.concat([decipher.update(cipher.subarray(0, -16)), decipher.final()]);
  assert.equal(text.at(-1), 2);
  return text.subarray(0, -1).toString();
}

await test('a browser can read an encrypted alert', async () => {
  // First, that this test reads messages the way the standard says.
  assert.equal(
    decrypt(Buffer.from(example, 'base64url')),
    'When I grow up, I want to be a watermelon',
  );
  const message = JSON.stringify({ title: "time's up!", body: '🎁' });
  assert.equal(decrypt(await encryptPush(receiver, message)), message);
});

await test('an alert is signed for its push service with the key browsers subscribed with', async () => {
  const { privateKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' });
  const jwk = privateKey.export({ format: 'jwk' });
  const header = await signPush('https://web.push.apple.com/abc', JSON.stringify(jwk), 1_000_000);
  const [, token, key] = /^vapid t=(\S+), k=(\S+)$/.exec(header);
  assert.equal(key, publicKey(JSON.stringify(jwk)));
  const point = Buffer.from(key, 'base64url');
  const verifier = createPublicKey({
    format: 'jwk',
    key: {
      crv: 'P-256',
      kty: 'EC',
      x: point.subarray(1, 33).toString('base64url'),
      y: point.subarray(33).toString('base64url'),
    },
  });
  const [head, claims, signature] = token.split('.');
  assert.ok(
    verify(
      'sha256',
      Buffer.from(`${head}.${claims}`),
      { dsaEncoding: 'ieee-p1363', key: verifier },
      Buffer.from(signature, 'base64url'),
    ),
  );
  assert.deepEqual(JSON.parse(Buffer.from(claims, 'base64url')), {
    aud: 'https://web.push.apple.com',
    exp: 1000 + 12 * 3600,
    sub: 'https://focus.katelock.com',
  });
});

await test('only real push services are accepted', () => {
  for (const url of [
    'https://fcm.googleapis.com/fcm/send/abc',
    'https://web.push.apple.com/abc',
    'https://updates.push.services.mozilla.com/wpush/v2/abc',
    'https://wns2-by3p.notify.windows.com/w/?token=abc',
  ]) {
    assert.ok(isPushService(url), url);
  }
  for (const url of [
    'http://fcm.googleapis.com/abc',
    'https://fcm.googleapis.com:8443/abc',
    'https://fcm.googleapis.com.example.com/abc',
    'https://evilpush.apple.com/abc',
    'https://user@example.com/#web.push.apple.com',
    'https://localhost/abc',
    'nonsense',
  ]) {
    assert.ok(!isPushService(url), url);
  }
});

await test('an alert goes out only for the timer it was scheduled for', () => {
  const end = { changedAt: 100, phase: 'work', userId: 'someone' };
  const running = { active: true, changedAt: 100, left: 60, running: true };
  assert.ok(isDue(end, running));
  // A laptop reached the end first and saved that.
  assert.ok(isDue(end, { ...running, active: false, changedAt: 101, left: 0, running: false }));
  // Paused, ended early, or started again since.
  assert.ok(!isDue(end, { ...running, changedAt: 101, running: false }));
  assert.ok(!isDue(end, { ...running, active: false, changedAt: 101, running: false }));
  assert.ok(!isDue(end, { ...running, changedAt: 200 }));
  assert.ok(!isDue(end, undefined));
});
