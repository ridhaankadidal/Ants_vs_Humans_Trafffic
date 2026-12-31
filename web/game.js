// The screens, buttons and steering. The rules and the brains are in Python.
import { Board } from "./draw.js";
import { play, wake, setSound, soundOn } from "./sound.js";

const $ = (id) => document.getElementById(id);
const boards = [new Board($("board0"), "ants"), new Board($("board1"), "cars")];
const LOCAL = ["localhost", "127.0.0.1"].includes(location.hostname);
const SAVED = "ants-vs-cars-logic";

let brains = [], original = "", source = "", level = "easy", seed = newSeed();
let picks = [0, 1];
let phase = "menu";                 // menu, plan, play, over
let demo = false, human = false, paused = false, speed = 1;
let planLeft = 0, total = 120, clock = 0, waiting = false, round = 0;
let closingMode = false, blocksLeft = 0, toBlock = null;
let changes = [], pending = new Map(), last = null;

function newSeed() { return 1 + Math.floor(Math.random() * 9999); }

// ---------- talking to Python ----------
let worker, jobs = new Map(), jobNumber = 0;
function startWorker() {
  worker = new Worker(new URL("./worker.js", import.meta.url), { type: "module" });
  worker.onmessage = ({ data }) => {
    const job = jobs.get(data.id); jobs.delete(data.id);
    if (data.printed.length) showPrinted(data.printed);
    if (job) { clearTimeout(job.timer); job.done(data.result); }
  };
  worker.onerror = (event) => { event.preventDefault?.(); failAll("The game couldn't start Python in this browser. Try the newest Chrome, Edge, Firefox or Safari."); };
}
function failAll(error) { for (const job of jobs.values()) { clearTimeout(job.timer); job.done({ error, line: null }); } jobs.clear(); }
function ask(call, ...args) {
  return new Promise((done) => {
    const id = ++jobNumber;
    // If the code never answers, it is probably stuck in a loop: stop it.
    const timer = call === "ready" ? 0 : setTimeout(() => {
      worker.terminate(); startWorker(); ask("ready");
      failAll("Your code ran for 6 seconds without stopping. Look for a while loop that never ends.");
    }, 6000);
    jobs.set(id, { done, timer });
    worker.postMessage({ id, call, args });
  });
}

// ---------- loading logic.py ----------
async function getText(path) {
  const reply = await fetch(path, { cache: "no-cache" });
  if (!reply.ok) throw new Error(`Couldn't load ${path}`);
  return (await reply.text()).replaceAll("\r\n", "\n");
}
async function useCode(code) {
  const result = await ask("load", code);
  if (result.error) return result;
  const names = picks.map((p) => brains[p]?.name);
  brains = result.brains;
  const find = (name, spare) => { const i = brains.findIndex((b) => b.name === name); return i >= 0 ? i : Math.min(spare, brains.length - 1); };
  picks = [find(names[0], 0), find(names[1], 1)];
  if (!names[1]) picks[1] = Math.max(0, brains.findIndex((b) => b.human));
  if (brains[picks[0]].human) picks[0] = Math.max(0, brains.findIndex((b) => !b.human));
  for (const side of [0, 1]) {
    $("pick" + side).replaceChildren(...brains.map((b, i) => {
      const option = new Option(b.name, i); option.title = b.about; option.hidden = option.disabled = side === 0 && b.human; return option;
    }));
    $("pick" + side).value = picks[side];
  }
  $("ownCode").hidden = code === original;
  return result;
}
async function start() {
  startWorker();
  const button = $("playButton");
  try {
    original = await getText("web/original_logic.py");
    source = await getText("logic.py");
  } catch (error) {
    button.textContent = "Can't start";
    return showLoadError(location.protocol === "file:" ? "Open the game with play.py: in this folder, run  python play.py" : error.message);
  }
  if (!LOCAL) source = localStorage.getItem(SAVED) ?? source;
  const up = await ask("ready");
  if (up.error) { button.textContent = "Can't start"; return showLoadError(up.error); }
  let result = await useCode(source);
  if (result.error) {
    showLoadError(`logic.py has a mistake${result.line ? ` on line ${result.line}` : ""}, so the original is running. Press "Change the code" to fix it.\n${result.error}`);
    codeProblem = result;
    await useCode(original);
  }
  button.disabled = false; button.textContent = "Play";
  startDemo();
}
function showLoadError(text) { $("loadError").textContent = text; $("loadError").hidden = !text; }

