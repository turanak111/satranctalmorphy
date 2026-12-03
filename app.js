{
// ================= Yardımcılar =================
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const FILES = "abcdefgh";
const pad = n => String(n).padStart(2, "0");
const ymd = d => d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate());
const today = () => ymd(new Date());
const parseDay = s => { const [y, m, d] = s.split("-").map(Number); return new Date(y, m - 1, d); };
const addDays = (s, n) => { const d = parseDay(s); d.setDate(d.getDate() + n); return ymd(d); };
const daysBetween = (a, b) => Math.round((parseDay(b) - parseDay(a)) / 864e5);
const sleep = ms => new Promise(r => setTimeout(r, ms));
const shuffle = (a, seed = 1) => { a = [...a]; let s = seed % 2147483647 || 7; for (let i = a.length - 1; i > 0; i--) { s = s * 16807 % 2147483647; const j = s % (i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const daySeed = () => Number(today().replace(/-/g, ""));

const THEME_TR = { mate: "Mat", mateIn1: "1 hamlede mat", mateIn2: "2 hamlede mat", mateIn3: "3 hamlede mat", mateIn4: "4 hamlede mat", mateIn5: "5+ hamlede mat", sacrifice: "Feda", kingsideAttack: "Şah kanadı saldırısı", queensideAttack: "Vezir kanadı saldırısı", attackingF2F7: "f2/f7 saldırısı", fork: "Çatal", pin: "Çivi", skewer: "Şiş", discoveredAttack: "Açarak saldırı", doubleCheck: "Çifte şah", deflection: "Saptırma", attraction: "Çekme", capturingDefender: "Savunanı alma", clearance: "Hat açma", backRankMate: "Arka sıra matı", smotheredMate: "Boğulmuş mat", anastasiaMate: "Anastasia matı", arabianMate: "Arap matı", hookMate: "Kanca matı", doubleBishopMate: "Çift fil matı", bodenMate: "Boden matı", dovetailMate: "Kırlangıç matı", hangingPiece: "Korumasız taş", quietMove: "Sessiz hamle", defensiveMove: "Savunma hamlesi", exposedKing: "Açık şah", trappedPiece: "Kapana kısılan taş", intermezzo: "Ara hamle", xRayAttack: "X-ışını", promotion: "Terfi", advancedPawn: "İleri piyon", interference: "Araya girme", zugzwang: "Zugzwang", rookEndgame: "Kale oyunsonu", enPassant: "Geçerken alma", castling: "Rok", underPromotion: "Alt terfi" };

// ================= Durum ve kayıt =================
const BLANK = () => ({ v: 1, t: 0, start: today(), weekOverride: null, srs: {}, done: {}, guesses: {}, lines: {}, quiz: {}, log: [], ratings: [{ d: today(), r: 1450 }] });
let S = BLANK();
let store = { db: null, ref: null, mode: "yerel" };
const LS = "tal-akademisi-v1";
function loadLocal() { try { const j = JSON.parse(localStorage.getItem(LS) || "null"); if (j && j.v) return j; } catch (e) {} return null; }
let saveTimer = null, saving = false, dirty = false;
function save() {
  S.t = Date.now();
  try { localStorage.setItem(LS, JSON.stringify(S)); } catch (e) {}
  dirty = true; clearTimeout(saveTimer); saveTimer = setTimeout(flush, 1500);
}
async function flush() {
  if (!store.ref || saving || !dirty) return;
  saving = true; dirty = false;
  try { await store.ref.set(JSON.parse(JSON.stringify(S))); }
  catch (e) { if (e && e.code === "invalid_argument") { store.ref = null; store.mode = "yerel"; renderChips(); } else dirty = true; }
  saving = false; if (dirty) saveTimer = setTimeout(flush, 1500);
}
async function initStore() {
  const local = loadLocal(); if (local) S = { ...BLANK(), ...local };
  try {
    if (!window.claude || !window.claude.use) return;
    const [db, user] = await Promise.all([window.claude.use("db"), window.claude.use("user")]);
    if (!db || !user) return;
    const id = await user.id(); if (!id) return;
    const ref = db.collection("data/users/" + id).doc("state");
    const snap = await Promise.race([ref.get(), sleep(10000).then(() => null)]);
    if (!snap) return;
    store = { db, ref, mode: "bulut" };
    const sn = $("#savenote"); if (sn) sn.textContent = "İlerlemen claude.ai hesabına kaydedilir, başkası göremez.";
    const remote = snap.exists ? snap.data() : null;
    if (remote && (!local || (remote.t || 0) > (local.t || 0))) { S = { ...BLANK(), ...JSON.parse(JSON.stringify(remote)) }; try { localStorage.setItem(LS, JSON.stringify(S)); } catch (e) {} route(); }
    else if (local) { dirty = true; flush(); }
    renderChips();
  } catch (e) { /* bulut yoksa yerel çalış */ }
}

// ================= Veri =================
let DATA = null;
async function loadData() {
  const names = ["puzzles", "games", "repertoire", "motifs", "plan"];
  let done = 0; const out = {};
  await Promise.all(names.map(async n => { const r = await fetch("data/" + n + ".json"); out[n] = await r.json(); done++; const lp = $("#lp"); if (lp) lp.style.width = (done / names.length * 100) + "%"; }));
  out.gameById = Object.fromEntries(out.games.map(g => [g.id, g]));
  out.openingById = Object.fromEntries(out.repertoire.openings.map(o => [o.id, o]));
  out.motifById = Object.fromEntries(out.motifs.map(m => [m.id, m]));
  out.motifById.warmup = { id: "warmup", name: "Isınma matları", short: "1-2 hamlede matlar, 700–1300 puan.", explain: "Her antrenmanın ilk 3 dakikası. Amaç hız değil, mat resimlerini temiz görmek. Burada hata yapıyorsan zor bulmacalara geçmeden önce bunları tekrarla.", signs: ["Rakip şahın kaçış kareleri az", "Şah çekebilen bir taşın var"], steps: ["Önce bütün şahları say", "Her şah için rakibin bütün cevaplarını kontrol et", "Mat yoksa almalara bak"] };
  return out;
}

// ================= Tahta =================
const boardEl = $("#board");
const B = { chess: null, orient: "w", movable: null, sel: null, last: null, marks: {}, arrows: [], hot: null, onMove: null, onSquare: null, drag: null };
boardEl.innerHTML = '<div class="grid"></div><svg class="arrows" viewBox="0 0 800 800" aria-hidden="true"></svg>';
const gridEl = $(".grid", boardEl), arrEl = $(".arrows", boardEl);
// Deneme tahtası: dersin tahtasına dokunmadan, o anki konumdan serbestçe hamle denenir.
const SB = { on: false, start: null, v: null };
const BV = () => SB.on ? SB.v : B;
function sqAt(r, c) { return B.orient === "w" ? FILES[c] + (8 - r) : FILES[7 - c] + (r + 1); }
function sqXY(sq) { const f = FILES.indexOf(sq[0]), rk = +sq[1] - 1; return B.orient === "w" ? [f * 100 + 50, (7 - rk) * 100 + 50] : [(7 - f) * 100 + 50, rk * 100 + 50]; }
function drawBoard() {
  const X = BV(), ch = X.chess; let html = "";
  boardEl.classList.toggle("sbon", SB.on);
  const legal = X.sel && ch ? ch.moves({ square: X.sel, verbose: true }) : [];
  const checkSq = ch && ch.in_check() ? findKing(ch, ch.turn()) : null;
  for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) {
    const sq = sqAt(r, c), dark = (r + c) % 2 === 1, p = ch ? ch.get(sq) : null;
    const cls = ["sq"]; if (dark) cls.push("d");
    if (X.last && X.last.includes(sq)) cls.push("last");
    if (X.sel === sq) cls.push("sel");
    if (sq === checkSq) cls.push("chk");
    if (X.marks[sq]) cls.push(X.marks[sq]);
    if (X.hot === sq) cls.push("hot");
    const lm = legal.find(m => m.to === sq); if (lm) cls.push(lm.captured ? "cap" : "dot");
    let inner = p ? `<div class="pc" style="background-image:url(${PIECE_IMG[p.color + p.type]})"></div>` : "";
    if (c === 0) inner += `<span class="co r">${sq[1]}</span>`;
    if (r === 7) inner += `<span class="co f">${sq[0]}</span>`;
    html += `<div class="${cls.join(" ")}" data-sq="${sq}">${inner}</div>`;
  }
  gridEl.innerHTML = html;
  arrEl.innerHTML = `<defs><marker id="ah" viewBox="0 0 10 10" refX="5" refY="5" markerWidth="3.2" markerHeight="3.2" orient="auto"><path d="M0 0L10 5L0 10z" fill="currentColor"/></marker></defs>` +
    X.arrows.map((a, i) => {
      const pts = a.path.map(sqXY);
      const [x2, y2] = pts[pts.length - 1], [x1, y1] = pts[pts.length - 2];
      const L = Math.hypot(x2 - x1, y2 - y1) || 1, sx = x2 - (x2 - x1) / L * 30, sy = y2 - (y2 - y1) / L * 30;
      const p2 = pts.slice(0, -1).concat([[sx, sy]]);
      const col = a.on === false ? "rgba(200,16,46,.25)" : (a.color || "rgba(200,16,46,.82)");
      const [bx, by] = pts[0];
      return `<g style="color:${col}"><polyline points="${p2.map(p => p.join(",")).join(" ")}" fill="none" stroke="currentColor" stroke-width="16" stroke-linecap="round" stroke-linejoin="round" marker-end="url(#ah)"/>` +
        (a.n ? `<circle cx="${bx}" cy="${by}" r="20" fill="#c8102e"/><text x="${bx}" y="${by + 8}" text-anchor="middle" font-size="24" font-weight="700" fill="#fff" font-family="Oswald,sans-serif">${a.n}</text>` : "") + `</g>`;
    }).join("");
}
function findKing(ch, color) { for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) { const sq = FILES[c] + (8 - r), p = ch.get(sq); if (p && p.type === "k" && p.color === color) return sq; } return null; }
function setBoard(o) { Object.assign(B, { sel: null, last: null, marks: {}, arrows: [], hot: null, onSquare: null }, o); drawBoard(); updateTurn(); }
function updateTurn() {
  const ch = BV().chess, el = $("#bbar"); if (!ch) { el.innerHTML = ""; sbPanel(); return; }
  const w = ch.turn() === "w";
  el.innerHTML = `<div class="turn"><i style="background:${w ? "#fff" : "#111"}"></i>${w ? "Beyaz" : "Siyah"} oynayacak${SB.on ? ` <span class="sbtag">Deneme</span>` : ""}</div><div class="btns"><button class="btn sm${SB.on ? " pri" : ""}" id="sbt" type="button" aria-pressed="${SB.on}">${SB.on ? "Denemeyi kapat" : "Deneme tahtası"}</button><button class="btn sm" id="flip" type="button">Tahtayı çevir</button></div>`;
  $("#flip").onclick = () => { B.orient = B.orient === "w" ? "b" : "w"; drawBoard(); };
  $("#sbt").onclick = () => SB.on ? sbClose() : sbOpen();
  sbPanel();
}
function canPick(sq) {
  if (SB.on) { const p = SB.v.chess.get(sq); return p && p.color === SB.v.chess.turn(); }
  const p = B.chess && B.chess.get(sq); return p && B.movable && p.color === B.movable && B.chess.turn() === B.movable;
}
function tryMove(from, to) {
  const X = BV(), handler = SB.on ? sbMove : B.onMove;
  if (!handler) return false;
  const legal = X.chess.moves({ square: from, verbose: true }).find(m => m.to === to);
  if (!legal) return false;
  X.sel = null; drawBoard();
  handler(from, to, legal);
  return true;
}
// ---- Deneme tahtası
function sbOpen() {
  if (!B.chess || SB.on) return;
  SB.start = B.chess.fen();
  SB.v = { chess: new Chess(SB.start), sel: null, last: B.last ? B.last.slice() : null, marks: {}, arrows: [], hot: null };
  SB.on = true; drawBoard(); updateTurn();
}
function sbClose() { if (!SB.on) return; SB.on = false; SB.v = null; drawBoard(); updateTurn(); }
function sbMove(from, to, legal) {
  const m = SB.v.chess.move({ from, to, promotion: legal.promotion });
  if (m) SB.v.last = [m.from, m.to];
  drawBoard(); updateTurn();
}
function sbAfter() { const h = SB.v.chess.history({ verbose: true }), lm = h[h.length - 1]; SB.v.last = lm ? [lm.from, lm.to] : null; SB.v.sel = null; drawBoard(); updateTurn(); }
// "1.e4 e5 2.Nf3" ya da "Bxf7+ Kxf7" gibi yazılmış hamleleri sırayla oynar
function sbPlayText(txt) {
  const toks = String(txt).replace(/\d+\.(\.\.)?/g, " ").replace(/…/g, " ").split(/[\s,;]+/).map(x => x.replace(/[!?]+$/, "")).filter(x => x && !/^(1-0|0-1|1\/2-1\/2|\*)$/.test(x));
  let n = 0;
  for (const t of toks) { const m = SB.v.chess.move(t, { sloppy: true }); if (!m) { sbAfter(); return `"${t}" bu konumda oynanamıyor${n ? ` (${n} hamle oynandı)` : ""}.`; } n++; }
  sbAfter(); return n ? "" : "Hamle bulunamadı.";
}
function sbPanel() {
  let el = $("#sbx");
  if (!SB.on) { if (el) el.remove(); return; }
  if (!el) {
    el = document.createElement("div"); el.id = "sbx"; el.className = "sbx";
    $("#bbar").insertAdjacentElement("afterend", el);
    el.innerHTML = `<p class="small mute">İki tarafın taşlarını da oynatabilirsin. Dersin tahtası olduğu yerde bekliyor; kapatınca oraya dönersin. Koça şimdi yazarsan bu konumu görür.</p>
<div class="sbmoves" id="sbm"></div>
<div class="btns"><button class="btn sm" id="sbu" type="button">← Geri al</button><button class="btn sm" id="sbr" type="button">Başa dön</button><button class="btn sm" id="sbe" type="button">Motor</button></div>
<div class="sbin"><input type="text" id="sbi" placeholder="Hamleleri yaz: Bxf7+ Kxf7 Qd5+" autocomplete="off" spellcheck="false" aria-label="Denenecek hamleler"><button class="btn sm" id="sbp" type="button">Oyna</button></div>
<div class="small" id="sbmsg" role="status"></div><div class="eng small" id="sbeng" hidden></div>`;
    $("#sbu", el).onclick = () => { if (SB.v.chess.undo()) { $("#sbeng", el).hidden = true; sbAfter(); } };
    $("#sbr", el).onclick = () => { SB.v.chess = new Chess(SB.start); $("#sbeng", el).hidden = true; sbAfter(); };
    const play = () => { const i = $("#sbi", el), msg = sbPlayText(i.value); $("#sbmsg", el).textContent = msg; if (!msg) i.value = ""; $("#sbeng", el).hidden = true; };
    $("#sbp", el).onclick = play;
    $("#sbi", el).onkeydown = e => { if (e.key === "Enter") { e.preventDefault(); play(); } };
    $("#sbe", el).onclick = async () => {
      const out = $("#sbeng", el), ch = new Chess(SB.v.chess.fen()), b = $("#sbe", el); out.hidden = false;
      if (ch.game_over()) { out.textContent = ch.in_checkmate() ? "Mat." : "Oyun berabere bitti."; return; }
      out.textContent = "Motor hesaplıyor…"; b.disabled = true;
      try {
        const r = await engSearch(ch.fen(), { depth: 18, movetime: 3000, multipv: 2 });
        const sign = ch.turn() === "w" ? 1 : -1;
        if (out.isConnected && SB.on && SB.v.chess.fen() === ch.fen()) out.textContent = `${engName()}, derinlik ${r.lines[0].depth}. Beyaz açısından ${fmtScore(r.lines[0], sign)}. En iyi: ${r.lines.map(l => lineSan(ch.fen(), uciSan(ch.fen(), l.pv, 6)) + " (" + fmtScore(l, sign) + ")").join(" · ")}`;
      } catch (e) { if (out.isConnected) out.textContent = "Motor bu cihazda çalışmadı."; }
      b.disabled = false;
    };
  }
  const h = SB.v.chess.history();
  $("#sbm", el).textContent = h.length ? lineSan(SB.start, h) : "Henüz hamle yok. Tahtada bir taş oynat ya da hamleleri aşağıya yaz.";
  $("#sbu", el).disabled = $("#sbr", el).disabled = !h.length;
}
// Koça giden mesaja deneme tahtasının durumu eklenir
function sbNote() {
  if (!SB.on) return "";
  const ch = SB.v.chess, h = ch.history();
  return `\n\n(Öğrenci şu an DENEME TAHTASINDA kendi hamlelerini deniyor; sorusu büyük ihtimalle bu konumla ilgili. Denemeye başladığı konum FEN: ${SB.start}. Denediği hamleler: ${h.length ? lineSan(SB.start, h) : "henüz yok"}. Deneme tahtasındaki konum, ${ch.turn() === "w" ? "Beyaz" : "Siyah"} oynayacak. FEN: ${ch.fen()}. Araçlarda bu konumdan başlamak için fen alanına bu FEN'i ver.)`;
}
function squareFromPoint(x, y) { const el = document.elementFromPoint(x, y); const s = el && el.closest && el.closest(".sq"); return s && boardEl.contains(s) ? s.dataset.sq : null; }
boardEl.addEventListener("pointerdown", e => {
  const s = e.target.closest(".sq"); if (!s) return; const sq = s.dataset.sq, X = BV();
  if (!SB.on && B.onSquare) { B.onSquare(sq); return; }
  if (X.sel && X.sel !== sq && tryMove(X.sel, sq)) return;
  if (canPick(sq)) {
    X.sel = sq; drawBoard();
    const p = X.chess.get(sq), size = boardEl.clientWidth / 8;
    const g = document.createElement("div"); g.className = "ghost";
    g.style.cssText = `width:${size}px;height:${size}px;background-image:url(${PIECE_IMG[p.color + p.type]});left:${e.clientX - size / 2}px;top:${e.clientY - size / 2}px;opacity:0`;
    document.body.appendChild(g);
    B.drag = { from: sq, g, size, moved: false };
    boardEl.setPointerCapture(e.pointerId);
  } else if (X.sel) { X.sel = null; drawBoard(); }
});
boardEl.addEventListener("pointermove", e => {
  const d = B.drag; if (!d) return;
  d.moved = true; d.g.style.opacity = 1; d.g.style.left = (e.clientX - d.size / 2) + "px"; d.g.style.top = (e.clientY - d.size / 2) + "px";
  const pc = gridEl.querySelector(`[data-sq="${d.from}"] .pc`); if (pc) pc.style.opacity = .25;
});
function endDrag(e) {
  const d = B.drag; if (!d) return; B.drag = null; d.g.remove();
  if (!d.moved) return;
  const to = squareFromPoint(e.clientX, e.clientY);
  if (!(to && to !== d.from && tryMove(d.from, to))) drawBoard();
}
boardEl.addEventListener("pointerup", endDrag);
boardEl.addEventListener("pointercancel", e => { if (B.drag) { B.drag.g.remove(); B.drag = null; drawBoard(); } });
function shake() { boardEl.classList.remove("shake"); void boardEl.offsetWidth; boardEl.classList.add("shake"); }
function uciOf(m) { return m.from + m.to + (m.promotion || ""); }
function caption(t) { $("#bcap").textContent = t || ""; }

// ================= Görünüm altyapısı =================
const view = $("#view"), stage = $("#stage");
let token = 0; // eski oturumların zamanlayıcılarını iptal etmek için
function show(html, { board = true, first = false } = {}) { abortChats(); token++; if (SB.on) { SB.on = false; SB.v = null; sbPanel(); } stage.classList.toggle("noboard", !board); stage.classList.toggle("vfirst", first); view.innerHTML = html; if (board && !first && window.innerWidth < 900) window.scrollTo({ top: 0 }); caption(""); return token; }
function phaseOf(n) { return (DATA.plan.phases || []).find(p => n >= p.weeks[0] && n <= p.weeks[1]) || null; }
const heroName = g => g.kind === "tal" ? "Tal" : g.kind === "morphy" ? "Morphy" : "Usta";
const heroGen = g => g.kind === "tal" ? "Tal'ın" : g.kind === "morphy" ? "Morphy'nin" : "Ustanın";
function morphyRulesHtml() { return `<ol class="lst rules">${(DATA.plan.morphyRules || []).map(r => `<li><b>${esc(r.t)}.</b> ${esc(r.d)}</li>`).join("")}</ol>`; }
function curWeek() { if (S.weekOverride) return S.weekOverride; return Math.min(12, Math.max(1, Math.floor(daysBetween(S.start, today()) / 7) + 1)); }
function weekObj() { return DATA.plan.weeks[curWeek() - 1]; }
function dayDone(d) { const x = S.done[d] || {}; return ["warm", "motif", "tal", "open"].every(k => x[k]); }
function streak() { let n = 0, d = today(); if (!dayDone(d)) d = addDays(d, -1); while (dayDone(d)) { n++; d = addDays(d, -1); } return n; }
function markDone(k) { (S.done[today()] ||= {})[k] = 1; save(); renderChips(); }
function renderChips() {
  if (!DATA) return;
  const lastR = S.ratings[S.ratings.length - 1];
  $("#chips").innerHTML = `<span class="chip"><b>${curWeek()}</b>/12. hafta</span><span class="chip"><b>${streak()}</b>gün seri</span><span class="chip"><b>${esc(lastR ? lastR.r : 1450)}</b>puan</span><span class="chip" title="İlerlemenin kaydedildiği yer">${store.mode === "bulut" ? "Hesabına kaydediliyor" : "Bu tarayıcıda kayıtlı"}</span>`;
}

// ================= Aralıklı tekrar =================
const BOX = [0, 1, 3, 7, 14, 30];
function srsMark(map, id, ok) {
  const e = map[id] || { b: 0, ok: 0, bad: 0 };
  if (ok) { e.b = Math.min(5, e.b + 1); e.ok++; } else { e.b = 0; e.bad++; }
  e.due = addDays(today(), ok ? BOX[e.b] : 1); map[id] = e; save();
}
function pickPuzzles(list, n, seed = daySeed()) {
  const t = today();
  const due = list.filter(p => S.srs[p.id] && S.srs[p.id].due <= t).sort((a, b) => S.srs[a.id].due.localeCompare(S.srs[b.id].due));
  const fresh = shuffle(list.filter(p => !S.srs[p.id]), seed).sort((a, b) => a.r - b.r);
  const rest = shuffle(list.filter(p => S.srs[p.id] && S.srs[p.id].due > t), seed);
  return [...due, ...fresh, ...rest].slice(0, n);
}
const solvedIn = list => list.filter(p => S.srs[p.id] && S.srs[p.id].ok > 0).length;

// ================= Bulmaca oturumu =================
function puzzleSession(host, list, { title, sub, onFinish, explainSrc } = {}) {
  const my = token; let idx = 0; const results = [];
  host.innerHTML = `<div class="panel"><h2>${esc(title || "Bulmacalar")}</h2>${sub ? `<p class="mute">${esc(sub)}</p>` : ""}<div class="prog" id="pprog"></div><div id="pbody"></div></div>`;
  const prog = () => { $("#pprog", host).innerHTML = list.map((_, i) => `<i class="${results[i] === true ? "ok" : results[i] === false ? "no" : i === idx ? "cur" : ""}"></i>`).join(""); };
  async function run() {
    if (my !== token) return;
    if (idx >= list.length) {
      prog(); const ok = results.filter(Boolean).length;
      $("#pbody", host).innerHTML = `<div class="fb ${ok >= list.length * .7 ? "ok" : "info"}">${ok}/${list.length} bulmaca ilk denemede çözüldü.</div><p class="small mute">Yanlış yaptıkların yarın yine karşına çıkacak, doğruların ise giderek daha seyrek gelecek.</p><div class="btns" id="pend"></div>`;
      if (onFinish) onFinish(results, $("#pend", host));
      return;
    }
    prog();
    const p = list[idx]; const ch = new Chess(p.fen); const solver = ch.turn() === "w" ? "b" : "w";
    let step = 0, mistakes = 0, finished = false; const wrongs = []; let missFen = null, missRight = null;
    const tags = (p.th || []).map(t => THEME_TR[t]).filter(Boolean).slice(0, 4);
    $("#pbody", host).innerHTML = `<p><b>${solver === "w" ? "Beyaz" : "Siyah"} oynuyor ve kazanıyor.</b> <span class="mute small">Puan ~${esc(p.r)}</span></p><div>${tags.map(t => `<span class="tag">${esc(t)}</span>`).join("")}</div><div id="pfb" class="fb info">Önce rakibin son hamlesine bak. Şahlar, almalar, tehditler. Sonra hattın tamamını kafanda bitir.</div><div class="btns"><button class="btn sm" id="ph" type="button">İpucu</button><button class="btn sm" id="ps" type="button">Çözümü göster</button><button class="btn sm" id="pw" type="button" hidden>Neden işe yarıyor?</button><button class="btn pri" id="pn" type="button" hidden>Sonraki</button><a class="btn sm" href="https://lichess.org/training/${encodeURIComponent(p.id)}" target="_blank" rel="noopener">Lichess'te aç</a></div><div id="peng" hidden></div><div id="pwm" hidden></div><div id="pwhy" hidden></div>`;
    const fb = (cls, t) => { const el = $("#pfb", host); if (el) { el.className = "fb " + cls; el.textContent = t; } caption(t); };
    setBoard({ chess: ch, orient: solver, movable: null, last: null });
    caption("Rakibin hamlesi oynanıyor…");
    await sleep(650); if (my !== token) return;
    const play = u => { const m = ch.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }); B.last = [m.from, m.to]; return m; };
    play(p.moves[0]); step = 1; B.movable = solver; drawBoard(); updateTurn(); caption("Senin sıran.");
    const finish = solvedClean => {
      finished = true; B.movable = null; drawBoard(); caption(idx + 1 < list.length ? "Bulmaca bitti. Sonraki'ye geç." : "Son bulmaca bitti.");
      results[idx] = solvedClean; srsMark(S.srs, p.id, solvedClean);
      $("#pn", host).hidden = false; $("#ph", host).hidden = true; $("#ps", host).hidden = true;
      let engNote = "";
      if (wrongs.length && missFen && missRight) {
        const mr = new Chess(missFen).move({ from: missRight.slice(0, 2), to: missRight.slice(2, 4), promotion: missRight[4] });
        if (mr) showEngine($("#peng", host), missFen, [mr.san, wrongs[wrongs.length - 1]], ["Doğru hamle", "Senin"], t => { engNote = t; });
      }
      if (aiReady()) { $("#pw", host).hidden = false; if (wrongs.length && missFen) mountChat($("#pwm", host), puzzleMissChat(p, missFen, wrongs, () => engNote)); }
      $("#pn", host).focus();
    };
    B.onMove = async (from, to, legal) => {
      if (finished) return;
      const exp = p.moves[step];
      const promo = exp && exp.length > 4 && exp.slice(0, 4) === from + to ? exp[4] : "q";
      const m = ch.move({ from, to, promotion: promo });
      const isMate = ch.in_checkmate();
      if (uciOf(m) === exp || (isMate && step === p.moves.length - 1)) {
        B.last = [m.from, m.to]; step++; drawBoard(); updateTurn();
        if (step >= p.moves.length) { fb("ok", mistakes ? "Doğru, ama ilk denemede değil. Yarın tekrar." : "Mükemmel! İlk denemede."); finish(mistakes === 0); return; }
        fb("ok", "Doğru. Devam et…"); B.movable = null;
        await sleep(500); if (my !== token) return;
        play(p.moves[step]); step++; B.movable = solver; drawBoard(); updateTurn();
      } else {
        ch.undo(); mistakes++; shake(); drawBoard();
        if (!missFen || missFen === ch.fen()) { missFen = ch.fen(); missRight = p.moves[step]; if (!wrongs.includes(m.san) && wrongs.length < 3) wrongs.push(m.san); }
        fb("no", mistakes === 1 ? "Bu değil. Rakibin en iyi cevabı ne olurdu? Tekrar dene." : "Yine değil. İpucuna bakabilirsin.");
      }
    };
    $("#ph", host).onclick = () => { if (finished) return; mistakes = Math.max(mistakes, 1); B.marks = { [p.moves[step].slice(0, 2)]: "good" }; drawBoard(); fb("info", "Bu taşla oyna. (İpucu kullanınca bulmaca yarın tekrar gelir.)"); };
    $("#ps", host).onclick = async () => {
      if (finished) return; finished = true; B.movable = null;
      while (step < p.moves.length) { if (my !== token) return; play(p.moves[step]); step++; drawBoard(); updateTurn(); await sleep(650); }
      fb("info", "Çözüm bu. Hamleleri geri sarıp kendi kafanda tekrar oyna.");
      finished = false; finish(false);
    };
    $("#pn", host).onclick = () => { abortChats(); idx++; run(); };
    $("#pw", host).onclick = () => { $("#pw", host).hidden = true; mountChat($("#pwhy", host), puzzleWhyChat(p)); };
  }
  run();
}

