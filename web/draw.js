// Draws one board: the maze, the smells, the arrows, and the ants or cars.
const TAU = Math.PI * 2;
const CAR_COLORS = ["#ff6b4a", "#ffd15c", "#5cc8e8", "#f2f0e8", "#8fd694", "#e58fb8", "#f59a3c"];
const mix = (a, b, t) => a + (b - a) * t;
// A repeatable "random" number from 0 to 1 for square (r, c).
const noise = (r, c, k = 0) => { const x = Math.sin(r * 127.1 + c * 311.7 + k * 74.7) * 43758.5453; return x - Math.floor(x); };

// On the car side, every third shopper is a person walking. The rest drive.
const onFoot = (number) => number % 3 === 0;
const SHIRTS = ["#ff6b4a", "#5cc8e8", "#f2f0e8", "#8fd694", "#e58fb8"];
const HAIR = ["#2b1a12", "#6b4226", "#d9a441", "#1c1c22"];
const SKIN = ["#f1c7a3", "#c98d62", "#8a5a3a", "#e3ad82"];

export class Board {
  constructor(canvas, kind) {
    this.canvas = canvas; this.kind = kind; this.ctx = canvas.getContext("2d");
    this.effects = []; this.hover = null; this.closing = null; this.state = null;
  }
  setMaze(info) {
    Object.assign(this, info);
    this.effects = []; this.hover = null; this.back = null;
  }
  updateMaze({ grid, junctions, roadblocks }) {
    this.grid = grid; this.junctions = junctions; this.roadblocks = roadblocks; this.back = null;
  }
  resize(pixels) {
    const ratio = Math.min(devicePixelRatio || 1, 2);
    this.canvas.style.width = this.canvas.style.height = pixels + "px";
    const n = this.size || 1, sharp = Math.max(1, Math.floor(pixels * ratio / n)) * n;   // whole pixels per square
    if (this.canvas.width !== sharp) {
      this.canvas.width = this.canvas.height = sharp;
      this.back = null;
    }
  }
  open(r, c) { return this.grid[r]?.[c] === 0; }
  addEffect(type, r, c) { if (this.effects.length < 60) this.effects.push({ type, r, c, age: 0 }); }

