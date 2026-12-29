// Five of the studios' rooms: the tally room, the West wing, the old court chamber, the long gallery and the library in the
// crypt. Each returns its five layers, back to front (draw-studios.ts).
import { camera, CENTRE, dice, fade, glow, n, rect, skyline, steps } from "./studio-kit.ts";

const [C0, C1, C2, C3] = CENTRE as [number, number, number, number, number];
const SERIF = 'font-family="Newsreader, Georgia, serif"';

/** A screen on two legs, small in the room, with the show's name on it. */
const screen = (x: number, w: number, h: number, foot: number, ground: string, edge: string, inside: string) =>
  `${rect(x - w / 2 - 8, foot - h - 78, w + 16, h + 16, "#05070f", 'rx="5"')}${rect(x - w / 2, foot - h - 70, w, h, ground, `stroke="${edge}" stroke-width="2"`)}${inside}${rect(x - w / 2 + 14, foot - 62, 8, 62, "#05070f")}${rect(x + w / 2 - 22, foot - 62, 8, 62, "#05070f")}`;

/** A pier right beside the camera, too tall to see the ends of. */
const pier = (x: number, w: number, edge: string) => `${rect(x - w / 2, 0, w, 856, "url(#z)")}${rect(x + w / 2 - 5, 0, 3, 856, edge, 'opacity=".55"')}${rect(x - w / 2 - 34, 844, w + 68, 56, "#04060c", 'rx="6"')}`;
const near = (piers: number[], w: number, edge: string, cams: number[]) => `<defs>${fade("z", [[0, "#020308"], [0.75, "#080b18"], [1, "#151b33"]], true)}</defs>${piers.map((x) => pier(x, w, edge)).join("")}${cams.map((x) => camera(x, 190)).join("")}`;

/** Light falling straight down from somewhere above, one shaft at each place, and where it lands. */
const shafts = (xs: number[], half: number, spread: number, colour: string, strong: number, foot = 838) =>
  `<defs>${fade("l", [[0, colour, 0], [0.12, colour, strong], [1, colour, 0.01]])}${glow("e", colour, strong)}</defs>${xs.map((x) => `<path d="M${n(x - half)} 0H${n(x + half)}L${n(x + spread)} 880H${n(x - spread)}z" fill="url(#l)"/><ellipse cx="${n(x)}" cy="${foot}" rx="${n(spread * 0.9)}" ry="24" fill="url(#e)"/>`).join("")}`;
const dust = (roll: () => number, count: number, colour: string) => steps(0, count, 1).map(() => `<circle cx="${n(roll() * 5856)}" cy="${n(120 + roll() * 640)}" r="${n(0.8 + roll() * 1.5)}" fill="${colour}" opacity="${n(0.2 + roll() * 0.45)}"/>`).join("");
const tiles = (y: number, wide: number, line: string) => `${steps(0, 4800, wide).map((x) => `<path d="M${x} ${y}L${n(C1 + (x - C1) * 1.09)} 900" stroke="${line}" stroke-width="1.5" opacity=".5"/>`).join("")}${[24, 58, 106].map((d) => rect(0, y + d, 4800, 1.6, line, 'opacity=".5"')).join("")}`;