// ---------- rounds ----------
async function begin(isDemo) {
  const mine = ++round;
  phase = "loading"; demo = isDemo; paused = false; changes = []; pending.clear();
  const right = isDemo ? Math.max(0, brains.findIndex((b) => b.name === "Random turns")) : picks[1];
  const info = await ask("new_game", isDemo ? "medium" : level, isDemo ? 7 : seed, isDemo ? 0 : picks[0], right);
  if (mine !== round) return;
  if (info.error) return codeFailed(info);
  human = !isDemo && brains[right].human; toBlock = null; setClosing(false);
  $("blockButton").hidden = isDemo;
  speed = 1; total = info.seconds;
  boards.forEach((board, i) => { board.setMaze(info); board.state = info.teams[i]; board.time = 0; board.stepTime = info.stepTime; });
  $("board1").classList.toggle("steer", human);
  $("speedButton").hidden = human || isDemo; $("speedButton").textContent = "Speed 1×";
  $("pauseButton").textContent = "Pause"; $("pauseButton").hidden = isDemo || human; $("menuButton").hidden = isDemo;
  $("startButton").hidden = !human;
  $("brain0").textContent = brains[isDemo ? 0 : picks[0]].name; $("brain1").textContent = brains[right].name;
  layout(); showState(info);
  planLeft = isDemo ? 0 : 1.5;                    // only used when nobody is placing arrows
  phase = "plan";
  if (!isDemo) {
    $("hint").textContent = human ? (matchMedia("(pointer: coarse), (max-width: 600px)").matches ? "Drag from a circle to point its arrow." : "Drag from a circle to point its arrow, or hover over it and press an arrow key. Take your time.") : `Maze ${seed}`;
    if (human) banner("Place your arrows");
  }
}
// Nothing moves until the player has placed their arrows and pressed Start.
function go() {
  if (phase !== "plan" || paused) return;
  phase = "play"; $("startButton").hidden = true; $("pauseButton").hidden = demo;
  if (!demo) { banner("Go!"); play("go"); }
}
const startDemo = () => begin(true);
function startRound() {
  $("saved").hidden = true;
  wake(); $("menu").hidden = $("results").hidden = $("editor").hidden = true;
  begin(false);
}
function showMenu() {
  $("results").hidden = $("editor").hidden = true; $("menu").hidden = false; $("seed").value = seed;
  $("hint").textContent = ""; startDemo();
}
function codeFailed(result) {
  round++; phase = "menu"; codeProblem = result; openEditor();
}