// ================= Claude: açıklama ve koç =================
let sampleFn = null;
async function initSample() { try { if (window.claude && window.claude.use) { sampleFn = await window.claude.use("sample"); } } catch (e) { sampleFn = null; }
  if (sampleFn) { try { const l = await sampleFn.limits(); sampleTools = !!(l && l.tools); } catch (e) { sampleTools = false; } }
  sampleReady = true; aiWaiters.forEach(f => f()); aiWaiters.clear();
  if (sampleFn && location.hash === "#koc") route(); }
// claude.ai'de koç sayfa çizildikten birkaç saniye sonra hazır olur: kutuyu o zaman kur
let sampleReady = false;
const aiWaiters = new Set();
function whenAi(el, mount) {
  if (!el) return;
  if (aiReady()) { mount(); return; }
  const inClaude = !!(window.claude && window.claude.use) && !sampleReady;
  el.hidden = false;
  el.innerHTML = inClaude ? `<p class="small mute">Koç hazırlanıyor…</p>` : noAiHint();
  if (inClaude) aiWaiters.add(() => { if (!el.isConnected) return; if (aiReady()) { el.innerHTML = ""; mount(); } else el.innerHTML = noAiHint(); });
}
// Kendi API anahtarınla (yalnızca bu tarayıcıda saklanır, yedeğe ve koda girmez)
const AIKEY = "tal-akademisi-apikey", AIMODEL = "tal-akademisi-model";
const MODELS = [["claude-opus-5-5", "Claude Opus 5.5 · en iyi açıklama (önerilen)"], ["claude-sonnet-5-5", "Claude Sonnet 5.5 · yaklaşık yarı fiyat"], ["claude-haiku-5-5", "Claude Haiku 5.5 · çok ucuz, daha yüzeysel"]];
function lsGet(k) { try { return localStorage.getItem(k) || ""; } catch (e) { return ""; } }
function apiKey() { return lsGet(AIKEY); }
function apiModel() { const m = lsGet(AIMODEL); return MODELS.some(x => x[0] === m) ? m : MODELS[0][0]; }
function aiReady() { return !!sampleFn || !!apiKey(); }
let sdkP = null;
function loadSdk() {
  return sdkP ||= new Promise((res, rej) => {
    if (window.Anthropic) return res(window.Anthropic);
    const s = document.createElement("script"); s.src = "vendor/anthropic-sdk.js";
    s.onload = () => window.Anthropic ? res(window.Anthropic) : rej(Object.assign(new Error("sdk"), { code: "sdk" }));
    s.onerror = () => { sdkP = null; rej(Object.assign(new Error("sdk"), { code: "sdk" })); };
    document.head.appendChild(s);
  });
}
async function aiText(prompt, onText) {
  if (sampleFn) { const r = await sampleFn(prompt, { onText: ({ text }) => onText && onText(text) }); return r.text; }
  const key = apiKey(); if (!key) throw Object.assign(new Error("no key"), { code: "no_key" });
  const Anthropic = await loadSdk();
  const client = new Anthropic({ apiKey: key, dangerouslyAllowBrowser: true });
  const model = apiModel();
  const params = { model, max_tokens: 16000, output_config: { effort: "high" }, messages: [{ role: "user", content: prompt }] };
  // Opus/Sonnet: güvenlik sınıflandırıcısı reddederse sunucu aynı isteği uygun bir modelde yeniden dener
  if (model !== "claude-haiku-5-5") { params.betas = ["server-side-fallback-2026-07-01"]; params.fallbacks = "default"; }
  const stream = client.beta.messages.stream(params);
  let acc = ""; stream.on("text", d => { acc += d; if (onText) onText(acc); });
  const msg = await stream.finalMessage();
  if (msg.stop_reason === "refusal") throw Object.assign(new Error("refusal"), { code: "refusal" });
  return msg.content.filter(b => b.type === "text").map(b => b.text).join("");
}
async function aiJson(prompt) {
  if (sampleFn) return sampleFn.json(prompt, { modelTier: "complex" });
  const t = await aiText(prompt);
  const a = t.indexOf("{"), b = t.lastIndexOf("}");
  if (a < 0 || b <= a) throw Object.assign(new Error("json"), { code: "json" });
  return JSON.parse(t.slice(a, b + 1));
}
function aiError(e) {
  const A = window.Anthropic, c = e && e.code;
  if (c === "no_key") return "Koç için önce Koç sayfasında API anahtarını gir.";
  if (c === "rate_limited") return e.reason === "usage_limit" ? "Claude kullanım limitine ulaştın. Limit yenilenince tekrar dene." : "Koç şu an yoğun, biraz sonra tekrar dene.";
  if (c === "refusal" || c === "refused") return "Claude bu isteği yanıtlamadı. Soruyu farklı sor.";
  if (c === "not_granted" || c === "sampling_disabled" || c === "not_declared") return "Bu sayfanın Claude'u kullanmasına izin verilmedi. Sayfayı yenileyip izin verebilirsin.";
  if (c === "session_expired") return "claude.ai oturumun kapanmış. Yeniden giriş yapıp tekrar dene.";
  if (c === "too_long") return "Koçun cevabı çok uzadı. Soruyu daraltıp tekrar dene.";
  if (c === "empty_completion") return "Koç cevap üretmedi. Soruyu farklı sor.";
  if (c === "prompt_too_large") return "Sohbet çok uzadı. Yeni bir soru için bu anı yeniden aç.";
  if (c === "upstream_error") return "Bağlantı koptu. Tekrar dene.";
  if (c === "sdk") return "Koç dosyası yüklenemedi. İnternet bağlantını kontrol edip sayfayı yenile.";
  if (c === "json") return "Koçun cevabı okunamadı. Tekrar dene.";
  if (A) {
    if (e instanceof A.AuthenticationError) return "API anahtarı geçersiz. Koç sayfasında anahtarı kontrol et.";
    if (e instanceof A.PermissionDeniedError) return "Bu anahtarın seçili modele erişimi yok. Koç sayfasından başka model seç.";
    if (e instanceof A.RateLimitError) return "Çok sık istek gönderildi. Biraz bekleyip tekrar dene.";
    if (e instanceof A.PaymentRequiredError || e instanceof A.BadRequestError) return "İstek reddedildi. Anthropic Console'da kredi bakiyeni kontrol et. (" + String(e.message || "").slice(0, 160) + ")";
    if (e instanceof A.APIConnectionError) return "Claude'a bağlanılamadı. İnternet bağlantını kontrol et.";
    if (e instanceof A.APIError) return "Claude hatası: " + String(e.message || "").slice(0, 160);
  }
  return "Koça ulaşılamadı. Tekrar dene.";
}
const noAiHint = () => `<p class="small mute">Koçun açıklaması için <a href="#koc">Koç sayfasında</a> API anahtarını gir.</p>`;