/** The Whip Count: boards with a light for every member, going up out of sight, and the number it takes. */
export function tallyRoom(): string[] {
  const roll = dice(218), FLOOR = 720, BAY = 340;
  const lights = (id: string, yes: number) => `<pattern id="${id}" width="128" height="160" patternUnits="userSpaceOnUse">${steps(0, 8, 1).flatMap((c) => steps(0, 10, 1).map((r) => { const v = roll(); return `<circle cx="${8 + c * 16}" cy="${8 + r * 16}" r="5" fill="${v < yes ? "#56e0c2" : v < 0.93 ? "#dfe9ee" : "#1c4d49"}"/>`; })).join("")}</pattern>`;
  const back = `<defs>${fade("a", [[0, "#0c4a4a"], [0.5, "#0a2a30"], [1, "#061318"]])}</defs>${rect(0, 0, 3000, 900, "url(#a)")}${steps(20, 3000, 96).map((x, i) => rect(x, 0, 40, 900, i % 2 ? "#0f3f42" : "#0b3035", 'opacity=".8"')).join("")}`;

  const HALF = 520, mids = [...steps(BAY / 2 - 120, C1 - HALF, BAY), ...steps(C1 + HALF + 80, 4800, BAY)];
  const board = (x: number, i: number) => `${rect(x - 92, -4, 184, 628, "#04161a", 'stroke="#2c8f80" stroke-width="3"')}${rect(x - 64, 0, 128, 608, `url(#t${i % 3})`)}`;
  const post = (x: number) => `${rect(x - 26, 0, 52, FLOOR, "url(#s)")}${rect(x - 3, 0, 6, FLOOR, "#0a2a30", 'opacity=".7"')}${rect(x - 38, FLOOR - 26, 76, 28, "#1b5a58", 'rx="4"')}`;
  const walk = (y: number) => `${rect(0, y, 4800, 9, "#1d6f69")}${rect(0, y - 30, 4800, 3, "#56e0c2", 'opacity=".65"')}${steps(0, 4800, 26).map((x) => rect(x, y - 30, 2, 30, "#56e0c2", 'opacity=".35"')).join("")}`;
  const hall = `<defs>${lights("t0", 0.62)}${lights("t1", 0.44)}${lights("t2", 0.54)}${fade("s", [[0, "#0b3035"], [0.4, "#2c8f80"], [0.62, "#175552"], [1, "#071d21"]], true)}${fade("f", [[0, "#0f3a3c"], [1, "#03090b"]])}${glow("g", "#56e0c2", 0.5)}</defs>`
    + mids.map(board).join("") + `<g opacity=".95">${walk(214)}${walk(432)}</g>` + [...mids.map((x) => x - BAY / 2), C1 - HALF, C1 + HALF, mids.at(-1)! + BAY / 2].map(post).join("")
    + `${rect(C1 - HALF + 26, 0, 2 * HALF - 52, FLOOR, "#051a1f")}${steps(-5, 6, 1).map((i) => rect(C1 + i * 88 - 2, 0, 4, FLOOR, "#0f3f42")).join("")}<ellipse cx="${C1}" cy="270" rx="440" ry="250" fill="url(#g)"/><g font-family="Barlow Condensed, Arial Narrow, sans-serif" font-weight="700" text-anchor="middle"><text x="${C1}" y="404" font-size="400" letter-spacing="6" fill="#56e0c2">218</text><text x="${C1 + 8}" y="482" font-size="54" letter-spacing="24" fill="#dfe9ee">TO PASS</text></g>${rect(C1 - 330, 520, 660, 16, "#10393b")}${rect(C1 - 330, 520, 404, 16, "#56e0c2")}`
    + rect(0, FLOOR, 4800, 180, "url(#f)") + tiles(FLOOR, 130, "#2c8f80");

  const set = `<g>${rect(C2 - 320, 772, 640, 11, "#56e0c2", 'rx="3" opacity=".85"')}${rect(C2 - 320, 783, 640, 17, "#062226")}${rect(C2 - 130, 704, 260, 14, "#eef6f6", 'rx="2"')}${rect(C2 - 118, 718, 236, 54, "#0a3238", 'stroke="#2c8f80" stroke-width="2"')}<circle cx="${C2}" cy="745" r="20" fill="#062226" stroke="#dfe9ee" stroke-width="2"/><path d="M${C2 - 9} 736v18M${C2 - 3} 736v18M${C2 + 3} 736v18M${C2 + 9} 736v18M${C2 - 14} 751l28-12" stroke="#dfe9ee" stroke-width="2.4"/>${[-1, 1].map((s) => `<g transform="translate(${C2 + s * 760} 0)">${rect(-52, 592, 104, 150, "#04161a", 'stroke="#56e0c2" stroke-width="2"')}${steps(0, 6, 1).map((r) => steps(0, 5, 1).map((c) => `<circle cx="${-34 + c * 17}" cy="${610 + r * 21}" r="5.4" fill="${roll() < 0.5 ? "#56e0c2" : "#24595a"}"/>`).join("")).join("")}${rect(-4, 742, 8, 36, "#04161a")}${rect(-26, 774, 52, 6, "#04161a")}</g>`).join("")}</g>`;
  const light = shafts(mids.map((x) => C3 + (x - C1) * 1.04 + 170), 60, 170, "#bff5e8", 0.16) + `<path d="M${C3 - 260} 0H${C3 + 260}L${C3 + 470} 880H${C3 - 470}z" fill="url(#l)"/>` + dust(roll, 70, "#bff5e8");
  return [back, hall, set, light, near([330, 1500, 5290, 6800], 190, "#56e0c2", [2560, 4090])];
}

/** Faithfully Executed: a white stair hall under a skylight, the orders hung high on its walls. */
export function westWing(): string[] {
  const roll = dice(45), FLOOR = 738, BAY = 420, HALF = 640;
  const sky = `<defs>${fade("a", [[0, "#dfe8fb"], [0.4, "#8fa3cf"], [1, "#2a3657"]])}</defs>${rect(0, 0, 3000, 900, "url(#a)")}${steps(0, 40, 1).map(() => `<ellipse cx="${n(roll() * 3000)}" cy="${n(20 + roll() * 200)}" rx="${n(60 + roll() * 150)}" ry="${n(12 + roll() * 22)}" fill="#fff" opacity="${n(0.12 + roll() * 0.25)}"/>`).join("")}`;

  // The skylight runs the length of the hall: glass between white bars, leaning back as it rises.
  const glass = `${steps(0, 4801, 100).map((x) => `<path d="M${x} 176L${n(C1 + (x - C1) * 0.86)} 0" stroke="#eef2fb" stroke-width="7"/>`).join("")}${[60, 118].map((y) => rect(0, y, 4800, 5, "#eef2fb")).join("")}`;
  const mids = [...steps(BAY / 2, C1 - HALF, BAY), ...steps(C1 + HALF + BAY / 2, 4800, BAY)];
  const pair = `<g id="p">${[-26, 26].map((d) => `${rect(d - 17, 232, 34, 188, "url(#s)")}${rect(d - 22, 220, 44, 13, "#f2f5fc")}${rect(d - 21, 420, 42, 10, "#dbe2f1")}${rect(d - 19, 486, 38, FLOOR - 510, "url(#s)")}${rect(d - 24, 474, 48, 13, "#f2f5fc")}${rect(d - 24, FLOOR - 26, 48, 26, "#c5cfe4")}`).join("")}</g>`;
  const order = `<g id="o">${rect(-47, 0, 94, 122, "#b99b56")}${rect(-41, 6, 82, 110, "#f3ecd8")}${steps(0, 7, 1).map((i) => rect(-28, 20 + i * 11, i % 3 === 2 ? 38 : 56, 3, "#6f6a5c")).join("")}<circle cx="22" cy="98" r="8" fill="#b0383c"/></g>`;
  const rail = (from: number, to: number, y: number) => `${rect(from, y, to - from, 8, "#f2f5fc")}${rect(from, y + 40, to - from, 10, "#dbe2f1")}${steps(from + 6, to, 18).map((x) => rect(x, y + 8, 6, 32, "#c5cfe4")).join("")}`;
  const flight = (s: 1 | -1) => `${steps(0, 18, 1).map((i) => rect(s > 0 ? C1 + 150 + i * 24 : C1 - 150 - (i + 1) * 24, 474 + i * 14.7, 24, 264 - i * 14.7, i % 2 ? "#b9c4dc" : "#c9d2e6")).join("")}<path d="M${C1 + s * 150} 430L${C1 + s * 586} 694" stroke="#f2f5fc" stroke-width="9"/>${steps(0, 24, 1).map((i) => rect(C1 + s * (156 + i * 18) - 2.5, 436 + i * 11, 5, 38, "#dfe5f2")).join("")}`;
  const hall = `<defs>${fade("w", [[0, "#8796bd"], [0.3, "#5d6d97"], [1, "#2c3859"]])}${fade("s", [[0, "#a9b5d2"], [0.35, "#fbfcff"], [0.65, "#cdd6e9"], [1, "#7a88ad"]], true)}${fade("f", [[0, "#5a688f"], [1, "#0a0e1c"]])}${fade("d", [[0, "#e9eefb"], [1, "#7f8db2"]])}${pair}${order}</defs>${rect(0, 176, 4800, FLOOR - 176, "url(#w)")}${glass}${rect(0, 170, 4800, 22, "#eef2fb")}${rect(0, 192, 4800, 8, "#a9b5d2")}`
    + mids.map((x) => `${rect(x - 104, 498, 208, FLOOR - 498, "#1c2542")}<path d="M${x - 92} ${FLOOR}V566a92 58 0 0 1 184 0V${FLOOR}z" fill="#26315a"/>${rect(x - 104, 226, 208, 194, "#3c496f")}<use href="#o" x="${x - 58}" y="258"/><use href="#o" x="${x + 58}" y="258"/>`).join("")
    + rail(0, C1 - HALF + 60, 424) + rail(C1 + HALF - 60, 4800, 424) + rect(0, 474, C1 - HALF + 60, 14, "#eef2fb") + rect(C1 + HALF - 60, 474, 4800 - C1 - HALF + 60, 14, "#eef2fb")
    + [...mids.flatMap((x) => [x - BAY / 2]), C1 - HALF, C1 + HALF, 4800].map((x) => `<use href="#p" x="${n(x)}"/>`).join("")
    + `<path d="M${C1 - 150} 474V300a150 104 0 0 1 300 0V474z" fill="#1c2542" stroke="#eef2fb" stroke-width="12"/><path d="M${C1 - 84} 474V318a84 66 0 0 1 168 0V474z" fill="url(#d)"/>${rect(C1 - 3, 252, 6, 222, "#8f9cc0")}${flight(-1)}${flight(1)}${rect(C1 - 150, 474, 300, 264, "#aab6d0")}${steps(0, 9, 1).map((i) => rect(C1 - 74 - i * 6, 474 + i * 29.4, 148 + i * 12, 29.4, i % 2 ? "#24345f" : "#2c3f72")).join("")}`
    + rect(0, FLOOR, 4800, 162, "url(#f)") + tiles(FLOOR, 140, "#a9b5d2");

  const name = `<text x="${C2}" y="585" text-anchor="middle" font-size="54" fill="#f2f5fc" font-family="Pinyon Script, Snell Roundhand, cursive">Faithfully</text><text x="${C2 + 5}" y="620" text-anchor="middle" font-size="17" letter-spacing="10" fill="#b8c2dc" ${SERIF}>EXECUTED</text>`;
  const set = `<defs>${fade("p", [[0, "#26345f"], [1, "#0b1020"]])}${glow("g", "#ffeec2", 0.5)}</defs>${screen(C2, 290, 140, 740, "url(#p)", "#e6eaf4", name)}${rect(C2 - 160, 722, 320, 14, "#6b4527", 'rx="2"')}${rect(C2 - 150, 736, 300, 62, "#4a2f1b")}${[-98, 0, 98].map((d) => rect(C2 + d - 42, 744, 84, 46, "none", 'stroke="#7c5533" stroke-width="2"')).join("")}<circle cx="${C2 - 118}" cy="700" r="70" fill="url(#g)"/><path d="M${C2 - 136} 700l9-24h18l9 24z" fill="#fff4d6"/>${rect(C2 - 120, 700, 4, 22, "#c9a35a")}${rect(C2 - 40, 717, 60, 5, "#f3ecd8")}<path d="M${C2 + 112} 722q-4-30 16-46q2 26-10 46" fill="#eef2fb"/>${rect(C2 + 102, 710, 18, 12, "#1c2542")}`;
  const light = shafts(steps(260, 5856, 420), 70, 210, "#f4f7ff", 0.2) + dust(roll, 80, "#ffffff");
  return [sky, hall, set, light, near([330, 1500, 5290, 6800], 200, "#e6eaf4", [2560, 4090])];
}

/** So Ordered: the old court's half dome, ribbed like an open umbrella over the bench. */
export function courtChamber(): string[] {
  const roll = dice(9), FLOOR = 744, HALF = 1180, BAY = 405, HUB = 566;
  const back = `<defs>${fade("a", [[0, "#1c1420"], [0.6, "#4a3318"], [1, "#1a1210"]])}</defs>${rect(0, 0, 3000, 900, "url(#a)")}${skyline(3000, 640, 90, "#1c1420", "#ffd27a", roll)}`;

  const at = (deg: number, rx: number, ry: number) => { const t = (deg * Math.PI) / 180; return [C1 + rx * Math.cos(t), HUB - ry * Math.sin(t)] as const; };
  const LOBES = 13, lobe = 180 / LOBES;
  const panels = steps(0, LOBES, 1).map((i) => { const [x1, y1] = at(i * lobe, 1130, 520), [x2, y2] = at((i + 1) * lobe, 1130, 520), [mx, my] = at((i + 0.5) * lobe, 1218, 566); return `<path d="M${C1} ${HUB}L${n(x1)} ${n(y1)}Q${n(mx)} ${n(my)} ${n(x2)} ${n(y2)}z" fill="${i % 2 ? "#5b431f" : "#6d5227"}" stroke="#e2b654" stroke-width="4"/>${[0.36, 0.58, 0.8].map((k) => { const [a, b] = at(i * lobe + 2.4, 1130 * k, 520 * k), [c, d] = at((i + 1) * lobe - 2.4, 1130 * k, 520 * k), [q, r] = at((i + 0.5) * lobe, 1190 * k, 548 * k); return `<path d="M${n(a)} ${n(b)}Q${n(q)} ${n(r)} ${n(c)} ${n(d)}" fill="none" stroke="#c4984a" stroke-width="2.6" opacity=".8"/>`; }).join("")}`; }).join("");
  const mids = [...steps(BAY / 2, C1 - HALF, BAY), ...steps(C1 + HALF + BAY / 2, 4800, BAY)];
  const drape = (x: number, w: number, top: number) => `${steps(0, 8, 1).map((i) => rect(x - w / 2 + (i * w) / 8, top, w / 8, FLOOR - top, i % 2 ? "#5a1722" : "#7a2230")).join("")}<path d="M${x - w / 2} ${top}h${w}v26q${-w / 2} 60 ${-w} 0z" fill="#8c2a39"/><path d="M${x - w / 2} ${top + 26}q${w / 2} 60 ${w} 0" fill="none" stroke="#e2b654" stroke-width="4"/>`;
  const column = `<g id="k">${rect(-27, 300, 54, FLOOR - 330, "url(#s)")}<path d="M-42 262h84l-14 28h-56z" fill="#c4984a"/>${rect(-32, 290, 64, 11, "#e2b654")}${rect(-38, FLOOR - 30, 76, 14, "#c4984a", 'rx="5"')}${rect(-46, FLOOR - 16, 92, 18, "#5b431f")}</g>`;
  const hall = `<defs>${fade("w", [[0, "#2c1f26"], [1, "#1a1318"]])}${fade("s", [[0, "#3a2a18"], [0.4, "#8a6a38"], [0.65, "#5b431f"], [1, "#241a10"]], true)}${fade("f", [[0, "#3a2820"], [1, "#080506"]])}${glow("g", "#ffdf94", 0.85)}${column}</defs>${rect(0, 0, 4800, FLOOR, "url(#w)")}`
    + mids.map((x) => `<path d="M${x - 138} ${FLOOR}V470a138 150 0 0 1 276 0V${FLOOR}z" fill="#0d090c" stroke="#8a6a38" stroke-width="9"/>${drape(x, 212, 470)}<path d="M${x - 150} 214a150 150 0 0 1 300 0" fill="none" stroke="#5b431f" stroke-width="7"/><path d="M${x - 96} 214a96 96 0 0 1 192 0z" fill="#e8b95a" opacity=".5"/>`).join("") + rect(0, 214, 4800, 14, "#8a6a38") + rect(0, 228, 4800, 34, "#3a2a18") + rect(0, 258, 4800, 5, "#e2b654")
    + `<path d="M${C1 - 1240} ${FLOOR}V${HUB}a1240 592 0 0 1 2480 0V${FLOOR}z" fill="#120c10"/>${panels}<ellipse cx="${C1}" cy="${HUB}" rx="560" ry="250" fill="url(#g)"/><path d="M${C1 - 1160} ${HUB}a1160 540 0 0 1 2320 0" fill="none" stroke="#8a6a38" stroke-width="52"/>`
    + `${rect(C1 - 1130, HUB, 2260, FLOOR - HUB, "#1d1419")}${rect(C1 - 1130, HUB - 6, 2260, 16, "#c4984a")}${steps(-3, 4, 1).filter((i) => i).map((i) => `<path d="M${C1 + i * 300 - 82} ${FLOOR}V${HUB + 84}a82 58 0 0 1 164 0V${FLOOR}z" fill="#0d090c" stroke="#c4984a" stroke-width="5"/>`).join("")}${drape(C1, 330, HUB + 10)}`
    + [...mids.map((x) => x - BAY / 2), C1 - HALF - 40, C1 + HALF + 40, 4800].map((x) => `<use href="#k" x="${n(x)}"/>`).join("") + rect(0, FLOOR, 4800, 156, "url(#f)") + tiles(FLOOR, 130, "#8a6a38");

  const set = `<defs>${fade("b", [[0, "#5a3a22"], [1, "#2c1b12"]])}<g id="chair"><path d="M-17 0v-44q0-14 17-14t17 14V0z" fill="#23161a" stroke="#8a6a38" stroke-width="2"/></g></defs><path d="M${C2 - 430} 800V734q430-34 860 0v66z" fill="url(#b)"/><path d="M${C2 - 440} 736q440-36 880 0" fill="none" stroke="#e2b654" stroke-width="6"/>${steps(-4, 5, 1).map((i) => `<use href="#chair" x="${C2 + i * 88}" y="${n(724 + i * i * 0.6)}"/>`).join("")}${steps(-4, 5, 1).map((i) => rect(C2 + i * 88 - 34, 752 + i * i * 0.5, 68, 36, "none", 'stroke="#8a6a38" stroke-width="2"')).join("")}<g transform="translate(${C2 + 640} 0)">${rect(-118, 566, 236, 112, "#0d090c", 'stroke="#e2b654" stroke-width="2"')}<text x="1" y="616" text-anchor="middle" font-size="25" letter-spacing="3" font-weight="600" fill="#e2b654" font-family="Cinzel, Georgia, serif">SO ORDERED</text>${rect(-66, 634, 132, 3, "#c4984a")}${rect(-66, 646, 88, 3, "#8a6a38")}${rect(-4, 678, 8, 112, "#0d090c")}</g><g transform="translate(${C2 - 640} 0)">${rect(-26, 726, 52, 72, "#3a2417", 'stroke="#8a6a38" stroke-width="2"')}${rect(-34, 716, 68, 11, "#6b4527")}<circle cx="-8" cy="708" r="4.5" fill="#f4f1e8"/><circle cx="8" cy="708" r="4.5" fill="#e5484d"/></g>`;
  const light = `${shafts(mids.map((x) => C3 + (x - C1) * 1.04), 50, 170, "#ffdf94", 0.13)}<path d="M${C3 - 700} 560H${C3 + 700}L${C3 + 900} 880H${C3 - 900}z" fill="url(#q)"/><defs>${fade("q", [[0, "#ffdf94", 0.2], [1, "#ffdf94", 0]])}</defs>${dust(roll, 80, "#ffdf94")}`;
  return [back, hall, set, light, near([330, 1500, 5290, 6800], 200, "#e2b654", [2560, 4090])];
}

const PLACES = ["AL", "AK", "AZ", "AR", "CA", "CO", "CT", "DE", "DC", "FL", "GA", "HI", "ID", "IL", "IN", "IA", "KS", "KY", "LA", "ME", "MD", "MA", "MI", "MN", "MS", "MO", "MT", "NE",
  "NV", "NH", "NJ", "NM", "NY", "NC", "ND", "OH", "OK", "OR", "PA", "RI", "SC", "SD", "TN", "TX", "UT", "VT", "VA", "WA", "WV", "WI", "WY", "AS", "GU", "MP", "PR", "VI"];

/** The Several States: a gallery with one tall bay for each state, the District and the territories, every bay the same. */
export function longGallery(): string[] {
  const roll = dice(56), FLOOR = 736, WIDE = 4800 / PLACES.length;
  const back = `<defs>${fade("a", [[0, "#2c2358"], [0.55, "#7d63c8"], [0.8, "#e2b9d8"], [1, "#3a2f66"]])}</defs>${rect(0, 0, 3000, 900, "url(#a)")}${skyline(3000, 690, 120, "#2a2150", "#ffe3f2", roll)}`;

  const bay = `<g id="bay"><path d="M-30 668V256a30 34 0 0 1 60 0V668z" fill="#b49cff" opacity=".13"/><path d="M-32 668V256a32 36 0 0 1 64 0V668" fill="none" stroke="#9c86e6" stroke-width="4"/>${rect(-1.5, 224, 3, 444, "#241c49")}${steps(292, 660, 62).map((y) => rect(-30, y, 60, 3, "#241c49")).join("")}${rect(-37, 668, 74, 9, "#7d63c8")}${rect(-30, 677, 60, 40, "#1c1638", 'stroke="#5b4a9c" stroke-width="1.6"')}${rect(-43, 176, 8, FLOOR - 176, "url(#s)")}${rect(35, 176, 8, FLOOR - 176, "url(#s)")}<circle cy="196" r="4" fill="#ffe9c8"/></g>`;
  const walls = `M0 176H4800V${FLOOR}H0z${PLACES.map((_, i) => { const x = n((i + 0.5) * WIDE); return `M${n(Number(x) - 30)} 668V256a30 34 0 0 1 60 0V668z`; }).join("")}`;
  // The vault: one rib over every fourth bay, springing from both sides and crossing overhead.
  const ribs = steps(0, 15, 1).map((i) => { const x = i * WIDE * 4; return `<path d="M${n(x)} 176C${n(x)} 60 ${n(x + WIDE * 2)} 6 ${n(x + WIDE * 4)}-40M${n(x)} 176C${n(x)} 60 ${n(x - WIDE * 2)} 6 ${n(x - WIDE * 4)}-40" fill="none" stroke="#7d63c8" stroke-width="7"/><circle cx="${n(x + WIDE * 2)}" cy="27" r="9" fill="#b49cff"/>`; }).join("");
  const hall = `<defs>${fade("w", [[0, "#30265e"], [1, "#1a1436"]])}${fade("v", [[0, "#120e28"], [1, "#2a2154"]])}${fade("s", [[0, "#3d3178"], [0.45, "#b49cff"], [1, "#2a2154"]], true)}${fade("f", [[0, "#33285f"], [1, "#07050f"]])}${bay}</defs>${rect(0, 0, 4800, 176, "url(#v)")}${ribs}<path d="${walls}" fill="url(#w)" fill-rule="evenodd"/>${PLACES.map((_, i) => `<use href="#bay" x="${n((i + 0.5) * WIDE)}"/>`).join("")}${rect(0, 166, 4800, 14, "#7d63c8")}${rect(0, 180, 4800, 3, "#d9ccff")}`
    + `<g font-family="Besley, Georgia, serif" font-weight="700" font-size="25" text-anchor="middle" fill="#e6dcff">${PLACES.map((p, i) => `<text x="${n((i + 0.5) * WIDE)}" y="706">${p}</text>`).join("")}</g>${rect(0, FLOOR, 4800, 164, "url(#f)")}${tiles(FLOOR, 171.4, "#7d63c8")}${PLACES.map((_, i) => `<ellipse cx="${n((i + 0.5) * WIDE)}" cy="${FLOOR + 18}" rx="24" ry="5" fill="#d9ccff" opacity=".28"/>`).join("")}`;

  const roof = steps(0, 5, 1).flatMap((r) => steps(0, 10, 1).filter((c) => !(r === 0 && c > 7) && !(r === 4 && (c < 2 || c > 6))).map((c) => rect(C2 - 52 + c * 10.6, 750 + r * 7.4, 8.4, 5.6, roll() < 0.45 ? "#b49cff" : "#5b4a9c"))).join("");
  const name = `<text x="${C2 + 3}" y="562" text-anchor="middle" font-size="16" letter-spacing="7" fill="#b49cff" font-family="Besley, Georgia, serif">THE SEVERAL</text><text x="${C2}" y="622" text-anchor="middle" font-size="60" font-weight="800" fill="#f1ecff" font-family="Besley, Georgia, serif">States</text>`;
  const set = `<defs>${fade("p", [[0, "#3a2c78"], [1, "#130e2a"]])}</defs>${screen(C2, 280, 140, 740, "url(#p)", "#b49cff", name)}${rect(C2 - 330, 774, 660, 10, "#b49cff", 'rx="3" opacity=".85"')}${rect(C2 - 330, 784, 660, 16, "#130e2a")}${rect(C2 - 136, 718, 272, 13, "#f1ecff", 'rx="2"')}${rect(C2 - 124, 731, 248, 43, "#1c1638", 'stroke="#5b4a9c" stroke-width="2"')}<g transform="translate(0 -12)">${roof}</g>`;
  const light = shafts(steps(120, 5856, 366), 26, 120, "#efe4ff", 0.2) + dust(roll, 80, "#efe4ff");
  return [back, hall, set, light, near([330, 1500, 5290, 6800], 170, "#b49cff", [2560, 4090])];
}

/** In Congress Assembled: the crypt, its heavy round arches one inside another, shelves up to the vault, and one shaft of light. */
export function crypt(): string[] {
  const roll = dice(1789), FLOOR = 752, BAY = 640, HALF = 720;
  const back = `<defs>${fade("a", [[0, "#0b0a10"], [0.7, "#3a2f1c"], [1, "#15110c"]])}${glow("g", "#ffe6a8", 0.5)}</defs>${rect(0, 0, 3000, 900, "url(#a)")}${steps(120, 3000, 230).map((x) => `<path d="M${x - 92} 760V470a92 92 0 0 1 184 0V760z" fill="#0b0a10" stroke="#4e4127" stroke-width="12"/><ellipse cx="${x}" cy="640" rx="60" ry="90" fill="url(#g)" opacity=".4"/>`).join("")}`;

  const COVERS = ["#6b3b2a", "#8a6a38", "#3b4a5e", "#59402a", "#7a2f2f", "#a08a54", "#2f4a42", "#4a3a52"];
  const shelf = (id: string) => { let x = 2, books = ""; while (x < 236) { const w = 7 + roll() * 13, h = 30 + roll() * 20; books += rect(x, 56 - h, w, h, COVERS[Math.floor(roll() * COVERS.length)]!); if (roll() < 0.35) books += rect(x + 1, 56 - h + 7, w - 2, 2.4, "#e2cf9a"); x += w + (roll() < 0.12 ? 10 : 1); } return `<pattern id="${id}" width="240" height="62" patternUnits="userSpaceOnUse"><rect width="240" height="62" fill="#120e0b"/>${books}<rect y="56" width="240" height="6" fill="#5b4527"/></pattern>`; };
  const ring = (x: number, r: number, y: number, w: number, fill: string) => `<path d="M${x - r} ${FLOOR}V${y}a${r} ${r} 0 0 1 ${2 * r} 0V${FLOOR}" fill="none" stroke="${fill}" stroke-width="${w}"/>`;
  const stones = (x: number, r: number, y: number) => steps(1, 12, 1).map((i) => { const t = (Math.PI * i) / 12; return `<path d="M${n(x + Math.cos(t) * (r - 26))} ${n(y - Math.sin(t) * (r - 26))}L${n(x + Math.cos(t) * (r + 26))} ${n(y - Math.sin(t) * (r + 26))}" stroke="#2a2318" stroke-width="4"/>`; }).join("");
  const mids = [...steps(BAY / 2 - 240, C1 - HALF, BAY), ...steps(C1 + HALF + BAY / 2, 4800, BAY)];
  const alcove = (x: number, i: number) => `<path d="M${x - 236} ${FLOOR}V346a236 236 0 0 1 472 0V${FLOOR}z" fill="url(#k${i % 2})"/><path d="M${x - 236} ${FLOOR}V346a236 236 0 0 1 472 0V${FLOOR}z" fill="url(#h)"/>${rect(x - 7, 112, 14, FLOOR - 112, "#5b4527")}${ring(x, 262, 346, 52, "#6e5f41")}${stones(x, 262, 346)}${ring(x, 236, 346, 5, "#c9b57e")}<path d="M${x + 60} ${FLOOR}l44-520" stroke="#8a6a38" stroke-width="6"/><path d="M${x + 92} ${FLOOR}l44-520" stroke="#8a6a38" stroke-width="6"/>${steps(0, 15, 1).map((k) => `<path d="M${n(x + 63 + k * 2.9)} ${n(FLOOR - 34 - k * 34)}h32" stroke="#8a6a38" stroke-width="4"/>`).join("")}`;
  // The middle: arches one inside another, each lower, down to a small lit door with the sign nobody has seen switched off.
  const nest = [[640, 640], [520, 604], [408, 574], [306, 552], [214, 540]] as const;
  const middle = nest.map(([r, y], i) => `<path d="M${C1 - r} ${FLOOR}V${y}a${r} ${n(r * 0.92)} 0 0 1 ${2 * r} 0V${FLOOR}z" fill="${["#6e5f41", "#54482f", "#403622", "#2e2718", "#1d180f"][i]}" stroke="#c9b57e" stroke-width="${5 - i * 0.6}"/>`).join("")
    + `<path d="M${C1 - 60} ${FLOOR}V640a60 56 0 0 1 120 0V${FLOOR}z" fill="#0d0a07" stroke="#c9b57e" stroke-width="4"/>${rect(C1 - 1.5, 590, 3, FLOOR - 590, "#5b4527")}<ellipse cx="${C1}" cy="556" rx="120" ry="52" fill="url(#o)"/>${rect(C1 - 46, 540, 92, 30, "#f7e6b4", 'rx="4"')}<text x="${C1 + 2}" y="562" text-anchor="middle" font-size="19" letter-spacing="3" font-weight="700" fill="#6b1f1f" ${SERIF}>ON AIR</text>`;
  const hall = `<defs>${shelf("k0")}${shelf("k1")}${fade("w", [[0, "#2a241a"], [1, "#1b1610"]])}${fade("h", [[0, "#080604", 0.66], [0.5, "#080604", 0.12], [1, "#080604", 0.42]])}${fade("f", [[0, "#3a311f"], [1, "#070504"]])}${glow("o", "#ffe6a8", 0.9)}</defs>${rect(0, 0, 4800, FLOOR, "url(#w)")}${steps(0, 19, 1).map((r) => steps((r % 2) * 60 - 60, 4800, 120).map((x) => rect(x + 2, r * 40 + 2, 116, 36, r % 3 ? "#2f281c" : "#342c1f")).join("")).join("")}`
    + mids.map(alcove).join("") + [...mids.map((x) => x + BAY / 2), mids[0]! - BAY / 2].filter((x) => Math.abs(x - C1) > 500).map((x) => `${rect(x - 52, 420, 104, FLOOR - 420, "#4e4330")}${rect(x - 66, 392, 132, 30, "#7d6e4c")}${rect(x - 64, FLOOR - 30, 128, 30, "#7d6e4c")}`).join("") + middle + rect(0, FLOOR, 4800, 148, "url(#f)") + tiles(FLOOR, 120, "#8a7748");

  const name = `<text x="${C2}" y="590" text-anchor="middle" font-size="43" font-style="italic" fill="#eadfc0" font-family="Old Standard TT, Georgia, serif">In Congress</text><text x="${C2 + 5}" y="622" text-anchor="middle" font-size="16" letter-spacing="9" fill="#c9b57e" ${SERIF}>ASSEMBLED</text>`;
  const set = `<defs>${fade("p", [[0, "#5a4a24"], [1, "#17120a"]])}${glow("g", "#ffe6a8", 0.75)}</defs><g transform="translate(-560 0)">${screen(C2, 270, 130, 744, "url(#p)", "#eadfc0", name)}</g><g transform="translate(-560 0)">${rect(C2 - 120, 738, 240, 12, "#6b4527", 'rx="2"')}${rect(C2 - 108, 750, 10, 48, "#4a2f1b")}${rect(C2 + 98, 750, 10, 48, "#4a2f1b")}<path d="M${C2 - 82} 714h44l-8-14h-28z" fill="#2f7a55"/>${rect(C2 - 62, 714, 4, 24, "#c9a35a")}${rect(C2 + 6, 732, 60, 6, "#f3ecd8")}</g>`
    + `<g transform="translate(520 0)"><ellipse cx="${C2}" cy="690" rx="190" ry="110" fill="url(#g)"/>${rect(C2 - 74, 640, 148, 86, "#cfe0e8", 'opacity=".14" stroke="#f7e6b4" stroke-width="2"')}<path d="M${C2 - 56} 718l9-62h94l9 62z" fill="#f3ecd8"/>${steps(0, 6, 1).map((i) => rect(C2 - 34, 666 + i * 8, i === 5 ? 40 : 68, 2.6, "#6f6a5c")).join("")}${rect(C2 - 62, 726, 124, 72, "#3a2c18", 'stroke="#8a6a38" stroke-width="2"')}</g>`;
  const doc = C3 + 566;
  const light = `<defs>${fade("l", [[0, "#ffeec2", 0], [0.1, "#ffeec2", 0.55], [1, "#ffeec2", 0.03]])}${glow("e", "#ffeec2", 0.5)}</defs><path d="M${doc - 330} 0H${doc - 230}L${doc + 190} 880H${doc - 170}z" fill="url(#l)"/><ellipse cx="${doc + 6}" cy="838" rx="220" ry="28" fill="url(#e)"/>${steps(0, 90, 1).map(() => { const k = roll(); return `<circle cx="${n(doc - 280 + k * 280 + (roll() - 0.5) * (90 + k * 240))}" cy="${n(60 + k * 720)}" r="${n(0.8 + roll() * 1.7)}" fill="#ffeec2" opacity="${n(0.3 + roll() * 0.5)}"/>`; }).join("")}`;
  return [back, hall, set, light, near([330, 1500, 5290, 6800], 260, "#c9b57e", [2560])];
}
