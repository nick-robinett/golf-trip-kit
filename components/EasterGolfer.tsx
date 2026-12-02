"use client";

import { useEffect, useRef } from "react";
import { usePathname } from "next/navigation";

/*
 * Easter egg: a tiny golfer who lives on the page. He stands on the tops of cards, buttons and the tab bar,
 * tees up, hits driver and irons, putts to a little cup, walks around and hops between surfaces.
 * Balls fly with gravity, bounce off the tops and sides of page elements, roll, and fade away.
 *
 * Summon or dismiss him by tapping the Thursday flag in the trip itinerary, the one with a hole and a ball (or anything with
 * data-golfer). He stays on while you move between pages, until you tap a flag again or close the tab.
 * Tap him for a quip. Everything is drawn on one canvas that ignores taps, so the page works normally.
 */

const KEY = "trip-golfer";
const SURFACES = ".panel, .btn, .chip, .tabbar, .desk-stat, .desk-list, .suggest, .brand-lockup";
const GRAVITY = 1500; // px/s²
const R = 3; // ball radius
const S = 1.25; // golfer scale (he's about 40px tall)

type Rect = { el: Element; left: number; right: number; top: number; bottom: number };
type Club = "driver" | "iron" | "putter";
type BallState = "tee" | "air" | "roll" | "rest" | "holed";
type Ball = { x: number; y: number; vx: number; vy: number; state: BallState; el: Element | null; off: number; age: number; alpha: number; tee: boolean };
type Act = "idle" | "walk" | "hop" | "tee" | "address" | "swing" | "watch" | "celebrate";
type Golfer = {
  el: Element | null; off: number; x: number; y: number; dir: 1 | -1;
  act: Act; t: number; dur: number; club: Club;
  a: number; crouch: number; phase: number; lost: number;
  walkTo: number; hop: { fx: number; fy: number; el: Element; off: number } | null;
  ball: Ball | null; putted: Ball | null; launched: boolean;
  cup: { el: Element; off: number } | null;
  bubble: { text: string; t: number } | null;
};

const QUIPS = {
  drive: ["Fore!", "Grip it and rip it", "Get up!", "Be the ball", "Send it"],
  iron: ["Sit! Sit!", "Pured it", "Flag hunting", "Bite!"],
  holed: ["Drained it!", "Cash money", "Never in doubt"],
  miss: ["Lip out!", "Gimme?", "Misread it"],
  tap: ["Future cup champ", "Nice shirt, right?", "Tee time!", "Working on my swing", "Who's buying the first round?"],
};
const pick = <T,>(list: T[]) => list[Math.floor(Math.random() * list.length)];
const rand = (a: number, b: number) => a + Math.random() * (b - a);
const clamp = (v: number, a: number, b: number) => Math.min(Math.max(v, a), b);
const ease = (t: number) => 1 - Math.pow(1 - clamp(t, 0, 1), 3);

function readSurfaces(): Rect[] {
  const sy = window.scrollY;
  const out: Rect[] = [];
  document.querySelectorAll(SURFACES).forEach((el) => {
    const r = el.getBoundingClientRect();
    if (r.width < 40 || r.height < 8) return;
    out.push({ el, left: r.left, right: r.right, top: r.top + sy, bottom: r.bottom + sy });
  });
  return out;
}

// Surfaces wide enough to swing on and currently on screen.
function standable(rects: Rect[]) {
  const sy = window.scrollY;
  const vh = window.innerHeight;
  return rects.filter((r) => r.right - r.left >= 110 && r.top > sy + 70 && r.top < sy + vh - 12);
}

/* ---------- drawing ---------- */

