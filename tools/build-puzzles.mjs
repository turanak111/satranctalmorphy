// Lichess bulmaca veritabanını (CC0) akış halinde okuyup Tal Akademisi'nin motif ve açılış kovalarına ayırır.
// Kullanım: node build-puzzles.mjs <lichess_db_puzzle.csv.zst> <çıktı.json> [--stats]
import fs from "node:fs";
import zlib from "node:zlib";
import readline from "node:readline";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { Chess } = require("chess.js");

const [src, out, flag] = process.argv.slice(2);
const STATS = flag === "--stats";

// Motif kovaları: id -> {test(p), max}
// p: {id, fen, moves[], rating, pop, plays, themes:Set, tags:[], first:{piece,from,to,captured,san}, line:[verbose]}
const isMate = p => [...p.themes].some(t => t.startsWith("mateIn") || t === "mate");
const MOTIFS = {
  warmup:   { max: 60, lo: 700, hi: 1300, test: p => p.themes.has("mateIn1") || p.themes.has("mateIn2") },
  greek:    { max: 35, test: p => p.first.piece === "b" && /h[27]/.test(p.first.to) && p.first.captured && p.first.san.includes("+") },
  hfile:    { max: 35, test: p => p.themes.has("kingsideAttack") && p.solver.some(m => "rq".includes(m.piece) && m.to[0] === "h" && m.san.includes("+")) },
  storm:    { max: 30, test: p => p.themes.has("kingsideAttack") && p.first.piece === "p" && "fgh".includes(p.first.from[0]) },
  bishops:  { max: 25, test: p => p.themes.has("doubleBishopMate") || p.themes.has("bodenMate") },
  knight:   { max: 35, test: p => p.themes.has("sacrifice") && p.first.piece === "n" && p.themes.has("kingsideAttack") },
  exchange: { max: 30, test: p => p.themes.has("sacrifice") && p.first.piece === "r" && p.first.captured && "nb".includes(p.first.captured) },
  defender: { max: 35, test: p => p.themes.has("capturingDefender") || (p.themes.has("deflection") && p.themes.has("kingsideAttack")) },
  patterns: { max: 40, test: p => ["anastasiaMate", "arabianMate", "smotheredMate", "hookMate"].some(t => p.themes.has(t)) },
  backrank: { max: 30, test: p => p.themes.has("backRankMate") },
  f7:       { max: 35, test: p => p.themes.has("attackingF2F7") },
  queen:    { max: 35, test: p => isMate(p) && p.first.piece === "q" && p.line[2] && p.line[2].to === p.first.to && p.line[2].captured === "q" },
  spec:     { max: 30, test: p => p.themes.has("sacrifice") && p.themes.has("kingsideAttack") && !isMate(p) && p.solver.length >= 3 },
};
// Açılış kovaları: id -> {tags:[prefix], solver:'w'|'b'}
const OPENINGS = {
  evans:     { tags: ["Italian_Game_Evans_Gambit", "Italian_Game_Evans_Gambit_Declined", "Italian_Game_Evans_Gambit_Accepted"], solver: "w", max: 25 },
  twoKnW:    { tags: ["Italian_Game_Two_Knights_Defense", "Italian_Game_Two_Knights_Defense_Knight_Attack", "Italian_Game_Two_Knights_Defense_Fried_Liver_Attack", "Italian_Game_Two_Knights_Defense_Traxler_Counterattack"], solver: "w", max: 25 },
  grandPrix: { tags: ["Sicilian_Defense_Grand_Prix_Attack", "Sicilian_Defense_McDonnell_Attack", "Sicilian_Defense_Closed"], solver: "w", max: 25 },
  frenchAdv: { tags: ["French_Defense_Advance_Variation"], solver: "w", max: 20 },
  caroAdv:   { tags: ["Caro-Kann_Defense_Advance_Variation"], solver: "w", max: 20 },
  scandi:    { tags: ["Scandinavian_Defense"], solver: "w", max: 15 },
  pirc:      { tags: ["Pirc_Defense", "Modern_Defense"], solver: "w", max: 15 },
  twoKnB:    { tags: ["Italian_Game_Two_Knights_Defense"], solver: "b", max: 25 },
  kid:       { tags: ["Kings_Indian_Defense"], solver: "b", max: 25 },
};

