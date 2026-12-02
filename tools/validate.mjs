// Tal Akademisi veri doğrulayıcı. Yayından önce çalıştır: node validate.mjs
// Ayrıca oyun ham verisini ve notları birleştirip data/games.json üretir.
import fs from "node:fs";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { Chess } = require("chess.js");

const D = new URL("../data/", import.meta.url);
const read = f => JSON.parse(fs.readFileSync(new URL(f, D), "utf8"));
const errors = [];
const err = (...a) => errors.push(a.join(" "));
const SQ = /^[a-h][1-8]$/;

// ---------- Bulmacalar ----------
const pz = read("puzzles.json");
let pCount = 0;
const seen = new Set();
for (const group of ["motifs", "openings"]) {
  for (const [k, list] of Object.entries(pz[group])) {
    if (!list.length) err("boş kova", group, k);
    for (const p of list) {
      pCount++;
      if (seen.has(p.id)) err("tekrar eden bulmaca", p.id);
      seen.add(p.id);
      const ch = new Chess();
      if (!ch.load(p.fen)) { err("geçersiz FEN", p.id); continue; }
      for (const u of p.moves) {
        if (!ch.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] })) { err("yasadışı bulmaca hamlesi", p.id, u); break; }
      }
      if (p.moves.length % 2 !== 0) err("bulmaca çözümü rakip hamlesiyle bitmeli değil, çözücüyle bitmeli", p.id);
      if (p.th.some(t => t.startsWith("mateIn")) && !ch.in_checkmate()) err("mat bulmacası matla bitmiyor", p.id);
    }
  }
}