function drawGolfer(ctx: CanvasRenderingContext2D, g: Golfer, sx: number, sy: number) {
  const cr = g.crouch;
  ctx.save();
  ctx.translate(sx, sy);
  ctx.scale(g.dir * S, S);
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  // Legs and shoes (cobalt pants, white shoes).
  const airborne = g.act === "hop";
  const swing = Math.sin(g.phase) * (g.act === "walk" ? 2.6 : 0);
  const legs: [number, number][] = [[1, swing], [-1, -swing]];
  for (const [side, step] of legs) {
    const footX = side * 3 + step + (airborne ? side * -1 : 0);
    const footY = airborne ? -3 : 0;
    ctx.strokeStyle = "#2f5bff";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(side * 1.2, -12 + cr);
    ctx.lineTo(side * 1.5 + cr * 0.7, -6 + cr * 0.5);
    ctx.lineTo(footX, footY - 1);
    ctx.stroke();
    ctx.fillStyle = "#fafafa";
    ctx.fillRect(footX - 1.6, footY - 1.9, 4.2, 1.9);
    ctx.fillStyle = "#222";
    ctx.fillRect(footX - 1.6, footY - 0.4, 4.2, 0.6);
  }

  // Torso: loud pink polo with yellow zigzags and teal dots.
  const top = -21.5 + cr;
  const bottom = -11.5 + cr;
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(-3.4, top, 6.8, bottom - top, 1.6);
  ctx.fillStyle = "#ff2e93";
  ctx.fill();
  ctx.clip();
  ctx.strokeStyle = "#ffe94d";
  ctx.lineWidth = 1.1;
  for (const zy of [top + 3, top + 6.6]) {
    ctx.beginPath();
    for (let i = 0; i <= 6; i++) ctx.lineTo(-4 + i * 1.5, zy + (i % 2 ? -1.1 : 1.1));
    ctx.stroke();
  }
  ctx.fillStyle = "#19e0c8";
  for (const [dx, dy] of [[-2, top + 1.4], [1.6, top + 4.8], [-1, top + 8.4], [2.4, top + 8.2]]) {
    ctx.beginPath();
    ctx.arc(dx, dy, 0.6, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
  ctx.fillStyle = "#111";
  ctx.fillRect(-3.4, bottom - 1.2, 6.8, 1.2); // belt
  ctx.fillStyle = "#fff";
  ctx.beginPath(); // collar
  ctx.moveTo(-1.6, top);
  ctx.lineTo(0.4, top + 1.8);
  ctx.lineTo(2.2, top);
  ctx.fill();

  // Head: stubble, sunglasses, white cap with orange brim.
  const hx = 0.6;
  const hy = -25.3 + cr;
  ctx.fillStyle = "#e2a979";
  ctx.beginPath();
  ctx.arc(hx, hy, 3.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#7a5536";
  ctx.beginPath();
  ctx.arc(hx + 0.3, hy + 0.6, 3.1, 0.15 * Math.PI, 0.75 * Math.PI);
  ctx.fill();
  ctx.fillStyle = "#e2a979";
  ctx.beginPath();
  ctx.arc(hx + 0.6, hy + 0.2, 2.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#111";
  ctx.fillRect(hx + 0.8, hy - 1.2, 3.1, 1.3);
  ctx.fillStyle = "#fff";
  ctx.beginPath();
  ctx.arc(hx, hy - 0.8, 3.9, Math.PI, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#ff6b1a";
  ctx.fillRect(hx + 2.4, hy - 1.4, 3.6, 1);

  // Arms and club. "a" is the club angle from straight down; positive points forward.
  const shX = 0.4;
  const shY = -20 + cr;
  const reaching = g.act === "tee";
  const a = g.act === "celebrate" ? Math.PI - 0.25 : g.a;
  const handX = reaching ? 5.6 : shX + 7.5 * Math.sin(a);
  const handY = reaching ? -2.5 + cr * 0.2 : shY + 7.5 * Math.cos(a);
  // Back arm (slightly darker) meets the club at the same hands, so he grips with both.
  if (!reaching) {
    ctx.lineWidth = 2.1;
    ctx.strokeStyle = "#c98f63";
    ctx.beginPath();
    ctx.moveTo(shX - 1.4, shY + 0.6);
    ctx.lineTo(handX, handY);
    ctx.stroke();
    ctx.strokeStyle = "#d81f7c";
    ctx.beginPath();
    ctx.moveTo(shX - 1.4, shY + 0.6);
    ctx.lineTo(shX - 1.4 + (handX - shX + 1.4) * 0.3, shY + 0.6 + (handY - shY - 0.6) * 0.3);
    ctx.stroke();
  }
  ctx.lineWidth = 2.3;
  ctx.strokeStyle = "#ff2e93";
  ctx.beginPath();
  ctx.moveTo(shX, shY);
  ctx.lineTo(shX + (handX - shX) * 0.35, shY + (handY - shY) * 0.35);
  ctx.stroke();
  ctx.strokeStyle = "#e2a979";
  ctx.beginPath();
  ctx.moveTo(shX + (handX - shX) * 0.35, shY + (handY - shY) * 0.35);
  ctx.lineTo(handX, handY);
  ctx.stroke();

  if (!reaching) {
    const len = g.club === "driver" ? 15 : g.club === "iron" ? 14 : 11;
    const ex = handX + len * Math.sin(a);
    const ey = handY + len * Math.cos(a);
    ctx.strokeStyle = "#c9ced6";
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.moveTo(handX, handY);
    ctx.lineTo(ex, ey);
    ctx.stroke();
    ctx.fillStyle = "#1a1a1a";
    if (g.club === "driver") {
      ctx.beginPath();
      ctx.ellipse(ex + 0.8, ey, 2.4, 1.4, a * 0.2, 0, Math.PI * 2);
      ctx.fill();
    } else if (g.club === "iron") {
      ctx.strokeStyle = "#e6e9ee";
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(ex, ey);
      ctx.lineTo(ex + 2.4 * Math.cos(a), ey - 2.4 * Math.sin(a));
      ctx.stroke();
    } else {
      ctx.fillRect(ex - 0.5, ey - 0.6, 3.2, 1.3);
    }
  }
  ctx.restore();
}

function drawBall(ctx: CanvasRenderingContext2D, x: number, y: number, alpha: number, tee: boolean) {
  ctx.save();
  ctx.globalAlpha = alpha;
  if (tee) {
    ctx.fillStyle = "#e9b26b";
    ctx.fillRect(x - 0.7, y + R - 0.5, 1.4, 3.6);
  }
  ctx.fillStyle = "#ffffff";
  ctx.strokeStyle = "rgba(12,23,38,0.55)";
  ctx.lineWidth = 0.8;
  ctx.beginPath();
  ctx.arc(x, y, R, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

function drawCup(ctx: CanvasRenderingContext2D, x: number, y: number) {
  ctx.fillStyle = "#06100b";
  ctx.beginPath();
  ctx.ellipse(x, y, 5, 1.6, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "#f2f5f8";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x, y - 16);
  ctx.stroke();
  ctx.fillStyle = "#7cc6e8"; // the trip's pennant
  ctx.beginPath();
  ctx.moveTo(x + 0.5, y - 16);
  ctx.lineTo(x + 8, y - 13.5);
  ctx.lineTo(x + 0.5, y - 11);
  ctx.fill();
}

function drawBubble(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, font: string, vw: number) {
  ctx.font = `600 12px ${font}`;
  const w = ctx.measureText(text).width + 14;
  const h = 22;
  const bx = clamp(x - w / 2, 6, vw - w - 6);
  const by = y - h - 6;
  ctx.fillStyle = "#f2f5f8";
  ctx.strokeStyle = "rgba(12,23,38,0.5)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.roundRect(bx, by, w, h, 8);
  ctx.moveTo(clamp(x, bx + 8, bx + w - 8) - 4, by + h);
  ctx.lineTo(clamp(x, bx + 8, bx + w - 8), by + h + 5);
  ctx.lineTo(clamp(x, bx + 8, bx + w - 8) + 4, by + h);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = "#0c1726";
  ctx.textBaseline = "middle";
  ctx.fillText(text, bx + 7, by + h / 2 + 0.5);
}

/* ---------- component ---------- */

export default function EasterGolfer() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const on = useRef(false);
  const golfer = useRef<Golfer | null>(null);
  const balls = useRef<Ball[]>([]);
  const frame = useRef(0);
  const path = usePathname();

  // Clear balls and find new footing when moving between pages.
  useEffect(() => {
    balls.current = [];
    if (golfer.current) {
      golfer.current.el = null;
      golfer.current.ball = null;
      golfer.current.cup = null;
      golfer.current.act = "idle";
    }
  }, [path]);

  useEffect(() => {
    const font = getComputedStyle(document.body).fontFamily || "sans-serif";
    let last = 0;

    const say = (text: string) => {
      if (golfer.current) golfer.current.bubble = { text, t: 1.8 };
    };

    const newGolfer = (): Golfer => ({
      el: null, off: 0, x: 0, y: 0, dir: 1, act: "idle", t: 0, dur: 1, club: "driver",
      a: 0.35, crouch: 0, phase: 0, lost: 0, walkTo: 0, hop: null,
      ball: null, putted: null, launched: false, cup: null, bubble: null,
    });

    const relocate = (g: Golfer, rects: Rect[]) => {
      const spots = standable(rects);
      if (!spots.length) {
        g.el = null;
        return;
      }
      const vh = window.innerHeight;
      const mid = window.scrollY + vh * 0.55;
      spots.sort((p, q) => Math.abs(p.top - mid) - Math.abs(q.top - mid));
      const spot = pick(spots.slice(0, 3));
      g.el = spot.el;
      g.off = rand(24, spot.right - spot.left - 24);
      g.act = "idle";
      g.t = 0;
      g.dur = 0.6;
      g.ball = null;
      g.cup = null;
      g.lost = 0;
    };

    const nextActivity = (g: Golfer, here: Rect, rects: Rect[]) => {
      g.t = 0;
      g.a = 0.35;
      g.crouch = 0;
      const width = here.right - here.left;
      const roll = Math.random();

      if (roll < 0.12 && width > 140) {
        g.act = "walk";
        g.walkTo = clamp(g.off + rand(-110, 110), 18, width - 18);
        g.dur = 6;
        return;
      }
      if (roll < 0.24) {
        const options = standable(rects).filter((r) => {
          if (r.el === here.el) return false;
          const landX = clamp(g.x, r.left + 20, r.right - 20);
          return Math.abs(r.top - here.top) < 260 && Math.abs(landX - g.x) < 200;
        });
        if (options.length) {
          const target = pick(options);
          const landX = clamp(g.x, target.left + 20, target.right - 20);
          g.act = "hop";
          g.dur = 0.7;
          g.dir = landX >= g.x ? 1 : -1;
          g.hop = { fx: g.x, fy: g.y, el: target.el, off: landX - target.left };
          return;
        }
      }

      // Take a shot. Face the side with more room.
      const roomRight = here.right - g.x;
      const roomLeft = g.x - here.left;
      g.dir = roomRight >= roomLeft ? 1 : -1;
      const room = Math.max(roomRight, roomLeft);
      const shot = Math.random();
      let club: Club = shot < 0.4 ? "driver" : shot < 0.72 ? "iron" : "putter";
      if (club === "putter" && room < 80) club = "iron";
      g.club = club;
      g.ball = { x: 0, y: 0, vx: 0, vy: 0, state: "tee", el: here.el, off: 0, age: 0, alpha: 1, tee: false };
      if (club === "putter") {
        g.cup = { el: here.el, off: g.off + g.dir * rand(50, Math.min(room - 14, 130)) };
      }
      g.act = club === "driver" ? "tee" : "address";
      g.dur = club === "driver" ? 0.9 : 0.5;
      if (club !== "driver") g.ball.tee = false;
    };

    const launch = (g: Golfer) => {
      const b = g.ball;
      if (!b) return;
      if (g.club === "putter") {
        const dist = g.cup ? Math.abs(g.cup.off - (g.off + g.dir * 7 * S)) : 60;
        b.state = "roll";
        b.el = g.el;
        b.off = g.off + g.dir * 7 * S;
        b.vx = g.dir * Math.sqrt(2 * 150 * dist) * rand(0.86, 1.2);
        g.putted = b;
      } else {
        const driver = g.club === "driver";
        b.state = "air";
        b.el = null;
        b.vx = g.dir * (driver ? rand(380, 620) : rand(230, 380));
        b.vy = -(driver ? rand(520, 740) : rand(420, 580));
        b.tee = false;
        if (Math.random() < 0.6) say(pick(driver ? QUIPS.drive : QUIPS.iron));
      }
      balls.current.push(b);
      g.ball = null;
      const loose = balls.current.filter((x) => x.state !== "holed");
      if (loose.length > 6) loose[0].alpha = 0; // keep at most six balls on the page
    };

    // Club angle through the swing; returns true at the moment of impact.
    const swingAngle = (g: Golfer, dt: number) => {
      const putt = g.club === "putter";
      const steps = putt ? { addr: 0.2, back: 0.45, pause: 0.05, down: 0.28, follow: 0.35 } : { addr: 0.2, back: 0.55, pause: 0.08, down: 0.14, follow: 0.45 };
      const top = putt ? -0.42 : g.club === "driver" ? -2.6 : -2.1;
      const finish = putt ? 0.55 : 2.6;
      const t = g.t;
      const t1 = steps.addr;
      const t2 = t1 + steps.back;
      const t3 = t2 + steps.pause;
      const t4 = t3 + steps.down;
      if (t < t1) g.a = 0.35;
      else if (t < t2) g.a = 0.35 + (top - 0.35) * ease((t - t1) / steps.back);
      else if (t < t3) g.a = top;
      else if (t < t4) {
        const k = (t - t3) / steps.down;
        g.a = top + (0.35 - top) * k * k;
      } else g.a = 0.35 + (finish - 0.35) * ease((t - t4) / steps.follow);
      g.dur = t4 + steps.follow + 0.5;
      return !g.launched && t >= t4 && t - dt < t4 + 0.05;
    };

    const stepGolfer = (g: Golfer, dt: number, rects: Rect[]) => {
      if (g.bubble) {
        g.bubble.t -= dt;
        if (g.bubble.t <= 0) g.bubble = null;
      }
      let here = g.el ? rects.find((r) => r.el === g.el) : undefined;
      if (!here && g.act !== "hop") {
        relocate(g, rects);
        here = g.el ? rects.find((r) => r.el === g.el) : undefined;
        if (!here) return false;
      }
      const sy = window.scrollY;
      if (here && g.act !== "hop") {
        const offScreen = here.top < sy + 50 || here.top > sy + window.innerHeight - 6;
        g.lost = offScreen ? g.lost + dt : 0;
        if (g.lost > 0.8) {
          relocate(g, rects);
          here = g.el ? rects.find((r) => r.el === g.el) : undefined;
          if (!here) return false;
        }
        g.off = clamp(g.off, 12, here.right - here.left - 12);
        g.x = here.left + g.off;
        g.y = here.top;
      }

      g.t += dt;
      switch (g.act) {
        case "idle":
          g.a = 0.12;
          if (g.t >= g.dur && here) nextActivity(g, here, rects);
          break;
        case "walk": {
          const d = g.walkTo - g.off;
          g.dir = d >= 0 ? 1 : -1;
          g.off += g.dir * Math.min(Math.abs(d), 44 * dt);
          g.phase += dt * 11;
          g.a = 0.12;
          if (Math.abs(d) < 1 || g.t > g.dur) {
            g.act = "idle";
            g.t = 0;
            g.dur = rand(0.6, 1.4);
            g.phase = 0;
          }
          break;
        }
        case "hop": {
          const h = g.hop;
          const target = h ? rects.find((r) => r.el === h.el) : undefined;
          if (!h || !target) {
            g.act = "idle";
            g.el = null;
            break;
          }
          const k = clamp(g.t / g.dur, 0, 1);
          const tx = target.left + h.off;
          const ty = target.top;
          const peak = Math.min(h.fy, ty) - 34;
          g.x = h.fx + (tx - h.fx) * k;
          g.y = (1 - k) * (1 - k) * h.fy + 2 * (1 - k) * k * peak + k * k * ty;
          g.a = -0.6;
          if (k >= 1) {
            g.el = h.el;
            g.off = h.off;
            g.hop = null;
            g.act = "idle";
            g.t = 0;
            g.dur = rand(0.5, 1.2);
          }
          break;
        }
        case "tee":
          g.crouch = Math.sin(Math.PI * clamp(g.t / g.dur, 0, 1)) * 4;
          if (g.ball && g.t > g.dur * 0.5) g.ball.tee = true;
          if (g.t >= g.dur) {
            g.crouch = 0;
            g.act = "address";
            g.t = 0;
            g.dur = 0.45;
          }
          break;
        case "address":
          g.a = 0.35;
          if (g.t >= g.dur) {
            g.act = "swing";
            g.t = 0;
            g.launched = false;
          }
          break;
        case "swing":
          if (swingAngle(g, dt)) {
            g.launched = true;
            launch(g);
          }
          if (g.t >= g.dur) {
            g.act = "watch";
            g.t = 0;
            g.dur = g.club === "putter" ? 5 : 1.2;
          }
          break;
        case "watch": {
          const p = g.putted;
          if (g.club === "putter" && p) {
            if (p.state === "holed") {
              say(pick(QUIPS.holed));
              g.act = "celebrate";
              g.t = 0;
              g.dur = 1.3;
              g.putted = null;
              break;
            }
            if (p.state !== "roll" || g.t > g.dur) {
              say(pick(QUIPS.miss));
              g.putted = null;
              g.cup = null;
              g.act = "idle";
              g.t = 0;
              g.dur = 1.2;
            }
            break;
          }
          if (g.t >= g.dur) {
            g.act = "idle";
            g.t = 0;
            g.dur = rand(0.8, 2);
            g.cup = null;
          }
          break;
        }
        case "celebrate":
          if (g.t >= g.dur) {
            g.cup = null;
            g.act = "idle";
            g.t = 0;
            g.dur = rand(0.8, 1.6);
          }
          break;
      }

      // A ball waiting at his feet (on the tee or on the green) moves with him.
      if (g.ball) {
        g.ball.x = g.x + g.dir * 7 * S;
        g.ball.y = g.y - R - (g.ball.tee ? 3.4 : 0);
      }
      return true;
    };

    const stepBalls = (dt: number, rects: Rect[]) => {
      const vw = window.innerWidth;
      const docH = document.documentElement.scrollHeight;
      const g = golfer.current;
      for (const b of balls.current) {
        b.age += dt;
        if (b.state === "air") {
          const steps = 3;
          const h = dt / steps;
          for (let i = 0; i < steps && b.state === "air"; i++) {
            b.vy += GRAVITY * h;
            let nx = b.x + b.vx * h;
            let ny = b.y + b.vy * h;
            if (nx < R) { nx = R; b.vx = -b.vx * 0.6; }
            if (nx > vw - R) { nx = vw - R; b.vx = -b.vx * 0.6; }
            for (const p of rects) {
              const insideX = nx > p.left && nx < p.right;
              // Landing on top of an element.
              if (b.vy > 0 && insideX && b.y + R <= p.top + 0.5 && ny + R >= p.top) {
                ny = p.top - R;
                b.vy = -b.vy * 0.38;
                b.vx *= 0.82;
                if (Math.abs(b.vy) < 70) {
                  b.state = "roll";
                  b.el = p.el;
                  b.off = nx - p.left;
                  b.vy = 0;
                }
                break;
              }
              // Hitting an element from below or from the side.
              if (insideX && ny > p.top + R && ny < p.bottom) {
                if (b.y >= p.bottom - 0.5 && b.vy < 0) {
                  ny = p.bottom + R;
                  b.vy = -b.vy * 0.4;
                } else if (b.x <= p.left || b.x >= p.right) {
                  nx = b.x;
                  b.vx = -b.vx * 0.5;
                }
              }
            }
            b.x = nx;
            b.y = ny;
          }
          if (b.y > docH + 80) b.alpha = 0;
        } else if (b.state === "roll" || b.state === "rest") {
          const p = rects.find((r) => r.el === b.el);
          if (!p) {
            b.state = "air";
            continue;
          }
          if (b.state === "roll") {
            const before = b.off;
            const friction = g && g.putted === b ? 150 : 260;
            const slower = Math.max(Math.abs(b.vx) - friction * dt, 0);
            b.vx = Math.sign(b.vx) * slower;
            b.off += b.vx * dt;
            const cup = g?.cup;
            if (cup && cup.el === b.el && (before - cup.off) * (b.off - cup.off) <= 0 && Math.abs(b.vx) < 200) {
              b.state = "holed";
              b.alpha = 0;
              continue;
            }
            if (b.off < 0 || b.off > p.right - p.left) {
              b.state = "air";
              b.vy = 0;
            } else if (slower < 6) {
              b.state = "rest";
              b.vx = 0;
            }
          }
          b.x = p.left + b.off;
          b.y = p.top - R;
          if (b.state === "rest" && b.age > 7) b.alpha -= dt * 0.8;
        }
        if (b.alpha < 1 && b.alpha > 0 && b.state !== "rest") b.alpha -= dt * 1.5;
      }
      balls.current = balls.current.filter((b) => b.alpha > 0);
    };

    const draw = (rects: Rect[]) => {
      const c = canvas.current;
      const ctx = c?.getContext("2d");
      const g = golfer.current;
      if (!c || !ctx || !g) return;
      const dpr = window.devicePixelRatio || 1;
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      if (c.width !== Math.round(vw * dpr) || c.height !== Math.round(vh * dpr)) {
        c.width = Math.round(vw * dpr);
        c.height = Math.round(vh * dpr);
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, vw, vh);
      const sy = window.scrollY;

      if (g.cup) {
        const p = rects.find((r) => r.el === g.cup!.el);
        if (p) drawCup(ctx, p.left + g.cup.off, p.top - sy);
      }
      for (const b of balls.current) drawBall(ctx, b.x, b.y - sy, b.alpha, false);
      if (g.el || g.act === "hop") {
        if (g.ball) drawBall(ctx, g.ball.x, g.ball.y - sy, 1, g.ball.tee);
        drawGolfer(ctx, g, g.x, g.y - sy);
        if (g.bubble) drawBubble(ctx, g.bubble.text, g.x, g.y - sy - 36 * S, font, vw);
      }
    };

    const loop = (now: number) => {
      if (!on.current) return;
      const dt = Math.min((now - (last || now)) / 1000, 0.05);
      last = now;
      if (!document.hidden && golfer.current) {
        const rects = readSurfaces();
        stepGolfer(golfer.current, dt, rects);
        stepBalls(dt, rects);
        draw(rects);
      }
      frame.current = requestAnimationFrame(loop);
    };

    const start = (greet: boolean) => {
      if (on.current) return;
      on.current = true;
      golfer.current = newGolfer();
      balls.current = [];
      if (canvas.current) canvas.current.style.display = "block";
      if (greet) say("Tee time!");
      last = 0;
      frame.current = requestAnimationFrame(loop);
    };

    const stop = () => {
      on.current = false;
      cancelAnimationFrame(frame.current);
      golfer.current = null;
      balls.current = [];
      const c = canvas.current;
      if (c) {
        c.getContext("2d")?.clearRect(0, 0, c.width, c.height);
        c.style.display = "none";
      }
    };

    const remember = (value: boolean) => {
      try {
        if (value) sessionStorage.setItem(KEY, "1");
        else sessionStorage.removeItem(KEY);
      } catch {}
    };

    // Tap a flag in the itinerary (or anything marked data-golfer) to summon or dismiss him.
    const onClick = (e: MouseEvent) => {
      const target = e.target as Element | null;
      // Only the Thursday flag (the one with the hole and ball) is the switch. It's tiny, so a tap
      // anywhere in the first 32px of that row counts.
      const row = target?.closest?.("[data-golfer-row]");
      const onFlag = row && e.clientX - row.getBoundingClientRect().left < 32;
      if (!onFlag && !target?.closest?.("[data-golfer]")) return;
      if (on.current) {
        stop();
        remember(false);
      } else {
        start(true);
        remember(true);
      }
    };

    // Tap him for a quip.
    const onPointer = (e: PointerEvent) => {
      const g = golfer.current;
      if (!on.current || !g) return;
      const sy = window.scrollY;
      const x = e.clientX;
      const y = e.clientY + sy;
      if (Math.abs(x - g.x) < 14 * S && y < g.y + 4 && y > g.y - 34 * S) {
        say(pick(QUIPS.tap));
        if (g.act === "idle" || g.act === "walk") {
          g.act = "celebrate";
          g.t = 0;
          g.dur = 1;
        }
      }
    };

    document.addEventListener("click", onClick);
    document.addEventListener("pointerdown", onPointer);
    try {
      if (sessionStorage.getItem(KEY) === "1") start(false);
    } catch {}

    return () => {
      document.removeEventListener("click", onClick);
      document.removeEventListener("pointerdown", onPointer);
      on.current = false;
      cancelAnimationFrame(frame.current);
    };
  }, []);

  return <canvas ref={canvas} className="easter-golfer" aria-hidden="true" style={{ display: "none" }} />;
}