// Morphy kovaları: açılışlardan SONRA seçilir, böylece önceki seçimler değişmez.
// p.pos: rakibin ilk hamlesinden sonraki tahta (çözücünün göreceği pozisyon)
const HOME = { w: { n: ["b1", "g1"], b: ["c1", "f1"] }, b: { n: ["b8", "g8"], b: ["c8", "f8"] } };
const sqPiece = (board, sq) => board[8 - +sq[1]]["abcdefgh".indexOf(sq[0])];
const undeveloped = (board, c) => ["n", "b"].reduce((a, t) => a + HOME[c][t].filter(sq => { const x = sqPiece(board, sq); return x && x.color === c && x.type === t; }).length, 0);
const kingSq = (board, c) => { for (let r = 0; r < 8; r++) for (let f = 0; f < 8; f++) { const x = board[r][f]; if (x && x.type === "k" && x.color === c) return "abcdefgh"[f] + (8 - r); } };
const moveNo = p => +p.fen.split(" ")[5];
const LATE = {
  center:  { max: 30, test: p => { const d = p.solverColor === "w" ? "b" : "w"; const k = kingSq(p.pos, d); const home = d === "w" ? "12" : "87"; return moveNo(p) <= 14 && "def".includes(k[0]) && home.includes(k[1]) && (isMate(p) || p.themes.has("exposedKing")) && p.solver.some(m => m.san.includes("+")); } },
  develop: { max: 30, test: p => { const d = p.solverColor === "w" ? "b" : "w"; const du = undeveloped(p.pos, d), su = undeveloped(p.pos, p.solverColor); return moveNo(p) <= 16 && du >= 2 && su <= du - 2 && (isMate(p) || p.themes.has("crushing")) && !p.themes.has("endgame"); } },
};
const buckets = Object.fromEntries([...Object.keys(MOTIFS), ...Object.keys(OPENINGS), ...Object.keys(LATE)].map(k => [k, []]));
const tagCount = new Map();
let n = 0, cand = 0;
const used = new Set();

function analyse(row) {
  const [id, fen, movesStr, rating, rd, pop, plays, themesStr, url, tagsStr = ""] = row;
  const ch = new Chess(fen);
  const uci = movesStr.split(" ");
  const line = [];
  for (const u of uci) {
    const m = ch.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] });
    if (!m) return null;
    line.push(m);
  }
  const c0 = new Chess(fen); c0.move({ from: uci[0].slice(0, 2), to: uci[0].slice(2, 4), promotion: uci[0][4] });
  return {
    pos: c0.board(),
    id, fen, uci, rating: +rating, pop: +pop, plays: +plays,
    themes: new Set(themesStr.split(" ")), tags: tagsStr ? tagsStr.split(" ") : [],
    line, first: line[1], solver: line.filter((_, i) => i % 2 === 1),
    solverColor: fen.split(" ")[1] === "w" ? "b" : "w",
  };
}