function showState(state) {
  boards.forEach((board, i) => {
    const team = state.teams[i];
    if (state.grid && !state.size) board.updateMaze(state);
    if (team.arrivals.length) { board.addEffect("arrive", ...board.finish); if (!demo) play(i ? "car" : "ant"); }
    for (const spot of team.gotHome) board.addEffect("arrive", ...spot);
    for (const spot of team.gaveUp) board.addEffect("tired", ...spot);
    for (const spot of state.closed || []) board.addEffect("block", ...spot);
    // Show arrows straight away, before Python confirms them.
    if (i === 1 && pending.size) {
      const shown = new Map(team.arrows.map((a) => [a[0] + "," + a[1], a]));
      for (const [key, arrow] of pending) arrow ? shown.set(key, arrow) : shown.delete(key);
      team.arrows = [...shown.values()];
    }
    board.state = team; board.time = state.time;
    $("score" + i).textContent = team.score;
    $("home" + i).textContent = team.home;
    $("quality" + i).textContent = team.extra === null ? "No trips yet" : team.extra < .005 ? "Trips: perfect" : `Trips: ${Math.round(team.extra * 100)}% too long`;
    $("meter" + i).style.width = team.extra === null ? 0 : 100 / (1 + team.extra) + "%";
  });
  if (state.blocksLeft !== blocksLeft || state.size) { blocksLeft = state.blocksLeft; $("blockButton").textContent = `Block a road (${blocksLeft})`; $("blockButton").disabled = !blocksLeft; }
  if (state.refused) $("hint").textContent = "You can't close that one. It's the finish, an entrance, or the only way through.";
  const left = Math.max(0, Math.ceil(total - state.time - 1e-6));
  $("clock").textContent = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}`;
  $("clock").classList.toggle("late", left <= 10 && !demo);
  if (state.closed && !demo) { banner("Road closed!"); play("block"); $("hint").textContent = human ? "A road just closed. Turn your arrows to send cars around it." : "A road just closed in both mazes."; }
}
function banner(text) { const b = $("banner"); b.textContent = text; b.classList.remove("show"); void b.offsetWidth; b.classList.add("show"); }

function frame(now) {
  const dt = Math.min(.1, (now - (last ?? now)) / 1000); last = now; clock += dt;
  if (!paused) {
    if (phase === "plan" && !human && (planLeft -= dt) <= 0) go();
    if ((phase === "play" || (phase === "plan" && (changes.length || toBlock))) && !waiting) step(phase === "play" ? dt * speed : 0);
  }
  for (const board of boards) board.draw(clock, dt, human && board === boards[1] && (phase === "plan" || phase === "play"));
  requestAnimationFrame(frame);
}
async function step(dt) {
  const mine = round, sent = changes, confirmed = new Map(pending), block = JSON.stringify(toBlock); changes = []; toBlock = null; waiting = true;
  const state = await ask("tick", dt, JSON.stringify(sent), block);
  waiting = false;
  if (mine !== round) return;
  if (state.error) return codeFailed(state);
  for (const [key, arrow] of confirmed) if (pending.get(key) === arrow) pending.delete(key);
  showState(state);
  if (state.over) finish(state);
}
function finish(state) {
  if (demo) return startDemo();
  phase = "over";
  const [a, c] = state.teams.map((t) => t.score), names = [brains[picks[0]].name, brains[picks[1]].name];
  $("winner").textContent = a === c ? "It's a draw" : a > c ? "The ants win" : human ? "You win" : "The cars win";
  $("winner").style.color = a === c ? "" : a > c ? "var(--ants)" : "var(--cars)";
  const lost = state.teams.map((t) => t.lost);
  $("why").textContent = `${a} ants and ${c} cars made it. ${lost[0]} ants and ${lost[1]} cars ran out of energy on the way. ${state.teams[0].home} watermelons and ${state.teams[1].home} bags of groceries got home.` + (human ? "" : ` Ants used "${names[0]}", cars used "${names[1]}".`);
  drawChart(state.history); play(human ? (c > a ? "win" : "lose") : "win");
  setTimeout(() => { if (phase === "over") { $("results").hidden = false; $("againButton").focus({ preventScroll: true }); } }, 900);
}
function drawChart(history) {
  const W = 640, H = 170, L = 30, R = 74, B = 24, T = 14, top = Math.max(10, ...history.flat()), n = history[0].length - 1;
  const x = (i) => L + (W - L - R) * i / n, y = (v) => H - B - (H - B - T) * v / top;
  const line = (h) => h.map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join("");
  const mark = Math.ceil(top / 4 / 5) * 5, grid = []; for (let v = 0; v <= top; v += mark) grid.push(v);
  let ends = history.map((h) => y(h.at(-1)) + 4);
  if (Math.abs(ends[0] - ends[1]) < 16) { const m = (ends[0] + ends[1]) / 2, up = history[0].at(-1) >= history[1].at(-1) ? -8 : 8; ends = [m + up, m - up]; }
  $("chart").innerHTML = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Number finished over time">` +
    grid.map((v) => `<path d="M${L} ${y(v)}H${W - R}" stroke="#36434a"/><text x="${L - 6}" y="${y(v) + 4}" text-anchor="end">${v}</text>`).join("") +
    [0, 30, 60, 90, 120].filter((t) => t <= n).map((t) => `<text x="${x(t)}" y="${H - 4}" text-anchor="middle">${t}s</text>`).join("") +
    history.map((h, i) => `<path d="${line(h)}" fill="none" stroke="var(--${i ? "cars" : "ants"})" stroke-width="3" stroke-linejoin="round"/><text x="${W - R + 8}" y="${ends[i]}" style="fill:var(--${i ? "cars" : "ants"});font-weight:700">${i ? "Cars" : "Ants"} ${h.at(-1)}</text>`).join("") + "</svg>";
}

