// "The Cake That Was Never Touched" — u-nenkmaulana98-ops-one-image-the-fridge-at-3-a-m-fff7da1d.
//
// One frame, one joke you get in two seconds: a round cake sits in the
// fridge at 3 a.m. wearing black sunglasses and a moustache — a disguise —
// while one big wedge of it is already missing. Somebody ate a slice.
// The cake is pretending it was never touched. A tall milk carton stands
// guard on the left, a jam jar peeks on the right, the fridge bulb glows
// warm against the dark night interior, and a little clock reads 3:00.
//
// Drawn entirely in code — no image assets, no wall-clock, no unseeded
// randomness, no network — so every run writes the same bytes.
// Node 22, standard library only. Run it with:
//   MAKEFUN_OUTPUT_DIR=out node main.ts
// The grader runs it with no env var and it writes /output/entry.png.

import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { deflateSync } from 'node:zlib';
import { createHash } from 'node:crypto';

// ---------------------------------------------------------------- canvas --

const W = 1024;
const H = 1024;
const img = new Uint8ClampedArray(W * H * 3);

const clamp = (v: number, lo: number, hi: number): number =>
  v < lo ? lo : v > hi ? hi : v;

// Seeded generator (mulberry32). Deterministic by construction; used only
// for a few frosting speckles, so the image never changes between runs.
function mulberry32(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rand = mulberry32(0x3a4d);

// Blend one pixel toward a colour (alpha 0..1).
function px(x: number, y: number, r: number, g: number, b: number, a = 1): void {
  const ix = x | 0;
  const iy = y | 0;
  if (ix < 0 || iy < 0 || ix >= W || iy >= H) return;
  const i = (iy * W + ix) * 3;
  if (a >= 1) {
    img[i] = r;
    img[i + 1] = g;
    img[i + 2] = b;
  } else {
    img[i] = img[i] + (r - img[i]) * a;
    img[i + 1] = img[i + 1] + (g - img[i + 1]) * a;
    img[i + 2] = img[i + 2] + (b - img[i + 2]) * a;
  }
}

// Add light to one pixel (additive glow), clamped at 255.
function addPx(x: number, y: number, r: number, g: number, b: number, a = 1): void {
  const ix = x | 0;
  const iy = y | 0;
  if (ix < 0 || iy < 0 || ix >= W || iy >= H) return;
  const i = (iy * W + ix) * 3;
  img[i] = clamp(img[i] + r * a, 0, 255);
  img[i + 1] = clamp(img[i + 1] + g * a, 0, 255);
  img[i + 2] = clamp(img[i + 2] + b * a, 0, 255);
}

type RGB = [number, number, number];

function fillRect(x: number, y: number, w: number, h: number, c: RGB, a = 1): void {
  const x0 = Math.max(0, Math.floor(x));
  const y0 = Math.max(0, Math.floor(y));
  const x1 = Math.min(W, Math.ceil(x + w));
  const y1 = Math.min(H, Math.ceil(y + h));
  for (let yy = y0; yy < y1; yy++) {
    for (let xx = x0; xx < x1; xx++) px(xx, yy, c[0], c[1], c[2], a);
  }
}

// Filled ellipse, centre (cx, cy), radii (rx, ry).
function ellipse(cx: number, cy: number, rx: number, ry: number, c: RGB, a = 1): void {
  const x0 = Math.max(0, Math.floor(cx - rx));
  const x1 = Math.min(W - 1, Math.ceil(cx + rx));
  const y0 = Math.max(0, Math.floor(cy - ry));
  const y1 = Math.min(H - 1, Math.ceil(cy + ry));
  for (let yy = y0; yy <= y1; yy++) {
    const dy = (yy - cy) / ry;
    const dx = Math.sqrt(Math.max(0, 1 - dy * dy));
    const xl = Math.max(x0, Math.ceil(cx - dx * rx));
    const xr = Math.min(x1, Math.floor(cx + dx * rx));
    for (let xx = xl; xx <= xr; xx++) px(xx, yy, c[0], c[1], c[2], a);
  }
}

function circle(cx: number, cy: number, r: number, c: RGB, a = 1): void {
  ellipse(cx, cy, r, r, c, a);
}

// Filled rounded rectangle.
function roundRect(x: number, y: number, w: number, h: number, r: number, c: RGB, a = 1): void {
  fillRect(x + r, y, w - 2 * r, h, c, a);
  fillRect(x, y + r, w, h - 2 * r, c, a);
  circle(x + r, y + r, r, c, a);
  circle(x + w - r, y + r, r, c, a);
  circle(x + r, y + h - r, r, c, a);
  circle(x + w - r, y + h - r, r, c, a);
}

// Thick line as a chain of circles.
function thickLine(x0: number, y0: number, x1: number, y1: number, r: number, c: RGB, a = 1): void {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const n = Math.max(1, Math.ceil(Math.hypot(dx, dy) / Math.max(1, r * 0.6)));
  for (let i = 0; i <= n; i++) {
    circle(x0 + (dx * i) / n, y0 + (dy * i) / n, r, c, a);
  }
}

// Filled triangle.
function triangle(x0: number, y0: number, x1: number, y1: number, x2: number, y2: number, c: RGB, a = 1): void {
  const minX = Math.max(0, Math.floor(Math.min(x0, x1, x2)));
  const maxX = Math.min(W - 1, Math.ceil(Math.max(x0, x1, x2)));
  const minY = Math.max(0, Math.floor(Math.min(y0, y1, y2)));
  const maxY = Math.min(H - 1, Math.ceil(Math.max(y0, y1, y2)));
  const d = (y1 - y2) * (x0 - x2) + (x2 - x1) * (y0 - y2);
  if (d === 0) return;
  for (let yy = minY; yy <= maxY; yy++) {
    for (let xx = minX; xx <= maxX; xx++) {
      const s1 = ((y1 - y2) * (xx - x2) + (x2 - x1) * (yy - y2)) / d;
      const s2 = ((y2 - y0) * (xx - x2) + (x0 - x2) * (yy - y2)) / d;
      const s3 = 1 - s1 - s2;
      if (s1 >= 0 && s2 >= 0 && s3 >= 0) px(xx, yy, c[0], c[1], c[2], a);
    }
  }
}

// Filled pie sector of an ellipse, angles in radians, y-down (clockwise).
function sector(cx: number, cy: number, rx: number, ry: number, a0: number, a1: number, c: RGB, a = 1): void {
  const x0 = Math.max(0, Math.floor(cx - rx));
  const x1 = Math.min(W - 1, Math.ceil(cx + rx));
  const y0 = Math.max(0, Math.floor(cy - ry));
  const y1 = Math.min(H - 1, Math.ceil(cy + ry));
  for (let yy = y0; yy <= y1; yy++) {
    for (let xx = x0; xx <= x1; xx++) {
      const dx = (xx - cx) / rx;
      const dy = (yy - cy) / ry;
      if (dx * dx + dy * dy > 1) continue;
      let ang = Math.atan2(dy, dx);
      if (ang < 0) ang += Math.PI * 2;
      let lo = a0;
      let hi = a1;
      if (hi < lo) hi += Math.PI * 2;
      if (ang < lo) ang += Math.PI * 2;
      if (ang >= lo && ang <= hi) px(xx, yy, c[0], c[1], c[2], a);
    }
  }
}

// Warm radial glow, additive, fading to zero at radius r.
function glow(cx: number, cy: number, r: number, c: RGB, strength: number): void {
  const x0 = Math.max(0, Math.floor(cx - r));
  const x1 = Math.min(W - 1, Math.ceil(cx + r));
  const y0 = Math.max(0, Math.floor(cy - r));
  const y1 = Math.min(H - 1, Math.ceil(cy + r));
  for (let yy = y0; yy <= y1; yy++) {
    for (let xx = x0; xx <= x1; xx++) {
      const d = Math.hypot(xx - cx, yy - cy) / r;
      if (d >= 1) continue;
      const f = (1 - d) * (1 - d) * strength;
      addPx(xx, yy, c[0], c[1], c[2], f);
    }
  }
}

// Vertical linear gradient over the whole frame.
function vgrad(top: RGB, bottom: RGB): void {
  for (let y = 0; y < H; y++) {
    const t = y / (H - 1);
    const r = top[0] + (bottom[0] - top[0]) * t;
    const g = top[1] + (bottom[1] - top[1]) * t;
    const b = top[2] + (bottom[2] - top[2]) * t;
    for (let x = 0; x < W; x++) px(x, y, r, g, b);
  }
}

// Darken the corners (vignette) for the night-fridge mood.
function vignette(strength: number): void {
  const cx = W / 2;
  const cy = H / 2;
  const maxD = Math.hypot(cx, cy);
  for (let y = 0; y < H; y += 2) {
    for (let x = 0; x < W; x += 2) {
      const d = Math.hypot(x - cx, y - cy) / maxD;
      if (d > 0.55) {
        const f = ((d - 0.55) / 0.45) * strength;
        px(x, y, 0, 0, 0, f);
        px(x + 1, y, 0, 0, 0, f);
        px(x, y + 1, 0, 0, 0, f);
        px(x + 1, y + 1, 0, 0, 0, f);
      }
    }
  }
}

// ------------------------------------------------------------ 7-segment --
// Tiny seven-segment digits for the fridge clock ("3:00").
const SEG: Record<string, number[]> = {
  '0': [1, 1, 1, 1, 1, 1, 0],
  '1': [0, 1, 1, 0, 0, 0, 0],
  '2': [1, 1, 0, 1, 1, 0, 1],
  '3': [1, 1, 1, 1, 0, 0, 1],
  '4': [0, 1, 1, 0, 0, 1, 1],
  '5': [1, 0, 1, 1, 0, 1, 1],
  '6': [1, 0, 1, 1, 1, 1, 1],
  '7': [1, 1, 1, 0, 0, 0, 0],
  '8': [1, 1, 1, 1, 1, 1, 1],
  '9': [1, 1, 1, 1, 0, 1, 1],
};

function segDigit(x: number, y: number, s: number, ch: string, c: RGB): void {
  const on = SEG[ch] ?? [0, 0, 0, 0, 0, 0, 0];
  const t = Math.max(2, s * 0.16); // segment thickness
  const w = s;
  const h = s * 1.9;
  // segments: 0 top, 1 upper-right, 2 lower-right, 3 bottom, 4 lower-left, 5 upper-left, 6 middle
  if (on[0]) fillRect(x + t, y, w - 2 * t, t, c);
  if (on[1]) fillRect(x + w - t, y + t, t, h / 2 - t, c);
  if (on[2]) fillRect(x + w - t, y + h / 2, t, h / 2 - t, c);
  if (on[3]) fillRect(x + t, y + h - t, w - 2 * t, t, c);
  if (on[4]) fillRect(x, y + h / 2, t, h / 2 - t, c);
  if (on[5]) fillRect(x, y + t, t, h / 2 - t, c);
  if (on[6]) fillRect(x + t, y + h / 2 - t / 2, w - 2 * t, t, c);
}

function clock3am(x: number, y: number, s: number): void {
  // Dark display panel.
  roundRect(x - 10, y - 10, s * 4 + 44, s * 1.9 + 20, 10, [8, 26, 18]);
  roundRect(x - 10, y - 10, s * 4 + 44, s * 1.9 + 20, 10, [60, 120, 80], 0.18);
  const green: RGB = [110, 255, 170];
  segDigit(x, y, s, '3', green);
  circle(x + s + 8, y + s * 0.55, 3, green);
  circle(x + s + 8, y + s * 1.35, 3, green);
  segDigit(x + s + 20, y, s, '0', green);
  segDigit(x + s * 2 + 32, y, s, '0', green);
}

// ------------------------------------------------------------------ PNG --

const CRC_TABLE: Uint32Array = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const td = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(td), 0);
  return Buffer.concat([len, td, crc]);
}