// Lichess dosyası çok sayıda zstd çerçevesi ve aralarında "skippable" çerçeveler içeriyor.
// Node'un çözücüsü skippable çerçeveleri tanımadığı için çerçeveleri kendimiz ayırıp yalnızca veri çerçevelerini veriyoruz.
function* dataFrames(buf) {
  let o = 0;
  while (o + 8 <= buf.length) {
    const magic = buf.readUInt32LE(o);
    if ((magic & 0xFFFFFFF0) === 0x184D2A50) { o += 8 + buf.readUInt32LE(o + 4); continue; }
    if (magic !== 0xFD2FB528) throw new Error("bilinmeyen çerçeve @" + o);
    const fhd = buf[o + 4];
    const single = (fhd >> 5) & 1, fcsFlag = fhd >> 6, did = fhd & 3, csum = (fhd >> 2) & 1;
    let p = o + 5 + (single ? 0 : 1) + [0, 1, 2, 4][did] + [single ? 1 : 0, 2, 4, 8][fcsFlag];
    for (;;) {
      const bh = buf[p] | (buf[p + 1] << 8) | (buf[p + 2] << 16);
      const last = bh & 1, type = (bh >> 1) & 3, size = bh >>> 3;
      p += 3 + (type === 1 ? 1 : size);
      if (last) break;
    }
    if (csum) p += 4;
    yield buf.subarray(o, p);
    o = p;
  }
}
const { Readable } = await import("node:stream");
const dec = zlib.createZstdDecompress();
const input = Readable.from(dataFrames(fs.readFileSync(src))).pipe(dec);
const rl = readline.createInterface({ input, crlfDelay: Infinity });
for await (const lineStr of rl) {
  if (n++ === 0) continue; // başlık
  const row = lineStr.split(",");
  const rating = +row[3], rd = +row[4], pop = +row[5], plays = +row[6];
  if (pop < 88 || plays < 800 || rd > 85) continue;
  if (STATS && row[9]) for (const t of row[9].split(" ")) tagCount.set(t, (tagCount.get(t) || 0) + 1);
  const inMain = rating >= 1150 && rating <= 1950;
  const inWarm = rating >= 700 && rating <= 1300;
  if (!inMain && !inWarm) continue;
  let p = null;
  const get = () => (p ??= analyse(row));
  for (const [k, m] of Object.entries(MOTIFS)) {
    if (buckets[k].length >= m.max * 6) continue; // rezerv: sonra çeşitlilik için seçeceğiz
    const lo = m.lo ?? 1150, hi = m.hi ?? 1950;
    if (rating < lo || rating > hi) continue;
    const q = get(); if (!q) break;
    if (m.test(q)) { buckets[k].push(q); cand++; }
  }
  if (inMain) for (const [k, m] of Object.entries(LATE)) {
    if (buckets[k].length >= m.max * 6) continue;
    const q = get(); if (!q) break;
    if (m.test(q)) { buckets[k].push(q); cand++; }
  }
  if (inMain && row[9]) {
    for (const [k, o] of Object.entries(OPENINGS)) {
      if (buckets[k].length >= o.max * 6) continue;
      if (!o.tags.some(t => row[9].split(" ").includes(t))) continue;
      const q = get(); if (!q) break;
      if (q.solverColor === o.solver) { buckets[k].push(q); cand++; }
    }
  }
}

// Seçim: her kovada puana göre yayılmış, kopyasız seçim
const result = { source: "Lichess puzzle database (database.lichess.org), CC0", built: new Date().toISOString().slice(0, 10), motifs: {}, openings: {} };
function pick(arr, max) {
  const fresh = arr.filter(p => !used.has(p.id)).sort((a, b) => a.rating - b.rating);
  if (fresh.length <= max) return fresh;
  const outArr = [];
  for (let i = 0; i < max; i++) outArr.push(fresh[Math.floor(i * fresh.length / max)]);
  return outArr;
}
const slim = p => ({ id: p.id, fen: p.fen, moves: p.uci, r: p.rating, th: [...p.themes].filter(t => !["short", "long", "veryLong", "oneMove", "middlegame", "opening", "endgame", "crushing", "advantage", "master", "masterVsMaster", "superGM"].includes(t)) });
for (const [k, m] of Object.entries(MOTIFS)) { const s = pick(buckets[k], m.max); s.forEach(p => used.add(p.id)); result.motifs[k] = s.map(slim); }
for (const [k, o] of Object.entries(OPENINGS)) { const s = pick(buckets[k], o.max); s.forEach(p => used.add(p.id)); result.openings[k] = s.map(slim); }
for (const [k, m] of Object.entries(LATE)) { const s = pick(buckets[k], m.max); s.forEach(p => used.add(p.id)); result.motifs[k] = s.map(slim); }

fs.writeFileSync(out, JSON.stringify(result));
console.log("satır", n, "aday", cand);
for (const g of ["motifs", "openings"]) for (const [k, v] of Object.entries(result[g])) console.log(g, k, v.length, "(havuz " + buckets[k].length + ")", v.length ? v[0].r + "-" + v[v.length - 1].r : "");
if (STATS) {
  const rel = [...tagCount].filter(([t]) => /Italian|Sicilian_Defense_(Grand|Closed|McD)|Advance|Kings_Indian|Scandinavian|Pirc|Modern/.test(t)).sort((a, b) => b[1] - a[1]).slice(0, 60);
  console.log(rel.map(([t, c]) => t + ":" + c).join("\n"));
}