// ---------- steering the cars ----------
const car = boards[1], pad = $("board1");
const DIRS = { ArrowUp: [-1, 0], w: [-1, 0], ArrowRight: [0, 1], d: [0, 1], ArrowDown: [1, 0], s: [1, 0], ArrowLeft: [0, -1], a: [0, -1] };
let press = null;
const steering = () => human && !closingMode && !paused && (phase === "plan" || phase === "play");
function spot(event) {
  const box = pad.getBoundingClientRect(), size = box.width / car.size;
  const col = (event.clientX - box.left) / size - .5, row = (event.clientY - box.top) / size - .5;
  let best = null, near = event.pointerType === "touch" ? 1.3 : .95;
  const placed = car.state.arrows.map(([r, c]) => [r, c]);      // so old arrows can always be changed
  for (const j of [...car.junctions, ...placed]) { const d = Math.hypot(j[0] - row, j[1] - col); if (d < near) { near = d; best = j; } }
  return { row, col, junction: best };
}
const arrowAt = ([r, c]) => car.state.arrows.find((a) => a[0] === r && a[1] === c);
function setArrow([r, c], target) {
  if (target && !car.open(...target)) return;
  const key = r + "," + c, arrow = target && [r, c, ...target];
  changes.push([1, [r, c], target]); pending.set(key, arrow);
  car.state.arrows = car.state.arrows.filter((a) => a[0] !== r || a[1] !== c); if (arrow) car.state.arrows.push(arrow);
  play("arrow");
}
function turnArrow(j) {
  const ways = [[-1, 0], [0, 1], [1, 0], [0, -1]].map(([dr, dc]) => [j[0] + dr, j[1] + dc]).filter((t) => car.open(...t));
  const now = arrowAt(j), at = now ? ways.findIndex((t) => t[0] === now[2] && t[1] === now[3]) : -1;
  setArrow(j, now && at === ways.length - 1 ? null : ways[at + 1]);
}
pad.addEventListener("pointerdown", (event) => {
  if (!steering() || event.button) return;
  wake(); const at = spot(event); car.hover = at.junction; if (!at.junction) return;
  press = { junction: at.junction, row: at.row, col: at.col, id: event.pointerId, dragged: false };
  try { pad.setPointerCapture(event.pointerId); } catch { /* pointer already gone */ }
  event.preventDefault();
});
pad.addEventListener("pointermove", (event) => {
  if (!steering()) return;
  const at = spot(event);
  if (!press) { car.hover = at.junction; return; }
  if (event.pointerId !== press.id) return;
  const dr = at.row - press.row, dc = at.col - press.col;
  if (Math.hypot(dr, dc) < .55) return;
  press.dragged = true;
  const [r, c] = press.junction, target = Math.abs(dr) > Math.abs(dc) ? [r + Math.sign(dr), c] : [r, c + Math.sign(dc)];
  const now = arrowAt(press.junction);
  if (!now || now[2] !== target[0] || now[3] !== target[1]) setArrow(press.junction, target);
});
pad.addEventListener("pointerup", (event) => { if (press && event.pointerId === press.id) { if (!press.dragged && steering()) turnArrow(press.junction); press = null; if (event.pointerType === "touch") car.hover = null; } });
pad.addEventListener("pointercancel", () => { press = null; car.hover = null; });
pad.addEventListener("pointerleave", () => { if (!press) car.hover = null; });
pad.addEventListener("contextmenu", (event) => { event.preventDefault(); if (steering()) { const { junction } = spot(event); if (junction && arrowAt(junction)) setArrow(junction, null); } });
addEventListener("keydown", (event) => {
  if (event.target.closest?.("input,select,.CodeMirror") || event.ctrlKey || event.metaKey) return;
  const dir = DIRS[event.key.length === 1 ? event.key.toLowerCase() : event.key];
  if (dir && steering() && car.hover) { event.preventDefault(); const [r, c] = car.hover; setArrow([r, c], [r + dir[0], c + dir[1]]); }
  if (event.key.toLowerCase() === "b" && playing() && blocksLeft) setClosing(!closingMode);
  if (event.key === "Escape" && closingMode) setClosing(false);
  if (event.key.toLowerCase() === "p" && !demo && phase === "play") togglePause();
});

