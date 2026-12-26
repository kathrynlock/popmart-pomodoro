import { auth } from 'void/client/react';

// Google opens in a popup, because leaving the page would lose a running timer. Google sends the
// popup back to `returnURL`, which tells the page that opened it and closes itself. An iPhone Home
// Screen app isn't sure to get a popup that can report back, so there Google opens on the same page.
const RETURN_PARAM = 'google-sign-in';
const returnURL = `/?${RETURN_PARAM}`;
const channel = new BroadcastChannel('focus-friends-sign-in');

type SignInResult = { failed: boolean };

function takeSignInReturn(): SignInResult | null {
  const url = new URL(location.href);
  if (!url.searchParams.has(RETURN_PARAM)) return null;
  history.replaceState(null, '', url.pathname);
  return { failed: url.searchParams.has('error') };
}

// Set when this page is where Google returned to. If it couldn't close itself, it was a full-page
// redirect, and the app carries on here.
export const signInReturn = takeSignInReturn();
if (signInReturn) {
  channel.postMessage(signInReturn);
  window.close();
}

export function onSignInReturn(listener: (result: SignInResult) => void) {
  const handle = ({ data }: MessageEvent<SignInResult>) => listener(data);
  channel.addEventListener('message', handle);
  return () => channel.removeEventListener('message', handle);
}

// Only Safari on iPhone and iPad sets this. It's true when the app was opened from the Home Screen.
const isHomeScreenApp = 'standalone' in navigator && navigator.standalone === true;

export async function signInWithGoogle() {
  // Browsers only allow a popup during the click, so it opens before its address is known.
  const popup = isHomeScreenApp
    ? null
    : window.open('', 'google-sign-in', 'popup,width=480,height=640');
  const answer = await auth.signIn
    .social({
      provider: 'google',
      additionalParams: { prompt: 'select_account' },
      callbackURL: returnURL,
      disableRedirect: true,
      errorCallbackURL: returnURL,
    })
    .catch(() => null);
  if (!answer?.data?.url) {
    popup?.close();
    return { failed: true };
  }
  (popup ?? window).location.href = answer.data.url;
  return { failed: false };
}
