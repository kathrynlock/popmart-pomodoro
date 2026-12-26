// The confetti and sparkles. One canvas (ParticleCanvas.tsx) draws them for the whole app.

import { prefersReducedMotion } from './motion';

interface Particle {
  type: 'conf' | 'spark';
  x: number;
  y: number;
  vx: number;
  vy: number;
  grav: number;
  rot: number;
  vr: number;
  w?: number;
  h?: number;
  size?: number;
  color: string;
  life: number;
  alpha: number;
  tw: number;
}

let canvas: HTMLCanvasElement | null = null;
let frame: number | null = null;
const particles: Particle[] = [];

// The canvas holds a full-screen backing store only while particles are alive. Idle, it is 0x0,
// which frees that memory.
function resize() {
  if (!canvas) return;
  const dpr = window.devicePixelRatio || 1;
  canvas.width = frame === null ? 0 : innerWidth * dpr;
  canvas.height = frame === null ? 0 : innerHeight * dpr;
  canvas.getContext('2d')?.setTransform(dpr, 0, 0, dpr, 0, 0);
}

function draw() {
  frame = null;
  const c = canvas?.getContext('2d');
  if (!c) return;
  c.clearRect(0, 0, innerWidth, innerHeight);

  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];
    if (!p) continue;
    p.vy += p.grav;
    p.vx *= 0.99;
    p.x += p.vx;
    p.y += p.vy;
    p.rot += p.vr;
    p.life--;
    p.tw += 0.25;

    p.alpha = p.life < 22 ? Math.max(0, p.life / 22) : 1;

    if (p.type === 'spark') {
      const s = (p.size || 5) * (0.55 + 0.45 * Math.abs(Math.sin(p.tw)));
      c.save();
      c.globalAlpha = p.alpha;
      c.translate(p.x, p.y);
      c.rotate(p.rot);
      c.fillStyle = p.color;
      c.fillRect(-s * 0.14, -s, s * 0.28, s * 2);
      c.fillRect(-s, -s * 0.14, s * 2, s * 0.28);
      c.restore();
    } else {
      c.save();
      c.globalAlpha = p.alpha;
      c.translate(p.x, p.y);
      c.rotate(p.rot);
      c.fillStyle = p.color;
      c.fillRect(-(p.w || 7) / 2, -(p.h || 9) / 2, p.w || 7, p.h || 9);
      c.restore();
    }

    if (p.life <= 0 || p.y > innerHeight + 60) {
      particles.splice(i, 1);
    }
  }

  if (particles.length > 0) frame = requestAnimationFrame(draw);
  else resize();
}

// Runs only while particles are alive, so an idle page schedules no frames.
function start() {
  if (frame !== null) return;
  frame = requestAnimationFrame(draw);
  resize();
}

// The canvas's ref. React runs what it returns when the canvas goes away.
export function attachCanvas(element: HTMLCanvasElement) {
  canvas = element;
  resize();
  window.addEventListener('resize', resize);
  return () => {
    window.removeEventListener('resize', resize);
    if (frame !== null) cancelAnimationFrame(frame);
    frame = null;
    canvas = null;
    particles.length = 0;
  };
}

// An open dialog covers everything opened before it, so opening the canvas again puts it on top.
export function bringToFront() {
  // Safari before 17 has no popovers, so there confetti falls behind the window.
  if (!canvas || !('showPopover' in canvas)) return;
  if (canvas.matches(':popover-open')) canvas.hidePopover();
  canvas.showPopover();
}

export function confetti(
  x: number,
  y: number,
  opts: { count?: number; power?: number; spread?: number; palette?: string[] } = {},
) {
  const count = Math.round((opts.count || 90) * (prefersReducedMotion() ? 0.4 : 1));
  const palette = opts.palette || [
    '#FFCBE1',
    '#F5A0C4',
    '#FFDAB5',
    '#FFC58A',
    '#FAF2A8',
    '#FFEB7A',
    '#DBF0BA',
    '#CFF295',
    '#D0E6F7',
    '#A4D1F2',
    '#E5D8F2',
    '#D3B6F0',
  ];

  for (let i = 0; i < count; i++) {
    const ang = -Math.PI / 2 + (Math.random() - 0.5) * (opts.spread || 2.2);
    const sp = (opts.power || 9) * (0.4 + Math.random() * 0.9);
    particles.push({
      type: 'conf',
      x,
      y,
      vx: Math.cos(ang) * sp,
      vy: Math.sin(ang) * sp - 3,
      grav: 0.22,
      rot: Math.random() * 6,
      vr: (Math.random() - 0.5) * 0.4,
      w: 7 + Math.random() * 7,
      h: 9 + Math.random() * 8,
      color: palette[(Math.random() * palette.length) | 0] ?? '#FFCBE1',
      life: 90 + Math.random() * 40,
      alpha: 1,
      tw: 0,
    });
  }
  start();
}

// For a finished task.
export const celebrate = () => confetti(innerWidth / 2, innerHeight / 2, { count: 60, power: 8 });

export function sparkles(
  x: number,
  y: number,
  opts: { count?: number; power?: number; jitter?: number; colors?: string[] } = {},
) {
  const colors = opts.colors || ['#FFF6D6', '#FFE7A8', '#FFCBE1', '#E5D8F2', '#D0E6F7', '#DBF0BA'];
  const count = Math.round((opts.count || 40) * (prefersReducedMotion() ? 0.4 : 1));

  for (let i = 0; i < count; i++) {
    const ang = Math.random() * Math.PI * 2;
    const sp = (opts.power || 6) * (0.3 + Math.random());
    particles.push({
      type: 'spark',
      x: x + (Math.random() - 0.5) * (opts.jitter || 20),
      y: y + (Math.random() - 0.5) * (opts.jitter || 20),
      vx: Math.cos(ang) * sp,
      vy: Math.sin(ang) * sp - 1.5,
      grav: 0.06,
      rot: Math.random() * 6,
      vr: (Math.random() - 0.5) * 0.2,
      size: 5 + Math.random() * 8,
      color: colors[(Math.random() * colors.length) | 0] ?? '#FFF6D6',
      life: 70 + Math.random() * 50,
      alpha: 1,
      tw: Math.random() * 6,
    });
  }
  start();
}