// ---------- closing roads ----------
const playing = () => !demo && !paused && (phase === "plan" || phase === "play");
function setClosing(on) {
  closingMode = on; $("blockButton").setAttribute("aria-pressed", on);
  for (const board of boards) { board.closing = null; board.hover = null; board.canvas.classList.toggle("closing", on); }
  if (on) $("hint").textContent = "Choose a road in either maze. It closes in both.";
}
for (const board of boards) {
  const find = (event) => {
    const box = board.canvas.getBoundingClientRect(), size = box.width / board.size;
    const at = [Math.floor((event.clientY - box.top) / size), Math.floor((event.clientX - box.left) / size)];
    return board.open(...at) ? at : null;
  };
  const show = (at) => { for (const b of boards) b.closing = at; };
  board.canvas.addEventListener("pointermove", (event) => { if (closingMode) show(find(event)); });
  board.canvas.addEventListener("pointerleave", () => { if (closingMode) show(null); });
  board.canvas.addEventListener("pointerdown", (event) => { if (closingMode) { event.preventDefault(); wake(); show(find(event)); } });
  board.canvas.addEventListener("pointerup", (event) => {
    if (!closingMode || !playing()) return;
    const at = find(event); if (!at) return;
    toBlock = at; setClosing(false); $("hint").textContent = "";
  });
}
$("blockButton").onclick = () => { if (playing() && blocksLeft) setClosing(!closingMode); };

// ---------- buttons ----------
function togglePause() { paused = !paused; $("pauseButton").textContent = paused ? "Resume" : "Pause"; if (paused) banner("Paused"); }
document.addEventListener("visibilitychange", () => { if (document.hidden && !demo && !paused && phase === "play") togglePause(); });
function chooseLevel(name) { level = name; for (const b of $("levels").children) { b.setAttribute("aria-checked", b.dataset.level === name); b.tabIndex = b.dataset.level === name ? 0 : -1; } }
$("levels").addEventListener("click", (e) => { const b = e.target.closest("button"); if (b) chooseLevel(b.dataset.level); });
$("levels").addEventListener("keydown", (e) => {
  const move = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key]; if (!move) return;
  e.preventDefault(); const all = [...$("levels").children], next = all[(all.findIndex((b) => b.dataset.level === level) + move + 3) % 3]; chooseLevel(next.dataset.level); next.focus();
});
for (const side of [0, 1]) $("pick" + side).addEventListener("change", (e) => { picks[side] = +e.target.value; });
$("seed").addEventListener("change", (e) => { seed = Math.min(99999, Math.max(1, Math.round(+e.target.value) || newSeed())); e.target.value = seed; });
$("playButton").onclick = () => { showLoadError(""); startRound(); };
$("againButton").onclick = startRound;
$("newButton").onclick = () => { seed = newSeed(); startRound(); };
$("menuButton").onclick = $("resultsMenu").onclick = showMenu;
$("pauseButton").onclick = togglePause;
$("startButton").onclick = () => { wake(); setClosing(false); go(); };
$("speedButton").onclick = () => { speed = speed === 4 ? 1 : speed * 2; $("speedButton").textContent = `Speed ${speed}×`; };
const showSound = () => { $("soundButton").textContent = soundOn() ? "Sound on" : "Sound off"; $("soundButton").setAttribute("aria-pressed", soundOn()); };
$("soundButton").onclick = () => { wake(); setSound(!soundOn()); showSound(); };