// Hamle hakkında chess.js ile kesin bilgiler: koç bunlara dayanır, uydurmaz
const PV = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 }, PN = { p: "piyon", n: "at", b: "fil", r: "kale", q: "vezir", k: "şah" };
function matBal(ch) { let w = 0, b = 0; ch.board().forEach(r => r.forEach(x => { if (x) x.color === "w" ? w += PV[x.type] : b += PV[x.type]; })); return w - b; }
function moveFacts(fen, san) {
  const ch = new Chess(fen); const me = ch.turn(); const m = ch.move(san, { sloppy: true }); if (!m) return `${san}: bu konumda yasal değil.`;
  const sign = me === "w" ? 1 : -1, base = matBal(new Chess(fen)) * sign;
  const out = [];
  if (ch.in_checkmate()) return `${m.san}: MAT.`;
  out.push(`${m.san}${m.captured ? ` (${PN[m.captured]} alıyor)` : ""}${ch.in_check() ? " (şah çekiyor)" : ""}.`);
  const replies = ch.moves({ verbose: true });
  const mates = replies.filter(r => { ch.move(r); const x = ch.in_checkmate(); ch.undo(); return x; }).map(r => r.san);
  if (mates.length) out.push(`Bu hamleden sonra rakip mat ediyor: ${mates.join(", ")}.`);
  // rakibin almaları: geri alınabiliyor mu?
  const caps = [];
  for (const r of replies.filter(r => r.captured)) {
    ch.move(r);
    const back = ch.moves({ verbose: true }).filter(x => x.to === r.to && x.captured);
    const net = PV[r.captured] - (back.length ? PV[r.piece] : 0);
    caps.push({ san: r.san, net, txt: `${r.san} (${PN[r.captured]} alır${back.length ? `; geri alma var: ${back.map(x => x.san).slice(0, 2).join(", ")}` : "; geri alınamaz"})` });
    ch.undo();
  }
  caps.sort((a, b) => b.net - a.net);
  if (caps.length) out.push(`Rakibin alabileceği taşlar: ${caps.slice(0, 4).map(c => c.txt).join("; ")}.`);
  else out.push("Rakibin hemen alabileceği bir taş yok.");
  const checks = replies.filter(r => r.san.includes("+") && !r.captured).map(r => r.san);
  if (checks.length) out.push(`Rakibin şah çekebileceği hamleler: ${checks.slice(0, 5).join(", ")}.`);
  const worst = caps.length ? caps[0].net : 0;
  const net = (m.captured ? PV[m.captured] : 0) - worst; // hamle + rakibin en iyi alması
  if (worst >= 2 && net <= -2) out.push(`Basit alma hesabıyla rakip ${caps[0].san} ile yaklaşık ${-net} puanlık materyal kazanır (ara hamleler hesaba katılmadı; bilinçli bir fedaysa karşılığını anlat).`);
  else if (worst >= 2 && m.captured) out.push(`Rakip ${caps[0].san} ile geri alabilir: bu bir değişim, basit hesapla net sonuç ${net >= 0 ? "+" : ""}${net}.`);
  out.push(`Hamleden sonra materyal (hamleyi yapan taraf açısından): ${base + (m.captured ? PV[m.captured] : 0) >= 0 ? "+" : ""}${base + (m.captured ? PV[m.captured] : 0)}.`);
  return out.join(" ");
}
const COACH_RULES = `Kurallar: Kendin motor gibi skor uydurma; somut değerlendirme için motor sonucuna dayan. Aşağıdaki "kesin bilgiler" chess.js ile hesaplandı, doğrudur; onlara dayan. Hesaplayamadığın varyantı kesinmiş gibi yazma, emin değilsen "muhtemelen" de. Hamleleri SAN ile yaz ve yalnızca bu konumda yasal hamleleri kullan. Öğrencinin hamlesi de iyi bir alternatifse bunu açıkça söyle; ustanın hamlesi her zaman tek doğru değildir. İlk cevabın 6-9 kısa cümle olsun. Başlık, liste ya da markdown kullanma.`;
const toolsOn = () => sampleFn ? sampleTools : true;
const chatRules = () => `Bu bir sohbet: ilk cevabından sonra öğrenci sana yazabilir, itiraz edebilir, kendi fikrini savunabilir. Gerçek bir koç gibi konuş. Öğrencinin gerekçesini ciddiye al: fikrinde doğru olan kısmı söyle, sonra nerede bozulduğunu somut bir hatla göster. Fikri gerçekten çalışıyorsa bunu açıkça kabul et. Sorulan soruya cevap ver, önceki açıklamanı tekrarlama. Takip cevaplarında genelde 3-7 cümle yeter. Uygun olduğunda öğrenciyi düşündürecek tek bir soruyla bitirebilirsin, ama her mesajda değil.${toolsOn()
  ? ` Elinde check_line aracı var: somut bir varyant ya da "bu hamle taş kaybettirir / mat yer" gibi bir iddiada bulunmadan önce hattı onunla oyna. check_line yalnızca kuralları bilir. Bir hamlenin ya da hattın iyi mi kötü mü olduğu için engine_eval aracıyla Stockfish'e sor ve kararını motora dayandır; kendi tahminini motorun önüne koyma. Senin asıl işin motorun sonucunu öğrencinin anlayacağı fikirlere çevirmek: neden iyi, neden kötü, hangi plan. Motor skorunu söylerken piyon cinsinden ve kimin lehine olduğunu belirt. Motor çalışmazsa bunu söyle ve temkinli konuş.`
  : ` Hamleleri kontrol edecek bir aracın yok; varyant iddialarında temkinli ol.`}`;
const plyNum = i => `${Math.floor(i / 2) + 1}${i % 2 ? "..." : "."}`;

// Bir hattı chess.js ile oynatır: yasallık ve basit gerçekler. Değerlendirme yapmaz.
function lineSan(fen, sans) {
  const f = fen.split(" "); let n = +f[5] || 1, side = f[1]; const out = [];
  sans.forEach((s, i) => { out.push(side === "w" ? `${n}.${s}` : (i === 0 ? `${n}...${s}` : s)); if (side === "b") n++; side = side === "w" ? "b" : "w"; });
  return out.join(" ");
}
function checkLine(baseFen, moves) {
  const ch = new Chess(baseFen), played = [];
  const list = moves.slice(0, 40).map(x => String(x).trim()).filter(Boolean);
  const who = c => c === "w" ? "Beyaz" : "Siyah";
  let prev = baseFen;
  for (let i = 0; i < list.length; i++) {
    prev = ch.fen();
    const m = ch.move(list[i], { sloppy: true });
    if (!m) return `Hat ${i + 1}. hamlede bozuluyor: "${list[i]}" bu konumda yasal değil (${who(ch.turn())} oynar). Yasal kısım: ${played.length ? lineSan(baseFen, played) : "yok"}. Bu konumdaki yasal hamleler: ${ch.moves().slice(0, 60).join(", ")}.\nFEN: ${ch.fen()}`;
    played.push(m.san);
    if (ch.game_over() && i < list.length - 1) return `Hat ${lineSan(baseFen, played)} ile oyun bitiyor (${ch.in_checkmate() ? "mat" : "beraberlik"}); devamı oynanamaz.`;
  }
  const parts = [];
  if (!played.length) {
    const ms = ch.moves({ verbose: true });
    parts.push(`Başlangıç konumu. Sıra: ${who(ch.turn())}. Yasal hamleler: ${ms.map(x => x.san).join(", ")}.`);
    const caps = ms.filter(x => x.captured).map(x => x.san); if (caps.length) parts.push(`Alma hamleleri: ${caps.join(", ")}.`);
  } else {
    parts.push(`Hat yasal: ${lineSan(baseFen, played)}.`);
    parts.push(`Son hamle (${who(new Chess(prev).turn())}): ${moveFacts(prev, played[played.length - 1])}`);
    if (ch.in_stalemate()) parts.push("Pat: beraberlik."); else if (!ch.in_checkmate()) parts.push(`Sıra: ${who(ch.turn())}.`);
  }
  const mb = matBal(ch); parts.push(`Materyal (Beyaz eksi Siyah): ${mb >= 0 ? "+" : ""}${mb}.`);
  parts.push(`FEN: ${ch.fen()}\nTahta (büyük harf beyaz):\n${ch.ascii()}`);
  return parts.join(" ");
}
// Koça verilen araç. getFen(input) başlangıç konumunu döndürür ya da Error fırlatır.
function fenOf(input, getFen) {
  if (input && typeof input.fen === "string" && input.fen.trim()) {
    const f = input.fen.trim(), v = new Chess().validate_fen(f);
    if (!v.valid) throw new Error("FEN geçersiz: " + v.error);
    return f;
  }
  return getFen(input);
}
function lineTool(getFen, withPly, baseDesc, startOpt = false) {
  const props = { moves: { type: "array", items: { type: "string" }, description: 'SAN hamleleri sırayla, ör. ["Nxe5", "Qh5"]. Boş dizi başlangıç konumunu ve yasal hamleleri verir.' } };
  props.fen = { type: "string", description: "İsteğe bağlı. Başlangıç konumu olarak bu FEN kullanılır (ör. öğrencinin mesajındaki deneme tahtası FEN'i); verilirse öteki başlangıç seçenekleri yok sayılır." };
  if (startOpt) props.from = { type: "string", enum: ["board", "start"], description: 'Nereden başlansın: "board" = öğrencinin tahtasındaki konum (varsayılan), "start" = satrancın başlangıç konumu; o zaman moves 1. hamleden itibaren tam hattı içerir (ör. ["e4","e5","Nf3",...]). Tahtadakinden ÖNCEKİ bir hamleyi ya da başka bir hattı incelemek için "start" kullan.' };
  if (withPly) props.ply = { type: "integer", description: "Oyunun başından kaç yarım hamle sonrasından başlanacağı (0 = ilk konum)." };
  return {
    name: "check_line",
    description: withPly
      ? "Öğrencinin oyununda ply yarım hamle sonrasındaki konumdan başlayıp verilen SAN hamlelerini chess.js ile oynatır. Döndürür: her hamle yasal mı, şah ya da mat var mı, son hamleden sonra rakibin mat eden hamleleri, alabileceği taşlar ve geri alma, şah çekişleri, materyal, FEN ve tahta. Değerlendirme yapmaz, yalnızca kurallar."
      : (baseDesc || "Ders konumundan (ilk mesajdaki FEN; ustanın ya da doğru hamlenin ÖNCESİ)") + (startOpt ? " (ya da from=\"start\" ile satrancın başlangıç konumundan)" : "") + " başlayıp verilen SAN hamlelerini chess.js ile oynatır. Döndürür: her hamle yasal mı, şah ya da mat var mı, son hamleden sonra rakibin mat eden hamleleri, alabileceği taşlar ve geri alma, şah çekişleri, materyal, FEN ve tahta. Değerlendirme yapmaz, yalnızca kurallar.",
    schema: { type: "object", properties: props, required: withPly ? ["moves", "ply"] : ["moves"] },
    run(input) {
      if (!input || typeof input !== "object") throw new Error("girdi bir nesne olmalı");
      if (!Array.isArray(input.moves) || !input.moves.every(x => typeof x === "string")) throw new Error("moves bir metin dizisi olmalı");
      return checkLine(fenOf(input, getFen), input.moves);
    }
  };
}

// ================= Motor: Stockfish 19 (tarayıcıda, Web Worker) =================
// Önce hızlı WASM sürümü, olmazsa saf JavaScript (asm.js) sürümü. İkisi de olmazsa motor gizlenir.
const ENGINES = [["wasm", "vendor/stockfish/stockfish-19-lite-single.js", 25000], ["asm", "vendor/stockfish/stockfish-19-asm.js", 60000]];
const ENG = { w: null, kind: null, state: "off", p: null, q: Promise.resolve(), onLine: null };
function engStatusChanged() { const el = $("#engset"); if (el) renderEngineStatus(el); }
function engTry(src, ms) {
  return new Promise((res, rej) => {
    let w; try { w = new Worker(src); } catch (e) { return rej(e); }
    const t = setTimeout(() => { w.terminate(); rej(new Error("timeout")); }, ms);
    w.onerror = e => { clearTimeout(t); w.terminate(); rej(e); };
    w.onmessage = ev => { if (String(ev.data).trim() === "uciok") { clearTimeout(t); res(w); } };
    w.postMessage("uci");
  });
}
function engine() {
  if (ENG.p) return ENG.p;
  ENG.state = "loading"; engStatusChanged();
  ENG.p = (async () => {
    for (const [kind, src, ms] of ENGINES) {
      try {
        const w = await engTry(src, ms);
        w.onmessage = ev => { if (ENG.onLine) ENG.onLine(String(ev.data)); };
        w.onerror = () => { ENG.state = "failed"; engStatusChanged(); };
        w.postMessage("setoption name Hash value 16");
        ENG.w = w; ENG.kind = kind; ENG.state = "ready"; engStatusChanged();
        return w;
      } catch (e) { /* sıradaki sürümü dene */ }
    }
    ENG.state = "failed"; engStatusChanged();
    throw Object.assign(new Error("engine"), { code: "no_engine" });
  })();
  return ENG.p;
}
// Tek seferde tek arama. Skorlar sırası gelen taraf açısından: {cp} ya da {mate}.
function engSearch(fen, { depth = 16, movetime = 3000, multipv = 1, searchmoves = null, elo = 0 } = {}) {
  const run = async () => {
    const w = await engine();
    return new Promise((res, rej) => {
      const lines = {};
      const guard = setTimeout(() => { w.postMessage("stop"); }, movetime + 4000);
      const dead = setTimeout(() => { ENG.onLine = null; rej(Object.assign(new Error("engine"), { code: "no_engine" })); }, movetime + 15000);
      ENG.onLine = line => {
        if (line.startsWith("No such option")) console.warn("Stockfish:", line);
        if (line.startsWith("info ") && line.includes(" score ") && line.includes(" pv ") && !/ (lowerbound|upperbound)/.test(line)) {
          const mp = +((line.match(/ multipv (\d+)/) || [])[1] || 1), d = +((line.match(/ depth (\d+)/) || [])[1] || 0);
          const sm = line.match(/ score (cp|mate) (-?\d+)/);
          if (sm) lines[mp] = { depth: d, [sm[1]]: +sm[2], pv: line.split(" pv ")[1].trim().split(/\s+/) };
        } else if (line.startsWith("bestmove")) {
          clearTimeout(guard); clearTimeout(dead); ENG.onLine = null;
          res({ best: line.split(/\s+/)[1], lines: Object.keys(lines).sort((a, b) => a - b).map(k => lines[k]) });
        }
      };
      w.postMessage(`setoption name UCI_LimitStrength value ${elo ? "true" : "false"}`);
      if (elo) w.postMessage(`setoption name UCI_Elo value ${elo}`);
      w.postMessage(`setoption name MultiPV value ${multipv}`);
      w.postMessage(`position fen ${fen}`);
      w.postMessage(`go depth ${depth} movetime ${movetime}${searchmoves && searchmoves.length ? " searchmoves " + searchmoves.join(" ") : ""}`);
    });
  };
  const p = ENG.q.then(run, run); ENG.q = p.catch(() => {}); return p;
}
const engVal = s => s.mate != null ? (s.mate > 0 ? 100 - s.mate : -100 - s.mate) : s.cp / 100;
// sign: +1 sırası gelen taraf açısından, -1 öteki taraf açısından
function fmtScore(s, sign = 1) {
  if (s.mate != null) { const m = s.mate * sign; return m > 0 ? `M${m} (mat ediyor)` : m < 0 ? `-M${-m} (mat yiyor)` : "mat"; }
  const v = sign * s.cp / 100; return (v > 0 ? "+" : v < 0 ? "−" : "") + Math.abs(v).toFixed(1);
}
function uciSan(fen, pv, max = 6) {
  const ch = new Chess(fen), out = [];
  for (const u of pv.slice(0, max)) { const m = ch.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }); if (!m) break; out.push(m.san); }
  return out;
}
const sanUci = (fen, san) => { const m = new Chess(fen).move(san, { sloppy: true }); return m ? m.from + m.to + (m.promotion || "") : null; };
const engName = () => ENG.kind === "asm" ? "Stockfish 19 (yedek JS sürümü)" : "Stockfish 19 lite";
// Aynı konumda birkaç hamleyi karşılaştırır; skorlar hamleyi yapan taraf açısından.
async function engCompare(fen, sans) {
  const ucis = sans.map(s => sanUci(fen, s));
  const best = await engSearch(fen, { depth: 16, movetime: 2500 });
  const cmp = await engSearch(fen, { depth: 16, movetime: 3000, multipv: ucis.filter(Boolean).length, searchmoves: ucis.filter(Boolean) });
  const top = best.lines[0];
  return {
    depth: Math.min(top ? top.depth : 0, ...cmp.lines.map(l => l.depth)),
    best: top ? { san: uciSan(fen, top.pv, 1)[0], score: top, line: uciSan(fen, top.pv, 6) } : null,
    moves: sans.map((s, i) => { const l = cmp.lines.find(x => x.pv[0] === ucis[i]); return { san: s, score: l || null }; })
  };
}
function engCompareText(r, labels) {
  const parts = r.moves.map((m, i) => `${labels[i]} ${m.san} ${m.score ? fmtScore(m.score) : "?"}`);
  const sameBest = r.best && r.moves.some(m => m.san === r.best.san);
  return `${engName()}, derinlik ${r.depth}: ${parts.join(" · ")}.${r.best && !sameBest ? ` Motorun ilk tercihi ise ${r.best.san} ${fmtScore(r.best.score)}.` : ""}${r.best ? ` Motorun hattı: ${r.best.line.join(" ")}` : ""}`;
}
// Koçun motor aracı
function engineTool(getFen, withPly, baseDesc, startOpt = false) {
  const props = { moves: { type: "array", items: { type: "string" }, description: 'Önce oynanacak SAN hamleleri, ör. ["Bxf6", "Qxf6"]. Boş dizi başlangıç konumunu değerlendirir.' } };
  props.fen = { type: "string", description: "İsteğe bağlı. Başlangıç konumu olarak bu FEN kullanılır (ör. öğrencinin mesajındaki deneme tahtası FEN'i); verilirse öteki başlangıç seçenekleri yok sayılır." };
  if (startOpt) props.from = { type: "string", enum: ["board", "start"], description: 'Nereden başlansın: "board" = öğrencinin tahtasındaki konum (varsayılan), "start" = satrancın başlangıç konumu; o zaman moves 1. hamleden itibaren tam hattı içerir (ör. ["e4","e5","Nf3",...]). Tahtadakinden ÖNCEKİ bir hamleyi ya da başka bir hattı incelemek için "start" kullan.' };
  if (withPly) props.ply = { type: "integer", description: "Oyunun başından kaç yarım hamle sonrasından başlanacağı (0 = ilk konum)." };
  return {
    name: "engine_eval",
    description: `Stockfish 19 motoruyla, ${withPly ? "oyunda ply yarım hamle sonrasındaki konumdan" : (baseDesc ? baseDesc.toLowerCase() : "ders konumundan (ilk mesajdaki FEN)")}${startOpt ? ' (ya da from="start" ile satrancın başlangıç konumundan)' : ""} başlayıp verilen hamleler oynandıktan sonraki konumu değerlendirir. Döndürür: değerlendirme (Beyaz açısından, piyon cinsinden; M mat), derinlik ve en iyi iki devam (SAN). Bir değerlendirme birkaç saniye sürer; bir cevapta en fazla 3-4 kez çağır.`,
    schema: { type: "object", properties: props, required: withPly ? ["moves", "ply"] : ["moves"] },
    async run(input) {
      if (!input || typeof input !== "object") throw new Error("girdi bir nesne olmalı");
      if (!Array.isArray(input.moves) || !input.moves.every(x => typeof x === "string")) throw new Error("moves bir metin dizisi olmalı");
      const base = fenOf(input, getFen), ch = new Chess(base), played = [];
      for (const s of input.moves.slice(0, 40)) { const m = ch.move(String(s).trim(), { sloppy: true }); if (!m) return `"${s}" bu konumda yasal değil (yasal kısım: ${played.length ? lineSan(base, played) : "yok"}). Önce check_line ile hattı düzelt.`; played.push(m.san); }
      if (ch.in_checkmate()) return `${lineSan(base, played)}: MAT.`;
      if (ch.game_over()) return `${lineSan(base, played)}: oyun berabere bitti.`;
      let r;
      try { r = await engSearch(ch.fen(), { depth: 16, movetime: 3000, multipv: 2 }); }
      catch (e) { throw new Error("Motor bu cihazda çalışmıyor; kurallara ve kendi bilgine göre devam et, bunu öğrenciye söyle."); }
      const sign = ch.turn() === "w" ? 1 : -1, who = ch.turn() === "w" ? "Beyaz" : "Siyah";
      const top = r.lines[0];
      if (!top) return "Motor bu konumda değerlendirme vermedi.";
      return `${played.length ? lineSan(base, played) + " sonrası" : "Başlangıç konumu"}, sıra ${who}. ${engName()}, derinlik ${top.depth}. Değerlendirme (Beyaz açısından): ${fmtScore(top, sign)}. En iyi devamlar: ${r.lines.map((l, i) => `${i + 1}) ${lineSan(ch.fen(), uciSan(ch.fen(), l.pv, 6))} (${fmtScore(l, sign)})`).join("; ")}.`;
    }
  };
}
function renderEngineStatus(el) {
  const st = { off: "Henüz yüklenmedi. İlk kullanımda kendiliğinden yüklenir.", loading: "Yükleniyor…", ready: ENG.kind === "asm" ? "Hazır (yedek JavaScript sürümü: daha yavaş ama çalışıyor)." : "Hazır (hızlı WASM sürümü).", failed: "Bu cihazda ya da bu sayfada çalışmadı. Koç motorsuz devam eder." }[ENG.state];
  el.innerHTML = `<h3>Motor</h3><p class="small">Stockfish 19 tarayıcında çalışır, internete ya da ücrete gerek yok. Tahmin modunda ve bulmacalarda hamleni puanlar, koç da hatları ona sorar.</p><div class="fb ${ENG.state === "ready" ? "ok" : ENG.state === "failed" ? "no" : "info"}" id="engst"></div>${ENG.state === "off" ? `<div class="btns"><button class="btn sm" id="engtry" type="button">Motoru şimdi dene</button></div>` : ""}`;
  $("#engst", el).textContent = "Durum: " + st;
  const b = $("#engtry", el); if (b) b.onclick = () => { engine().then(() => engSearch(new Chess().fen(), { depth: 10, movetime: 800 })).catch(() => {}); };
}
// Motor sonucunu bir kutuya yazar; motor yoksa kutuyu gizler.
function showEngine(el, fen, sans, labels, onDone) {
  if (!el || typeof Worker === "undefined") { if (el) el.hidden = true; return; }
  el.hidden = false; el.className = "eng small"; el.textContent = "Motor hesaplıyor…";
  engCompare(fen, sans).then(r => { const t = engCompareText(r, labels); if (el.isConnected) el.textContent = t; if (onDone) onDone(t); })
    .catch(() => { if (el.isConnected) { el.textContent = "Motor bu cihazda çalışmadı."; } });
}

// ---------- Sohbet altyapısı ----------
let sampleTools = false;
const liveChats = new Set();
function abortChats() { liveChats.forEach(c => c.abort()); liveChats.clear(); }
const cancelled = () => Object.assign(new Error("cancelled"), { code: "cancelled" });
const isCancel = e => !!e && (e.code === "cancelled" || e.name === "APIUserAbortError");
// Orta çıktıda yedek modele geçildiyse son "fallback" bloğundan önceki düşünce ve araç bloklarını geri gönderme
function echoContent(content) {
  let fb = -1; content.forEach((b, i) => { if (b.type === "fallback") fb = i; });
  if (fb < 0) return content;
  const drop = new Set(["thinking", "redacted_thinking", "tool_use"]);
  return content.filter((b, i) => i >= fb || !drop.has(b.type));
}
async function apiChat(history, userContent, { onText, signal, tools: tl }) {
  const key = apiKey(); if (!key) throw Object.assign(new Error("no key"), { code: "no_key" });
  const Anthropic = await loadSdk();
  const client = new Anthropic({ apiKey: key, dangerouslyAllowBrowser: true });
  const model = apiModel();
  const msgs = history.concat([{ role: "user", content: userContent }]); // yalnızca başarıda geri yazılır
  const tools = tl && tl.length ? tl.map(t => ({ name: t.name, description: t.description, input_schema: t.schema, eager_input_streaming: true })) : null;
  let shown = "", rounds = 0, retries = 0;
  for (;;) {
    if (signal && signal.aborted) throw cancelled();
    const params = { model, max_tokens: 16000, output_config: { effort: "high" }, messages: msgs };
    if (tools) { params.tools = tools; if (rounds >= 5) params.tool_choice = { type: "none" }; }
    if (model !== "claude-haiku-5-5") { params.betas = ["server-side-fallback-2026-07-01"]; params.fallbacks = "default"; }
    const stream = client.beta.messages.stream(params);
    const onAbort = () => stream.abort(); if (signal) signal.addEventListener("abort", onAbort);
    const prefix = shown ? shown + "\n\n" : ""; let roundText = "";
    stream.on("text", d => { roundText += d; if (onText) onText(prefix + roundText); });
    let msg;
    try { msg = await stream.finalMessage(); retries = 0; }
    catch (e) {
      if (signal && signal.aborted) throw cancelled();
      // okunamayan araç girdisi ya da yarıda kopan akış: bir kez yeniden dene; API hatalarını yukarı ver
      if (e instanceof Anthropic.APIError || retries++ >= 1) throw e;
      continue;
    } finally { if (signal) signal.removeEventListener("abort", onAbort); }
    if (msg.stop_reason === "refusal") throw Object.assign(new Error("refusal"), { code: "refusal" });
    const content = echoContent(msg.content);
    const text = content.filter(b => b.type === "text").map(b => b.text).join("");
    if (text.trim()) shown = prefix + text;
    const uses = content.filter(b => b.type === "tool_use");
    if (msg.stop_reason === "max_tokens" && uses.length) throw Object.assign(new Error("too long"), { code: "too_long" });
    msgs.push({ role: "assistant", content });
    if (msg.stop_reason === "pause_turn") { rounds++; continue; }
    if (!uses.length) break;
    if (onText) onText(prefix + (text.trim() ? text + "\n\n" : "") + "(Koç hattı kontrol ediyor…)");
    const results = [];
    for (const u of uses) {
      const t = (tl || []).find(x => x.name === u.name);
      try { if (!t) throw new Error("bilinmeyen araç: " + u.name); results.push({ type: "tool_result", tool_use_id: u.id, content: String(await t.run(u.input)) }); }
      catch (e) { results.push({ type: "tool_result", tool_use_id: u.id, is_error: true, content: "Hata: " + String(e && e.message || e) }); }
      if (signal && signal.aborted) throw cancelled();
    }
    msgs.push({ role: "user", content: results });
    rounds++;
  }
  if (!shown.trim()) throw Object.assign(new Error("empty"), { code: "empty_completion" });
  return { text: shown, msgs };
}
async function chatSend(chat, body, onText) {
  const first = chat.txt.length === 0;
  const intro = typeof chat.intro === "function" ? chat.intro() : chat.intro;
  const content = first ? intro + (body ? "\n\n" + body : "") : body;
  const ctl = new AbortController(); const live = { abort: () => ctl.abort() }; chat.live = live; liveChats.add(live);
  try {
    let text;
    if (sampleFn) {
      const opts = { cache: false, modelTier: "complex", signal: ctl.signal, onText: ({ text }) => onText && onText(text) };
      if (chat.tools && chat.tools.length && sampleTools) opts.tools = chat.tools.map(t => ({ name: t.name, description: t.description, inputSchema: t.schema, execute: input => t.run(input) }));
      text = (await sampleFn(chat.txt.concat([{ role: "user", content }]), opts)).text;
    } else {
      const r = await apiChat(chat.api, content, { onText, signal: ctl.signal, tools: chat.tools });
      chat.api = r.msgs; text = r.text;
    }
    chat.txt.push({ role: "user", content }, { role: "assistant", content: text });
    return text;
  } finally { liveChats.delete(live); chat.live = null; }
}
// Koçla sohbet kutusu. o: {intro, tools, askLabel, reasoning, reasonLabel, autoStart, decorate, placeholder}
function mountChat(host, o) {
  const chat = { intro: o.intro, tools: o.tools || [], api: [], txt: [], busy: false, live: null };
  host.hidden = false; host.className = "chatbox";
  host.innerHTML = `<div class="chatlog" aria-live="polite"></div><div class="chatin"><label class="small"></label><textarea rows="3"></textarea><div class="btns"><button class="btn pri" type="button" data-send></button><button class="btn sm" type="button" data-stop hidden>Durdur</button></div><div class="fb no" data-err hidden></div></div>`;
  const log = $(".chatlog", host), lab = $("label", host), ta = $("textarea", host), sendBtn = $("[data-send]", host), stopBtn = $("[data-stop]", host), err = $("[data-err]", host);
  const id = "ct" + Math.random().toString(36).slice(2, 8); ta.id = id; lab.htmlFor = id;
  const bubble = (who, t) => { const d = document.createElement("div"); d.className = "msg " + who; d.textContent = t; log.appendChild(d); return d; };
  const setMode = () => {
    const pre = !chat.txt.length && o.askLabel;
    lab.textContent = pre ? (o.reasonLabel || "") : "Koça yaz: itiraz et, kendi fikrini anlat ya da yeni bir hat sor";
    lab.hidden = pre && !o.reasoning; ta.hidden = pre && !o.reasoning;
    ta.placeholder = pre ? "İsteğe bağlı. Ör. f7'ye baskı kurduğunu düşündüm, çünkü…" : (o.placeholder || "Ör. Ama Qh5 oynasam f7'yi almıyor muyum?");
    sendBtn.textContent = pre ? o.askLabel : "Gönder";
  };
  const send = async () => {
    if (chat.busy) return;
    const raw = ta.value.trim(), first = !chat.txt.length;
    if (!first && !raw) { ta.focus(); return; }
    chat.busy = true; sendBtn.disabled = true; stopBtn.hidden = false; err.hidden = true;
    const me = bubble("me", raw || o.askLabel || "");
    const coach = bubble("coach wait", "Koç düşünüyor… (yarım dakika ya da biraz daha sürebilir)");
    ta.value = "";
    let body = raw ? (first ? (o.askLabel ? "Öğrencinin kendi düşüncesi: " : "Öğrencinin mesajı: ") + raw : raw) : "";
    if (o.decorate) body = o.decorate(body);
    body += sbNote();
    try {
      const t = await chatSend(chat, body, x => { coach.textContent = x; coach.classList.remove("wait"); });
      coach.textContent = t; coach.classList.remove("wait");
    } catch (e) {
      coach.remove(); me.remove(); ta.value = raw;
      if (!isCancel(e)) { err.hidden = false; err.textContent = aiError(e); }
    } finally { chat.busy = false; sendBtn.disabled = false; stopBtn.hidden = true; if (host.isConnected) setMode(); }
  };
  sendBtn.onclick = send;
  stopBtn.onclick = () => { if (chat.live) chat.live.abort(); };
  ta.onkeydown = e => { if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); send(); } };
  setMode();
  if (o.autoStart) send();
  return chat;
}

// ---------- Bağlamlar: ilk mesajlar ----------
function guessChat(g, target, wrong, getEng = () => "") {
  const before = new Chess(); for (let i = 0; i < target; i++) before.move(g.moves[i]);
  const fen = before.fen(), hero = g.hero === "w" ? "Beyaz" : "Siyah", name = g.kind === "tal" ? "Tal" : g.kind === "morphy" ? "Morphy" : "usta";
  const cont = g.moves.slice(target, target + 8).map((s, k) => plyNum(target + k) + s).join(" ");
  const master = name === "usta" ? "Ustanın" : name + "'nin";
  const task = wrong.length
    ? `Görev: Önce öğrencinin hamlesini değerlendir: taş mı kaybediyor, mat mı yiyor, bir tehdidi mi kaçırıyor, yoksa makul bir alternatif mi? Öğrenci kendi düşüncesini yazdıysa değerlendirmene onunla başla: fikrinde doğru olan ne, nerede bozuluyor. Bunu somut hamlelerle göster. Sonra ${master.toLowerCase()} hamlesinin neyi başardığını ve neden daha güçlü olduğunu anlat. Son cümlede öğrencinin bir dahaki sefere bakması gereken tek işareti söyle.`
    : `Görev: Öğrenci hamleyi buldu ya da cevaba baktı. Bu hamlenin fikrini anlat: neyi tehdit ediyor, rakibin hangi zaafını kullanıyor, akla gelen doğal alternatifler neden daha zayıf. Son cümlede bu tür konumlarda bakılacak tek işareti söyle.`;
  const intro = `Sen Türkçe konuşan, Morphy ve Tal tarzı saldırı satrancı öğreten bir koçsun. Öğrencin chess.com rapid 1450 civarında.
