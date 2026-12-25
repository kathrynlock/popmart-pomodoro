// Prints a new key for VAPID_PRIVATE_KEY. Changing a deployed key stops alerts on every phone that
// already has them on.
import { generateKeyPairSync } from 'node:crypto';

const { privateKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' });
process.stdout.write(JSON.stringify(privateKey.export({ format: 'jwk' })));