  // ---------- the maze itself (drawn once, then reused) ----------
  paintBack() {
    const back = this.back = document.createElement("canvas");
    back.width = back.height = this.canvas.width;
    const g = back.getContext("2d"), s = back.width / this.size;
    this.s = s;
    const city = this.kind === "cars";
    g.fillStyle = city ? "#394249" : "#5b4129";
    g.fillRect(0, 0, back.width, back.width);
    for (let r = 0; r < this.size; r++) for (let c = 0; c < this.size; c++) {
      if (this.open(r, c)) (city ? this.paintRoad : this.paintSoil).call(this, g, r, c, s);
    }
    for (let r = 0; r < this.size; r++) for (let c = 0; c < this.size; c++) {
      if (!this.open(r, c)) (city ? this.paintBuilding : this.paintGrass).call(this, g, r, c, s);
    }
    for (const [r, c] of this.roadblocks) this.paintRoadblock(g, r, c, s);
    for (const [r, c] of this.entrances) this.paintEntrance(g, r, c, s, city);
    this.paintFinish(g, ...this.finish, s, city);
  }
  paintRoad(g, r, c, s) {
    const x = (c + .5) * s, y = (r + .5) * s;
    g.strokeStyle = "#8d979b"; g.lineWidth = Math.max(1, s * .035); g.setLineDash([s * .14, s * .11]);
    for (const [dr, dc] of [[0, 1], [1, 0]]) if (this.open(r + dr, c + dc)) {
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + dc * s, y + dr * s); g.stroke();
    }
    g.setLineDash([]);
  }
  paintSoil(g, r, c, s) {
    for (let k = 0; k < 7; k++) {
      g.fillStyle = noise(r, c, k) > .5 ? "#6d5034" : "#4b3420";
      g.beginPath(); g.arc((c + noise(r, c, k + 9)) * s, (r + noise(r, c, k + 20)) * s, s * (.02 + .035 * noise(r, c, k + 31)), 0, TAU); g.fill();
    }
  }
  shade(g, r, c, s) {                      // a soft shadow on the ground below a block
    if (!this.open(r + 1, c)) return;
    const y = (r + 1) * s, fade = g.createLinearGradient(0, y, 0, y + s * .3);
    fade.addColorStop(0, "#0007"); fade.addColorStop(1, "#0000");
    g.fillStyle = fade; g.fillRect(c * s, y, s, s * .3);
  }
  paintBuilding(g, r, c, s) {
    this.shade(g, r, c, s);
    const x = c * s, y = r * s, front = this.open(r + 1, c) || r === this.size - 1, h = front ? s * .34 : 0;
    const roofs = ["#6b7f8c", "#5d7280", "#7a8a90", "#586a78"];
    g.fillStyle = roofs[Math.floor(noise(r >> 1, c >> 1) * 4)];
    g.fillRect(x, y, s + 1, s - h + 1);
    g.strokeStyle = "#ffffff2e"; g.lineWidth = Math.max(1, s * .05); g.beginPath();
    if (this.open(r - 1, c)) { g.moveTo(x, y); g.lineTo(x + s, y); }
    if (this.open(r, c - 1)) { g.moveTo(x, y); g.lineTo(x, y + s - h); }
    if (this.open(r, c + 1)) { g.moveTo(x + s, y); g.lineTo(x + s, y + s - h); }
    g.stroke();
    const kind = noise(r, c, 3);
    if (kind < .16) {                      // roof garden
      g.fillStyle = "#7fae62"; g.beginPath(); g.roundRect(x + s * .2, y + s * .14, s * .6, s * .42, s * .08); g.fill();
      g.fillStyle = "#5d8f49"; g.beginPath(); g.arc(x + s * .38, y + s * .32, s * .11, 0, TAU); g.arc(x + s * .62, y + s * .38, s * .09, 0, TAU); g.fill();
    } else if (kind < .34) {               // air conditioner
      g.fillStyle = "#aebbc0"; g.fillRect(x + s * .28, y + s * .16, s * .36, s * .32);
      g.fillStyle = "#4c5b64"; g.beginPath(); g.arc(x + s * .46, y + s * .32, s * .1, 0, TAU); g.fill();
    } else if (kind < .44) {               // skylight
      g.fillStyle = "#cfe8ee"; g.fillRect(x + s * .24, y + s * .2, s * .22, s * .24); g.fillRect(x + s * .54, y + s * .2, s * .22, s * .24);
    }
    if (front) {
      g.fillStyle = "#33424d"; g.fillRect(x, y + s - h, s + 1, h);
      for (let k = 0; k < 3; k++) {
        g.fillStyle = noise(r, c, k + 5) > .35 ? "#ffd98a" : "#526471";
        g.fillRect(x + s * (.14 + k * .28), y + s - h * .74, s * .16, h * .46);
      }
    }
  }
  paintGrass(g, r, c, s) {
    this.shade(g, r, c, s);
    const x = c * s, y = r * s, front = this.open(r + 1, c) || r === this.size - 1, h = front ? s * .26 : 0;
    g.fillStyle = "#3e2a19"; g.fillRect(x, y, s + 1, s + 1);
    g.fillStyle = noise(r >> 1, c >> 1) > .5 ? "#4d8a3f" : "#468039"; g.fillRect(x, y, s + 1, s - h + (front ? 0 : 1));
    if (front) for (let k = 0; k < 5; k++) {          // grass hanging over the edge
      g.beginPath(); g.moveTo(x + k * s / 5, y + s - h - 1); g.lineTo(x + (k + 1) * s / 5, y + s - h - 1);
      g.lineTo(x + (k + .5) * s / 5, y + s - h + s * (.06 + .1 * noise(r, c, k))); g.fill();
    }
    g.strokeStyle = "#7db95b"; g.lineWidth = Math.max(1, s * .035);
    for (let k = 0; k < 4; k++) {
      const bx = x + s * (.15 + .7 * noise(r, c, k + 40)), by = y + s * (.3 + .4 * noise(r, c, k + 50));
      g.beginPath(); g.moveTo(bx - s * .05, by - s * .14); g.lineTo(bx, by); g.lineTo(bx + s * .06, by - s * .12); g.stroke();
    }
    const kind = noise(r, c, 3), mx = x + s * .5, my = y + s * .4;
    if (kind < .08) {                      // mushroom
      g.fillStyle = "#f3e6cc"; g.fillRect(mx - s * .06, my, s * .12, s * .2);
      g.fillStyle = "#dd5440"; g.beginPath(); g.arc(mx, my + s * .03, s * .2, Math.PI, TAU); g.fill();
      g.fillStyle = "#fff"; g.beginPath(); g.arc(mx - s * .07, my - s * .06, s * .035, 0, TAU); g.arc(mx + s * .08, my - s * .04, s * .03, 0, TAU); g.fill();
    } else if (kind < .22) {               // daisy
      g.fillStyle = "#fbf7ea"; for (let k = 0; k < 6; k++) { g.beginPath(); g.arc(mx + Math.cos(k * TAU / 6) * s * .09, my + Math.sin(k * TAU / 6) * s * .09, s * .055, 0, TAU); g.fill(); }
      g.fillStyle = "#f2b632"; g.beginPath(); g.arc(mx, my, s * .055, 0, TAU); g.fill();
    } else if (kind < .3) {                // stone
      g.fillStyle = "#9aa39a"; g.beginPath(); g.ellipse(mx, my, s * .2, s * .14, .3, 0, TAU); g.fill();
    }
  }
  paintRoadblock(g, r, c, s) {
    const x = c * s, y = r * s;
    g.fillStyle = this.kind === "cars" ? "#394249" : "#5b4129"; g.fillRect(x, y, s, s);
    g.save(); g.beginPath(); g.roundRect(x + s * .06, y + s * .28, s * .88, s * .44, s * .08); g.clip();
    g.fillStyle = "#fff4e2"; g.fillRect(x, y, s, s); g.fillStyle = "#e8452f";
    for (let k = -1; k < 5; k++) { g.beginPath(); g.moveTo(x + k * s * .3, y + s * .75); g.lineTo(x + (k + .5) * s * .3, y + s * .75); g.lineTo(x + (k + 1.3) * s * .3, y + s * .25); g.lineTo(x + (k + .8) * s * .3, y + s * .25); g.fill(); }
    g.restore();
  }
  paintEntrance(g, r, c, s, city) {
    const x = (c + .5) * s, y = (r + .5) * s;
    if (city) {
      this.paintApartments(g, r, c, s);
    } else {
      g.fillStyle = "#8a6540"; g.beginPath(); g.arc(x, y, s * .43, 0, TAU); g.fill();
      g.fillStyle = "#a57c50"; g.beginPath(); g.arc(x, y, s * .33, 0, TAU); g.fill();
      g.fillStyle = "#1f140b"; g.beginPath(); g.arc(x, y, s * .2, 0, TAU); g.fill();
    }
  }
  paintApartments(g, r, c, s) {            // stands in the outside wall, next to the road
    const left = c === 1, x = left ? 0 : (c + 1) * s, top = r === 1 ? 0 : (r - 1) * s, w = s, h = s * 2;
    const door = left ? x + w : x, out = left ? 1 : -1, y = (r + .5) * s;
    g.fillStyle = "#c9b79a"; g.fillRect(left ? door : door - s * .3, y - s * .2, s * .3, s * .4);            // front path
    g.fillStyle = "#b5573f"; g.fillRect(x, top, w, h);
    g.fillStyle = "#8f3f2d"; g.fillRect(x, top + h * .93, w, h * .07);
    g.fillStyle = "#e9dcc3"; g.fillRect(x, top, w, s * .15); g.fillRect(x, top + s * .15, s * .07, h - s * .15); g.fillRect(x + w - s * .07, top + s * .15, s * .07, h - s * .15);
    for (let floor = 0; floor < 4; floor++) for (let k = 0; k < 2; k++) {
      const wx = x + w * (.2 + k * .36), wy = top + s * (.28 + floor * .42);
      g.fillStyle = "#e9dcc3"; g.fillRect(wx - s * .025, wy - s * .025, s * .29, s * .28);
      g.fillStyle = noise(r + floor, c + k, 8) > .3 ? "#ffd98a" : "#526471"; g.fillRect(wx, wy, s * .24, s * .2);
    }
    g.fillStyle = "#4a2a1c"; g.fillRect(left ? door - s * .16 : door, y - s * .2, s * .16, s * .4);          // door
    g.fillStyle = "#3f8f5b"; g.fillRect(left ? door - s * .04 : door - s * .12, y - s * .3, s * .16, s * .6); // awning
    g.strokeStyle = "#ffffff55"; g.lineWidth = Math.max(1, s * .04); g.strokeRect(x, top, w, h);
  }
  paintFinish(g, r, c, s, city) {
    if (city) return;                      // the grocery store is drawn on top of the cars
    const x = (c + .5) * s, y = (r + .5) * s;
    g.save(); g.beginPath(); g.arc(x, y, s * .46, 0, TAU); g.clip();
    g.fillStyle = "#2f7d3b"; g.fillRect(x - s, y - s, 2 * s, 2 * s);
    g.fillStyle = "#e9f2c9"; g.beginPath(); g.arc(x, y, s * .39, 0, TAU); g.fill();
    g.fillStyle = "#f0483e"; g.beginPath(); g.arc(x, y, s * .34, 0, TAU); g.fill();
    g.fillStyle = "#2a1410"; for (let k = 0; k < 6; k++) { g.beginPath(); g.ellipse(x + Math.cos(k * TAU / 6) * s * .2, y + Math.sin(k * TAU / 6) * s * .2, s * .022, s * .042, k * TAU / 6 + TAU / 4, 0, TAU); g.fill(); }
    g.restore();
    g.strokeStyle = "#b9e04a"; g.lineWidth = Math.max(1.5, s * .07); g.beginPath(); g.arc(x, y, s * .47, 0, TAU); g.stroke();
  }
  drawStore(g, r, c, s) {                  // shoppers go in underneath, and come out with bags
    g.save(); g.translate((c + .5) * s, (r + .5) * s);
    const w = s * 1.24, h = s * 1.16, x = -w / 2, y = -h / 2;
    g.fillStyle = "#0006"; g.beginPath(); g.roundRect(x + s * .05, y + s * .08, w, h, s * .08); g.fill();
    g.fillStyle = "#f4ead2"; g.beginPath(); g.roundRect(x, y, w, h, s * .08); g.fill();
    g.fillStyle = "#2f8f4e"; g.beginPath(); g.roundRect(x, y, w, h * .4, s * .08); g.fill();                  // sign with a basket
    g.strokeStyle = "#fff"; g.lineWidth = s * .05; g.beginPath(); g.arc(0, y + h * .2, s * .13, Math.PI, TAU); g.stroke();
    g.fillStyle = "#fff"; g.beginPath(); g.moveTo(-s * .2, y + h * .19); g.lineTo(s * .2, y + h * .19); g.lineTo(s * .13, y + h * .36); g.lineTo(-s * .13, y + h * .36); g.fill();
    g.fillStyle = "#f0483e"; g.beginPath(); g.arc(-s * .42, y + h * .2, s * .085, 0, TAU); g.fill();              // apple
    g.fillStyle = "#ff9a3c"; g.beginPath(); g.arc(s * .42, y + h * .2, s * .085, 0, TAU); g.fill();               // orange
    for (let k = 0; k < 7; k++) { g.fillStyle = k % 2 ? "#fff" : "#e8452f"; g.beginPath(); g.roundRect(x + k * w / 7, y + h * .4, w / 7 + .5, h * .2, [0, 0, s * .06, s * .06]); g.fill(); }
    g.fillStyle = "#9fd3e0"; g.fillRect(x + w * .08, y + h * .66, w * .24, h * .2); g.fillRect(x + w * .68, y + h * .66, w * .24, h * .2);
    g.fillStyle = "#3a5561"; g.fillRect(-w * .13, y + h * .65, w * .26, h * .35);
    g.strokeStyle = "#f4ead2"; g.lineWidth = s * .03; g.beginPath(); g.moveTo(0, y + h * .65); g.lineTo(0, y + h); g.stroke();
    g.restore();
  }

  // ---------- everything that moves ----------
  draw(clock, dt, steering) {
    if (!this.grid || !this.canvas.width) return;
    if (!this.back) this.paintBack();
    const g = this.ctx, s = this.s, state = this.state;
    g.drawImage(this.back, 0, 0);
    if (state) this.drawSmell(g, state.smell, s);
    if (steering) this.drawSpots(g, s, clock);
    if (state) {
      this.drawArrows(g, state.arrows, s);
      const cars = this.kind === "cars";
      if (cars) for (const w of state.walkers) if (!onFoot(w[0])) this.place(g, w, s, () => this.drawLights(g, s));
      for (const w of state.walkers) this.place(g, w, s, (walk) => !cars ? this.drawAnt(g, s, walk, w[8]) : onFoot(w[0]) ? this.drawPerson(g, s, walk, w[0], w[8]) : this.drawCar(g, s, w[0], w[8]));
      if (cars) this.drawStore(g, ...this.finish, s);
    }
    if (this.closing) this.drawClosing(g, s);
    this.drawEffects(g, s, dt);
  }
  place(g, w, s, paint) {
    const [number, r0, c0, r1, c1, r2, c2, began] = w;
    const t = Math.max(0, Math.min(1, (this.time - began) / this.stepTime));
    const turned = r1 === r2 && c1 === c2;          // a road closed in front of it
    const old = Math.atan2(r1 - r0, c1 - c0), now = turned ? old + Math.PI : Math.atan2(r2 - r1, c2 - c1);
    const before = r0 === r1 && c0 === c1 ? now : old;
    let turn = now - before;
    while (turn > Math.PI) turn -= TAU; while (turn < -Math.PI) turn += TAU;
    const angle = before + turn * Math.min(1, t / .45);
    // Keep to the right, so walkers going opposite ways don't overlap.
    const lane = s * (this.kind === "cars" ? .19 : .1 + .16 * noise(number, 7));
    // The first step begins at the apartment door.
    const leaving = this.kind === "cars" && r0 === r1 && c0 === c1 && this.entrances.some(([r, c]) => r === r1 && c === c1);
    const from = leaving ? c1 + (c1 === 1 ? -.6 : .6) : c1;
    const x = (mix(from, c2, t) + .5) * s - Math.sin(angle) * lane, y = (mix(r1, r2, t) + .5) * s + Math.cos(angle) * lane;
    g.save(); g.translate(x, y); g.rotate(angle); paint(number * 2 + this.time * 26); g.restore();
  }
  drawLights(g, s) {
    const beam = g.createLinearGradient(s * .2, 0, s * .95, 0);
    beam.addColorStop(0, "#fff0b04d"); beam.addColorStop(1, "#fff0b000");
    g.fillStyle = beam; g.beginPath(); g.moveTo(s * .2, -s * .08); g.lineTo(s * .95, -s * .24); g.lineTo(s * .95, s * .24); g.lineTo(s * .2, s * .08); g.fill();
  }
  drawCar(g, s, number, withFood) {
    const L = s * .52, W = s * .29;
    g.fillStyle = "#0006"; g.beginPath(); g.roundRect(-L / 2 + s * .03, -W / 2 + s * .04, L, W, W * .3); g.fill();
    g.fillStyle = CAR_COLORS[number % CAR_COLORS.length]; g.beginPath(); g.roundRect(-L / 2, -W / 2, L, W, W * .32); g.fill();
    g.fillStyle = "#1d2a33"; g.beginPath(); g.roundRect(-L * .3, -W * .37, L * .58, W * .74, W * .2); g.fill();
    g.fillStyle = CAR_COLORS[number % CAR_COLORS.length]; g.beginPath(); g.roundRect(-L * .17, -W * .37, L * .28, W * .74, W * .1); g.fill();
    g.fillStyle = "#fff6cf"; g.fillRect(L * .43, -W * .4, L * .08, W * .22); g.fillRect(L * .43, W * .18, L * .08, W * .22);
    g.fillStyle = "#ff3d2e"; g.fillRect(-L * .5, -W * .4, L * .06, W * .2); g.fillRect(-L * .5, W * .2, L * .06, W * .2);
    if (withFood) this.drawBag(g, -L * .06, 0, s * .22);
  }
  drawBag(g, x, y, size) {                 // a paper bag of groceries, seen from above
    g.fillStyle = "#6f4b28"; g.fillRect(x - size * .56, y - size * .56, size * 1.12, size * 1.12);
    g.fillStyle = "#d9a866"; g.fillRect(x - size * .46, y - size * .46, size * .92, size * .92);
    g.fillStyle = "#4fae4a"; g.beginPath(); g.arc(x - size * .15, y - size * .16, size * .27, 0, TAU); g.fill();
    g.fillStyle = "#f0483e"; g.beginPath(); g.arc(x + size * .18, y + size * .16, size * .23, 0, TAU); g.fill();
  }
  drawPerson(g, s, walk, number, withFood) {
    const u = s * .4, pick = number / 3, swing = Math.sin(walk * .7) * u * .22;
    g.lineCap = "round";
    g.fillStyle = "#0005"; g.beginPath(); g.ellipse(u * .06, u * .08, u * .3, u * .42, 0, 0, TAU); g.fill();
    g.strokeStyle = "#26323d"; g.lineWidth = u * .2; g.beginPath();                      // legs
    g.moveTo(0, -u * .16); g.lineTo(swing * 1.4, -u * .16); g.moveTo(0, u * .16); g.lineTo(-swing * 1.4, u * .16); g.stroke();
    const shirt = SHIRTS[pick % SHIRTS.length], skin = SKIN[pick % SKIN.length], reach = withFood ? u * .42 : 0;
    g.strokeStyle = skin; g.lineWidth = u * .15; g.beginPath();                          // arms
    g.moveTo(0, -u * .4); g.lineTo(reach || -swing * 1.3, -u * (withFood ? .24 : .44)); g.moveTo(0, u * .4); g.lineTo(reach || swing * 1.3, u * (withFood ? .24 : .44)); g.stroke();
    g.fillStyle = shirt; g.beginPath(); g.ellipse(0, 0, u * .24, u * .46, 0, 0, TAU); g.fill();
    if (withFood) this.drawBag(g, u * .52, 0, u * .5);
    g.fillStyle = skin; g.beginPath(); g.arc(u * .05, 0, u * .24, 0, TAU); g.fill();
    g.fillStyle = HAIR[pick % HAIR.length]; g.beginPath(); g.arc(-u * .02, 0, u * .23, 0, TAU); g.fill();
  }
  drawAnt(g, s, walk, withFood) {
    const u = s * .46;
    g.strokeStyle = "#160c08"; g.lineWidth = Math.max(1, u * .07); g.lineCap = "round"; g.beginPath();
    for (let k = -1; k <= 1; k++) for (const side of [-1, 1]) {
      const swing = Math.sin(walk + k * 2 + (side > 0 ? Math.PI : 0)) * u * .1;
      g.moveTo(k * u * .1, 0); g.lineTo(k * u * .2 + swing * .5, side * u * .22); g.lineTo(k * u * .32 + swing, side * u * .36);
    }
    g.moveTo(u * .4, -u * .05); g.lineTo(u * .62, -u * .2); g.moveTo(u * .4, u * .05); g.lineTo(u * .62, u * .2); g.stroke();
    g.fillStyle = "#23130c"; g.beginPath(); g.ellipse(-u * .34, 0, u * .25, u * .18, 0, 0, TAU); g.ellipse(0, 0, u * .15, u * .11, 0, 0, TAU); g.ellipse(u * .32, 0, u * .17, u * .15, 0, 0, TAU); g.fill();
    g.fillStyle = "#c9713d"; g.beginPath(); g.ellipse(-u * .36, -u * .05, u * .13, u * .06, 0, 0, TAU); g.ellipse(u * .33, -u * .04, u * .08, u * .05, 0, 0, TAU); g.fill();
    if (withFood) {                        // a slice of watermelon
      g.fillStyle = "#2f7d3b"; g.beginPath(); g.arc(u * .56, 0, u * .4, -Math.PI / 2, Math.PI / 2); g.fill();
      g.fillStyle = "#e9f2c9"; g.beginPath(); g.arc(u * .56, 0, u * .32, -Math.PI / 2, Math.PI / 2); g.fill();
      g.fillStyle = "#f0483e"; g.beginPath(); g.arc(u * .56, 0, u * .27, -Math.PI / 2, Math.PI / 2); g.fill();
      g.fillStyle = "#2a1410"; for (const k of [-1, 0, 1]) { g.beginPath(); g.arc(u * (.7 - .04 * Math.abs(k)), k * u * .13, u * .035, 0, TAU); g.fill(); }
    }
  }
  drawSmell(g, smell, s) {
    if (!smell.length) return;
    let most = 12; for (const e of smell) most = Math.max(most, e[4]);
    // Group the smells into 8 strengths, so each group is one smooth line.
    const groups = Array.from({ length: 9 }, () => []);
    for (const e of smell) if (this.open(e[0], e[1]) && this.open(e[2], e[3])) groups[Math.round(8 * Math.sqrt(Math.min(1, (e[4] - 1) / most)))].push(e);
    g.lineCap = "round";
    for (const [color, strength, thin, thick] of [["185,224,74", .28, .3, .45], ["222,255,120", .8, .04, .16]]) groups.forEach((group, k) => {
      if (!k || !group.length) return;
      const p = k / 8; g.strokeStyle = `rgba(${color},${p * strength})`; g.lineWidth = s * (thin + thick * p); g.beginPath();
      for (const [r1, c1, r2, c2] of group) { g.moveTo((c1 + .5) * s, (r1 + .5) * s); g.lineTo((c2 + .5) * s, (r2 + .5) * s); }
      g.stroke();
    });
  }
  drawSpots(g, s, clock) {
    const used = new Set((this.state?.arrows || []).map(([r, c]) => r + "," + c));
    for (const [r, c] of this.junctions) {
      const hot = this.hover && this.hover[0] === r && this.hover[1] === c;
      if (used.has(r + "," + c) && !hot) continue;
      const x = (c + .5) * s, y = (r + .5) * s;
      g.strokeStyle = hot ? "#fff" : `rgba(255,194,51,${.8 + .2 * Math.sin(clock * 4)})`; g.lineWidth = Math.max(1.5, s * (hot ? .08 : .075));
      g.fillStyle = "#1b1f22a6"; g.beginPath(); g.arc(x, y, s * (hot ? .46 : .24), 0, TAU); if (!used.has(r + "," + c)) g.fill(); g.stroke();
    }
  }
  drawClosing(g, s) {                      // shows which square would be closed
    const [r, c] = this.closing;
    g.globalAlpha = .75; this.paintRoadblock(g, r, c, s); g.globalAlpha = 1;
    g.strokeStyle = "#fff"; g.lineWidth = Math.max(2, s * .08); g.strokeRect(c * s, r * s, s, s);
  }
  drawArrows(g, arrows, s) {
    for (const [r, c, r2, c2] of arrows) {
      const dead = !this.open(r2, c2);
      g.save(); g.translate((c + .5) * s, (r + .5) * s);
      g.fillStyle = "#0006"; g.beginPath(); g.roundRect(-s * .37, -s * .33, s * .78, s * .78, s * .17); g.fill();
      g.fillStyle = dead ? "#e8452f" : "#ffc233"; g.beginPath(); g.roundRect(-s * .39, -s * .39, s * .78, s * .78, s * .17); g.fill();
      g.rotate(Math.atan2(r2 - r, c2 - c)); g.strokeStyle = "#1b1503"; g.lineWidth = s * .13; g.lineCap = g.lineJoin = "round";
      g.beginPath(); g.moveTo(-s * .22, 0); g.lineTo(s * .2, 0); g.moveTo(s * .02, -s * .19); g.lineTo(s * .22, 0); g.lineTo(s * .02, s * .19); g.stroke(); g.restore();
    }
  }
  drawEffects(g, s, dt) {
    this.effects = this.effects.filter((e) => (e.age += dt) < (e.type === "block" ? 1.4 : .7));
    for (const e of this.effects) {
      const x = (e.c + .5) * s, y = (e.r + .5) * s, t = e.age / (e.type === "block" ? 1.4 : .7);
      g.globalAlpha = 1 - t;
      if (e.type === "arrive") {
        g.strokeStyle = this.kind === "cars" ? "#ffe08a" : "#dcff85"; g.lineWidth = s * .08; g.beginPath(); g.arc(x, y, s * (.45 + t * .6), 0, TAU); g.stroke();
      } else if (e.type === "tired") {
        g.fillStyle = "#e6e2d6"; for (let k = 0; k < 4; k++) { g.beginPath(); g.arc(x + Math.cos(k * 1.7) * s * .3 * t, y - s * .3 * t + Math.sin(k * 1.7) * s * .2, s * .12 * (1 - t * .4), 0, TAU); g.fill(); }
      } else {
        g.strokeStyle = "#ff6a50"; g.lineWidth = s * .14; g.beginPath(); g.arc(x, y, s * (.6 + 2.4 * ((t * 3) % 1)), 0, TAU); g.stroke();
      }
    }
    g.globalAlpha = 1;
  }
}
