/* Suite "appboss" : le boss refait (cycle téléportation / P1 / traversée / P2) doit exister DANS
   l'app Castle Quest (castle-quest/index.html, fourche iPhone). Anti-régression du portage de la
   refonte faite dans mistral-quest.html (PR #35) : sans ce test, l'app peut repartir d'une copie
   figée avec l'ancien boss statique (1 boule toutes les 5 s). */
import { describe, it, afterEach } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { JSDOM, VirtualConsole } from "jsdom";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SOURCE = readFileSync(path.join(ROOT, "castle-quest", "index.html"), "utf8");
const SAVE_KEY = "castle-quest-save-v1";

const SCRIPT_RE = /<script>([\s\S]*)<\/script>/;
const PROBE = `
  window.__CQ = {
    dg: function () { return dg; },
    floorEnter: floorEnter,
    dungeonFloorsOpen: dungeonFloorsOpen,
    dungeonFloorsTick: dungeonFloorsTick,
    dungeonFloorsRender: dungeonFloorsRender
  };
`;
const INIT_MARK = "if (isTimerWin()) { initTimerWindow(); return; }";

function loadApp(opts = {}) {
  const vc = new VirtualConsole();
  vc.on("jsdomError", () => {});
  const dom = new JSDOM(SOURCE.replace(SCRIPT_RE, ""), {
    url: opts.url || "http://localhost/?app=1",
    runScripts: "outside-only",
    pretendToBeVisual: true,
    virtualConsole: vc,
  });
  const win = dom.window;
  if (opts.save) win.localStorage.setItem(SAVE_KEY, JSON.stringify(opts.save));
  const m = SOURCE.match(SCRIPT_RE);
  const script = m[1];
  const i = script.indexOf(INIT_MARK);
  assert.ok(i > 0, "bloc d'init introuvable");
  win.eval(script.slice(0, i) + PROBE + script.slice(i));
  return { win, doc: win.document, T: win.__CQ };
}

function heroSave() {
  return {
    hero: { name: "Testeur", cls: "guerrier", skin: "#f2c199", gender: "homme" },
    equipment: { arme: "baton" },
    castleReset: 1
  };
}

let current = null;
afterEach(() => {
  if (current) {
    try { const d = current.T.dg(); if (d && d.loop) current.win.clearInterval(d.loop); } catch (e) {}
    try { current.win.close(); } catch (e) {}
    current = null;
  }
});

function startFloors() {
  current.T.dungeonFloorsOpen();
  const d = current.T.dg();
  if (d.loop) { current.win.clearInterval(d.loop); d.loop = null; }
  if (d.fl && d.fl.tutoAsk) d.fl.tutoAsk = false; /* les suites testent le jeu, pas la fenetre tuto (voir confort.test.js) */
  return d;
}

function tick(dt = 0.05, n = 1) { for (let i = 0; i < n; i++) current.T.dungeonFloorsTick(dt); }

function runUntil(cond, maxTicks = 1600) {
  for (let i = 0; i < maxTicks; i++) { tick(); if (cond()) return true; }
  return false;
}

function enterBoss(d) {
  const room = d.fl.rooms.find((r) => r.type === "boss");
  assert.ok(room, "aucune salle boss sur l'étage");
  current.T.floorEnter(room.id, "L");
  const boss = d.entities[0];
  boss.hp = 99999; boss.maxHp = 99999; /* on teste le pattern, pas la mort */
  d.hp = 9999; /* le héros encaisse */
  return boss;
}

function spyShots(d) {
  const shots = [];
  const origPush = d.projectiles.push.bind(d.projectiles);
  d.projectiles.push = (p) => { shots.push(p); return origPush(p); };
  return shots;
}

