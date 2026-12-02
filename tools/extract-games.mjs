// PGN Mentor arşivlerinden seçili oyunları çıkarır, chess.js ile oynatır ve
// yorum yazarken dayanak olsun diye her yarım hamlenin özetini basar.
// Kullanım: node extract-games.mjs <pgn klasörü> <çıktı.json> [--dump id]
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const { Chess } = require("chess.js");

const [dir, out, flag, dumpId] = process.argv.slice(2);

// id, dosya, beyaz, siyah, etkinlik, tur
export const PICKS = [
  ["tal-smyslov-1959", "Tal", "Tal, Mihail", "Smyslov", "Candidats", "8"],
  ["tal-larsen-1965", "Tal", "Tal, Mihail", "Larsen", "Candidats sf1", "10"],
  ["botvinnik-tal-1960", "Tal", "Botvinnik", "Tal, Mihail", "World Championship", "6"],
  ["tal-botvinnik-1960", "Tal", "Tal, Mihail", "Botvinnik", "World Championship", "1"],
  ["tal-hecht-1962", "Tal", "Tal, Mihail", "Hecht", "Varna", "9"],
  ["spassky-tal-1973", "Tal", "Spassky", "Tal, Mihail", "Tallinn", "?"],
  ["averbakh-tal-1958", "Tal", "Averbakh", "Tal, Mihail", "URS-ch25", "?"],
  ["tal-fuster-1958", "Tal", "Tal, Mihail", "Fuster", "Portoroz", "9"],
  // açılış örnek oyunları
  ["anderssen-dufresne-1852", "Anderssen", "Anderssen", "Dufresne", "Evergreen", "?"],
  ["kasparov-piket-1995", "Kasparov", "Kasparov, Gary", "Piket", "Euwe mem", "2"],
  ["anderssen-wyvill-1851", "Anderssen", "Anderssen", "Wyvill", "London", "ECO:B21"],
  ["kasparov-karpov-2001", "Kasparov", "Kasparov", "Karpov", "SuperGM", ""],
  ["anderssen-dufresne-1861", "Anderssen", "Anderssen", "Dufresne", "Rotterdam", "?"],
  ["piket-kasparov-1989", "Kasparov", "Piket", "Kasparov", "Tilburg", ""],
  ["tal-golombek-1958", "Tal", "Tal, Mihail", "Golombek", "Munich", ""],
  // Morphy dönemi
  ["morphy-isouard-1858", "Morphy", "Morphy, Paul", "Isouard", "Paris", ""],
  ["paulsen-morphy-1857", "Morphy", "Paulsen", "Morphy, Paul", "USA-01", "6"],
  ["bird-morphy-1858", "Morphy", "Bird", "Morphy, Paul", "London m5", ""],
  ["lichtenhein-morphy-1857", "Morphy", "Lichtenhein", "Morphy, Paul", "USA-01", "1"],
  
  ["morphy-anderssen-1858", "Morphy", "Morphy, Paul", "Anderssen", "Paris m1", "7"],
  ["morphy-bird-1858", "Morphy", "Morphy, Paul", "Bird", "London m5", "ECO:C51"],
  
];

const cache = {};
const load = f => (cache[f] ??= fs.readFileSync(path.join(dir, f + ".pgn"), "latin1").replace(/\r/g, "").split(/\n\n(?=\[Event )/));
const hdr = (g, k) => { const m = g.match(new RegExp('\\[' + k + ' "([^"]*)"\\]')); return m ? m[1] : ""; };
const VAL = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };
const material = ch => { let w = 0, b = 0; for (const row of ch.board()) for (const s of row) if (s) (s.color === "w" ? (w += VAL[s.type]) : (b += VAL[s.type])); return w - b; };

const games = [];
for (const [id, file, w, b, ev, rd] of PICKS) {
  const hits = load(file).filter(g => hdr(g, "White").includes(w) && hdr(g, "Black").includes(b) && hdr(g, "Event").includes(ev) && (rd === "" || (rd.startsWith("ECO:") ? hdr(g, "ECO") === rd.slice(4) && hdr(g, "Result") === "1-0" : hdr(g, "Round") === rd)));
  if (hits.length !== 1) { console.error("BULUNAMADI/BİRDEN FAZLA", id, hits.length); process.exitCode = 1; continue; }
  const g = hits[0];
  const body = g.split(/\n\n/).slice(1).join(" ").replace(/\{[^}]*\}/g, " ").replace(/\s+/g, " ").trim();
  const ch = new Chess();
  const tokens = body.replace(/\d+\.(\.\.)?/g, " ").split(" ").filter(t => t && !/^(1-0|0-1|1\/2-1\/2|\*)$/.test(t));
  const san = [];
  for (const t of tokens) { const m = ch.move(t, { sloppy: true }); if (!m) { console.error("YASADIŞI", id, t, "ply", san.length + 1); process.exitCode = 1; break; } san.push(m.san); }
  games.push({ id, white: hdr(g, "White"), black: hdr(g, "Black"), event: hdr(g, "Event"), year: hdr(g, "Date").slice(0, 4), round: hdr(g, "Round"), result: hdr(g, "Result"), eco: hdr(g, "ECO"), moves: san });
  if (flag === "--dump" && (dumpId === "all" || dumpId === id)) {
    const c2 = new Chess();
    console.log(`\n== ${id} ${hdr(g, "White")} - ${hdr(g, "Black")} ${hdr(g, "Result")} (${san.length} ply)`);
    let lineOut = "";
    san.forEach((s, i) => {
      const m = c2.move(s);
      const mat = material(c2);
      const note = (m.captured ? "x" + m.captured : "") + (c2.in_check() ? "+" : "");
      lineOut += `${i % 2 === 0 ? (i / 2 + 1) + "." : ""}${s}[${mat >= 0 ? "+" : ""}${mat}${note ? " " + note : ""}] `;
    });
    console.log(lineOut);
    console.log("final FEN:", c2.fen());
  }
}
if (out && out !== "-") fs.writeFileSync(out, JSON.stringify(games, null, 0));
console.log("oyun", games.length);