Öğrenci ünlü bir oyunda "ustanın hamlesini bul" alıştırması yapıyor. Oyun: ${g.white} – ${g.black}, ${g.year} (${g.opening}). Öğrenci ${hero} tarafında, ${name}'nin yerinde.
Konum (FEN): ${fen}
Tahta (büyük harf beyaz, küçük harf siyah; ${hero} oynayacak):
${before.ascii()}
Son oynanan hamle: ${target > 0 ? plyNum(target - 1) + g.moves[target - 1] : "yok"}
${wrong.length ? `Öğrencinin denediği hamle(ler): ${wrong.join(", ")}\n` : ""}${master} oynadığı hamle: ${g.moves[target]}. Oyunun devamı: ${cont}
Bu an için ders notu: ${g.notes[target] || "yok"}

Kesin bilgiler (chess.js):
${wrong.map(w => "- Öğrenci " + moveFacts(fen, w)).join("\n")}${wrong.length ? "\n" : ""}- Usta ${moveFacts(fen, g.moves[target])}

${task}
${COACH_RULES}
${chatRules()}`;
  const last = wrong[wrong.length - 1];
  return {
    intro: () => intro + (getEng() ? `\n\nMotor sonucu (${hero} açısından, piyon cinsinden): ${getEng()}` : ""), tools: [lineTool(() => fen, false), engineTool(() => fen, false)], reasoning: wrong.length > 0,
    askLabel: wrong.length ? `Koça sor: neden ${last} değil de ${g.moves[target]}?` : `Koça sor: ${g.moves[target]} hamlesinin fikri ne?`,
    reasonLabel: wrong.length ? `${last} oynarken ne düşündün? Yazarsan koç senin fikrinden başlar (isteğe bağlı).` : ""
  };
}
function puzzleMissChat(p, fenAtMove, wrong, getEng = () => "") {
  const san = solutionSan(p), pos = new Chess(fenAtMove), last = wrong[wrong.length - 1];
  const intro = `Sen Türkçe konuşan, saldırı satrancı öğreten bir koçsun. Öğrencin chess.com rapid 1450 civarında.
Bulmacada öğrenci yanlış hamle yaptı. Konum (FEN): ${fenAtMove}
Tahta (büyük harf beyaz, küçük harf siyah; ${pos.turn() === "w" ? "Beyaz" : "Siyah"} oynayacak):
${pos.ascii()}
Bulmacanın tam çözümü (ilk hamle rakibin, bu konum çözümün içinde bir yerde): ${san.join(" ")}
Öğrencinin denediği hamle(ler): ${wrong.join(", ")}
Lichess temaları: ${(p.th || []).join(", ")}

Kesin bilgiler (chess.js):
${wrong.map(w => "- Öğrenci " + moveFacts(fenAtMove, w)).join("\n")}

Görev: Öğrencinin hamlesinin neden işe yaramadığını anlat: rakibin en iyi cevabı ne, hangi tehdit ya da kazanç kaçtı? Öğrenci kendi düşüncesini yazdıysa ona cevap vererek başla. Sonra doğru hamlenin fikrini anlat. Son cümlede bu kalıbı tanımak için tek işareti söyle.
${COACH_RULES}
${chatRules()}`;
  return { intro: () => intro + (getEng() ? `\n\nMotor sonucu (öğrencinin açısından, piyon cinsinden): ${getEng()}` : ""), tools: [lineTool(() => fenAtMove, false), engineTool(() => fenAtMove, false)], reasoning: true, askLabel: `Benim hamlem (${last}) neden olmadı?`, reasonLabel: `${last} oynarken ne düşündün? (isteğe bağlı)` };
}
function drillChat(o, l, miss, getEng = () => "") {
  const pos = new Chess(miss.fen), side = o.side === "w" ? "Beyaz" : "Siyah";
  const intro = `Sen Türkçe konuşan, Morphy ve Tal tarzı saldırı satrancı öğreten bir koçsun. Öğrencin chess.com rapid 1450 civarında.
Öğrenci repertuvarındaki ${o.name} açılışını (${o.group}; öğrenci ${side} oynuyor) ezberliyor. Açılışın fikri: ${o.tagline} ${o.summary}
Hat: ${l.name}: ${lineSan(new Chess().fen(), l.moves)}
${plyNum(miss.ply)} hamlesinde repertuvar ${miss.right} oynuyor, öğrenci ${miss.wrong} oynadı.
Konum (FEN): ${miss.fen}
Tahta (büyük harf beyaz, küçük harf siyah; ${side} oynayacak):
${pos.ascii()}
Repertuvardaki not: ${(l.why && l.why[miss.ply]) || "yok"}

Kesin bilgiler (chess.js):
- Öğrenci ${moveFacts(miss.fen, miss.wrong)}
- Repertuvar ${moveFacts(miss.fen, miss.right)}

Görev: Öğrencinin hamlesini değerlendir. Açılışta çoğu zaman birden fazla iyi hamle vardır: öğrencinin hamlesi de oynanabilirse bunu açıkça söyle, kötüyse neden kötü olduğunu somut göster. Öğrenci kendi düşüncesini yazdıysa ona cevap vererek başla. Sonra repertuvar hamlesinin bu açılışın saldırı planına nasıl hizmet ettiğini anlat: hangi kare hedef, hangi taş nereye gidecek, hangi piyon kırılması hazırlanıyor. Son cümlede bu hamleyi hatırlamak için tek bir ipucu ver.
${COACH_RULES}
${chatRules()}`;
  return {
    intro: () => intro + (getEng() ? `\n\nMotor sonucu (${side} açısından, piyon cinsinden): ${getEng()}` : ""),
    tools: [lineTool(() => miss.fen, false), engineTool(() => miss.fen, false)], reasoning: true,
    askLabel: `Koça sor: neden ${miss.wrong} değil de ${miss.right}?`, reasonLabel: `${miss.wrong} oynarken ne düşündün? (isteğe bağlı)`
  };
}
function openingChat(o) {
  let lastFen = new Chess().fen();
  const m = o.map, side = o.side === "w" ? "Beyaz" : "Siyah", start = new Chess().fen();
  const intro = `Sen Türkçe konuşan, Morphy ve Tal tarzı saldırı satrancı öğreten bir koçsun. Öğrencin chess.com rapid 1450 civarında, şah kanadına saldırmayı seviyor ve 1600'e çıkmak istiyor.
Öğrenci repertuvarındaki bir açılışı çalışıyor: ${o.name} (${o.group}; öğrenci ${side} oynuyor). Açılışın fikri: ${o.tagline} ${o.summary}
Saldırı haritası. Hedef kareler: ${m.targets.map(t => `${t.sq} (${t.label})`).join("; ")}. Taşların yolları: ${m.arrows.map(a => `${a.path.join("-")} ${a.label}`).join("; ")}. Piyon kırılmaları: ${m.breaks.join(" ")} Rakip şunu yaparsa: ${m.ifThen.map(r => `${r.if} → ${r.then}`).join("; ")}.
Repertuvar hatları: ${o.lines.map(l => `${l.name}: ${lineSan(start, l.moves)}`).join(" | ")}
Öğrencinin her mesajının sonunda tahtasında o an duran konum yazılı. Soruyu önce o konuma göre anla; araçlar varsayılan olarak o konumdan başlar. Soru tahtadakinden önceki bir hamleyle ya da başka bir hatla ilgiliyse araçlara from="start" ver ve hattı 1. hamleden itibaren tam yaz (repertuvar hatları yukarıda). Öğrenci repertuvar dışı bir rakip hamlesi sorarsa planı haritaya göre anlat ve hattı motorla kontrol et.
Hamleleri SAN ile yaz. Başlık, liste ya da markdown kullanma. İlk cevabın da kısa olsun: 3-8 cümle.
${chatRules()}`;
  const baseDesc = "Öğrencinin son mesajındaki tahta konumundan";
  const fenFor = input => input && input.from === "start" ? start : lastFen;
  return {
    intro, tools: [lineTool(fenFor, false, baseDesc, true), engineTool(fenFor, false, baseDesc, true)],
    placeholder: "Ör. Bu açılışta neden d4'ü bu kadar erken itiyoruz? Rakip başka bir hamle yaparsa ne yaparım?",
    decorate: body => { lastFen = B.chess ? B.chess.fen() : start; const ch = new Chess(lastFen); return `${body}\n\n(Tahtadaki konum, ${ch.turn() === "w" ? "Beyaz" : "Siyah"} oynayacak. FEN: ${lastFen})`; }
  };
}
function solutionSan(p) { const ch = new Chess(p.fen); return p.moves.map(u => ch.move({ from: u.slice(0, 2), to: u.slice(2, 4), promotion: u[4] }).san); }
function puzzleWhyChat(p) {
  const san = solutionSan(p); const pos = new Chess(p.fen); pos.move(san[0]); const fen = pos.fen();
  const intro = `Sen Mikhail Tal tarzı saldırgan satranç öğreten Türkçe konuşan bir koçsun. Öğrencin chess.com rapid 1450 civarında.