// ---------- the code editor ----------
let editor, codeProblem = null, badLine = null, cameFrom = "menu";
function showCodeProblem(result) {
  codeProblem = result;
  if (badLine !== null) { editor.removeLineClass(badLine, "background", "badLine"); badLine = null; }
  $("codeError").hidden = !result;
  if (!result) return;
  $("codeError").textContent = (result.line ? `Line ${result.line}: ` : "") + result.error;
  if (result.line) { badLine = editor.addLineClass(Math.min(result.line, editor.lineCount()) - 1, "background", "badLine"); editor.scrollIntoView({ line: Math.min(result.line, editor.lineCount()) - 1, ch: 0 }, 120); }
}
function openEditor() {
  if (!$("editor").hidden) return;
  if (phase === "over" || !$("results").hidden) cameFrom = "results"; else cameFrom = "menu";
  $("results").hidden = $("menu").hidden = true; $("editor").hidden = false;
  $("saveButton").disabled = !brains.length;
  editor ??= CodeMirror($("code"), { value: source, mode: "python", lineNumbers: true, indentUnit: 4, inputStyle: "contenteditable",
    extraKeys: { Tab: (cm) => cm.somethingSelected() ? cm.indentSelection("add") : cm.replaceSelection("    "), "Shift-Tab": "indentLess", Esc: () => $("saveButton").focus() } });
  editor.refresh(); showCodeProblem(codeProblem);
}
async function saveCode() {
  const code = editor.getValue(), button = $("saveButton");
  button.disabled = true;
  const result = await useCode(code);
  button.disabled = false;
  // Save it even when it has a mistake, so that no work is lost.
  source = code;
  if (LOCAL) {
    const reply = await fetch("save", { method: "POST", headers: { "X-Ants-Vs-Cars": "save" }, body: code }).catch(() => null);
    if (!reply?.ok) return showCodeProblem({ error: "Couldn't save logic.py. Is play.py still running? Copy your code somewhere safe.", line: null });
  } else if (code === original) localStorage.removeItem(SAVED); else localStorage.setItem(SAVED, code);
  showCodeProblem(result.error ? result : null);
  if (!result.error) { showMenu(); $("saved").hidden = false; $("playButton").focus(); }
}
$("codeButton").onclick = $("resultsCode").onclick = openEditor;
$("closeEditor").onclick = () => { $("editor").hidden = true; if (cameFrom === "results" && phase === "over") $("results").hidden = false; else showMenu(); };
$("saveButton").onclick = saveCode;
$("resetButton").onclick = () => { editor.setValue(original); showCodeProblem(null); $("codeError").hidden = false; $("codeError").textContent = "This is the original code. Press Save to keep it, or Ctrl+Z to undo."; };
$("downloadButton").onclick = () => { const link = document.createElement("a"); link.href = URL.createObjectURL(new Blob([editor.getValue()], { type: "text/x-python" })); link.download = "logic.py"; link.click(); setTimeout(() => URL.revokeObjectURL(link.href), 1000); };
let printedLines = [];
function showPrinted(lines) { printedLines = printedLines.concat(lines).slice(-300); $("printed").textContent = printedLines.join("\n"); $("printed").scrollTop = 1e6; }

// ---------- fitting the screen ----------
function layout() {
  const box = $("boards"), tall = innerWidth <= innerHeight, extra = tall ? 54 : 78;
  const w = box.clientWidth - 32, h = box.clientHeight;
  const size = Math.floor(Math.max(120, tall ? Math.min(w, (h - 8) / 2 - extra) : Math.min((w - 28) / 2, h - extra)));
  document.querySelectorAll(".side").forEach((side) => { side.style.width = size + "px"; });
  boards.forEach((board) => board.resize(size));
}
new ResizeObserver(layout).observe($("boards"));

$("seed").value = seed; chooseLevel("easy"); showSound(); $("menuButton").hidden = $("pauseButton").hidden = true;
requestAnimationFrame(frame);
start();