function encodePNG(): Buffer {
  const raw = Buffer.alloc(H * (1 + W * 3));
  for (let y = 0; y < H; y++) {
    raw[y * (1 + W * 3)] = 0; // filter: none
    raw.set(img.subarray(y * W * 3, (y + 1) * W * 3), y * (1 + W * 3) + 1);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(W, 0);
  ihdr.writeUInt32BE(H, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // colour type RGB
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

// ---------------------------------------------------------------- scene --

function drawScene(): void {
  // 1. Night fridge interior: cold dark teal, darker at the edges.
  vgrad([26, 46, 54], [10, 20, 24]);
  // Side walls fall into shadow.
  for (let x = 0; x < 130; x++) {
    const f = (1 - x / 130) * 0.55;
    for (let y = 0; y < H; y++) px(x, y, 0, 0, 0, f);
    for (let y = 0; y < H; y++) px(W - 1 - x, y, 0, 0, 0, f);
  }

  // 2. Upper shelf with dark background bottles (kept dim so they never
  // compete with the cake).
  fillRect(0, 252, W, 16, [52, 66, 74]);
  fillRect(0, 268, W, 4, [96, 112, 120], 0.6);
  const silhouettes: Array<[number, number, number, number]> = [
    [170, 150, 54, 102],
    [300, 176, 44, 76],
    [700, 158, 48, 94],
    [836, 168, 58, 84],
  ];
  for (const [x, y, w, h] of silhouettes) {
    roundRect(x, y, w, h, 10, [14, 26, 30]);
    roundRect(x + w * 0.3, y - 16, w * 0.4, 18, 4, [14, 26, 30]);
  }

  // 3. The fridge bulb, top centre, and its warm glow.
  glow(512, 86, 430, [255, 205, 130], 0.55);
  glow(512, 86, 190, [255, 225, 170], 0.5);
  circle(512, 84, 26, [255, 244, 214]);
  circle(512, 84, 16, [255, 252, 235]);
  fillRect(492, 52, 40, 12, [70, 80, 88]); // bulb socket

  // 4. Little clock, upper right: it is 3:00 a.m.
  clock3am(868, 96, 22);

  // 5. Main shelf the cake sits on.
  fillRect(0, 706, W, 26, [74, 90, 100]);
  fillRect(0, 706, W, 5, [140, 158, 168], 0.85);
  fillRect(0, 728, W, 4, [30, 42, 48], 0.7);

  // Warm pool of bulb light on the shelf, under the cake.
  ellipse(512, 716, 330, 22, [255, 205, 130], 0.16);

  // 6. Milk carton, standing guard on the left.
  // Soft shadow.
  ellipse(215, 706, 78, 14, [0, 0, 0], 0.4);
  // Body: tall white carton, slight lean.
  roundRect(158, 428, 116, 278, 12, [238, 236, 228]);
  // Folded top.
  triangle(158, 428, 274, 428, 216, 392, [226, 224, 216]);
  // Red cap.
  roundRect(196, 380, 40, 26, 6, [196, 52, 44]);
  // Label bands: red stripe + blue stripe, no words.
  fillRect(158, 520, 116, 26, [196, 52, 44]);
  fillRect(158, 556, 116, 14, [52, 96, 150]);
  // Carton highlight edge.
  fillRect(164, 436, 8, 262, [255, 255, 255], 0.35);

  // 7. Jam jar peeking on the right.
  ellipse(812, 706, 62, 12, [0, 0, 0], 0.4);
  roundRect(762, 580, 100, 126, 14, [214, 178, 120]); // glass
  roundRect(762, 580, 100, 126, 14, [150, 40, 36], 0.55); // jam inside
  fillRect(770, 600, 84, 96, [168, 48, 40]); // jam fill
  roundRect(756, 556, 112, 28, 10, [196, 158, 74]); // gold lid
  fillRect(768, 592, 10, 104, [255, 235, 200], 0.3); // glass shine

  // 8. The plate.
  ellipse(512, 714, 268, 36, [210, 204, 192]);
  ellipse(512, 710, 268, 34, [232, 228, 218]);
  ellipse(512, 708, 236, 28, [216, 210, 200]);

  // 9. The cake. Side view: chocolate body, cream frosting top.
  // Soft shadow on the plate.
  ellipse(512, 706, 210, 20, [0, 0, 0], 0.25);
  // Body.
  roundRect(330, 470, 364, 232, 24, [110, 68, 35]);
  // Sponge layer stripes (straight section only, clear of the corners).
  fillRect(344, 556, 336, 14, [138, 88, 46]);
  fillRect(344, 628, 336, 14, [138, 88, 46]);
  // Body side shading: warm on the bulb side, dark on the far side.
  fillRect(330, 470, 26, 232, [255, 205, 130], 0.10);
  fillRect(668, 470, 26, 232, [0, 0, 0], 0.18);
  // Frosting skirt + drips.
  roundRect(330, 462, 364, 62, 22, [255, 246, 224]);
  const drips: Array<[number, number]> = [
    [362, 14], [408, 20], [452, 12], [500, 22], [548, 13], [596, 20], [640, 14], [676, 11],
  ];
  for (const [x, r] of drips) circle(x, 524, r, [255, 246, 224]);
  // Frosting top surface.
  ellipse(512, 478, 182, 40, [255, 248, 228]);
  ellipse(512, 476, 182, 40, [255, 252, 238], 0.5);
  // Cherry on top, left of centre.
  circle(428, 448, 20, [198, 40, 44]);
  circle(422, 442, 7, [255, 120, 120], 0.8);
  thickLine(428, 430, 448, 406, 3, [70, 120, 60]);

  // 10. THE MISSING WEDGE — the punchline. A slice is GONE from the
  // cake's right side: the wedge is erased down to the back wall so the
  // cake's silhouette is visibly broken, one cut face of sponge shows,
  // and the slice's footprint on the plate is empty. Erasing (not painting
  // a dark shape) is what makes it read as "missing" instead of "drawn".
  const wall: RGB = [17, 31, 37]; // fridge back wall at this height
  // Erase the wedge: top edge, right edge (the cake's own edge), foot.
  triangle(630, 460, 694, 466, 694, 524, wall);
  triangle(630, 460, 694, 524, 678, 702, wall);
  triangle(630, 460, 678, 702, 640, 702, wall);
  triangle(630, 460, 640, 702, 626, 524, wall);
  // The cut face: exposed sponge along the wedge's left edge.
  thickLine(630, 462, 640, 700, 7, [107, 68, 35]);
  thickLine(630, 462, 640, 700, 3, [126, 82, 44]);
  // The empty footprint on the plate where the slice sat.
  triangle(640, 702, 678, 702, 659, 716, [232, 228, 218]);
  // Crumbs on the plate where the slice was.
  const crumbs: Array<[number, number, number]> = [
    [700, 700, 5], [716, 708, 4], [688, 712, 4], [726, 698, 3], [660, 716, 3],
  ];
  for (const [x, y, r] of crumbs) circle(x, y, r, [110, 68, 35]);
  // A fork lies on the shelf, the evidence.
  thickLine(736, 692, 818, 720, 5, [190, 196, 202]);
  thickLine(818, 720, 846, 706, 4, [190, 196, 202]);
  thickLine(818, 720, 850, 716, 4, [190, 196, 202]);
  thickLine(818, 720, 844, 728, 4, [190, 196, 202]);

  // 11. THE DISGUISE — sunglasses + moustache on the cake's front.
  // Sunglasses, tilted a touch for character.
  roundRect(398, 548, 84, 46, 16, [16, 16, 18]);
  roundRect(542, 542, 84, 46, 16, [16, 16, 18]);
  circle(420, 560, 10, [120, 130, 140], 0.5);
  circle(564, 554, 10, [120, 130, 140], 0.5);
  thickLine(482, 566, 542, 560, 5, [16, 16, 18]); // bridge
  thickLine(398, 566, 348, 556, 5, [16, 16, 18]); // left arm
  thickLine(626, 560, 678, 550, 5, [16, 16, 18]); // right arm
  // Moustache: two swooping blobs under the glasses.
  ellipse(474, 626, 44, 16, [16, 16, 18]);
  ellipse(550, 626, 44, 16, [16, 16, 18]);
  circle(512, 628, 16, [16, 16, 18]);
  // Moustache curls.
  circle(436, 612, 10, [16, 16, 18]);
  circle(588, 612, 10, [16, 16, 18]);

  // 12. Frosting speckles (seeded — identical every run).
  for (let i = 0; i < 26; i++) {
    const x = 350 + rand() * 324;
    const y = 470 + rand() * 44;
    circle(x, y, 2, [255, 252, 240], 0.35);
  }

  // 13. Night vignette last, so the bulb glow stays the brightest thing.
  vignette(0.5);
}

// ------------------------------------------------------------------ main --

function main(): void {
  drawScene();
  const png = encodePNG();
  const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
  mkdirSync(outDir, { recursive: true });
  const outPath = join(outDir, 'entry.png');
  writeFileSync(outPath, png);
  const sha = createHash('sha256').update(png).digest('hex');
  console.log(`wrote ${outPath} (${png.length} bytes, sha256 ${sha})`);
  if (png.length > 1048576) {
    console.error('FAIL: entry.png exceeds the 1 MiB gate');
    process.exitCode = 1;
  }
}

main();