Bulmaca konumu, rakibin ilk hamlesi ${san[0]} oynandıktan sonra (FEN): ${fen}
Tahta (büyük harf beyaz):
${pos.ascii()}
Çözüm (öğrencinin ve rakibin hamleleri sırayla): ${san.slice(1).join(" ")}
Lichess temaları: ${(p.th || []).join(", ")}

Görev: Bu çözümün NEDEN işe yaradığını 4-6 kısa cümleyle anlat: hangi saldırı motifi, rakibin hangi taşı aşırı yüklü ya da savunmasız, rakip neden kurtulamıyor ve öğrencinin bir sonraki oyunda bu kalıbı tanıması için hangi işarete bakması gerektiği. Başlık ya da markdown kullanma. Kendin motor gibi skor uydurma; emin olmadığın yerde "muhtemelen" de.
${chatRules()}`;
  return { intro, tools: [lineTool(() => fen, false), engineTool(() => fen, false)], autoStart: true, askLabel: "Bu çözüm neden işe yarıyor?" };
}

// ================= Görünümler =================
// Her gün başka bir oyun ve (haftada birden çok varsa) başka bir açılış: tema aynı kalır.
const dayIdx = () => ((daysBetween(S.start, today()) % 7) + 7) % 7;
function dayGame(w) {
  const main = DATA.gameById[w.game], kind = main.kind;
  const opGames = w.openings.flatMap(id => (DATA.openingById[id] || { games: [] }).games);
  const same = DATA.games.filter(g => g.kind === kind).map(g => g.id);
  const pool = [...new Set([w.game, ...same.filter(id => opGames.includes(id)), ...same, ...opGames])].filter(id => DATA.gameById[id]);
  return DATA.gameById[pool[dayIdx() % pool.length]];
}
const dayOpening = w => DATA.openingById[w.openings[dayIdx() % w.openings.length]];
// Açılış adımı her gün bir sonraki işe geçer: önce öğrenilmemiş hatlar teker teker,
// hepsi öğrenilince sırayla "planı bul" testi, açılış bulmacaları, bota karşı oyun ve tekrar.
// Günün görevi o gün ilk bakıldığında seçilir ve gün boyu değişmez.
function openTask(o) {
  const P = (S.oplan ||= {})[o.id] ||= { d: null, t: null, n: 0 };
  if (P.d === today() && P.t) return P.t;
  const st = S.lines[o.id] || {};
  const fresh = o.lines.findIndex((_, i) => !st[i]);
  let t;
  if (fresh >= 0) t = { kind: "line", li: fresh };
  else {
    const cyc = [o.quiz.length ? "quiz" : null, (DATA.puzzles.openings[o.puzzles] || []).length ? "puz" : null, "bot", "review"].filter(Boolean);
    t = { kind: cyc[P.n % cyc.length] }; P.n++;
  }
  P.d = today(); P.t = t; save(); return t;
}
const isOpenTask = (id, kind) => { const P = (S.oplan || {})[id]; return !!(P && P.d === today() && P.t && P.t.kind === kind); };
function openTaskText(o, t) {
  const st = S.lines[o.id] || {}, learned = o.lines.filter((_, i) => st[i]).length;
  if (t.kind === "line") return `Yeni hat (${t.li + 1}/${o.lines.length}): ${o.lines[t.li].name}. Önce hamleleri nedenleriyle izle, sonra tahtada ezberden oyna.`;
  if (t.kind === "quiz") return `Bütün hatlar öğrenildi. Bugün "Planı bul" testi: açılış bitince hangi kareye saldırırsın?`;
  if (t.kind === "puz") return `Bu açılıştan gelen gerçek oyunlardan 6 bulmaca: tipik tuzaklar ve kombinasyonlar.`;
  if (t.kind === "bot") return `Bota karşı bir oyun: açılışı uygula, kitap bitince planı sürdür (oyun 5 dakikadan uzun sürebilir).`;
  return `Tekrar: zamanı gelen hattı ezberden oyna (${learned}/${o.lines.length} hat öğrenildi).`;
}
function viewToday() {
  const w = weekObj(), d = S.done[today()] || {};
  const g = dayGame(w), op = dayOpening(w);
  const motifNames = w.motifs.map(id => DATA.motifById[id].name).join(", ");
  const steps = DATA.plan.daily.map(s => {
    const what = { warm: s.what, motif: `${motifNames}: ${s.what}`, tal: `${g.white.split(",")[0]} – ${g.black.split(",")[0]}, ${g.year}. ${s.what.replace("Haftanın oyununda", "Bugünün oyununda").replace("ustanın", g.kind === "model" ? "ustanın" : heroGen(g))}`, open: `${op.name}. ${openTaskText(op, openTask(op))}` }[s.id];
    return `<li class="step ${d[s.id] ? "done" : ""}"><div class="min">${d[s.id] ? "✓" : s.min}<small>${d[s.id] ? "bitti" : "dk"}</small></div><div><b>${esc(s.id === "tal" ? heroGen(g) + " hamlesini bul" : s.name)}</b><span class="small mute">${esc(what)}</span></div><button class="btn ${d[s.id] ? "sm" : "pri"}" data-step="${s.id}" type="button">${d[s.id] ? "Tekrar" : "Başla"}</button></li>`;
  }).join("");
  const ph = phaseOf(curWeek());
  // Haftanın kaçıncı günü: başlangıç tarihinden sayılır, her gece yarısı yeni gün başlar
  const di = ((daysBetween(S.start, today()) % 7) + 7) % 7;
  const days = Array.from({ length: 7 }, (_, i) => { const dt = addDays(today(), i - di); return { n: i + 1, dt, st: i === di ? (dayDone(dt) ? "ok" : "now") : i > di ? "next" : dayDone(dt) ? "ok" : Object.keys(S.done[dt] || {}).length ? "half" : "miss" }; });
  const strip = `<div class="days" aria-label="Bu haftanın günleri">${days.map(x => `<span class="day ${x.st}" title="${x.dt}">${x.st === "ok" ? "✓" : x.n}<small>${x.st === "now" ? "bugün" : x.n + ". gün"}</small></span>`).join("")}</div>`;
  const yd = addDays(today(), -1), ydDone = dayDone(yd);
  show(`<div class="stack-v"><div>${ph ? `<span class="phase ${esc(ph.id)}">${esc(ph.name)}</span>` : ""}<h2>${curWeek()}. hafta, ${di + 1}. gün: ${esc(w.title)}</h2><p>${esc(w.focus)}</p></div>
  <div class="panel"><h3>Bugünün 25 dakikası</h3>${strip}
  ${ydDone && !Object.keys(d).length ? `<div class="fb ok">Dünkü antrenman kaydedildi. Bugün yeni gün: yeni bulmacalar seni bekliyor.</div>` : ""}
  <ol class="steps">${steps}</ol>
  ${dayDone(today()) ? `<div class="fb ok">Bugünkü antrenman tamam ve kaydedildi. ${di + 2 <= 7 ? `${di + 2}. gün yarın sabah burada açılır` : `Yarın ${Math.min(12, curWeek() + 1)}. hafta başlar`}; gün gece yarısı değişir. Şimdi bir rapid oyna, Tal Kontrolü'nü uygula ya da açılışını bota karşı dene.</div><div class="btns"><a class="btn sm" href="#bot-${esc(op.id)}">${esc(op.name)}: bota karşı oyna</a><a class="btn sm" href="#plan">Haftayı elle değiştir</a></div>` : ""}
  <p class="small mute" style="margin-top:10px">Haftanın teması 7 gün aynı kalır; oyun, bulmacalar ve ezber hattı her gün değişir. Daha fazla çalışmak istersen bitmiş adımda Tekrar'a bas.</p></div>
  <div class="panel"><h3>Bu haftanın hedefleri</h3><ul class="lst">${w.goals.map(x => `<li>${esc(x)}</li>`).join("")}</ul>
  <h3 style="margin-top:12px">Her hamlede: Tal Kontrolü</h3><ol class="lst">${DATA.plan.ritual.every.map(x => `<li>${esc(x)}</li>`).join("")}</ol></div>
  ${ph && ph.id === "morphy" ? `<div class="panel"><h3>Morphy'nin 3 kuralı</h3><p class="small mute">İlk 6 hafta her oyunda bunları uygula. Rakibin bunları çiğnediğinde onu cezalandır.</p>${morphyRulesHtml()}</div>` : ""}</div>`, { first: true });
  // tahtada haftanın Tal anı
  const gi = g.guess[0]; const ch = new Chess(); for (let i = 0; i < gi; i++) ch.move(g.moves[i]);
  setBoard({ chess: ch, orient: g.hero, movable: null, last: null });
  caption(`${g.white} – ${g.black}, ${g.year}. ${heroName(g)} burada ne oynadı? Bugünkü 3. adımda göreceksin.`);
  $$("[data-step]").forEach(b => b.onclick = () => runStep(b.dataset.step));
}
function runStep(k) {
  const w = weekObj();
  if (k === "warm") {
    show(`<div id="host"></div>`);
    puzzleSession($("#host"), pickPuzzles(DATA.puzzles.motifs.warmup, 5), { title: "Isınma: hızlı matlar", sub: "Acele etme, temiz gör.", onFinish: (r, el) => { markDone("warm"); el.innerHTML = `<a class="btn pri" href="#bugun">Bugün'e dön</a>`; } });
  } else if (k === "motif") {
    const pool = w.motifs.flatMap(id => DATA.puzzles.motifs[id]);
    show(`<div id="host"></div>`);
    puzzleSession($("#host"), pickPuzzles(pool, 6), { title: "Haftanın motifi: " + w.motifs.map(id => DATA.motifById[id].name).join(" + "), sub: DATA.motifById[w.motifs[0]].short, onFinish: (r, el) => { markDone("motif"); el.innerHTML = `<a class="btn pri" href="#bugun">Bugün'e dön</a>`; } });
  } else if (k === "tal") {
    viewGame(dayGame(w).id, true, () => markDone("tal"));
  } else if (k === "open") {
    const o = dayOpening(w), t = openTask(o);
    if (t.kind === "bot") { location.hash = "#bot-" + o.id; return; }
    viewOpening(o.id, { line: "lines", review: "drill", quiz: "quiz", puz: "puz" }[t.kind], () => markDone("open"), t);
  }
}

function viewMotifs(id) {
  if (id && DATA.motifById[id]) {
    const m = DATA.motifById[id], list = DATA.puzzles.motifs[id];
    show(`<div class="stack-v"><div><a href="#motifler" class="small">← Tüm kalıplar</a><h2>${esc(m.name)}</h2><p>${esc(m.explain)}</p></div>
    <div class="ritual"><div class="panel"><h3>Ne zaman vardır?</h3><ul class="lst">${m.signs.map(x => `<li>${esc(x)}</li>`).join("")}</ul></div><div class="panel"><h3>Nasıl yapılır?</h3><ol class="lst">${m.steps.map(x => `<li>${esc(x)}</li>`).join("")}</ol></div></div>
    <div id="host"></div></div>`);
    puzzleSession($("#host"), pickPuzzles(list, 8, daySeed() + id.length), { title: `${list.length} bulmacadan 8'i`, sub: `${solvedIn(list)}/${list.length} çözüldü.`, onFinish: (r, el) => { el.innerHTML = `<button class="btn pri" type="button" id="again">8 tane daha</button><a class="btn" href="#motifler">Kalıplara dön</a>`; $("#again").onclick = () => viewMotifs(id); } });
    return;
  }
  const extra = [DATA.motifById.warmup];
  show(`<div class="stack-v"><div><h2>Saldırı Kalıpları</h2><p>Tal'ın hesap gücünün sırrı, kafasındaki yüzlerce kalıptı. Her kalıp gerçek oyunlardan alınmış 25–40 bulmaca içeriyor. Puan aralığı 1150–1950.</p></div>
  <div class="cards">${[...DATA.motifs, ...extra].map(m => { const l = DATA.puzzles.motifs[m.id], s = solvedIn(l); return `<a class="card" href="#motif-${m.id}"><h3>${esc(m.name)}</h3><span class="small mute">${esc(m.short)}</span><div class="meter"><span style="width:${s / l.length * 100}%"></span></div><span class="small">${s}/${l.length} çözüldü</span></a>`; }).join("")}</div></div>`, { first: true });
  const ch = new Chess(DATA.puzzles.motifs.greek[0].fen);
  setBoard({ chess: ch, orient: ch.turn() === "w" ? "b" : "w", movable: null });
  caption("Bir kalıp seç. Bulmacalar tahtada açılır.");
}

