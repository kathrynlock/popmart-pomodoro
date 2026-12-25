import { defineEnv, string } from 'void/env';

export default defineEnv({
  AUTH_GOOGLE_CLIENT_ID: string(),
  AUTH_GOOGLE_CLIENT_SECRET: string(),
  // Signs alerts to phones. A P-256 key as a JWK, made by scripts/make-push-key.mjs.
  VAPID_PRIVATE_KEY: string(),
});