describe("appboss — le boss refait existe DANS l'app Castle Quest (fourche iPhone)", () => {
  it("la machine à états du boss est bien présente dans le fichier de l'app", () => {
    for (const mark of ['bsState: "tp"', '"chan1"', '"shot1"', '"cross"', '"chan2"', '"shot2"', "grow: true", "vy: 200", 'r.type === "boss" && !r.conns.U', '? 2 : 1.5', 'bsRage', 'boss ? 0.3 : 1', 'bsShots = 13', 'bsDmg', 'en.dmg * 0.75', 'dmg: bsDmg, grow: true']) {
      assert.ok(SOURCE.includes(mark), "marqueur manquant dans castle-quest/index.html : " + mark);
    }
  });

  it("entrée : salle VIDE, téléportation dans le coin opposé, puis canalisation", () => {
    current = loadApp({ save: heroSave() });
    const d = startFloors();
    const boss = enterBoss(d);
    assert.equal(boss.x, 23.8, "coin droit (opposé au héros entré à gauche)");
    assert.equal(boss.tpHide, true, "pas encore matérialisé");
    current.T.dungeonFloorsRender();
    assert.ok(!current.doc.getElementById("dg-viewport").innerHTML.includes("dg-ename"), "la salle paraît vide");
    tick(0.05, 10);
    assert.equal(boss.tpHide, true, "toujours invisible à 0,5 s");
    tick(0.05, 10);
    assert.equal(boss.tpHide, false, "le boss est là à 1 s");
    assert.equal(boss.bsState, "chan1", "il canalise le pattern 1");
  });

  it("PATTERN 1 : 3 boules direction figée espacées de 1,5 s qui GROSSISSENT, puis traversée", () => {
    current = loadApp({ save: heroSave() });
    const d = startFloors();
    const boss = enterBoss(d);
    d.x = 5;
    const shots = spyShots(d);
    assert.ok(runUntil(() => boss.bsState === "shot1"), "fin de la canalisation");
    tick(0.05, 4);
    assert.equal(shots.length, 1, "1re boule");
    assert.equal(shots[0].dir, -1, "figée vers le joueur");
    assert.equal(shots[0].grow, true, "elle grossit en avançant");
    tick(0.05, 16);
    assert.equal(shots.length, 1, "1 s entre chaque tir");
    tick(0.05, 6);
    assert.equal(shots.length, 2, "2e tir à 1 s");
    tick(0.05, 24);
    assert.equal(shots.length, 3, "3e tir à 1 s");
    assert.ok(shots[0].size > 13 && shots[0].size <= 36, "taille croissante, plafonnée");
    assert.equal(boss.bsState, "cross", "puis traversée de la salle");
  });

  it("CYCLE : P1 → téléport MILIEU → P2 (5 boules G/D/HAUT) → nouveau cycle", () => {
    current = loadApp({ save: heroSave() });
    const d = startFloors();
    const boss = enterBoss(d);
    d.x = 5;
    assert.ok(runUntil(() => boss.bsStep === 2 && boss.bsState === "chan1"), "P1 rejoué après la pause");
    assert.ok(runUntil(() => boss.tpHide && boss.bsNext === "p2"), "téléportation au MILIEU");
    assert.equal(boss.x, 13, "au milieu de la salle");
    const shots = spyShots(d);
    assert.ok(runUntil(() => boss.bsState === "chan2"), "canalisation 5 s du pattern 2");
    tick(0.05, 30); /* 1,5 s de canalisation (2 s au total) : aucun tir */
    assert.equal(boss.bsState, "chan2", "canalisation courte (2 s)");
    assert.equal(shots.length, 0);
    assert.ok(runUntil(() => boss.bsState === "shot2"), "fin de canalisation");
    tick(0.05, 4);
    assert.equal(shots.length, 1);
    tick(0.05, 12);
    assert.equal(shots.length, 2, "0,5 s entre chaque boule");
    tick(0.05, 34);
    assert.ok(shots.length >= 5, "5 boules au total");
    const dirs = shots.slice(0, 5).map((p) => (p.vy ? "up" : p.dir));
    assert.deepEqual(dirs, [-1, 1, "up", -1, 1], "gauche, droite, HAUT, gauche, droite — " + JSON.stringify(dirs));
    assert.ok(shots[2].vy > 0, "la boule du haut MONTE");
    assert.ok(runUntil(() => boss.tpHide && boss.bsNext === "p1" && boss.bsStep === 1), "le cycle REPART");
    assert.equal(shots.length, 13, "6 s de rafale : 13 boules");
    assert.ok(boss.x === 23.8 || boss.x === 1.2, "téléporté dans un coin");
  });

  it("le boss tué par le JOUEUR ne fige plus l'app (soundFanfare manquait : ReferenceError à chaque mort du boss -> tick mort, image figée, pas d'écran d'étage)", () => {
    current = loadApp({ save: heroSave() });
    const d = startFloors();
    const boss = enterBoss(d);
    tick(0.05, 10);
    boss.hp = 0; /* le coup fatal vient du héros : la mort est traitée au tick suivant (dgFloorProcessDeaths) */
    tick(0.05, 30);
    assert.ok(!d.entities.some((e) => e.boss), "aucun cadavre : la mort a été traitée sans exception");
    assert.equal(d.fl.bossDown, true, "bossDown posé");
    assert.ok(d.fl.stairs, "l'échelle apparaît dans la chambre du boss");
    d.x = d.fl.stairs.x; d.y = 0; d.vy = 0; d.onGround = true;
    tick(0.05, 3);
    assert.equal(d.phase, "fight", "pas d'écran figé : la partie continue");
    const ladder = current.doc.getElementById("dg-ladder");
    assert.ok(ladder, "la pop-up « Grimper au prochain étage » s'affiche");
    ladder.querySelector('[data-action="dg-floor-next"]').click();
    assert.equal(d.fl.floor, 2, "grimper à l'étage 2 fonctionne dans l'app");
  });
});
