/* Suite "bosspattern" : le nouveau combat du boss (mode Étages) — téléportation d'entrée dans le
   coin opposé au joueur, PATTERN 1 (canalisation 3 s puis 3 boules de feu direction figée espacées
   de 1,5 s qui GROSSISSENT en avançant), TRAVERSÉE de la salle en 3 s (dégâts au contact, roulade
   = esquive), pause 2 s, PATTERN 1 encore, téléportation au MILIEU, PATTERN 2 (canalisation 5 s
   puis 5 boules espacées de 2 s à tour de rôle : gauche, droite, verticale), puis nouveau cycle. */
import { describe, it, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import { loadApp, closeApp, heroState } from "./helpers.js";

function startFloors(app) {
  const T = app.T;
  const prev = T.dg();
  if (prev.active) {
    prev.active = false;
    if (prev.loop) { app.win.clearInterval(prev.loop); prev.loop = null; }
  }
  const s = T.state();
  T.setState({ ...s, hero: s.hero || heroState().hero, combo: s.combo || "escargot" });
  T.dungeonFloorsStart();
  const d = T.dg();
  if (d.loop) { app.win.clearInterval(d.loop); d.loop = null; }
  return d;
}

function tick(app, dt = 0.05, n = 1) {
  for (let i = 0; i < n; i++) app.T.dungeonFloorsTick(dt);
}

function runUntil(app, cond, maxTicks = 1600) {
  for (let i = 0; i < maxTicks; i++) {
    tick(app, 0.05);
    if (cond()) return true;
  }
  return false;
}

describe("bosspattern — combat du boss (mode Étages)", () => {
  let app;
  beforeEach(() => { app = loadApp({ save: heroState() }); startFloors(app); });
  afterEach(() => closeApp(app));

  function enterBoss(d) {
    const T = app.T;
    const room = d.fl.rooms.find((r) => r.type === "boss");
    T.floorEnter(room.id, "L");
    const boss = d.entities[0];
    boss.hp = 99999; boss.maxHp = 99999; /* on teste le pattern, pas la mort */
    d.hp = 9999; /* le héros encaisse : on teste le boss */
    return boss;
  }

  it("entrée : la salle est VIDE, le boss se téléporte dans le coin opposé au joueur", () => {
    const T = app.T, d = T.dg();
    const boss = enterBoss(d);
    assert.equal(d.x, 1.8, "le héros entre par la gauche");
    assert.equal(boss.x, 23.8, "le boss apparaît dans le coin DROIT (opposé)");
    assert.equal(boss.tpHide, true, "il n'est pas encore matérialisé");
    T.dungeonFloorsRender();
    /* NB : le bandeau "CHAMBRE DU BOSS" s'affiche toujours — on vérifie qu'AUCUNE entité n'est rendue */
    assert.ok(!app.doc.getElementById("dg-viewport").innerHTML.includes("dg-ename"), "la salle paraît vide (aucune entité affichée)");
    tick(app, 0.05, 10); /* 0,5 s : toujours invisible */
    assert.equal(boss.tpHide, true);
    tick(app, 0.05, 10); /* 1,0 s : apparition terminée */
    assert.equal(boss.tpHide, false, "le boss est là");
    assert.equal(boss.bsState, "chan1", "il enchaîne la canalisation du pattern 1");
    T.dungeonFloorsRender();
    assert.ok(app.doc.getElementById("dg-viewport").innerHTML.includes("BOSS"), "le boss est matérialisé et nommé");
  });

  it("le boss en cours de téléportation est INTouchable ; il redevient touchable ensuite", () => {
    const T = app.T, d = T.dg();
    const boss = enterBoss(d);
    d.x = boss.x - 1.5; d.y = 0; /* collé au point d'apparition */
    d.strikeCd = 0;
    tick(app, 0.05, 6); /* frappe automatique pendant la téléportation */
    assert.equal(boss.hp, 99999, "intouchable tant qu'il n'est pas matérialisé");
    runUntil(app, () => !boss.tpHide);
    d.strikeCd = 0;
    tick(app, 0.05, 4);
    assert.ok(boss.hp < 99999, "touchable une fois apparû : la lame porte");
  });

  it("PATTERN 1 : canalisation 3 s sans tir, puis 3 boules DIRECTION FIGÉE espacées de 1,5 s, qui grossissent", () => {
    const T = app.T, d = T.dg();
    const boss = enterBoss(d);
    d.x = 5; /* le héros est à gauche : la direction sera figée vers la gauche */
    /* espion sur les tirs : les boules peuvent toucher le héros et sortir du tableau,
       on compte donc les TIRS émis, pas les projectiles restants dans le tableau */
    const shots = [];
    const origPush = d.projectiles.push.bind(d.projectiles);
    d.projectiles.push = (p) => { shots.push(p); return origPush(p); };
    runUntil(app, () => boss.bsState === "chan1");
    tick(app, 0.05, 50); /* 2,5 s de canalisation : aucun tir */
    assert.equal(boss.bsState, "chan1", "encore en canalisation");
    assert.equal(shots.length, 0, "pas de boule pendant la canalisation");
    runUntil(app, () => boss.bsState === "shot1");
    tick(app, 0.05, 4);
    assert.equal(shots.length, 1, "1re boule juste après la canalisation");
    assert.equal(shots[0].dir, -1, "figée vers le joueur");
    tick(app, 0.05, 26); /* +1,3 s (0,15 s se sont déjà écoulés depuis le 1er tir) : pas encore de 2e tir */
    assert.equal(shots.length, 1, "1,5 s entre chaque tir");
    tick(app, 0.05, 4);
    assert.equal(shots.length, 2, "2e tir à 1,5 s");
    assert.equal(shots[1].dir, -1, "toujours la même direction (figée au début du pattern)");
    assert.ok(shots[0].size > 13, "la boule GROSSIT en avançant : " + (shots[0].size || 13).toFixed(1) + " px");
    assert.ok(shots[0].size <= 36, "taille plafonnée");
    tick(app, 0.05, 30); /* 1,5 s encore */
    assert.equal(shots.length, 3, "3e tir à 1,5 s");
    assert.equal(boss.bsState, "cross", "après le 3e tir : traversée de la salle");
  });

  it("TRAVERSÉE en 3 s vers le coin opposé (contact = dégâts, roulade = esquive), pause 2 s, puis PATTERN 1 bis", () => {
    const T = app.T, d = T.dg();
    const boss = enterBoss(d);
    d.x = 5;
    runUntil(app, () => boss.bsState === "cross");
    const x0 = boss.x;
    assert.ok(x0 > 20, "il part du coin droit");
    /* contact SANS roulade : le héros prend des dégâts (le boss met ~2,5 s pour l'atteindre) */
    const hpAvant = d.hp;
    assert.ok(runUntil(app, () => d.hp < hpAvant, 80), "le boss qui traverse blesse au contact");
    runUntil(app, () => boss.bsState === "rest");
    assert.ok(boss.x <= 1.4, "il a traversé jusqu'au coin gauche : " + boss.x.toFixed(1));
    const xRest = boss.x;
    tick(app, 0.05, 30); /* 1,5 s de pause */
    assert.equal(boss.bsState, "rest", "toujours en pause à 1,5 s");
    assert.ok(Math.abs(boss.x - xRest) < 0.01, "immobile pendant la pause");
    runUntil(app, () => boss.bsState === "chan1");
    assert.equal(boss.bsStep, 2, "deuxième passage du pattern 1");
  });

  it("CYCLE COMPLET : P1 → traversée → P1 → téléport MILIEU → P2 (5 boules : G, D, haut, G, D) → nouveau cycle", () => {
    const T = app.T, d = T.dg();
    const boss = enterBoss(d);
    d.x = 5;
    assert.ok(runUntil(app, () => boss.bsStep === 2 && boss.bsState === "chan1"), "premier P1 rejoué");
    assert.ok(runUntil(app, () => boss.tpHide && boss.bsNext === "p2"), "téléportation au MILIEU après le 2e P1");
    assert.equal(boss.x, 13, "il apparaît au milieu de la salle");
    /* espion sur les tirs, POSÉ ICI : on ne compte que les boules du pattern 2 */
    const shots = [];
    const origPush = d.projectiles.push.bind(d.projectiles);
    d.projectiles.push = (p) => { shots.push(p); return origPush(p); };
    runUntil(app, () => boss.bsState === "chan2");
    tick(app, 0.05, 60); /* 3 s de canalisation : aucun tir */
    assert.equal(boss.bsState, "chan2", "longue canalisation de 5 s");
    assert.equal(shots.length, 0);
    runUntil(app, () => boss.bsState === "shot2");
    tick(app, 0.05, 4);
    assert.equal(shots.length, 1);
    tick(app, 0.05, 42); /* 2 s (marge au-delà de 40 ticks) */
    assert.equal(shots.length, 2, "2 s entre chaque boule");
    tick(app, 0.05, 130); /* 6,5 s : les 3 dernières boules (2 s d'intervalle) */
    assert.ok(shots.length >= 5, "5 boules au total");
    const dirs = shots.slice(0, 5).map((p) => (p.vy ? "up" : p.dir));
    assert.deepEqual(dirs, [-1, 1, "up", -1, 1], "à tour de rôle : gauche, droite, HAUT, gauche, droite — " + JSON.stringify(dirs));
    assert.ok(shots[2].vy > 0, "la boule du haut MONTE");
    assert.ok(runUntil(app, () => boss.tpHide && boss.bsNext === "p1" && boss.bsStep === 1), "le cycle REPART : nouvelle téléportation dans le coin opposé");
    assert.ok(boss.x === 23.8 || boss.x === 1.2, "dans un coin de la salle");
  });
});