// ---------- Açılışlar ----------
function linePos(o, li, ply) { const ch = new Chess(); const mv = o.lines[li].moves; for (let i = 0; i < ply; i++) ch.move(mv[i]); return ch; }
function viewOpenings() {
  const groups = [...new Set(DATA.repertoire.openings.map(o => o.group))];
  show(`<div class="stack-v"><div><h2>Saldırı Repertuvarı</h2><p>Her açılışta dört şey var: <b>saldırı haritası</b> (hangi kareler hedef, taşlar nereye gider), <b>hatlar</b> (her hamlenin nedeni), <b>planı bul</b> testi ve o açılıştan gelen gerçek <b>bulmacalar</b>.</p></div>
  <div class="panel"><h3>Bota karşı oyna</h3><p class="small">Öğrendiğin açılışı yaklaşık 1400 gücündeki bota karşı oyna. Bot önce repertuvar hattını izler, sonra kendi oynar. Açılışı seç:</p><div class="btns">${DATA.repertoire.openings.map(o => `<a class="btn sm${o.id === "evans" ? " pri" : ""}" href="#bot-${o.id}">${esc(o.name)}</a>`).join("")}</div></div>
  ${groups.map(gr => `<div><h3 style="margin-bottom:8px">${esc(gr)}</h3><div class="cards">${DATA.repertoire.openings.filter(o => o.group === gr).map(o => { const st = S.lines[o.id] || {}; const n = o.lines.filter((_, i) => st[i] && st[i].ok).length; return `<a class="card" href="#acilis-${o.id}"><h3>${esc(o.name)}</h3><span class="small mute">${esc(o.tagline)}</span><div class="meter"><span style="width:${n / o.lines.length * 100}%"></span></div><span class="small">${n}/${o.lines.length} hat ezberlendi</span></a>`; }).join("")}</div></div>`).join("")}</div>`, { first: true });
  const o = DATA.openingById.evans; showMap(o);
  caption("Örnek: Evans Gambiti saldırı haritası.");
}
function showMap(o, hl) {
  const m = o.map, ch = linePos(o, m.line, m.ply);
  const marks = {}; m.targets.forEach(t => marks[t.sq] = "tgt");
  setBoard({ chess: ch, orient: o.side, movable: null, marks, hot: hl && hl.sq, arrows: m.arrows.map((a, i) => ({ path: a.path, n: i + 1, on: hl && hl.arrow != null ? hl.arrow === i : true })) });
}
function viewOpening(id, tab = "map", onDrillDone, task) {
  const o = DATA.openingById[id]; if (!o) return viewOpenings();
  const tabs = [["map", "Saldırı haritası"], ["lines", "Hatlar"], ["drill", "Ezber"], ["quiz", "Planı bul"], ["puz", "Bulmacalar"]];
  show(`<div class="stack-v"><div><a href="#acilislar" class="small">← Tüm açılışlar</a><h2>${esc(o.name)}</h2><p>${esc(o.summary)}</p></div><div class="tabs" role="group">${tabs.filter(t => t[0] !== "quiz" || o.quiz.length).map(([k, n]) => `<button type="button" data-t="${k}" aria-pressed="${k === tab}">${n}</button>`).join("")}<button type="button" class="btn sm" id="ojump">Koça sor ↓</button><a class="btn sm pri" href="#bot-${o.id}">Bota karşı oyna</a></div><div id="otab"></div><div class="panel" id="ochatp"><h3>Koça sor</h3><p class="small mute">Bu açılışın haritasını ve hatlarını bilir, tahtadaki konumu görür. Ör. "Neden bu hamle?", "Rakip şunu oynarsa ne yaparım?", "Bu fedayı şurada yapabilir miyim?"</p><div id="ochat"></div></div></div>`);
  whenAi($("#ochat"), () => mountChat($("#ochat"), openingChat(o)));
  $("#ojump").onclick = () => { $("#ochatp").scrollIntoView({ behavior: "smooth", block: "start" }); const ta = $("#ochat textarea"); if (ta) setTimeout(() => ta.focus({ preventScroll: true }), 400); };
  $$("[data-t]").forEach(b => b.onclick = () => { token++; $$("[data-t]").forEach(x => x.setAttribute("aria-pressed", x === b)); caption(""); render(b.dataset.t); });
  const host = $("#otab");
  function render(t) {
    if (t === "map") {
      const m = o.map;
      host.innerHTML = `<div class="panel"><p class="small mute">${esc(m.caption)}</p><h3>Hedef kareler</h3><div class="legend">${m.targets.map((x, i) => `<button type="button" data-sq="${x.sq}"><span class="k sqk">${x.sq}</span><span>${esc(x.label)}</span></button>`).join("")}</div>
      <h3 style="margin-top:14px">Taşların yolları</h3><div class="legend">${m.arrows.map((a, i) => `<button type="button" data-ar="${i}"><span class="k">${i + 1}</span><span><b>${esc(a.path.join("–"))}</b> ${esc(a.label)}</span></button>`).join("")}</div>
      <h3 style="margin-top:14px">Piyon kırılmaları</h3><ul class="lst">${m.breaks.map(x => `<li>${esc(x)}</li>`).join("")}</ul>
      <h3 style="margin-top:14px">Rakip şunu yaparsa</h3><div class="scroll"><table><thead><tr><th>Rakip</th><th>Sen</th></tr></thead><tbody>${m.ifThen.map(r => `<tr><td>${esc(r.if)}</td><td>${esc(r.then)}</td></tr>`).join("")}</tbody></table></div>
      ${o.games.length ? `<h3 style="margin-top:14px">Örnek oyunlar</h3><div class="btns">${o.games.map(g => { const G = DATA.gameById[g]; return `<a class="btn sm" href="#oyun-${g}">${esc(G.white.split(",")[0])} – ${esc(G.black.split(",")[0])} ${G.year}</a>`; }).join("")}</div>` : ""}</div>`;
      showMap(o); caption("Kırmızı halkalar hedef kareler, oklar taşların yolları. Listeden birine dokununca tahtada öne çıkar.");
      $$("[data-sq]", host).forEach(b => b.onclick = () => { $$(".legend button", host).forEach(x => x.classList.toggle("on", x === b)); showMap(o, { sq: b.dataset.sq }); });
      $$("[data-ar]", host).forEach(b => b.onclick = () => { $$(".legend button", host).forEach(x => x.classList.toggle("on", x === b)); showMap(o, { arrow: +b.dataset.ar }); });
    }
    const fin = doneFor(t), li = task && task.kind === "line" ? task.li : undefined;
    if (t === "lines") lineViewer(host, o, li || 0);
    if (t === "drill") lineDrill(host, o, fin, li);
    if (t === "quiz") quizRun(host, o, 0, fin);
    if (t === "puz") puzzleSession(host, pickPuzzles(DATA.puzzles.openings[o.puzzles], 6), { title: o.name + " bulmacaları", sub: "Bu açılıştan gelen gerçek oyunlardan alındı.", onFinish: fin ? (r, el) => { fin(); el.innerHTML = `<a class="btn pri" href="#bugun">Bugün'e dön</a>`; } : undefined });
  }
  // Bugün'den gelindiyse: görev notu, ve tamamlanma yalnızca görevin kendi sekmesinde sayılır
  const doneTab = task ? { line: "drill", review: "drill", quiz: "quiz", puz: "puz" }[task.kind] : "drill";
  const doneFor = t => t === doneTab ? onDrillDone : null;
  if (task && onDrillDone) {
    $("#otab").insertAdjacentHTML("beforebegin", `<div class="fb info" id="otask"><b>Bugünün görevi.</b> ${esc(openTaskText(o, task))}${task.kind === "line" ? ` <button type="button" class="btn sm" id="otgo">Ezbere geç →</button>` : ""}</div>`);
    const go = $("#otgo"); if (go) go.onclick = () => { const b = $('[data-t="drill"]'); if (b) b.click(); };
  }
  render(tab);
}
// ================= Bota karşı oyun =================
// Bot önce repertuvar hatlarından birini izler (açılışı gerçekten çalışırsın), sonra Stockfish'in güç sınırıyla oynar.
const BOT_ELOS = [1320, 1400, 1500, 1600, 1800];
const normSan = x => String(x).replace(/[+#!?]+$/, "");
function viewBot(id) {
  const o = DATA.openingById[id]; if (!o) return viewOpenings();
  const me = o.side, bot = me === "w" ? "b" : "w", meName = me === "w" ? "Beyaz" : "Siyah";
  if (!BOT_ELOS.includes(S.botElo)) S.botElo = 1400;
  show(`<div class="stack-v"><div><a href="#acilis-${o.id}" class="small">← ${esc(o.name)}</a><h2>Bota karşı: ${esc(o.name)}</h2>
  <p>Sen ${meName} oynuyorsun. Bot ilk hamlelerde bu açılışın repertuvar hatlarından birini izler, kitap bitince kendi kafasına göre, seçtiğin güçte oynar. Hata da yapar; o hataları cezalandırmak senin işin.</p></div>
  <div class="panel"><div class="form"><div><label for="belo">Bot gücü (yaklaşık puan)</label><select id="belo">${BOT_ELOS.map(e => `<option value="${e}" ${e === S.botElo ? "selected" : ""}>${e}</option>`).join("")}</select></div></div>
  <div class="fb info" id="bst" role="status" style="margin-top:12px"></div><div class="note" id="bnote" hidden></div>
  <div class="moves" id="bmv" style="margin-top:12px"></div>
  <div class="btns"><button class="btn" id="bundo" type="button">← Hamleyi geri al</button><button class="btn" id="bres" type="button">Teslim ol</button><button class="btn dark" id="bnew" type="button">Yeni oyun</button></div>
  <div id="bend"></div><p class="small mute" id="bstat"></p></div></div>`);
  const tk = token;
  let ch = new Chess(), book = true, over = false, busy = false, gen = 0, elo = S.botElo;
  const st = t => { const el = $("#bst"); if (el) el.textContent = t; };
  // Repertuvar hatlarından şu ana kadarki hamlelerle uyuşanların sıradaki hamleleri
  const bookNext = () => { const h = ch.history().map(normSan), c = new Set(); o.lines.forEach(l => { if (l.moves.length > h.length && h.every((m, i) => normSan(l.moves[i]) === m)) c.add(l.moves[h.length]); }); return [...c]; };
  const keep = () => { S.botCur = over ? null : { o: id, moves: ch.history(), elo, book }; save(); };
  function stats() {
    const g = (S.bot || []).filter(x => x.o === id), w = g.filter(x => x.r === "w").length, l = g.filter(x => x.r === "l").length, d = g.length - w - l;
    const el = $("#bstat"); if (el) el.textContent = g.length ? `Bu açılışta bota karşı: ${w} galibiyet, ${d} beraberlik, ${l} yenilgi.` : "";
  }
  function draw() {
    const h = ch.history({ verbose: true }), lm = h[h.length - 1];
    B.chess = ch; B.last = lm ? [lm.from, lm.to] : null; B.movable = over || busy || ch.turn() !== me ? null : me; B.sel = null;
    drawBoard(); updateTurn();
    const mv = $("#bmv"); if (mv) { mv.innerHTML = movesGrid(ch.history(), h.length - 1); mv.scrollTop = mv.scrollHeight; }
    const u = $("#bundo"); if (u) u.disabled = !ch.history().length || over;
    const r = $("#bres"); if (r) r.disabled = over || !ch.history().length;
  }
  function finish(res, why) {
    over = true; busy = false; gen++;
    (S.bot ||= []).push({ o: id, elo, r: res, n: ch.history().length, d: today() }); if (S.bot.length > 200) S.bot.splice(0, S.bot.length - 200);
    keep(); draw(); stats();
    const daily = isOpenTask(id, "bot"); if (daily) markDone("open");
    st(res === "w" ? `Kazandın! ${why}` : res === "l" ? `Kaybettin. ${why}` : `Berabere. ${why}`);
    const pg = new Chess(); ch.history().forEach(m => pg.move(m));
    const result = res === "d" ? "1/2-1/2" : (res === "w") === (me === "w") ? "1-0" : "0-1";
    const header = { Event: `Tal Akademisi: ${o.name}`, White: me === "w" ? "Sen" : `Bot ${elo}`, Black: me === "b" ? "Sen" : `Bot ${elo}`, Result: result };
    pg.header("Event", header.Event, "White", header.White, "Black", header.Black, "Result", result);
    const pgn = pg.pgn();
    const end = $("#bend"); if (!end) return;
    end.innerHTML = `<div class="btns">${daily ? `<a class="btn pri" href="#bugun">Bugün'e dön</a>` : ""}<button class="btn ${daily ? "" : "pri"}" id="bcoach" type="button">Koçla analiz et</button><button class="btn sm" id="bpgn" type="button">PGN'i kopyala</button></div>`;
    $("#bcoach", end).onclick = () => { coachGame = { pgn, color: me, moves: ch.history(), header, result: null }; location.hash = "#koc"; };
    $("#bpgn", end).onclick = async () => { try { await navigator.clipboard.writeText(pgn); $("#bpgn", end).textContent = "Kopyalandı"; } catch (e) { $("#bpgn", end).textContent = "Kopyalanamadı"; } };
  }
  function checkEnd() {
    if (!ch.game_over()) return false;
    if (ch.in_checkmate()) finish(ch.turn() === me ? "l" : "w", "Mat.");
    else finish("d", ch.in_stalemate() ? "Pat." : ch.in_threefold_repetition() ? "Üç kez aynı konum." : ch.insufficient_material() ? "Mat edecek taş kalmadı." : "50 hamle kuralı.");
    return true;
  }
  async function botTurn() {
    if (over || ch.turn() !== bot) return;
    const g = ++gen; busy = true; draw();
    const t0 = Date.now(); let mv = null;
    if (book) { const c = bookNext(); if (c.length) { mv = c[Math.floor(Math.random() * c.length)]; st("Bot kitaptan oynuyor (repertuvar hattı)…"); } else book = false; }
    if (!mv) {
      st("Bot düşünüyor…");
      try { const r = await engSearch(ch.fen(), { depth: 20, movetime: 900, elo }); mv = r.best && r.best !== "(none)" ? r.best : null; }
      catch (e) { if (g === gen && tk === token) { busy = false; draw(); st("Motor bu cihazda çalışmadı; bot oynayamıyor."); } return; }
    }
    await sleep(Math.max(0, 500 + Math.random() * 900 - (Date.now() - t0)));
    if (g !== gen || tk !== token || over) return;
    const m = /^[a-h][1-8][a-h][1-8]/.test(mv) && !ch.moves().includes(mv) ? ch.move({ from: mv.slice(0, 2), to: mv.slice(2, 4), promotion: mv[4] }) : ch.move(mv, { sloppy: true });
    busy = false;
    if (!m) { draw(); st("Bot hamle bulamadı."); return; }
    keep(); draw();
    if (!checkEnd()) st(`Bot ${plyNum(ch.history().length - 1)}${m.san} oynadı. Sıra sende.`);
  }
  B.onMove = (from, to, legal) => {
    if (over || busy || ch.turn() !== me) return;
    const exp = book ? bookNext() : [];
    const m = ch.move({ from, to, promotion: legal.promotion }); if (!m) return;
    const note = $("#bnote");
    if (book && exp.length && !exp.map(normSan).includes(normSan(m.san))) {
      book = false;
      if (note) { note.hidden = false; note.textContent = `Repertuvardan çıktın: burada ${exp.join(" ya da ")} oynanıyordu. Oyun devam ediyor; bot artık kendi oynayacak.`; }
    } else if (book && !exp.length) book = false;
    keep(); draw();
    if (!checkEnd()) botTurn();
  };
  function start(moves = [], keepBook = true) {
    gen++; ch = new Chess(); over = false; busy = false; moves.forEach(x => ch.move(x));
    book = keepBook && ch.history().length === 0 ? true : keepBook;
    const note = $("#bnote"); if (note) note.hidden = true; $("#bend").innerHTML = "";
    setBoard({ chess: ch, orient: me, movable: me }); B.onMove = B.onMove;
    draw(); stats();
    if (ch.turn() === bot) botTurn(); else st(ch.history().length ? "Kaldığın yerden devam. Sıra sende." : `Sıra sende. Bot gücü: ${elo}.`);
  }
  const onMove = B.onMove;
  $("#bnew").onclick = () => { S.botCur = null; elo = S.botElo; start(); keep(); B.onMove = onMove; };
  $("#bres").onclick = () => { if (!over && ch.history().length && confirm("Teslim olmak istiyor musun?")) finish("l", "Teslim oldun."); };
  $("#bundo").onclick = () => {
    if (over || !ch.history().length) return;
    gen++; busy = false; ch.undo(); while (ch.turn() !== me && ch.history().length) ch.undo();
    const h = ch.history().map(normSan); book = o.lines.some(l => h.every((x, i) => normSan(l.moves[i] || "") === x));
    keep(); draw(); st("Geri alındı. Sıra sende."); if (ch.turn() === bot) botTurn();
  };
  $("#belo").onchange = e => { S.botElo = +e.target.value; save(); if (!ch.history().length || over) elo = S.botElo; st(ch.history().length && !over ? `Yeni güç (${S.botElo}) bir sonraki oyunda geçerli.` : `Bot gücü: ${S.botElo}.`); };
  const cur = S.botCur && S.botCur.o === id && Array.isArray(S.botCur.moves) ? S.botCur : null;
  if (cur) { elo = BOT_ELOS.includes(cur.elo) ? cur.elo : S.botElo; start(cur.moves, cur.book !== false); }
  else start();
  B.onMove = onMove;
  caption(`Sen ${meName}. Taşı sürükle ya da tıkla.`);
}
function lineViewer(host, o, li) {
  let ply = 0; const l = o.lines[li];
  host.innerHTML = `<div class="panel"><label for="lsel">Hat</label><select id="lsel">${o.lines.map((x, i) => `<option value="${i}" ${i === li ? "selected" : ""}>${esc(x.name)}</option>`).join("")}</select><div class="moves" id="lmv" style="margin-top:12px"></div><div class="note" id="lnote"></div><div class="btns"><button class="btn" id="lb" type="button">← Geri</button><button class="btn dark" id="lf" type="button">İleri →</button><button class="btn sm" id="ldr" type="button">Bu hattı ezberle</button></div></div>`;
  $("#lsel", host).onchange = e => lineViewer(host, o, +e.target.value);
  const draw = () => {
    const ch = linePos(o, li, ply); const h = ch.history({ verbose: true }); const lm = h[h.length - 1];
    setBoard({ chess: ch, orient: o.side, movable: null, last: lm ? [lm.from, lm.to] : null });
    $("#lmv", host).innerHTML = movesGrid(l.moves, ply - 1, i => l.why && l.why[i] != null ? "nt" : "");
    $$("#lmv button", host).forEach(b => b.onclick = () => { ply = +b.dataset.i + 1; draw(); });
    const why = ply > 0 && l.why && l.why[ply - 1];
    $("#lnote", host).textContent = why || (ply === 0 ? "İleri'ye bas. Kırmızı çizgili hamlelerin açıklaması var." : "");
    caption(ply ? `${Math.ceil(ply / 2)}. hamle` : "Başlangıç");
  };
  $("#lb", host).onclick = () => { if (ply > 0) { ply--; draw(); } };
  $("#lf", host).onclick = () => { if (ply < l.moves.length) { ply++; draw(); } };
  $("#ldr", host).onclick = () => lineDrill(host, o, null, li);
  keyNav = d => { ply = Math.max(0, Math.min(l.moves.length, ply + d)); draw(); };
  draw();
}
function movesGrid(moves, cur, extra = () => "") {
  let h = "";
  for (let i = 0; i < moves.length; i += 2) {
    h += `<span class="n">${i / 2 + 1}.</span>`;
    for (const j of [i, i + 1]) h += j < moves.length ? `<button type="button" data-i="${j}" class="${j === cur ? "on" : ""} ${extra(j)}">${esc(moves[j])}</button>` : "<span></span>";
  }
  return h;
}
function lineDrill(host, o, onDone, forced) {
  const my = token; const st = S.lines[o.id] ||= {};
  const t = today();
  const li = forced != null ? forced : (o.lines.map((_, i) => i).sort((a, b) => ((st[a] && st[a].due) || "0").localeCompare((st[b] && st[b].due) || "0"))[0]);
  const l = o.lines[li]; const ch = new Chess(); let ply = 0, errs = 0; const misses = [];
  host.innerHTML = `<div class="panel"><h3>Ezber: ${esc(l.name)}</h3><p class="small mute">${o.side === "w" ? "Beyaz" : "Siyah"} hamlelerini sen oyna, rakibin hamleleri otomatik gelir. ${st[li] && st[li].due ? `Bu hattın tekrar tarihi: ${esc(st[li].due)}.` : "Bu hattı ilk kez çalışıyorsun."}</p><div id="dfb" class="fb info">Hamleni yap.</div><div class="note" id="dnote"></div><div class="btns"><button class="btn sm" id="dh" type="button">İpucu</button><button class="btn sm" id="dl" type="button">Hattı izle</button></div></div>`;
  const fb = (c, x) => { const e = $("#dfb", host); if (e) { e.className = "fb " + c; e.textContent = x; } caption(x); };
  const advance = async () => {
    while (ply < l.moves.length && (ply % 2 === 0 ? "w" : "b") !== o.side) {
      await sleep(450); if (my !== token) return;
      const m = ch.move(l.moves[ply]); ply++; B.last = [m.from, m.to]; drawBoard(); updateTurn();
    }
    if (ply >= l.moves.length) {
      B.movable = null; drawBoard(); srsMark(st, li, errs === 0);
      fb(errs ? "info" : "ok", errs ? `Hat bitti, ${errs} hata. Yarın tekrar gelecek.` : "Hatasız! Bu hat kalıcı hafızaya gidiyor.");
      if (onDone) { onDone(); $(".btns", host).insertAdjacentHTML("beforeend", `<a class="btn pri" href="#bugun">Bugün'e dön</a>`); }
      if (misses.length) {
        $(".panel", host).insertAdjacentHTML("beforeend", `<h3 style="margin-top:14px">Hatalarını konuş</h3><p class="small mute">Birini seç: motor iki hamleyi puanlar${aiReady() ? ", koç da neden repertuvar hamlesinin seçildiğini anlatır" : ""}.</p><div class="btns" id="dmiss"></div><div id="deng" hidden></div><div id="dchat" hidden></div>`);
        misses.forEach((x, i) => { const b = document.createElement("button"); b.type = "button"; b.className = "btn sm"; b.textContent = `${plyNum(x.ply)} senin ${x.wrong}, repertuvar ${x.right}`; b.onclick = () => {
          $$("#dmiss button", host).forEach(y => y.classList.toggle("on", y === b)); abortChats();
          let engNote = ""; showEngine($("#deng", host), x.fen, [x.right, x.wrong], ["Repertuvar:", "Senin:"], t => { engNote = t; });
          if (aiReady()) mountChat($("#dchat", host), drillChat(o, l, x, () => engNote)); else { $("#dchat", host).hidden = false; $("#dchat", host).innerHTML = noAiHint(); }
          const pos = new Chess(x.fen); const h = linePos(o, li, x.ply).history({ verbose: true }), lm = h[h.length - 1];
          setBoard({ chess: pos, orient: o.side, movable: null, last: lm ? [lm.from, lm.to] : null });
          caption(`${plyNum(x.ply)} hamlesindeki konum. Repertuvar: ${x.right}.`);
        }; $("#dmiss", host).appendChild(b); });
      }
      return;
    }
    B.movable = o.side; drawBoard(); updateTurn();
  };
  setBoard({ chess: ch, orient: o.side, movable: o.side });
  B.onMove = (from, to) => {
    const exp = l.moves[ply]; const m = ch.move({ from, to, promotion: "q" });
    if (m.san === exp) { ply++; B.last = [m.from, m.to]; const why = l.why && l.why[ply - 1]; $("#dnote", host).textContent = why || ""; fb("ok", "Doğru: " + m.san); drawBoard(); advance(); }
    else { ch.undo(); errs++; if (misses.length < 5 && !misses.some(x => x.ply === ply && x.wrong === m.san)) misses.push({ fen: ch.fen(), wrong: m.san, right: exp, ply }); shake(); drawBoard(); fb("no", `${m.san} değil. Haritayı hatırla: bu açılışta hangi kare hedef?`); }
  };
  $("#dh", host).onclick = () => { const tmp = new Chess(ch.fen()); const m = tmp.move(l.moves[ply]); if (m) { errs = Math.max(errs, 1); B.marks = { [m.from]: "good" }; drawBoard(); } };
  $("#dl", host).onclick = () => lineViewer(host, o, li);
  advance();
}
function quizRun(host, o, qi, onDone) {
  const q = o.quiz[qi]; if (!q) return;
  const ch = linePos(o, q.line, q.ply);
  host.innerHTML = `<div class="panel"><p class="small mute">Soru ${qi + 1}/${o.quiz.length}</p><h3>${esc(q.q)}</h3><p class="small">Cevap için tahtada bir kareye dokun.</p><div id="qfb"></div><div class="btns" id="qbtn"></div></div>`;
  const h = ch.history({ verbose: true }), lm = h[h.length - 1];
  setBoard({ chess: ch, orient: o.side, movable: null, last: lm ? [lm.from, lm.to] : null });
  let answered = false;
  B.onSquare = sq => {
    if (answered) return; answered = true;
    const ok = q.answer.includes(sq);
    const marks = {}; q.answer.forEach(a => marks[a] = "good"); if (!ok) marks[sq] = "bad";
    B.marks = marks; drawBoard();
    (S.quiz[o.id] ||= {})[qi] = ok; save();
    $("#qfb", host).innerHTML = `<div class="fb ${ok ? "ok" : "no"}">${ok ? "Doğru!" : "Olmadı. Doğrusu: " + esc(q.answer.join(", "))}</div><div class="note">${esc(q.explain)}</div>`;
    $("#qbtn", host).innerHTML = qi + 1 < o.quiz.length ? `<button class="btn pri" type="button" id="qn">Sonraki soru</button>` : `<button class="btn" type="button" id="qr">Baştan</button>`;
    const n = $("#qn", host), r = $("#qr", host); if (n) n.onclick = () => quizRun(host, o, qi + 1, onDone); if (r) r.onclick = () => quizRun(host, o, 0);
    if (!n && onDone) { onDone(); $("#qbtn", host).insertAdjacentHTML("beforeend", `<a class="btn pri" href="#bugun">Bugün'e dön</a>`); }
  };
}

// ---------- Oyunlar ----------
let keyNav = null;
function viewTalList() {
  const tal = DATA.games.filter(g => g.kind === "tal"), morphy = DATA.games.filter(g => g.kind === "morphy"), model = DATA.games.filter(g => g.kind === "model");
  const card = g => { const gs = S.guesses[g.id] || {}; const n = Object.values(gs).filter(Boolean).length; return `<a class="card" href="#oyun-${g.id}"><h3>${esc(g.title)}</h3><span class="small">${esc(g.white)} – ${esc(g.black)}, ${esc(g.year)} · ${esc(g.result)}</span><br><span class="small mute">${esc(g.opening)}</span><div class="meter"><span style="width:${n / g.guess.length * 100}%"></span></div><span class="small">${n}/${g.guess.length} kritik hamle bulundu</span></a>`; };
  show(`<div class="stack-v"><div><h2>Ustaların Oyunları</h2><p>Her oyunda kritik anlar var. <b>Tahmin modunda</b> tahta o anlarda durur ve sana sorar: usta burada ne oynadı? Kendi hamleni bulmadan cevaba bakma.</p></div>
  <div><h3>Morphy: gelişim ve açık hatlar</h3><p class="small mute">1850'ler. Rakipler çoğu zaman gelişmeden saldırır ya da şahını ortada bırakır. 1500 civarındaki oyunlara en çok benzeyen dönem. Planın ilk 6 haftası.</p></div>
  <div class="cards">${morphy.map(card).join("")}</div>
  <div><h3>Tal: rok yapmış şaha saldırı</h3><p class="small mute">Piyon fırtınası, at ve değişim fedaları. Planın son 6 haftası.</p></div>
  <div class="cards">${tal.map(card).join("")}</div><div><h3>Açılışların örnek oyunları</h3><p class="small mute">Repertuvarındaki açılışların en öğretici zaferleri.</p></div><div class="cards">${model.map(card).join("")}</div></div>`, { first: true });
  const g = DATA.gameById["morphy-isouard-1858"]; const ch = new Chess(); for (let i = 0; i <= 32; i++) ch.move(g.moves[i]);
  const h = ch.history({ verbose: true }), lm = h[h.length - 1];
  setBoard({ chess: ch, orient: "w", movable: null, last: [lm.from, lm.to] });
  caption("Opera Oyunu, Morphy 1858: 17.Rd8#. Siyahın f8'deki fili ve h8'deki kalesi hiç oynamadı.");
}
function viewGame(id, guessMode, onDone) {
  const g = DATA.gameById[id]; if (!g) return viewTalList();
  let ply = 0, gi = 0, mode = guessMode ? "guess" : "watch";
  show(`<div class="stack-v"><div><a href="#tal" class="small">← Tüm oyunlar</a><h2>${esc(g.title)}</h2><p class="small">${esc(g.white)} – ${esc(g.black)} · ${esc(g.event)} ${esc(g.year)} · ${esc(g.result)} · ${esc(g.opening)}</p><p>${esc(g.lesson)}</p></div>
  <div class="tabs" role="group"><button type="button" data-m="guess" aria-pressed="${mode === "guess"}">Tahmin modu</button><button type="button" data-m="watch" aria-pressed="${mode === "watch"}">İzle</button></div><div class="panel" id="gpan"></div></div>`);
  const pan = $("#gpan");
  $$("[data-m]").forEach(b => b.onclick = () => { token++; mode = b.dataset.m; $$("[data-m]").forEach(x => x.setAttribute("aria-pressed", x === b)); mode === "guess" ? startGuess() : watch(0); });
  const posAt = n => { const ch = new Chess(); for (let i = 0; i < n; i++) ch.move(g.moves[i]); return ch; };
  function watch(start) {
    ply = start;
    pan.innerHTML = `<div class="moves" id="gmv"></div><div class="note" id="gnote"></div><div class="btns"><button class="btn" id="gb" type="button">← Geri</button><button class="btn dark" id="gf" type="button">İleri →</button><button class="btn sm" id="ge" type="button">Sona git</button></div>`;
    const draw = () => {
      const ch = posAt(ply), h = ch.history({ verbose: true }), lm = h[h.length - 1];
      setBoard({ chess: ch, orient: g.hero, movable: null, last: lm ? [lm.from, lm.to] : null });
      $("#gmv", pan).innerHTML = movesGrid(g.moves, ply - 1, i => (g.notes[i] ? "nt " : "") + (g.guess.includes(i) ? "gs" : ""));
      const on = $("#gmv button.on", pan); if (on) on.scrollIntoView({ block: "nearest" });
      $$("#gmv button", pan).forEach(b => b.onclick = () => { ply = +b.dataset.i + 1; draw(); });
      $("#gnote", pan).textContent = ply > 0 && g.notes[ply - 1] ? g.notes[ply - 1] : (ply === 0 ? "İleri'ye bas ya da klavyede ok tuşlarını kullan." : "");
    };
    $("#gb", pan).onclick = () => { if (ply > 0) { ply--; draw(); } };
    $("#gf", pan).onclick = () => { if (ply < g.moves.length) { ply++; draw(); } };
    $("#ge", pan).onclick = () => { ply = g.moves.length; draw(); };
    keyNav = d => { ply = Math.max(0, Math.min(g.moves.length, ply + d)); draw(); };
    draw(); caption("");
  }
  function startGuess() {
    gi = 0; keyNav = null; nextGuess();
  }
  function nextGuess() {
    const my = token;
    if (gi >= g.guess.length) {
      const gs = S.guesses[g.id] || {}; const n = g.guess.filter(i => gs[i]).length;
      pan.innerHTML = `<div class="fb ${n >= g.guess.length / 2 ? "ok" : "info"}">${n}/${g.guess.length} kritik hamleyi buldun.</div><p>Şimdi oyunu baştan sona izle, notları oku.</p><div class="btns"><button class="btn pri" id="gw" type="button">Oyunu izle</button><a class="btn" href="#bugun">Bugün'e dön</a></div>`;
      $("#gw", pan).onclick = () => { $$("[data-m]")[1].click(); };
      if (onDone) onDone(); return;
    }
    const target = g.guess[gi]; const ch = posAt(target); const h = ch.history({ verbose: true }), lm = h[h.length - 1];
    const ctx = g.notes[target - 1] || "";
    pan.innerHTML = `<p class="small mute">Kritik an ${gi + 1}/${g.guess.length} · ${Math.floor(target / 2) + 1}. hamle</p><h3>${g.hero === "w" ? "Beyaz" : "Siyah"} burada ne oynadı?</h3>${ctx ? `<div class="note">Son hamle: ${esc(ctx)}</div>` : ""}<div id="gfb" class="fb info">Önce Tal Kontrolü: şahlar, almalar, tehditler. Sonra hamleni yap.</div><div class="btns"><button class="btn sm" id="gskip" type="button">Cevabı göster</button><button class="btn pri" id="gnext" type="button" hidden>Sonraki an</button></div><div class="note" id="gans" hidden></div><div id="geng" hidden></div><div id="ghint"></div><div id="gwhy" hidden></div>`;
    setBoard({ chess: ch, orient: g.hero, movable: g.hero, last: lm ? [lm.from, lm.to] : null });
    let tries = 0, over = false; const wrong = [];
    const reveal = ok => {
      over = true; B.movable = null;
      const fenBefore = ch.fen();
      const real = ch.move(g.moves[target]); B.last = [real.from, real.to]; B.marks = { [real.to]: "good" }; drawBoard(); updateTurn();
      (S.guesses[g.id] ||= {})[target] = ok; save();
      $("#gans", pan).hidden = false; $("#gans", pan).textContent = g.notes[target] || ("Oynanan: " + g.moves[target]);
      $("#gnext", pan).hidden = false; $("#gskip", pan).hidden = true;
      let engNote = "";
      const lastWrong = wrong[wrong.length - 1];
      showEngine($("#geng", pan), fenBefore, lastWrong ? [g.moves[target], lastWrong] : [g.moves[target]], lastWrong ? [heroName(g) + ":", "Senin:"] : [heroName(g) + ":"], t => { engNote = t; });
      if (aiReady()) mountChat($("#gwhy", pan), guessChat(g, target, wrong, () => engNote));
      else if (wrong.length) $("#ghint", pan).innerHTML = noAiHint();
      $("#gnext", pan).focus();
    };
    B.onMove = (from, to) => {
      if (over || my !== token) return;
      const m = ch.move({ from, to, promotion: "q" }); const san = m.san; ch.undo();
      if (san === g.moves[target]) { $("#gfb", pan).className = "fb ok"; $("#gfb", pan).textContent = tries ? `Buldun: ${san}` : `Tam isabet! ${san}`; caption($("#gfb", pan).textContent); reveal(tries === 0); }
      else { tries++; shake(); if (!wrong.includes(san)) wrong.push(san); $("#gfb", pan).className = "fb no"; $("#gfb", pan).textContent = `${san} oynanmadı. ${tries < 2 ? "Bir daha dene, daha sert düşün." : "Son hakkın."}`; caption($("#gfb", pan).textContent); if (tries >= 3) reveal(false); }
    };
    $("#gskip", pan).onclick = () => { if (!over) { $("#gfb", pan).className = "fb info"; $("#gfb", pan).textContent = "Cevap:"; reveal(false); } };
    $("#gnext", pan).onclick = () => { abortChats(); gi++; nextGuess(); };
  }
  mode === "guess" ? startGuess() : watch(0);
}

// ---------- Koç ----------
let coachGame = null;
function viewCoach() {
  show(`<div class="stack-v"><div><h2>Koç: oyununu analiz et</h2><p>chess.com'da bir oyunu aç, <b>Paylaş → PGN</b> ile kopyala ve buraya yapıştır. Koç kaçırdığın saldırıları, taş hatalarını ve doğru ya da yanlış fedaları Türkçe anlatır.</p></div>
  <div class="panel" id="aiset"></div>
  <div class="panel" id="engset"></div>
  <div class="panel"><label for="pgn">PGN</label><textarea id="pgn" placeholder="[Event &quot;Live Chess&quot;] ... 1. e4 e5 2. Nf3 ...">${esc(coachGame ? coachGame.pgn : "")}</textarea>
  <div class="form" style="margin-top:10px"><div><label for="pcol">Ben hangi renktim?</label><select id="pcol"><option value="w">Beyaz</option><option value="b">Siyah</option></select></div><div><button class="btn dark" id="pload" type="button" style="width:100%">Oyunu yükle</button></div></div>
  <div id="cerr"></div></div><div id="cgame"></div></div>`);
  setBoard({ chess: new Chess(), orient: "w", movable: null }); caption("Oyun yüklenince tahtada gezebilirsin.");
  renderAiSettings($("#aiset")); renderEngineStatus($("#engset"));
  if (coachGame) { $("#pcol").value = coachGame.color; renderCoachGame(); }
  $("#pload").onclick = () => {
    const txt = $("#pgn").value.trim(); const ch = new Chess();
    if (!txt || !ch.load_pgn(txt, { sloppy: true })) { $("#cerr").innerHTML = `<div class="fb no">PGN okunamadı. chess.com'dan "PGN" sekmesindeki metnin tamamını kopyala.</div>`; return; }
    $("#cerr").innerHTML = "";
    const h = ch.header(); const color = $("#pcol").value;
    coachGame = { pgn: txt, color, moves: ch.history(), header: h, result: null }; renderCoachGame();
  };
}
function renderAiSettings(el) {
  if (sampleFn) { el.innerHTML = `<h3>Koç ayarları</h3><p class="small">Bu sayfa claude.ai'de açık: koç Claude hesabınla çalışıyor, anahtar gerekmez.</p>`; return; }
  const key = apiKey(), model = apiModel();
  el.innerHTML = `<h3>Koç ayarları</h3>
  <p class="small">Koç, senin Anthropic API anahtarınla Claude'a bağlanır. Anahtar <b>yalnızca bu tarayıcıda</b> saklanır; sitenin koduna, GitHub'a ve yedek dosyasına girmez. Kullanım Anthropic Console'daki kredinden düşer.</p>
  ${key ? `<div class="fb ok">Anahtar kayıtlı: ${esc(key.slice(0, 10))}…${esc(key.slice(-4))}</div>` : ""}
  <div class="form" style="margin-top:10px"><div><label for="aikey">${key ? "Yeni anahtar" : "API anahtarı"}</label><input type="password" id="aikey" autocomplete="off" spellcheck="false" placeholder="sk-ant-..."></div>
  <div><label for="aimodel">Model</label><select id="aimodel">${MODELS.map(([id, n]) => `<option value="${id}" ${id === model ? "selected" : ""}>${esc(n)}</option>`).join("")}</select></div></div>
  <div class="btns"><button class="btn dark" id="aisave" type="button">Kaydet</button>${key ? `<button class="btn" id="aidel" type="button">Anahtarı sil</button>` : ""}<a class="btn sm" href="https://console.anthropic.com/settings/keys" target="_blank" rel="noopener">Anahtar al</a></div><div id="aimsg"></div>`;
  $("#aimodel", el).onchange = e => { try { localStorage.setItem(AIMODEL, e.target.value); } catch (x) {} $("#aimsg", el).innerHTML = `<div class="fb ok">Model kaydedildi.</div>`; };
  $("#aisave", el).onclick = () => {
    const v = $("#aikey", el).value.trim();
    if (!v) { if (key) { $("#aimsg", el).innerHTML = `<div class="fb ok">Ayarlar kaydedildi.</div>`; return; } $("#aikey", el).focus(); return; }
    if (!/^sk-ant-[A-Za-z0-9_\-]{20,}$/.test(v)) { $("#aimsg", el).innerHTML = `<div class="fb no">Bu bir Anthropic API anahtarına benzemiyor. "sk-ant-" ile başlamalı.</div>`; return; }
    try { localStorage.setItem(AIKEY, v); localStorage.setItem(AIMODEL, $("#aimodel", el).value); } catch (x) {}
    renderAiSettings(el); if (coachGame) renderCoachGame();
  };
  const del = $("#aidel", el); if (del) del.onclick = () => { if (!confirm("API anahtarı bu tarayıcıdan silinsin mi?")) return; try { localStorage.removeItem(AIKEY); } catch (x) {} renderAiSettings(el); if (coachGame) renderCoachGame(); };
}
function renderCoachGame() {
  const cg = coachGame, el = $("#cgame"); let ply = cg.moves.length;
  const posAt = n => { const ch = new Chess(); for (let i = 0; i < n; i++) ch.move(cg.moves[i]); return ch; };
  el.innerHTML = `<div class="panel"><h3>${esc(cg.header.White || "Beyaz")} – ${esc(cg.header.Black || "Siyah")} ${esc(cg.header.Result || "")}</h3><div class="moves" id="cmv" style="margin-top:10px"></div><div class="btns"><button class="btn" id="cb" type="button">← Geri</button><button class="btn" id="cf" type="button">İleri →</button><button class="btn" id="ceng" type="button">Motor</button>${aiReady() ? `<button class="btn pri" id="cask" type="button">Koça sor</button>` : ""}</div>${aiReady() ? "" : `<p class="small mute">Koçun yorumu için yukarıdaki Koç ayarları'na API anahtarını gir. Bu arada oyunu tahtada gezip hatalarını Hata Günlüğü'ne yazabilirsin.</p>`}<div class="eng small" id="cengout" hidden></div><div id="cout"></div></div>${aiReady() ? `<div class="panel"><h3>Koçla konuş</h3><p class="small mute">Tahtada bir ana git ve sor: "Burada neden Bxh7+ olmadı?", "Bu fedayı şunun için yaptım, yanlış mıydı?" Koç tahtadaki konumu görür ve hatları kurallara göre kontrol eder.</p><div id="cchat"></div></div>` : ""}`;
  const draw = () => {
    const ch = posAt(ply), h = ch.history({ verbose: true }), lm = h[h.length - 1];
    setBoard({ chess: ch, orient: cg.color, movable: null, last: lm ? [lm.from, lm.to] : null });
    $("#cmv").innerHTML = movesGrid(cg.moves, ply - 1); const on = $("#cmv button.on"); if (on) on.scrollIntoView({ block: "nearest" });
    $$("#cmv button").forEach(b => b.onclick = () => { ply = +b.dataset.i + 1; draw(); });
  };
  $("#cb").onclick = () => { if (ply > 0) { ply--; draw(); } };
  $("#cf").onclick = () => { if (ply < cg.moves.length) { ply++; draw(); } };
  keyNav = d => { ply = Math.max(0, Math.min(cg.moves.length, ply + d)); draw(); };
  const goto = n => { ply = n; draw(); };
  if ($("#cask")) $("#cask").onclick = () => askCoach(goto);
  if ($("#cchat")) mountChat($("#cchat"), gameChat(cg, () => ply));
  $("#ceng").onclick = async () => {
    const out = $("#cengout"), n = ply, ch = posAt(n); out.hidden = false;
    if (ch.game_over()) { out.textContent = ch.in_checkmate() ? "Mat." : "Oyun berabere bitti."; return; }
    out.textContent = "Motor hesaplıyor…"; $("#ceng").disabled = true;
    try {
      const r = await engSearch(ch.fen(), { depth: 18, movetime: 3500, multipv: 2 });
      const sign = ch.turn() === "w" ? 1 : -1;
      if (out.isConnected) out.textContent = `${n ? plyNum(n - 1) + cg.moves[n - 1] + " sonrası" : "Başlangıç"} · ${engName()}, derinlik ${r.lines[0].depth}. Beyaz açısından ${fmtScore(r.lines[0], sign)}. En iyi: ${r.lines.map(l => lineSan(ch.fen(), uciSan(ch.fen(), l.pv, 5)) + " (" + fmtScore(l, sign) + ")").join(" · ")}`;
    } catch (e) { if (out.isConnected) out.textContent = "Motor bu cihazda çalışmadı."; }
    const b = $("#ceng"); if (b) b.disabled = false;
  };
  if (cg.result) renderCoachResult(goto);
  draw();
}
async function askCoach(goto) {
  const cg = coachGame, out = $("#cout"); out.innerHTML = `<div class="fb info">Koç oyunu inceliyor… (bir dakika kadar sürebilir)</div>`;
  $("#cask").disabled = true;
  const lines = gameLines(cg);
  const prompt = `Sen Mikhail Tal tarzı saldırgan satranç öğreten Türkçe konuşan bir koçsun. Öğrencin chess.com rapid 1450 civarında, şah kanadına saldırmayı seviyor ve 1600'e çıkmak istiyor. Öğrenci ${cg.color === "w" ? "BEYAZ" : "SİYAH"} taşlarla oynadı. Motorun yok: emin olmadığın taktik iddialarda "muhtemelen" de, materyal bilgisine dayan.\nOyun (yarım hamle indeksi: hamle [materyal dengesi]):\n${lines.join("\n")}\nSonuç: ${cg.header.Result || "?"}\n\nYalnızca şu JSON'u döndür: {"ozet": "2-3 cümle genel değerlendirme", "anlar": [{"ply": <yarım hamle indeksi, o anda oynanan hamle>, "baslik": "kısa başlık", "yorum": "2-3 cümle: ne oldu, neden önemli", "oneri": "<o hamle yerine düşünülmesi gereken hamle, SAN biçiminde, yoksa boş metin>"}], "dersler": ["somut ders 1", "somut ders 2", "somut ders 3"]}. En fazla 6 an seç. Öncelik: öğrencinin kaçırdığı saldırı fırsatları, yaptığı taş hataları, rakibin tehditlerini görmediği anlar, doğru ya da yanlış fedalar.`;
  try {
    const v = await aiJson(prompt);
    cg.result = v; renderCoachResult(goto);
  } catch (e) { out.innerHTML = `<div class="fb no">${esc(aiError(e))}</div>`; }
  const b = $("#cask"); if (b) b.disabled = false;
}
function gameLines(cg) {
  const ch = new Chess(); const lines = [];
  cg.moves.forEach((s, i) => { const m = ch.move(s); lines.push(`${i}: ${plyNum(i)}${s}  [materyal B-S: ${matBal(ch)}${m.captured ? ", aldı" : ""}${ch.in_check() ? ", şah" : ""}]`); });
  return lines;
}
function gameChat(cg, getPly) {
  const fenAt = n => { const ch = new Chess(); for (let i = 0; i < n; i++) ch.move(cg.moves[i]); return ch.fen(); };
  const plyFen = input => { const n = Number(input.ply); if (!Number.isInteger(n) || n < 0 || n > cg.moves.length) throw new Error(`ply 0 ile ${cg.moves.length} arasında bir tam sayı olmalı`); return fenAt(n); };
  const intro = () => {
    const v = cg.result || {};
    const prev = cg.result ? `\nDaha önce yaptığın analiz: ${String(v.ozet || "")} Kritik anlar: ${(Array.isArray(v.anlar) ? v.anlar : []).map(a => `[${a.ply}] ${a.baslik || ""}: ${a.yorum || ""}`).join(" ")}` : "";
    return `Sen Mikhail Tal tarzı saldırgan satranç öğreten Türkçe konuşan bir koçsun. Öğrencin chess.com rapid 1450 civarında, şah kanadına saldırmayı seviyor ve 1600'e çıkmak istiyor. Öğrenci kendi oynadığı bir oyunu seninle konuşmak istiyor; ${cg.color === "w" ? "BEYAZ" : "SİYAH"} taşlarla oynadı.
Oyun (yarım hamle indeksi: hamle [materyal dengesi]; indeks i, i yarım hamle oynandıktan sonraki konumda oynanan hamledir):
${gameLines(cg).join("\n")}
Sonuç: ${cg.header.Result || "?"}${prev}
Öğrencinin her mesajının sonunda tahtada baktığı konum yazılı. Soruyu önce o konuma göre anla.
Kendin motor gibi skor uydurma; somut değerlendirme için motor sonucuna dayan. Hesaplayamadığın varyantı kesinmiş gibi yazma, emin değilsen "muhtemelen" de. Hamleleri SAN ile yaz. Başlık, liste ya da markdown kullanma. İlk cevabın da kısa olsun: 3-8 cümle.
${chatRules()}${toolsOn() ? " Araçlarda ply, o konuma kadar oynanmış yarım hamle sayısıdır." : ""}`;
  };
  return {
    intro,
    tools: [lineTool(plyFen, true), engineTool(plyFen, true)],
    placeholder: "Ör. 14. hamlede neden Bxh7+ olmadı? Ben şunu düşünmüştüm…",
    decorate: body => { const n = getPly(); return `${body}\n\n(Tahtadaki konum: ${n} yarım hamle oynandıktan sonra${n ? `, son hamle ${plyNum(n - 1)}${cg.moves[n - 1]}` : ", başlangıç konumu"}. FEN: ${fenAt(n)})`; }
  };
}
function renderCoachResult(goto) {
  const cg = coachGame, v = cg.result || {}, out = $("#cout"); if (!out) return;
  const anlar = Array.isArray(v.anlar) ? v.anlar : [];
  out.innerHTML = `<div class="note coach-out" id="cozet"></div><h3 style="margin-top:14px">Kritik anlar</h3><div id="cmom"></div><h3 style="margin-top:14px">Dersler</h3><ul class="lst" id="cders"></ul><div class="btns"><button class="btn sm" id="clog" type="button">İlk dersi Hata Günlüğü'ne ekle</button></div>`;
  $("#cozet").textContent = String(v.ozet || "");
  const mom = $("#cmom");
  anlar.forEach(a => {
    const p = Number(a.ply); if (!(p >= 0 && p < cg.moves.length)) return;
    const pre = new Chess(); for (let i = 0; i < p; i++) pre.move(cg.moves[i]);
    let sug = String(a.oneri || "").trim(), sugTxt = "";
    if (sug) { const t = new Chess(pre.fen()); const m = t.move(sug, { sloppy: true }); sugTxt = m ? ` Öneri: ${m.san}` : ` Öneri (${sug}) bu konumda yasal değil, dikkate alma.`; }
    const btn = document.createElement("button"); btn.type = "button"; btn.className = "moment";
    const head = document.createElement("b"); head.textContent = `${Math.floor(p / 2) + 1}${p % 2 ? "..." : "."}${cg.moves[p]}: ${a.baslik || ""}`;
    const body = document.createElement("div"); body.className = "small"; body.textContent = (a.yorum || "") + sugTxt;
    btn.append(head, body); btn.onclick = () => goto(p); mom.appendChild(btn);
  });
  (Array.isArray(v.dersler) ? v.dersler : []).forEach(d => { const li = document.createElement("li"); li.textContent = String(d); $("#cders").appendChild(li); });
  $("#clog").onclick = () => { const d = (v.dersler || [])[0]; if (!d) return; S.log.unshift({ d: today(), opp: cg.header.White && cg.header.Black ? (cg.color === "w" ? cg.header.Black : cg.header.White) : "", kind: "Koç dersi", note: String(d).slice(0, 400) }); save(); $("#clog").textContent = "Eklendi"; $("#clog").disabled = true; };
}

// ---------- Plan ----------
function viewPlan() {
  const cw = curWeek();
  show(`<div class="stack-v"><div><h2>12 haftalık plan</h2><p>Günde 25 dakika antrenman, haftada 3–5 rapid oyun. Gerçekçi hedef: 12 haftada 1550–1600. Garanti yok, ama düzenli çalışan her oyuncu bu seviyede hızla yükselir, çünkü 1450'de oyunların çoğu bir taktik hatayla biter.</p></div>
  <div class="panel"><div class="form"><div><label for="pstart">Başlangıç tarihi</label><input type="date" id="pstart" value="${esc(S.start)}"></div><div><label for="pweek">Şu anki hafta</label><select id="pweek"><option value="">Tarihe göre (${Math.min(12, Math.max(1, Math.floor(daysBetween(S.start, today()) / 7) + 1))}. hafta)</option>${DATA.plan.weeks.map(w => `<option value="${w.n}" ${S.weekOverride === w.n ? "selected" : ""}>${w.n}. hafta elle seç</option>`).join("")}</select></div></div></div>
  ${(DATA.plan.phases || []).map(ph => `<div class="panel phasebox"><span class="phase ${esc(ph.id)}">${ph.weeks[0]}–${ph.weeks[1]}. hafta</span><h3>${esc(ph.name)}</h3><p class="small">${esc(ph.desc)}</p>${ph.id === "morphy" ? morphyRulesHtml() : ""}</div>`).join("")}
  <div class="weeks">${DATA.plan.weeks.map(w => `<div class="wk ${w.n === cw ? "now" : ""} ${esc((phaseOf(w.n) || {}).id || "")}"><div class="no">${w.n}</div><h3>${esc(w.title)}</h3><p class="small">${esc(w.focus)}</p><p class="small mute">Motif: ${w.motifs.map(id => esc(DATA.motifById[id].name)).join(", ")}<br>Açılış: ${w.openings.map(id => esc(DATA.openingById[id].name)).join(", ")}<br>Oyun: ${esc(DATA.gameById[w.game].white.split(",")[0])} – ${esc(DATA.gameById[w.game].black.split(",")[0])} ${esc(DATA.gameById[w.game].year)}</p></div>`).join("")}</div>
  <div class="ritual"><div class="panel"><h3>Oyun kuralları</h3><ul class="lst">${DATA.plan.rules.map(x => `<li>${esc(x)}</li>`).join("")}</ul></div><div class="panel"><h3>Her hamlede: Tal Kontrolü</h3><ol class="lst">${DATA.plan.ritual.every.map(x => `<li>${esc(x)}</li>`).join("")}</ol><h3 style="margin-top:10px">Fedadan önce 3 soru</h3><ol class="lst">${DATA.plan.ritual.sac.map(x => `<li>${esc(x)}</li>`).join("")}</ol></div></div>
  <div class="panel"><h3>Puan günlüğü</h3><div class="fig" id="rfig"><svg></svg></div><div class="form" style="margin-top:10px"><div><label for="rdate">Tarih</label><input type="date" id="rdate" value="${today()}"></div><div><label for="rval">Rapid puanı</label><input type="number" id="rval" inputmode="numeric" min="100" max="3500" value="${esc(S.ratings[S.ratings.length - 1]?.r || 1450)}"></div><div><button class="btn dark" id="radd" type="button" style="width:100%">Kaydet</button></div></div></div>
  <div class="panel"><h3>Yedek</h3><p class="small mute">${store.mode === "bulut" ? "İlerlemen hesabına kaydediliyor. Yine de başka bir cihaza taşımak için yedek alabilirsin." : "İlerlemen yalnızca bu tarayıcıda duruyor. Tarayıcı verilerini silersen kaybolur. Ara sıra yedek al; başka bir cihazda (ör. telefondan bilgisayara) yedeği yükleyerek devam edebilirsin."}</p>
  <div class="btns"><button class="btn dark" id="bkdown" type="button">Yedeği indir</button><label class="btn" for="bkup" style="margin:0;font-size:inherit">Yedeği yükle</label><input type="file" id="bkup" accept="application/json,.json" hidden></div><div id="bkmsg"></div></div>
  <div class="panel"><h3>Hata Günlüğü</h3><p class="small mute">Her oyundan sonra en büyük hatanı bir cümleyle yaz. Aynı hata üç kez yazıldıysa o motifin bulmacalarına geri dön.</p>
  <div class="form"><div><label for="lopp">Rakip / oyun</label><input type="text" id="lopp" maxlength="60"></div><div><label for="lkind">Tür</label><select id="lkind"><option>Taş hatası</option><option>Kaçırılan saldırı</option><option>Yanlış feda</option><option>Rakibin tehdidini görmedim</option><option>Açılış</option><option>Zaman</option><option>Oyunsonu</option></select></div></div>
  <div style="margin-top:10px"><label for="lnote2">Ne oldu, bir dahaki sefere ne yapacağım?</label><input type="text" id="lnote2" maxlength="300"></div><div class="btns"><button class="btn dark" id="ladd" type="button">Günlüğe ekle</button></div><div class="scroll" style="margin-top:12px"><table class="stack"><thead><tr><th>Tarih</th><th>Rakip</th><th>Tür</th><th>Not</th><th></th></tr></thead><tbody id="lbody"></tbody></table></div></div></div>`, { board: false });
  $("#pstart").onchange = e => { if (e.target.value) { S.start = e.target.value; save(); viewPlan(); renderChips(); } };
  $("#pweek").onchange = e => { S.weekOverride = e.target.value ? +e.target.value : null; save(); viewPlan(); renderChips(); };
  $("#radd").onclick = () => { const r = Math.round(+$("#rval").value), d = $("#rdate").value; if (!(r > 100 && r < 3500) || !d) return; S.ratings = S.ratings.filter(x => x.d !== d).concat([{ d, r }]).sort((a, b) => a.d.localeCompare(b.d)); save(); drawRatings(); renderChips(); };
  $("#ladd").onclick = () => { const note = $("#lnote2").value.trim(); if (!note) { $("#lnote2").focus(); return; } S.log.unshift({ d: today(), opp: $("#lopp").value.trim(), kind: $("#lkind").value, note }); save(); $("#lnote2").value = ""; $("#lopp").value = ""; drawLog(); };
  $("#bkdown").onclick = () => {
    const blob = new Blob([JSON.stringify(S, null, 1)], { type: "application/json" });
    const a = document.createElement("a"); a.href = URL.createObjectURL(blob); a.download = `tal-akademisi-yedek-${today()}.json`;
    document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  };
  $("#bkup").onchange = async e => {
    const f = e.target.files && e.target.files[0]; if (!f) return;
    try {
      const j = JSON.parse(await f.text());
      if (!j || j.v !== 1 || typeof j.srs !== "object" || !Array.isArray(j.ratings)) throw new Error("biçim");
      if (!confirm("Yedek yüklenirse bu cihazdaki ilerlemenin yerine geçer. Devam edilsin mi?")) return;
      S = { ...BLANK(), ...j }; save(); viewPlan(); renderChips();
      $("#bkmsg").innerHTML = `<div class="fb ok">Yedek yüklendi.</div>`;
    } catch (err) { $("#bkmsg").innerHTML = `<div class="fb no">Bu dosya bir Tal Akademisi yedeği değil.</div>`; }
  };
  drawLog(); drawRatings();
}
function drawLog() {
  const tb = $("#lbody"); if (!tb) return;
  if (!S.log.length) { tb.innerHTML = `<tr><td colspan="5" class="mute">Henüz kayıt yok. İlk rapid oyunundan sonra buraya yaz.</td></tr>`; return; }
  tb.innerHTML = S.log.map((x, i) => `<tr><td style="white-space:nowrap">${esc(x.d)}</td><td>${esc(x.opp)}</td><td>${esc(x.kind)}</td><td>${esc(x.note)}</td><td><button class="btn sm" data-del="${i}" type="button" aria-label="Sil">Sil</button></td></tr>`).join("");
  $$("[data-del]", tb).forEach(b => b.onclick = () => { S.log.splice(+b.dataset.del, 1); save(); drawLog(); });
}
let rObs = null;
function drawRatings() {
  const fig = $("#rfig"); if (!fig) return; const s = $("svg", fig);
  const draw = () => {
    const W = s.clientWidth, H = s.clientHeight; if (!W) return;
    const pts = S.ratings, L = 44, R = 16, T = 14, Bm = 26;
    const vals = pts.map(p => p.r).concat([1600]); const lo = Math.floor((Math.min(...vals) - 30) / 50) * 50, hi = Math.ceil((Math.max(...vals) + 20) / 50) * 50;
    const d0 = pts[0].d, span = Math.max(84, daysBetween(d0, pts[pts.length - 1].d));
    const x = d => L + daysBetween(d0, d) / span * (W - L - R), y = r => T + (hi - r) / (hi - lo) * (H - T - Bm);
    let g = "";
    for (let v = lo; v <= hi; v += 50) g += `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" stroke="var(--line)"/><text x="${L - 6}" y="${y(v) + 4}" text-anchor="end">${v}</text>`;
    g += `<line x1="${L}" x2="${W - R}" y1="${y(1600)}" y2="${y(1600)}" stroke="var(--red)" stroke-dasharray="6 5" stroke-width="2"/><text x="${W - R}" y="${y(1600) - 6}" text-anchor="end" style="fill:var(--red)">hedef 1600</text>`;
    g += `<polyline fill="none" stroke="var(--ink)" stroke-width="3" stroke-linejoin="round" points="${pts.map(p => x(p.d) + "," + y(p.r)).join(" ")}"/>`;
    g += pts.map(p => `<circle cx="${x(p.d)}" cy="${y(p.r)}" r="4.5" fill="var(--ink)"/>`).join("");
    const lp = pts[pts.length - 1]; g += `<text x="${Math.min(x(lp.d) + 8, W - R - 40)}" y="${y(lp.r) - 8}" style="fill:var(--ink);font-weight:700">${esc(lp.r)}</text>`;
    g += `<text x="${L}" y="${H - 6}">${esc(d0)}</text><text x="${W - R}" y="${H - 6}" text-anchor="end">12 hafta</text>`;
    s.innerHTML = g;
  };
  if (rObs) rObs.disconnect(); rObs = new ResizeObserver(draw); rObs.observe(s); draw();
}

// ================= Yönlendirme =================
function setNav(h) { $$("#nav a").forEach(a => a.setAttribute("aria-current", a.getAttribute("href") === h ? "page" : "false")); }
function route() {
  if (!DATA) return;
  keyNav = null; B.onMove = null;
  const h = location.hash || "#bugun";
  if (h.startsWith("#motif-")) { setNav("#motifler"); viewMotifs(h.slice(7)); }
  else if (h.startsWith("#acilis-")) { setNav("#acilislar"); viewOpening(h.slice(8)); }
  else if (h.startsWith("#bot-")) { setNav("#acilislar"); viewBot(h.slice(5)); }
  else if (h.startsWith("#oyun-")) { setNav("#tal"); viewGame(h.slice(6), true); }
  else if (h === "#motifler") { setNav(h); viewMotifs(); }
  else if (h === "#acilislar") { setNav(h); viewOpenings(); }
  else if (h === "#tal") { setNav(h); viewTalList(); }
  else if (h === "#koc") { setNav(h); viewCoach(); }
  else if (h === "#plan") { setNav(h); viewPlan(); }
  else { setNav("#bugun"); viewToday(); }
  renderChips();
  if (window.innerWidth < 900 && h !== "#bugun") window.scrollTo({ top: 0 });
}
window.addEventListener("hashchange", route);
// Aynı hash'e giden bağlantı hashchange üretmez (ör. Bugün içindeyken "Bugün'e dön"): elle yönlendir.
document.addEventListener("click", e => { const a = e.target.closest && e.target.closest('a[href^="#"]'); if (a && a.getAttribute("href") === (location.hash || "#bugun")) { e.preventDefault(); if (!location.hash) location.hash = "#bugun"; route(); window.scrollTo({ top: 0 }); } });
document.addEventListener("keydown", e => { if (!keyNav || /INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) return; if (e.key === "ArrowRight") { keyNav(1); e.preventDefault(); } if (e.key === "ArrowLeft") { keyNav(-1); e.preventDefault(); } });
window.addEventListener("beforeunload", () => { if (dirty) flush(); });

(async () => {
  try {
    if (typeof Chess === "undefined") throw new Error("chess.js yüklenemedi");
    const local = loadLocal(); if (local) S = { ...BLANK(), ...local };
    DATA = await loadData();
    route();
    initStore(); initSample();
  } catch (e) {
    view.innerHTML = `<div class="fb no">Uygulama yüklenemedi: ${esc(e.message)}. Sayfayı yenilemeyi dene.</div>`;
  }
})();
}
