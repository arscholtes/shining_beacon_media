// Draws the studios built at the scale of a cathedral, five layers each, into public/studios. Change a room here, then run
//   node scripts/draw-studios.ts
// A layer is as wide as LAYERS says and 900 tall; people standing on the floor are about 115 of that. The camera is on the
// middle of the room when a layer's CENTRE is in the middle of a window 1600 wide.
import { mkdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { LAYERS, SPAN } from "../lib/studios.ts";

const CENTRE = LAYERS.map((l) => (SPAN / 2) * l.factor + 800);
const n = (x: number) => String(Math.round(x * 10) / 10);
const rect = (x: number, y: number, w: number, h: number, fill: string, more = "") => `<rect x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h)}" fill="${fill}"${more && ` ${more}`}/>`;
const steps = (from: number, to: number, by: number) => Array.from({ length: Math.max(0, Math.ceil((to - from) / by)) }, (_, i) => from + i * by);
const fade = (id: string, stops: [number, string, number?][], across = false) =>
  `<linearGradient id="${id}" x1="0" y1="0" x2="${across ? 1 : 0}" y2="${across ? 0 : 1}">${stops.map(([at, c, o]) => `<stop offset="${at}" stop-color="${c}"${o === undefined ? "" : ` stop-opacity="${o}"`}/>`).join("")}</linearGradient>`;
const glow = (id: string, colour: string, strength: number) => `<radialGradient id="${id}"><stop offset="0" stop-color="${colour}" stop-opacity="${strength}"/><stop offset="1" stop-color="${colour}" stop-opacity="0"/></radialGradient>`;

/** @return [() => number] the same numbers every time, so a redrawn room changes only where the drawing does */
function dice(seed: number): () => number {
  let s = seed;
  return () => { s = (s * 1103515245 + 12345) % 2147483648; return s / 2147483648; };
}

/** Buildings along a horizon, some of their windows lit. */
function skyline(width: number, foot: number, tallest: number, fill: string, light: string, roll: () => number): string {
  let out = "", x = 0;
  while (x < width) {
    const w = 30 + roll() * 60, h = tallest * (0.25 + roll() * 0.75);
    out += rect(x, foot - h, w, h, fill);
    for (let i = 0; i < h / 26; i++) out += rect(x + 5 + roll() * (w - 14), foot - h + 8 + roll() * (h - 18), 4, 5, light, `opacity="${n(0.35 + roll() * 0.5)}"`);
    x += w + (roll() < 0.4 ? 10 : 0);
  }
  return out;
}

const camera = (x: number, h: number) => `<g fill="#04060c" transform="translate(${x} 900) scale(${h / 100})"><path d="M-3-50h6V-8l20 8h-46l20-8z"/><rect x="-26" y="-80" width="44" height="28" rx="3"/><rect x="18" y="-74" width="15" height="16"/><rect x="-14" y="-92" width="20" height="10" rx="2"/><circle cx="-20" cy="-74" r="2" fill="#e5484d"/></g>`;

/** Washington: a long nave of tall windows either side of a great arch that opens up into the dome. */
function underTheDome(): string[] {
  const roll = dice(11), FLOOR = 742, BAY = 450, HALF = 600, mid = CENTRE[1]!;
  const bays = [...steps(0, mid - HALF, BAY), ...steps(mid + HALF, 4800, BAY)];
  const hole = (c: number) => `M${c - 118} 596V306a118 128 0 0 1 236 0V596z`;

  const sky = `<defs>${fade("a", [[0, "#1a2c66"], [0.45, "#6f8ad8"], [0.66, "#f3d9a0"], [1, "#8a7a78"]])}</defs>${rect(0, 0, 3000, 900, "url(#a)")}${skyline(3000, 640, 150, "#27325f", "#ffe9b0", roll)}${rect(0, 640, 3000, 260, "#141d42")}`;

  const coffers = [0, 1, 2].map((row) => { const w = 56 - row * 8, y = 96 - row * 38; return steps(0, 4800, w).map((x) => `<use href="#c${row}" x="${n(x)}" y="${y - 34}"/>`).join(""); }).join("");
  const coffer = [0, 1, 2].map((row) => { const w = 56 - row * 8; return `<g id="c${row}"><rect x="3" y="3" width="${w - 7}" height="29" fill="#0c1433" stroke="#2f427f" stroke-width="1.6"/><circle cx="${w / 2}" cy="17.5" r="2.2" fill="#e8d9a8" opacity="${n(0.7 - row * 0.2)}"/></g>`; }).join("");
  const window = `<g id="w"><path d="${hole(0)}" fill="#9db7ff" opacity=".16"/>${steps(-118, 119, 39.3).map((x) => rect(x - 1.8, 250, 3.6, 346, "#0b1433")).join("")}${steps(230, 596, 52).map((y) => rect(-118, y, 236, 3.4, "#0b1433")).join("")}`
    + `<path d="M-136 604V306a136 148 0 0 1 272 0V604" fill="none" stroke="#6f88dc" stroke-width="7"/><path d="M-160 604V312a160 174 0 0 1 320 0V604" fill="none" stroke="#2f427f" stroke-width="15"/><path d="M-15 128h30l-6 42h-18z" fill="#7f97e6"/>${rect(-164, 602, 328, 13, "#3a4f98")}${rect(-150, 615, 300, 127, "#0c1536")}${rect(-128, 634, 256, 86, "#111c46", 'stroke="#2f427f" stroke-width="2"')}</g>`;
  const column = `<g id="k">${rect(-30, 206, 60, FLOOR - 236, "url(#s)")}${steps(-24, 25, 12).map((x) => rect(x - 1, 212, 2.2, FLOOR - 246, "#0f1a42", 'opacity=".55"')).join("")}<path d="M-46 152h92l-12 30q-34 10-68 0z" fill="#8ea5ee"/><path d="M-34 182h68l-5 26h-58z" fill="#5f79cf"/><circle cx="-34" cy="175" r="10" fill="none" stroke="#c9d5ff" stroke-width="4"/><circle cx="34" cy="175" r="10" fill="none" stroke="#c9d5ff" stroke-width="4"/>${rect(-42, FLOOR - 32, 84, 14, "#6f88dc", 'rx="6"')}${rect(-50, FLOOR - 18, 100, 20, "#33498f")}</g>`;
  // Through the arch: the drum with its ring of windows, and the dome's ribs and coffers rising to the lantern.
  const rib = steps(-12, 13, 1).map((i) => { const t = (i / 12) * 1.32; return `<path d="M${n(mid + Math.sin(t) * 78)} ${n(96 + Math.cos(t) * 20)}Q${n(mid + Math.sin(t) * 380)} ${n(100 + Math.cos(t) * 118)} ${n(mid + Math.sin(t) * 560)} ${n(214 + Math.cos(t) * 146)}" fill="none" stroke="#7f97e6" stroke-width="3" opacity=".75"/>`; }).join("");
  const rings = [170, 270, 380, 490].map((r, i) => `<ellipse cx="${mid}" cy="${n(98 + i * 12)}" rx="${r}" ry="${n(r * 0.36)}" fill="none" stroke="#4a63b8" stroke-width="2.6"/>`).join("");
  const drum = steps(-5, 6, 1).map((i) => { const x = mid + i * 92, y = 372 - Math.abs(i) * Math.abs(i) * 1.6; return `<path d="M${x - 20} ${n(y + 62)}V${n(y + 16)}a20 22 0 0 1 40 0V${n(y + 62)}z" fill="#ffeebc"/><path d="M${x - 27} ${n(y + 66)}V${n(y + 16)}a27 30 0 0 1 54 0V${n(y + 66)}" fill="none" stroke="#6f88dc" stroke-width="4"/>`; }).join("");
  const back = steps(-4, 5, 1).map((i) => `${rect(mid + i * 118 - 13, 470, 26, 272, "url(#s)", 'opacity=".8"')}`).join("") + [-1, 1].map((s) => `<path d="M${mid + s * 177 - 40} 742V590a40 44 0 0 1 80 0V742z" fill="#0a1130"/>`).join("");
  const arch = "M" + `${mid - 540} ${FLOOR}V440a540 392 0 0 1 1080 0V${FLOOR}z`;
  const wall = `<path fill-rule="evenodd" fill="url(#b)" d="M0 120H4800V${FLOOR}H0z${bays.map((b) => hole(b + BAY / 2)).join("")}"/>`;
  const nave = `<defs>${fade("b", [[0, "#1d2c62"], [1, "#131d45"]])}${fade("s", [[0, "#1b2a60"], [0.35, "#5570c8"], [0.6, "#33498f"], [1, "#121d45"]], true)}${fade("f", [[0, "#1c2856"], [1, "#05070f"]])}${fade("d", [[0, "#2a3f8c"], [0.5, "#16224f"], [1, "#0d1536"]])}${glow("o", "#fff6d8", 0.95)}<clipPath id="g"><path d="${arch}"/></clipPath>${coffer}${window}${column}</defs>`
    + rect(0, 0, 4800, 122, "#0a1230") + coffers + wall + bays.map((b) => `<use href="#w" x="${b + BAY / 2}"/>`).join("")
    + rect(0, 120, 4800, 20, "#3a4f98") + rect(0, 140, 4800, 5, "#8ea5ee") + steps(0, 4800, 24).map((x) => rect(x, 111, 11, 9, "#5f79cf")).join("")
    + `<g clip-path="url(#g)">${rect(mid - 540, 0, 1080, FLOOR, "url(#d)")}${rings}${rib}<ellipse cx="${mid}" cy="96" rx="230" ry="96" fill="url(#o)"/><ellipse cx="${mid}" cy="92" rx="74" ry="24" fill="#fffbe8"/>${rect(mid - 540, 330, 1080, 6, "#4a63b8", 'opacity=".5"')}${drum}${rect(mid - 540, 450, 1080, 20, "#3a4f98")}${rect(mid - 540, 470, 1080, 4, "#8ea5ee")}${back}</g>`
    + `<path d="M${mid - 562} ${FLOOR}V440a562 414 0 0 1 1124 0V${FLOOR}" fill="none" stroke="#2f427f" stroke-width="44"/><path d="M${mid - 540} ${FLOOR}V440a540 392 0 0 1 1080 0V${FLOOR}" fill="none" stroke="#8ea5ee" stroke-width="7"/>`
    + [...bays, mid - HALF, 4800].map((x) => `<use href="#k" x="${x}"/>`).join("")
    + rect(0, FLOOR, 4800, 158, "url(#f)") + steps(0, 4800, 120).map((x) => `<path d="M${x} ${FLOOR}L${n(mid + (x - mid) * 1.09)} 900" stroke="#33498f" stroke-width="1.5" opacity=".5"/>`).join("") + [764, 798, 846].map((y) => rect(0, y, 4800, 1.6, "#33498f", 'opacity=".5"')).join("");

  // The set, small under all of it, and a long banner for each answer.
  const c2 = CENTRE[2]!;
  const banner = (x: number, word: string, colour: string) => `<g transform="translate(${x} 0)">${rect(-64, 168, 128, 7, "#8ea5ee")}<path d="M-56 175H56V560l-56 36-56-36z" fill="${colour}" opacity=".26" stroke="${colour}" stroke-width="3"/><text y="300" text-anchor="middle" font-size="58" fill="${colour}">${word}</text>${steps(0, 6, 1).map((i) => rect(-34, 340 + i * 26, i % 2 ? 50 : 68, 6, colour, 'opacity=".7"')).join("")}</g>`;
  const set = `<defs>${fade("p", [[0, "#1a2f80"], [1, "#0a1130"]])}${glow("q", "#4f7bff", 0.4)}</defs><g font-family="Newsreader, Georgia, serif" font-weight="600">${banner(c2 - 1010, "Yea", "#4f7bff")}${banner(c2 + 1010, "Nay", "#f28c38")}`
    + `<ellipse cx="${c2}" cy="600" rx="420" ry="190" fill="url(#q)"/>${rect(c2 - 165, 512, 330, 184, "#060a18", 'rx="5"')}${rect(c2 - 157, 520, 314, 168, "url(#p)", 'stroke="#4f7bff" stroke-width="2"')}<text x="${c2}" y="590" text-anchor="middle" font-size="56"><tspan fill="#4f7bff">Yea</tspan><tspan fill="#c3cce2" font-style="italic" font-size="34" font-weight="400"> or </tspan><tspan fill="#f28c38">Nay</tspan></text>${rect(c2 - 112, 622, 134, 15, "#4f7bff")}${rect(c2 + 26, 622, 86, 15, "#f28c38")}${rect(c2 - 112, 646, 224, 5, "#33498f")}${rect(c2 - 142, 696, 8, 74, "#060a18")}${rect(c2 + 134, 696, 8, 74, "#060a18")}`
    + `${rect(c2 - 330, 770, 660, 12, "#2b4196", 'rx="3"')}${rect(c2 - 330, 782, 660, 16, "#0c1536")}<path d="M${c2 - 118} 726q118-24 236 0v44h-236z" fill="#243a86" stroke="#8ea5ee" stroke-width="2"/>${[-230, 230].map((x) => `${rect(c2 + x - 24, 700, 48, 8, x < 0 ? "#4f7bff" : "#f28c38")}${rect(c2 + x - 7, 708, 14, 62, "#0c1536")}`).join("")}</g>`;

  const c3 = CENTRE[3]!;
  const shafts = bays.map((b) => c3 + (b + BAY / 2 - mid) * 1.04).map((x) => `<path d="M${n(x - 100)} 210H${n(x + 100)}L${n(x + 330)} 880H${n(x + 40)}z" fill="url(#l)"/><ellipse cx="${n(x + 196)}" cy="838" rx="170" ry="26" fill="url(#e)"/>`).join("");
  const light = `<defs>${fade("l", [[0, "#fff2c8", 0], [0.14, "#fff2c8", 0.3], [1, "#fff2c8", 0]])}${fade("m", [[0, "#fff6d8", 0.1], [0.08, "#fff6d8", 0.36], [1, "#fff6d8", 0.03]])}${glow("e", "#fff2c8", 0.34)}</defs>${shafts}<path d="M${c3 - 70} 96H${c3 + 70}L${c3 + 330} 880H${c3 - 330}z" fill="url(#m)"/><ellipse cx="${c3}" cy="838" rx="360" ry="34" fill="url(#e)"/>`
    + steps(0, 90, 1).map(() => `<circle cx="${n(roll() * 5856)}" cy="${n(180 + roll() * 560)}" r="${n(0.8 + roll() * 1.5)}" fill="#fff2c8" opacity="${n(0.2 + roll() * 0.4)}"/>`).join("");

  // Columns right beside the camera, too tall to see the ends of.
  const near = `<defs>${fade("z", [[0, "#02040a"], [0.72, "#0a1028"], [0.93, "#2a3b78"], [1, "#0a1028"]], true)}</defs>${[330, 1500, 5290, 6800].map((x) => `${rect(x - 105, 0, 210, 852, "url(#z)")}${steps(-80, 81, 32).map((f) => rect(x + f - 2, 0, 4, 852, "#02040a", 'opacity=".6"')).join("")}${rect(x - 135, 836, 270, 22, "#0a1028", 'rx="9"')}${rect(x - 160, 858, 320, 42, "#04060c")}`).join("")}${camera(2560, 190)}${camera(4090, 190)}`;
  return [sky, nave, set, light, near];
}

/** New York: a hall for every nation under a dome with a ring of light, its walls leaning in as they rise. */
function greatHall(): string[] {
  const roll = dice(29), FLOOR = 704, mid = CENTRE[1]!, c0 = CENTRE[0]!, c2 = CENTRE[2]!, c3 = CENTRE[3]!;

  const ribs = steps(-34, 35, 1).map((i) => `<path d="M${n(c0 + i * 5)} 104C${n(c0 + i * 20)} 140 ${n(c0 + i * 42)} 190 ${n(c0 + i * 46)} 520" fill="none" stroke="#7d8c3a" stroke-width="2.6" opacity=".55"/>`).join("");
  const rings = [260, 440, 660, 920, 1220].map((r, k) => `<ellipse cx="${c0}" cy="92" rx="${r}" ry="${n(r * 0.25)}" fill="none" stroke="#a9b76a" stroke-width="2.4" opacity="${n(0.55 - k * 0.07)}"/>${steps(0, 30, 1).map((j) => { const t = (Math.PI * (j + 0.5)) / 30; return `<circle cx="${n(c0 + r * Math.cos(t))}" cy="${n(92 + r * 0.25 * Math.sin(t))}" r="3" fill="#fff1b8" opacity="${n(0.85 - k * 0.1)}"/>`; }).join("")}`).join("");
  const dome = `<defs>${fade("a", [[0, "#0d1309"], [0.6, "#2c3718"], [1, "#161c0d"]])}<radialGradient id="r"><stop offset="0" stop-color="#fffbe6"/><stop offset=".6" stop-color="#efe3a6"/><stop offset="1" stop-color="#8b8a4a"/></radialGradient>${glow("h", "#fff3c0", 0.55)}</defs>${rect(0, 0, 3000, 900, "url(#a)")}${ribs}${rings}<ellipse cx="${c0}" cy="92" rx="420" ry="150" fill="url(#h)"/><ellipse cx="${c0}" cy="82" rx="196" ry="50" fill="#1a210f"/><ellipse cx="${c0}" cy="82" rx="176" ry="41" fill="url(#r)"/>`;

  // Each side wall is one sweep of upright battens, taller the nearer it comes, with the interpreters' booths let into it.
  const side = (s: 1 | -1) => {
    const from = mid + s * 420, to = s > 0 ? 4800 : 0;
    const top = `M${from + s * 40} ${FLOOR}L${from} 372Q${mid + s * 1300} 300 ${to} 150V${FLOOR}z`;
    const booths = steps(0, 7, 1).map((i) => { const x = mid + s * (640 + i * 250), y = 420 - i * 17, w = 92 + i * 7; return `${rect(x - w / 2, y, w, w * 0.62, "#0b110a", 'rx="4" stroke="#c9b57e" stroke-width="2.5"')}${rect(x - w / 2 + 6, y + 6, w - 12, w * 0.62 - 12, "#8fae86", 'opacity=".5"')}<circle cx="${n(x)}" cy="${n(y + w * 0.33)}" r="${n(w * 0.085)}" fill="#0b110a"/><path d="M${n(x - w * 0.15)} ${n(y + w * 0.62 - 6)}q${n(w * 0.15)}-${n(w * 0.2)} ${n(w * 0.3)} 0z" fill="#0b110a"/><path d="M${n(x - w * 0.1)} ${n(y + w * 0.33)}a${n(w * 0.1)} ${n(w * 0.1)} 0 0 1 ${n(w * 0.2)} 0" fill="none" stroke="#b7c96a" stroke-width="2.4"/>`; }).join("");
    return `<path d="${top}" fill="url(#w)"/><path d="${top}" fill="url(#v)"/><path d="M${from} 372Q${mid + s * 1300} 300 ${to} 150" fill="none" stroke="#e6d79a" stroke-width="5"/>${booths}`;
  };
  const flutes = steps(-9, 10, 1).map((i) => `<path d="M${n(mid + i * 26)} ${n(300 + i * i * 0.42)}L${n(mid + i * 23)} ${FLOOR}" stroke="#4b3f1a" stroke-width="1.8" opacity=".55"/>`).join("");
  const walls = `<defs><pattern id="w" width="42" height="40" patternUnits="userSpaceOnUse"><rect width="42" height="40" fill="#5a4c2e"/><rect width="15" height="40" fill="#463b24"/><rect width="3" height="40" fill="#231d11"/><rect x="28" width="2" height="40" fill="#7a6840"/></pattern>${fade("v", [[0, "#0b0f07", 0], [1, "#0b0f07", 0.62]])}${fade("g", [[0, "#6a5f28"], [0.45, "#c4a84e"], [1, "#6d5a26"]])}${fade("f", [[0, "#36421f"], [1, "#070a05"]])}</defs>${side(-1)}${side(1)}`
    + `<path d="M${mid - 250} 336Q${mid} 264 ${mid + 250} 336L${mid + 220} ${FLOOR}H${mid - 220}z" fill="url(#g)" stroke="#f0dfa0" stroke-width="3"/>${flutes}${rect(0, FLOOR, 4800, 196, "url(#f)")}${steps(0, 4800, 150).map((x) => `<path d="M${x} ${FLOOR}L${n(mid + (x - mid) * 1.1)} 900" stroke="#5d6c30" stroke-width="1.4" opacity=".4"/>`).join("")}`;

  // The rostrum and the show's screen, and rows of desks curving away either side of the aisle.
  const row = (y: number, h: number, bow: number, gap: number, plate: number) => [-1, 1].map((s) => {
    const at = (t: number) => ({ x: c2 + s * (gap + (2600 - gap) * t), y: y + 8 - bow * t * t });
    const line = (dy: number) => `Q${n(c2 + s * (gap + (2600 - gap) * 0.5))} ${n(y + 8 + dy)} ${n(at(1).x)} ${n(at(1).y + dy)}`;
    const back = `V${n(at(1).y + h)}Q${n(c2 + s * (gap + (2600 - gap) * 0.5))} ${n(y + 8 + h)} ${n(at(0).x)} ${n(at(0).y + h)}z`;
    const places = steps(0.012, 1, 0.043).map((t) => { const p = at(t); return `<use href="#n" transform="translate(${n(p.x)} ${n(p.y)}) scale(${plate})"/>`; }).join("");
    return `<path d="M${n(at(0).x)} ${n(at(0).y)}${line(0)}${back}" fill="#4d6130" stroke="#a9b76a" stroke-width="1.6"/>${places}`;
  }).join("");
  const set = `<defs>${fade("p", [[0, "#3a451a"], [1, "#161b0c"]])}<g id="n"><rect x="-13" y="-9" width="26" height="9" rx="1" fill="#f0ead2" opacity=".88"/><path d="M17 0q5-9 1-17" fill="none" stroke="#d9c98a" stroke-width="1.8"/></g></defs><g font-family="Marcellus, Georgia, serif">${rect(c2 - 168, 404, 336, 184, "#0b0f08", 'rx="5"')}${rect(c2 - 160, 412, 320, 168, "url(#p)", 'stroke="#b7c96a" stroke-width="2"')}<text x="${c2 + 6}" y="470" text-anchor="middle" font-size="23" letter-spacing="13" fill="#b7c96a">AMONG</text><text x="${c2}" y="534" text-anchor="middle" font-size="62" fill="#f3f4e4">Nations</text></g>`
    + `${rect(c2 - 150, 640, 300, 66, "#3a4a26")}${rect(c2 - 156, 632, 312, 10, "#b7c96a")}${rect(c2 - 210, 690, 420, 20, "#2b381b")}${rect(c2 - 260, 708, 520, 18, "#202b14")}${row(742, 13, 44, 330, 0.62)}${row(780, 16, 52, 370, 0.8)}`;

  const light = `<defs>${fade("l", [[0, "#fff6d0", 0], [0.1, "#fff6d0", 0.42], [1, "#fff6d0", 0.02]])}${glow("e", "#fff6d0", 0.36)}</defs><path d="M${c3 - 150} 86H${c3 + 150}L${c3 + 520} 880H${c3 - 520}z" fill="url(#l)"/><ellipse cx="${c3}" cy="836" rx="560" ry="44" fill="url(#e)"/>${steps(-3, 4, 1).filter((i) => i).map((i) => { const x = c3 + i * 820; return `<path d="M${x - 26} 120H${x + 26}L${x + 190} 880H${x - 190}z" fill="url(#l)" opacity=".4"/><ellipse cx="${x}" cy="842" rx="190" ry="20" fill="url(#e)" opacity=".7"/>`; }).join("")}`
    + steps(0, 80, 1).map(() => `<circle cx="${n(c3 - 700 + roll() * 1400)}" cy="${n(150 + roll() * 600)}" r="${n(0.8 + roll() * 1.5)}" fill="#fff6d0" opacity="${n(0.2 + roll() * 0.45)}"/>`).join("");

  // Fins of the hall right beside the camera, leaning in, too tall to see the tops of.
  const fin = (x: number, s: 1 | -1) => `<path d="M${x} 0H${x + 170}L${x + 170 - s * 90} 900H${x - s * 90}z" fill="url(#z)"/><path d="M${x + (s > 0 ? 170 : 0)} 0L${x + (s > 0 ? 170 : 0) - s * 90} 900" stroke="#7d8c3a" stroke-width="4" opacity=".7"/>`;
  const near = `<defs>${fade("z", [[0, "#050704"], [0.6, "#12180c"], [1, "#1f2814"]], true)}</defs>${fin(240, 1)}${fin(1540, 1)}${fin(5880, -1)}${fin(7060, -1)}${camera(2480, 190)}${camera(5420, 190)}`;
  return [dome, walls, set, light, near];
}

export const ROOMS: Record<string, () => string[]> = { "yea-or-nay": underTheDome, "among-nations": greatHall };

/** @return [string[]] a room's five drawings, back to front, each a whole SVG file */
export function drawRoom(show: string): string[] {
  return ROOMS[show]!().map((body, i) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${LAYERS[i]!.width} 900" width="${LAYERS[i]!.width}" height="900">${body}</svg>\n`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  for (const show of Object.keys(ROOMS)) {
    const folder = new URL(`../public/studios/${show}/`, import.meta.url);
    mkdirSync(folder, { recursive: true });
    drawRoom(show).forEach((svg, i) => { writeFileSync(new URL(`l${i}.svg`, folder), svg); console.log(`${show} l${i}: ${(svg.length / 1024).toFixed(0)} KB`); });
  }
}
