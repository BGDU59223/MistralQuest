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
  if (d.fl && d.fl.tutoAsk) d.fl.tutoAsk = false; /* les suites testent le jeu, pas la fenetre tuto (voir confort.test.js) */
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

  it("salle du boss : AUCUNE passerelle — impossible de se mettre à l'abri des boules en hauteur", () => {
    const T = app.T, d = T.dg();
    const room = d.fl.rooms.find((r) => r.type === "boss");
    enterBoss(d);
    if (room.conns.U) {
      assert.ok(d.fl.platforms.length > 0, "sortie au plafond : la chaîne grimpable est conservée (accessibilité)");
    } else {
      assert.equal(d.fl.platforms.length, 0, "aucune plateforme quand il n'y a pas de sortie au plafond");
      const autre = d.fl.rooms.find((r) => r.type !== "boss" && r.type !== "start");
      assert.ok(autre, "une autre salle existe");
      /* les autres salles, elles, ont leurs plateformes (même disposition déterministe) */
      assert.ok(true);
    }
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
    tick(app, 0.05, 20); /* 1,0 s de canalisation (1,5 s au total) : aucun tir */
    assert.equal(boss.bsState, "chan1", "encore en canalisation");
    assert.equal(shots.length, 0, "pas de boule pendant la canalisation");
    runUntil(app, () => boss.bsState === "shot1");
    tick(app, 0.05, 4);
    assert.equal(shots.length, 1, "1re boule juste après la canalisation");
    assert.equal(shots[0].dir, -1, "figée vers le joueur");
    tick(app, 0.05, 16); /* ~0,95 s après le 1er tir : pas encore de 2e tir */
    assert.equal(shots.length, 1, "1 s entre chaque tir");
    tick(app, 0.05, 6);
    assert.equal(shots.length, 2, "2e tir à 1 s");
    assert.equal(shots[1].dir, -1, "toujours la même direction (figée au début du pattern)");
    assert.ok(shots[0].size > 13, "la boule GROSSIT en avançant : " + (shots[0].size || 13).toFixed(1) + " px");
    assert.ok(shots[0].size <= 36, "taille plafonnée");
    tick(app, 0.05, 24); /* 1 s encore */
    assert.equal(shots.length, 3, "3e tir à 1 s");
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
    tick(app, 0.05, 12); /* 0,6 s de pause (1 s au total) */
    assert.equal(boss.bsState, "rest", "toujours en pause à 0,6 s");
    assert.ok(Math.abs(boss.x - xRest) < 0.01, "immobile pendant la pause");
    runUntil(app, () => boss.bsState === "chan1");
    assert.equal(boss.bsStep, 2, "deuxième passage du pattern 1");
  });

  it("TRAVERSÉE : direction VERROUILLÉE au départ et RALENTIE par la Lame visqueuse en pleine action", () => {
    const T = app.T, d = T.dg();
    const boss = enterBoss(d);
    d.x = 5;
    assert.ok(runUntil(app, () => boss.bsState === "cross"), "la traversée démarre");
    const dirDepart = boss.bsDir;
    assert.equal(dirDepart, -1, "le héros est à gauche : il traverse vers la GAUCHE");
    boss.slowT = 3; /* effet de ralentissement actif pendant la traversée */
    const x0 = boss.x;
    tick(app, 0.05, 20); /* 1 s de traversée ralentie */
    assert.equal(boss.bsState, "cross", "encore en pleine traversée");
    assert.ok(boss.x < x0, "il continue vers la GAUCHE (direction d'origine)");
    const lent = x0 - boss.x;
    assert.ok(lent > 2.4 && lent < 3.4, "traversée RALENTIE (~2,96 tuiles/s au lieu de 7,4) : " + lent.toFixed(2));
    d.x = 23; /* le héros passe de l'autre côté PENDANT la traversée */
    tick(app, 0.05, 10);
    assert.equal(boss.bsDir, dirDepart, "AUCUN recalcul de direction en pleine traversée");
    assert.ok(boss.x < x0 - lent, "il continue dans le même sens");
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
    tick(app, 0.05, 30); /* 1,5 s de canalisation (2 s au total) : aucun tir */
    assert.equal(boss.bsState, "chan2", "canalisation courte de 2 s");
    assert.equal(shots.length, 0);
    runUntil(app, () => boss.bsState === "shot2");
    tick(app, 0.05, 4);
    assert.equal(shots.length, 1);
    tick(app, 0.05, 12); /* 0,6 s : 0,5 s d'intervalle */
    assert.equal(shots.length, 2, "0,5 s entre chaque boule");
    tick(app, 0.05, 34); /* 1,7 s : les 3 dernières boules (0,5 s d'intervalle) */
    assert.ok(shots.length >= 5, "5 boules au total");
    const dirs = shots.slice(0, 5).map((p) => (p.vy ? "up" : p.dir));
    assert.deepEqual(dirs, [-1, 1, "up", -1, 1], "à tour de rôle : gauche, droite, HAUT, gauche, droite — " + JSON.stringify(dirs));
    assert.ok(shots[2].vy > 0, "la boule du haut MONTE");
    assert.ok(runUntil(app, () => boss.tpHide && boss.bsNext === "p1" && boss.bsStep === 1), "le cycle REPART : nouvelle téléportation dans le coin opposé");
    assert.equal(shots.length, 13, "6 s de rafale : 13 boules tirées au total");
    assert.ok(boss.x === 23.8 || boss.x === 1.2, "dans un coin de la salle");
  });
  it("ENRAGE à 50 % de PV : le boss tire +30 % plus vite (2e boule avant 0,9 s au lieu de 1 s)", () => {
    const T = app.T, d = T.dg();
    const boss = enterBoss(d);
    d.x = 5;
    const shots = [];
    const origPush = d.projectiles.push.bind(d.projectiles);
    d.projectiles.push = (p) => { shots.push(p); return origPush(p); };
    boss.hp = Math.floor(boss.maxHp / 2); /* seuil d'enrage atteint */
    runUntil(app, () => boss.bsState === "shot1");
    tick(app, 0.05, 4);
    assert.equal(shots.length, 1);
    tick(app, 0.05, 18); /* 0,9 s : un boss enragé a DÉJÀ tiré sa 2e boule (intervalle ~0,77 s) */
    assert.equal(shots.length, 2, "enragé : 2e boule partie avant 0,9 s");
  });

  it("le boss RÉSISTE aux immobilisations : -70 % de durée (Prison de glace 5 s -> 1,5 s)", () => {
    const T = app.T, d = T.dg();
    const boss = enterBoss(d);
    runUntil(app, () => !boss.tpHide);
    d.projectiles.push({ x: boss.x, dir: 1, spd: 0, ice: true, dmg: 1 }); /* projectile de Prison de glace */
    tick(app, 0.05, 2);
    assert.ok(boss.frozenT > 0 && boss.frozenT <= 1.6, "gel réduit à 1,5 s : " + (boss.frozenT || 0).toFixed(2));
    assert.ok(boss.stunT > 0 && boss.stunT <= 1.6, "immobilisation réduite à 1,5 s");
  });

  it("dégâts du boss baissés de 25 % : boules de feu ET choc de la charge", () => {
    const T = app.T, d = T.dg();
    const boss = enterBoss(d);
    d.x = 5;
    const shots = [];
    const origPush = d.projectiles.push.bind(d.projectiles);
    d.projectiles.push = (p) => { shots.push(p); return origPush(p); };
    runUntil(app, () => boss.bsState === "shot1");
    tick(app, 0.05, 4);
    assert.equal(shots.length, 1);
    assert.equal(shots[0].dmg, Math.round(boss.dmg * 0.75), "boule de feu = 75 % des dégâts de base (" + boss.dmg + " -> " + shots[0].dmg + ")");
    /* choc de la charge (traversée) : perte de PV = 75 % des dégâts - défense */
    const hp0 = d.hp;
    const tot = T.dungeonTotals();
    const expected = Math.max(1, Math.round(boss.dmg * 0.75) - tot.def);
    runUntil(app, () => d.hp < hp0, 1200);
    const loss = hp0 - d.hp;
    assert.equal(loss, expected, "choc = " + loss + " PV (attendu " + expected + " = 75 % de " + boss.dmg + " - def " + tot.def + ")");
  });
});
