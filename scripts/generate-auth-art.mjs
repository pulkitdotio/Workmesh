// Original static authentication art, derived from AI Work OS's own mark and
// mountain paths. No reference image pixels or external assets are reproduced.
import { mkdir, readFile, writeFile } from "node:fs/promises";

const out = new URL("../public/images/", import.meta.url);
await mkdir(out, { recursive: true });
const mountain = await readFile(
  new URL("../public/mountains.svg", import.meta.url),
  "utf8",
);
await writeFile(
  new URL("auth-mountains.svg", out),
  mountain.replace(/#[a-f0-9]{6}/gi, (hex) => {
    const gray = Math.round(
      (parseInt(hex.slice(1, 3), 16) +
        parseInt(hex.slice(3, 5), 16) +
        parseInt(hex.slice(5, 7), 16)) /
        3,
    );
    return "#" + gray.toString(16).padStart(2, "0").repeat(3);
  }),
);

// These rectangles and rounded strokes are the exact shared.tsx brand geometry.
const segments = [
  [16, 4, 23, 4],
  [23, 4, 23, 10],
  [3, 16, 3, 22],
  [3, 22, 10, 22],
  [7, 8, 19, 18],
];
function distance(x, y, [ax, ay, bx, by]) {
  const t = Math.max(
    0,
    Math.min(
      1,
      ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) /
        ((bx - ax) ** 2 + (by - ay) ** 2),
    ),
  );
  return Math.hypot(x - ax - t * (bx - ax), y - ay - t * (by - ay));
}
function inside(x, y) {
  return (
    (x >= 3 && x <= 12 && y >= 4 && y <= 12) ||
    (x >= 14 && x <= 23 && y >= 14 && y <= 22) ||
    segments.some((s) => distance(x, y, s) <= 1.2)
  );
}
let seed = 27;
function random() {
  seed = (seed * 1664525 + 1013904223) >>> 0;
  return seed / 4294967296;
}
const front = [],
  depth = [],
  dust = [];
for (let y = 2; y < 25; y += 0.29)
  for (let x = 1; x < 25; x += 0.29) {
    const r = random(),
      px = 50 + x * 15.4,
      py = 65 + y * 15.4;
    if (inside(x, y)) {
      const light = 0.48 + 0.4 * (x / 26) + 0.12 * Math.sin((x + y) / 4);
      const opacity = Math.min(0.96, light * (0.58 + r * 0.42));
      const radius = 0.64 + random() * 0.55;
      front.push(
        `<circle cx="${px.toFixed(1)}" cy="${py.toFixed(1)}" r="${radius.toFixed(2)}" opacity="${opacity.toFixed(2)}"/>`,
      );
      if (r > 0.4)
        depth.push(
          `<circle cx="${(px - 7).toFixed(1)}" cy="${(py + 10).toFixed(1)}" r=".7"/>`,
        );
    } else if (
      r > 0.965 &&
      [
        [-0.6, 0],
        [0.6, 0],
        [0, -0.6],
        [0, 0.6],
      ].some(([dx, dy]) => inside(x + dx, y + dy))
    ) {
      dust.push(
        `<circle cx="${(px + (random() - 0.5) * 12).toFixed(1)}" cy="${(py + (random() - 0.5) * 12).toFixed(1)}" r=".6" opacity=".3"/>`,
      );
    }
  }
const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 500 560" fill="none"><!-- Original AI Work OS point-field artwork. Rebuild: node scripts/generate-auth-art.mjs --><defs><pattern id="field" width="5" height="5" patternUnits="userSpaceOnUse"><circle cx="2.5" cy="2.5" r=".48" fill="#dce0df" opacity=".12"/></pattern><radialGradient id="fade"><stop stop-color="white"/><stop offset="1" stop-color="white" stop-opacity="0"/></radialGradient><mask id="edge"><rect width="500" height="560" fill="url(#fade)"/></mask></defs><g mask="url(#edge)"><rect width="500" height="560" fill="url(#field)"/><g fill="#abb1af" opacity=".2">${depth.join("")}</g><g fill="#edf0ee">${front.join("")}${dust.join("")}</g></g></svg>`;
await writeFile(new URL("auth-mark.svg", out), svg);
console.log(
  `Generated grayscale auth landscape and ${front.length}-point brand artwork.`,
);