// ---------- Oyunlar ----------
const raw = JSON.parse(fs.readFileSync(new URL("games-raw.json", D), "utf8"));
const notes = JSON.parse(fs.readFileSync(new URL("./games-notes.json", import.meta.url), "utf8"));
const games = [];
for (const g of raw) {
  const n = notes[g.id];
  if (!n) { err("notu olmayan oyun", g.id); continue; }
  const ch = new Chess();
  const fens = [ch.fen()];
  for (const s of g.moves) { if (!ch.move(s)) { err("yasadışı oyun hamlesi", g.id, s); break; } fens.push(ch.fen()); }
  for (const [k, text] of Object.entries(n.notes)) {
    const i = +k;
    if (!(i >= 0 && i < g.moves.length)) { err("not yarım hamle dışı", g.id, k); continue; }
    const m = text.match(/^(\d+)\.(\.\.)?([^\s:!?]+)/);
    if (!m) { err("not hamleyle başlamıyor", g.id, k, text.slice(0, 20)); continue; }
    const wantIdx = (+m[1] - 1) * 2 + (m[2] ? 1 : 0);
    const san = g.moves[i].replace(/[+#]/g, "");
    if (wantIdx !== i || m[3].replace(/[+#]/g, "") !== san) err("not hamlesi uyuşmuyor", g.id, "ply", i, "gerçek:", g.moves[i], "not:", m[0]);
    if (/çifte şah/i.test(text)) {
      const c = new Chess(fens[i + 1]);
      // şah çeken taş sayısını say
      const turn = c.turn(), board = c.board();
      let kingSq; board.forEach((r, ri) => r.forEach((s, fi) => { if (s && s.type === "k" && s.color === turn) kingSq = "abcdefgh"[fi] + (8 - ri); }));
      let checkers = 0;
      for (const [ri, r] of board.entries()) for (const [fi, s] of r.entries()) if (s && s.color !== turn) {
        const t = new Chess(fens[i + 1].replace(/ [wb] /, turn === "w" ? " b " : " w "));
        if (t.moves({ square: "abcdefgh"[fi] + (8 - ri), verbose: true }).some(mv => mv.to === kingSq)) checkers++;
      }
      if (checkers < 2) err("çifte şah iddiası doğrulanamadı", g.id, i, checkers);
    }
  }
  for (const i of n.guess) {
    if (!(i >= 0 && i < g.moves.length)) err("tahmin yarım hamle dışı", g.id, i);
    else if ((i % 2 === 0 ? "w" : "b") !== n.hero) err("tahmin kahramanın hamlesi değil", g.id, i);
  }
  if (!["tal", "model", "morphy"].includes(n.kind)) err("bilinmeyen oyun türü", g.id, n.kind);
  if ((n.hero === "w" && g.result !== "1-0") || (n.hero === "b" && g.result !== "0-1")) err("kahraman kazanmamış", g.id, g.result);
  games.push({ ...g, ...n });
}
fs.writeFileSync(new URL("games.json", D), JSON.stringify(games));

// ---------- Repertuvar ----------
const rep = read("repertoire.json");
const gameIds = new Set(games.map(g => g.id));
for (const o of rep.openings) {
  const pos = [];
  o.lines.forEach((l, li) => {
    const ch = new Chess();
    const fens = [ch.fen()];
    for (const s of l.moves) { const mv = ch.move(s); if (!mv) { err("yasadışı repertuvar hamlesi", o.id, l.name, s); break; } if (mv.san !== s) err("SAN biçimi farklı", o.id, s, "->", mv.san); fens.push(ch.fen()); }
    pos[li] = fens;
    for (const k of Object.keys(l.why || {})) {
      const i = +k;
      if (!(i < l.moves.length)) err("why hamle dışı", o.id, l.name, k);
      if ((i % 2 === 0 ? "w" : "b") !== o.side) err("why rakibin hamlesine yazılmış", o.id, l.name, k, l.moves[i]);
    }
  });
  const m = o.map;
  const fen = pos[m.line]?.[m.ply];
  if (!fen) err("harita konumu yok", o.id);
  else {
    const ch = new Chess(fen);
    for (const t of m.targets) if (!SQ.test(t.sq)) err("geçersiz hedef kare", o.id, t.sq);
    for (const a of m.arrows) {
      if (!a.path.every(s => SQ.test(s))) { err("geçersiz ok", o.id, a.path); continue; }
      const pc = ch.get(a.path[0]);
      if (!pc || pc.color !== o.side) err("ok kendi taşından başlamıyor", o.id, a.path.join("-"), JSON.stringify(pc));
    }
  }
  for (const q of o.quiz) {
    if (!pos[q.line]?.[q.ply]) err("quiz konumu yok", o.id, q.q.slice(0, 30));
    if (!q.answer.every(s => SQ.test(s))) err("quiz cevabı geçersiz", o.id);
  }
  if (!pz.openings[o.puzzles]) err("açılış bulmaca kovası yok", o.id, o.puzzles);
  for (const gid of o.games) if (!gameIds.has(gid)) err("açılışta bilinmeyen oyun", o.id, gid);
}

// ---------- Motifler ve plan ----------
if (fs.existsSync(new URL("motifs.json", D))) {
  const motifs = read("motifs.json");
  for (const mt of motifs) if (!pz.motifs[mt.id]) err("motifin bulmacası yok", mt.id);
  const plan = read("plan.json");
  const mIds = new Set(motifs.map(m => m.id)), oIds = new Set(rep.openings.map(o => o.id));
  for (const w of plan.weeks) {
    for (const id of w.motifs) if (!mIds.has(id)) err("planda bilinmeyen motif", w.n, id);
    for (const id of w.openings) if (!oIds.has(id)) err("planda bilinmeyen açılış", w.n, id);
    if (w.game && !gameIds.has(w.game)) err("planda bilinmeyen oyun", w.n, w.game);
  }
  if (plan.weeks.length !== 12) err("plan 12 hafta değil");
  for (const ph of plan.phases || []) if (!(ph.weeks[0] >= 1 && ph.weeks[1] <= 12)) err("dönem hafta aralığı", ph.id);
} else err("motifs.json yok");

console.log(`bulmaca ${pCount}, oyun ${games.length}, açılış ${rep.openings.length}`);
if (errors.length) { console.error("HATALAR (" + errors.length + "):\n" + errors.join("\n")); process.exit(1); }
console.log("TAMAM: tüm veriler doğrulandı.");
