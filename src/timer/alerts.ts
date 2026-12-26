// The sound and notification for the end of a focus block or a break.

let audio: AudioContext | undefined;
let playing = 0;

// Browsers only allow sound after a click, so call this from the button that starts the timer.
export function prepareSound(): void {
  try {
    audio ??= new AudioContext();
    const context = audio;
    // An audio context uses power while it runs, so it sleeps until there is something to play.
    void context.resume().then(() => sleep(context));
  } catch {
    // Without Web Audio the timer ends silently.
  }
}

function sleep(context: AudioContext): void {
  if (!playing) void context.suspend();
}

const NOTES = [
  { hz: 659.25, at: 0 },
  { hz: 783.99, at: 0.18 },
  { hz: 1046.5, at: 0.36 },
];

export async function playChime(): Promise<void> {
  const asked = Date.now();
  try {
    audio ??= new AudioContext();
    await audio.resume();
  } catch {
    return;
  }
  const context = audio;
  // A blocked context can wake up much later, on the next click.
  if (Date.now() - asked > 2_000) return sleep(context);
  for (const { hz, at } of NOTES) {
    const start = context.currentTime + 0.05 + at;
    const note = new OscillatorNode(context, { frequency: hz, type: 'sine' });
    const volume = new GainNode(context, { gain: 0 });
    volume.gain.setValueAtTime(0, start);
    volume.gain.linearRampToValueAtTime(0.25, start + 0.02);
    volume.gain.exponentialRampToValueAtTime(0.001, start + 1.2);
    note.connect(volume).connect(context.destination);
    note.start(start);
    note.stop(start + 1.2);
    playing++;
    note.addEventListener('ended', () => {
      playing--;
      sleep(context);
    });
  }
}

// Phones and tablets pause a page in the background, so it can't notify when the time is up.
// They also refuse `new Notification`. iPads call themselves Macs, but Macs have no touch screen.
const isMobile =
  navigator.maxTouchPoints > 0 && /Android|iPhone|iPad|Macintosh/.test(navigator.userAgent);

// What to call the thing in someone's hands, or on their desk.
export const thisDevice = !isMobile
  ? 'browser'
  : /iPhone|Android.*Mobile/.test(navigator.userAgent)
    ? 'phone'
    : 'tablet';
// Opened from the Home Screen, the app has its own place in the phone's settings.
export const inHomeScreenApp = isMobile && matchMedia('(display-mode: standalone)').matches;

const canNotifyHere = 'Notification' in window && !isMobile;

// So on a phone the server sends the alert (server/alerts.ts), which reaches it locked or closed. That
// needs an account. iPhones allow it only for an app opened from the Home Screen.
const hasPush = 'Notification' in window && 'PushManager' in window;
export const canPush = isMobile && hasPush && 'serviceWorker' in navigator;
export const needsHomeScreen = isMobile && !hasPush && !/Android/.test(navigator.userAgent);

export const canNotify = (signedIn: boolean) => canNotifyHere || (canPush && signedIn);

export const notifyBlocked = () => 'Notification' in window && Notification.permission === 'denied';

export const notifyAllowed = () =>
  'Notification' in window && Notification.permission === 'granted';

function notify(title: string, body: string, silent: boolean): void {
  if (!canNotifyHere || !notifyAllowed()) return;
  const notification = new Notification(title, {
    body,
    icon: '/icon-192.png',
    silent,
    tag: 'focus-friends-timer',
  });
  notification.addEventListener('click', () => {
    window.focus();
    notification.close();
  });
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

// Every open tab reaches the end of the timer, so they agree on one to say so: the window in use, then
// a tab that may play sound. The window in use needs no notification.
export async function alertOnce(
  key: string,
  alert: { title: string; body: string; sound: boolean; notify: boolean },
): Promise<void> {
  const inUse = document.hasFocus();
  const canPlay = navigator.userActivation?.hasBeenActive ?? true;
  if (!inUse) await wait(canPlay ? 300 : 1_500);
  await navigator.locks.request(`focus-friends-${key}`, { ifAvailable: true }, async (lock) => {
    if (!lock) return;
    if (alert.sound && canPlay) void playChime();
    if (alert.notify && !inUse) notify(alert.title, alert.body, alert.sound);
    await wait(5_000);
  });
}
