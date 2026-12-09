/* Suite "waves" : vagues de monstres du mode Étages (1 vague dans les salles de passage,
   2 vagues dans les salles à objet), mini-boss Slime géant, spawns dispersés selon la
   porte d'entrée, animation d'apparition, recharge des sorts "au prochain coup" figée
   tant que le coup n'est pas porté, et chauve-souris sensible à la Lame visqueuse. */
import { describe, it, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import { loadApp, closeApp, heroState, startRun, makeEnemy } from "./helpers.js";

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

/* Un etage peut ne contenir AUCUNE salle "fight" (toutes les salles de combat restantes
   peuvent etre des culs-de-sac, reconverties en coffre/piedestal) : on re-tire l'etage. */
function fightRoom(app, d) {
  const T = app.T;
  for (let i = 0; i < 30; i++) {
    const r = d.fl.rooms.find((x) => x.type === "fight");
    if (r) return r;
    T.dungeonFloorsInit();
    if (T.dg().fl.tutoAsk) T.dg().fl.tutoAsk = false; /* regen d'etage : on releve la question tuto (voir startFloors) */
  }
  throw new Error("aucune salle de combat apres 30 etages regeneres");
}

/* Force Math.random DANS le royaume jsdom (la ou tourne le jeu) : suite de valeurs puis repli.
   On RESTAURE la fonction d'origine (delete le supprimerait pour de vrai : Math.random n'est
   pas herite dans un royaume jsdom). */
let _origRandom = null;
function stubRandomWith(app, fn) {
  _origRandom = app.win.Math.random;
  app.win.Math.random = fn;
}
function stubRandom(app, seq) {
  const calls = seq.slice();
  stubRandomWith(app, () => (calls.length ? calls.shift() : 0.5));
}
function stubRandomConst(app, v) { stubRandomWith(app, () => v); }
function unstubRandom(app) {
  if (_origRandom) app.win.Math.random = _origRandom;
  _origRandom = null;
}

describe("waves — vagues de monstres (mode Étages)", () => {
  let app;
  beforeEach(() => { app = loadApp({ save: heroState() }); startFloors(app); });
  afterEach(() => closeApp(app));

  it("salle de passage : UNE seule vague de 3 à 4 monstres (SALVE LIMITÉE À 4) ; purge = portes rouvertes direct", () => {
    const T = app.T, d = T.dg();
    stubRandom(app, [0.5]);
    const fight = fightRoom(app, d);
    T.floorEnter(fight.id, "L");
    unstubRandom(app);
    assert.equal(d.fl.locked, true);
    assert.ok(d.entities.length >= 3 && d.entities.length <= 4, "vague de 3 à 4 (jamais 5) : " + d.entities.length);
    assert.equal(d.fl.waves.length, 0, "pas de deuxième vague en attente");
    d.fl.waves = []; d.entities = [];
    tick(app);
    assert.equal(d.fl.locked, false, "une seule vague : purge directe");
    assert.equal(fight.cleared, true);
  });

  it("salle à objet (coffre) : 2 vagues — la 2e surgit quand la 1re est tombée ; SALVES LIMITÉES À 4", () => {
    const T = app.T, d = T.dg();
    stubRandom(app, [0.9, 0.9, 0.9]); /* pas de geant : 2 vagues classiques */
    const chestRoom = d.fl.rooms.find((r) => r.type === "chest");
    T.floorEnter(chestRoom.id, "R");
    unstubRandom(app);
    assert.equal(d.fl.locked, true);
    assert.ok(d.entities.length >= 3 && d.entities.length <= 4, "vague 1 de 3 à 4 : " + d.entities.length);
    assert.equal(d.fl.waves.length, 1, "une deuxième vague en attente");
    assert.equal(d.fl.chest.open, false, "coffre encore fermé");
    d.entities = [];
    tick(app);
    assert.equal(d.fl.locked, true, "encore verrouillé : la vague 2 est là");
    assert.ok(d.entities.length >= 3 && d.entities.length <= 4, "vague 2 de 3 à 4 : " + d.entities.length);
    assert.equal(d.fl.waves.length, 0, "plus de vague en attente");
    assert.equal(d.fl.chest.open, false, "coffre toujours fermé");
    d.entities = [];
    tick(app);
    assert.equal(d.fl.locked, false, "portes rouvertes après la vague 2");
    assert.equal(d.fl.chest.open, true, "coffre ouvert");
  });

  it("les salles piédestaux ont aussi leurs 2 vagues (jamais plus de 7 monstres au total)", () => {
    const T = app.T, d = T.dg();
    for (let g = 0; g < 10; g++) {
      T.dungeonFloorsInit();
      if (T.dg().fl.tutoAsk) T.dg().fl.tutoAsk = false; /* regen d'etage : on releve la question tuto (voir startFloors) */
      const ped = d.fl.rooms.find((r) => r.type === "ped");
      T.floorEnter(ped.id, "L");
      const total = d.entities.length + d.fl.waves.reduce((a, w) => a + w.length, 0);
      if (d.entities.length === 1 && d.entities[0].t === "miniboss") {
        assert.equal(d.fl.waves.length, 0, "salle particulière : le géant est TOUT SEUL, aucune autre vague");
        continue;
      }
      assert.ok(d.entities.length >= 3, "au moins 3 monstres en même temps");
      assert.ok(d.entities.length <= 4, "SALVE LIMITÉE À 4 : " + d.entities.length);
      assert.ok(total <= 7, "au plus 7 monstres au total sur la salle : " + total);
    }
  });

  it("compositions variées : parfois que des volants, parfois que du sol, des slimes sauteurs dans les mélanges", () => {
    const T = app.T;
    let allBat = 0, noBat = 0, withHop = 0;
    for (let i = 0; i < 80; i++) {
      const comp = T.dgFloorWaveComp(2, 5, false);
      assert.equal(comp.length, 5);
      if (comp.every((t) => t === "bat")) allBat++;
      if (comp.every((t) => t !== "bat")) noBat++;
      if (comp.includes("hop")) withHop++;
    }
    assert.ok(allBat >= 1, "au moins une vague 100 % volante sur 80 tirages");
    assert.ok(noBat >= 1, "au moins une vague 100 % au sol sur 80 tirages");
    assert.ok(withHop >= 1, "le slime sauteur (bleu) apparaît dans les mélanges");
  });

  it("SALVES LIMITÉES À 4 : aucune vague ne dépasse jamais 4 monstres (200 tirages, passage + coffre)", () => {
    const T = app.T, d = T.dg();
    d.fl.miniBossDone = true; /* hors salles géant : on teste les vagues classiques */
    let k = 0;
    stubRandomWith(app, () => { k += 0.017; return k % 1; }); /* pseudo-aléatoire déterministe */
    try {
      for (let i = 0; i < 200; i++) {
        const room = { type: i % 2 ? "chest" : "fight", skel: false };
        const waves = T.dgFloorRoomWaves(room, 1 + (i % 3));
        for (const w of waves) {
          assert.ok(w.length >= 1 && w.length <= 4, "salve de " + w.length + " monstres : la limite est 4");
        }
        const total = waves.reduce((a, w) => a + w.length, 0);
        assert.ok(total <= 7, "au plus 7 monstres sur une salle à objet : " + total);
      }
    } finally { unstubRandom(app); }
  });

  it("ÉTAGE 1 : salves de 3 max, 6 monstres max par salle (2 salves de 3)", () => {
    const T = app.T, d = T.dg();
    d.fl.miniBossDone = true;
    let k = 0;
    stubRandomWith(app, () => { k += 0.013; return k % 1; });
    try {
      for (let i = 0; i < 200; i++) {
        const room = { type: i % 2 ? "chest" : "fight", skel: false };
        const waves = T.dgFloorRoomWaves(room, 1);
        const total = waves.reduce((a, w) => a + w.length, 0);
        for (const w of waves) assert.ok(w.length >= 1 && w.length <= 3, "étage 1 : salve de " + w.length + " (max 3)");
        assert.ok(total <= 6, "étage 1 : au plus 6 monstres par salle : " + total);
      }
    } finally { unstubRandom(app); }
  });

  it("mini-boss : le Slime géant (3x le slime) prend la place du dernier monstre des grosses vagues", () => {
    const T = app.T;
    const comp = T.dgFloorWaveComp(1, 5, true);
    assert.equal(comp[4], "miniboss");
    const giant = { t: "miniboss", x: 10, hp: 10, maxHp: 10, dmg: 5, gold: 12, spd: 1.2, cd: 0, hurt: 0 };
    const slime = { t: "slime", x: 5, hp: 10, maxHp: 10, dmg: 3, gold: 2, spd: 1.1, cd: 0, hurt: 0 };
    assert.equal(T.dgMonBox(giant), 150, "le géant fait 3x la taille du slime (150 px contre 50)");
    assert.equal(T.dgMonBox(slime), 50);
  });

  it("SALLE PARTICULIÈRE : quand le géant tombe, il est TOUT SEUL dans la salle (coffre), sans deuxième vague", () => {
    const T = app.T, d = T.dg();
    /* 0.1 constant : l'objet du coffre tire aussi un 0.1 AVANT le tirage des vagues, puis
       dgFloorRoomWaves voit 0.1 < 0.25 → salle géant, peu importe le nombre d'appels. */
    stubRandomConst(app, 0.1);
    const chestRoom = d.fl.rooms.find((r) => r.type === "chest");
    T.floorEnter(chestRoom.id, "R");
    unstubRandom(app);
    assert.equal(d.entities.length, 1, "le géant est seul");
    assert.equal(d.entities[0].t, "miniboss");
    assert.equal(d.fl.waves.length, 0, "aucune deuxième vague");
    d.entities = [];
    tick(app);
    assert.equal(d.fl.locked, false, "purge directe : le géant seul suffisait");
  });

  it("salle de passage : le géant peut aussi tomber seul (grosse salle, tirage rare)", () => {
    const T = app.T, d = T.dg();
    stubRandom(app, [0.99, 0.05]); /* n=5, puis < 0.12 : salle géant */
    const fight = fightRoom(app, d);
    T.floorEnter(fight.id, "L");
    unstubRandom(app);
    assert.equal(d.entities.length, 1);
    assert.equal(d.entities[0].t, "miniboss");
    assert.equal(d.fl.waves.length, 0);
  });

  it("UN SEUL Slime géant par étage : après sa salle, aucune autre salle de l'étage ne peut en sortir", () => {
    const T = app.T, d = T.dg();
    stubRandomConst(app, 0.1);
    const chestRoom = d.fl.rooms.find((r) => r.type === "chest");
    T.floorEnter(chestRoom.id, "R");
    assert.equal(d.entities.length, 1, "salle particulière : le géant est seul");
    assert.equal(d.entities[0].t, "miniboss");
    const ped = d.fl.rooms.find((r) => r.type === "ped");
    T.floorEnter(ped.id, "L");
    unstubRandom(app);
    assert.ok(!d.entities.some((e) => e.t === "miniboss"), "plus de géant sur le même étage");
    assert.ok(d.entities.length >= 3, "une vague classique à la place : " + d.entities.length);
  });

  it("tuer le Slime géant : 2 pièces d'or lâchées + compteur miniBossKills (XP bonus en fin de partie)", () => {
    const T = app.T, d = T.dg();
    d.entities.push({ t: "miniboss", x: 10, hp: 0, maxHp: 100, dmg: 5, gold: 12, spd: 1.2, cd: 0, hurt: 0 });
    tick(app);
    assert.equal(d.miniBossKills, 1, "miniBossKills incrémenté");
    const gold = d.coins.filter((c) => c.tier === "gold");
    assert.equal(gold.length, 2, "2 pièces d'or au sol");
  });
});

describe("waves — spawns dispersés selon la porte d'entrée + apparition", () => {
  let app;
  beforeEach(() => { app = loadApp({ save: heroState() }); startFloors(app); });
  afterEach(() => closeApp(app));

  it("entrée par la droite : aucun monstre dans le coin d'arrivée (côté droit de la salle)", () => {
    const T = app.T, d = T.dg();
    const fight = fightRoom(app, d);
    T.floorEnter(fight.id, "R");
    assert.equal(d.x, 24.2, "le héros arrive à droite");
    for (const en of d.entities) {
      assert.ok(en.x < 20.5, "monstre spawn loin de la porte d'entrée (x=" + en.x.toFixed(1) + ")");
      assert.ok(Math.abs(en.x - d.x) >= 4, "jamais à moins de 4 tuiles du héros");
    }
  });

  it("entrée par la gauche : les monstres surgissent à droite ou au milieu, jamais sur le héros", () => {
    const T = app.T, d = T.dg();
    const fight = fightRoom(app, d);
    T.floorEnter(fight.id, "L");
    assert.equal(d.x, 1.8);
    for (const en of d.entities) {
      assert.ok(en.x > 5, "monstre spawn loin de la porte d'entrée (x=" + en.x.toFixed(1) + ")");
      assert.ok(Math.abs(en.x - d.x) >= 4, "jamais à moins de 4 tuiles du héros");
    }
  });

  it("animation d'apparition : pendant la grâce d'entrée, les monstres se matérialisent (dg-spawn)", () => {
    const T = app.T, d = T.dg();
    const fight = fightRoom(app, d);
    T.floorEnter(fight.id, "L");
    assert.ok(d.entities.every((en) => en.waitT > 0), "grâce d'entrée active");
    T.dungeonFloorsRender();
    const vp = app.doc.getElementById("dg-viewport");
    assert.ok(vp.querySelector(".dg-spawn"), "calque d'apparition rendu");
    const spawned = vp.querySelector(".dg-spawn");
    assert.ok(spawned.style.opacity.startsWith("0."), "transparent au début de l'apparition : " + spawned.style.opacity);
    tick(app, 0.05, 16); /* 0,8 s : la grâce est passée */
    T.dungeonFloorsRender();
    assert.ok(!vp.querySelector(".dg-spawn"), "plus de calque d'apparition après la grâce");
  });
});

describe("waves — Slime sauteur, chauve-souris ralentie, recharge au prochain coup", () => {
  let app;
  beforeEach(() => { app = loadApp({ save: heroState() }); startFloors(app); });
  afterEach(() => closeApp(app));

  it("le Slime sauteur rebondit : il quitte le sol puis se repose, et avance vers le héros en l'air", () => {
    const T = app.T, d = T.dg();
    const hop = { t: "hop", x: 20, hp: 50, maxHp: 50, dmg: 3, gold: 3, spd: 1.0, cd: 0, hurt: 0, waitT: 0 };
    d.entities.push(hop);
    d.x = 5; d.y = 0; d.hp = 50;
    tick(app, 0.05);
    assert.ok(hop.zv > 0 || hop.z > 0, "il saute");
    const x0 = hop.x;
    tick(app, 0.05, 6); /* en l'air : il avance */
    assert.ok(hop.x < x0, "il SAUTE VERS le héros (à gauche), pas vers le mur : " + hop.x.toFixed(1));
    for (let t = 0; t < 40 && hop.z > 0; t++) tick(app, 0.05); /* il atterrit */
    tick(app, 0.05, 30);
    assert.ok(hop.x < x0 - 0.5, "rebond après rebond, il se rapproche du héros : " + hop.x.toFixed(1));
  });

  it("PATTERN du géant : 3 sauts à direction verrouillée (~0,5 s chacun), pause 2 s, clignote, puis charge (1/4 de salle)", () => {
    const T = app.T, d = T.dg();
    const g = { t: "miniboss", x: 15, hp: 500, maxHp: 500, dmg: 8, gold: 12, spd: 1.2, cd: 0, hurt: 0, waitT: 0 };
    d.entities = [g];
    d.x = 18; d.y = 0; d.hp = 200;
    tick(app, 0.05); /* 1er saut : direction verrouillée VERS le joueur (à droite) */
    assert.equal(g.mbDir, 1, "le premier saut vise le joueur");
    d.x = 5; /* le joueur passe de l'autre côté PENDANT la série */
    tick(app, 0.05, 11);
    assert.ok(g.x > 15, "il saute vers la droite même si le joueur est passé à gauche : " + g.x.toFixed(1));
    tick(app, 0.05, 9); /* 1,0 s : la série n'est pas finie (3 x 0,5 s) */
    assert.notEqual(g.mbState, "wait", "les 3 sauts durent plus d'une seconde");
    tick(app, 0.05, 20); /* 2,0 s : la série est finie */
    assert.equal(g.mbState, "wait", "après 3 sauts : immobile 2 s");
    const xApresSauts = g.x;
    tick(app, 0.05, 20); /* 1,0 s de pause (la série a duré 1,5 s : la pause court depuis 0,5 s) */
    assert.equal(g.mbState, "wait", "toujours en pause à 1,5 s de pause");
    assert.equal(g.x, xApresSauts, "immobile pendant la pause");
    tick(app, 0.05, 12); /* 2,1 s de pause : annonce de la charge */
    assert.equal(g.mbState, "wind", "il clignotte avant de charger");
    let blink = false;
    for (let i = 0; i < 20 && !blink; i++) {
      T.dungeonFloorsRender();
      blink = app.doc.getElementById("dg-viewport").innerHTML.indexOf("opacity:.3") !== -1;
      tick(app, 0.05);
    }
    assert.ok(blink, "le clignotement est rendu à l'écran");
    for (let t = 0; t < 30 && g.mbState !== "charge"; t++) tick(app, 0.05);
    assert.equal(g.mbState, "charge");
    const xAvantCharge = g.x;
    tick(app, 0.05, 10); /* 0,5 s de charge (6,5 tuiles à 14 tuiles/s) */
    assert.ok(g.x < xAvantCharge - 5, "il charge VERS le joueur (à gauche) : " + g.x.toFixed(1));
    assert.ok(g.x > xAvantCharge - 8, "la charge fait 1/4 de salle (6,5 tuiles), pas plus : " + g.x.toFixed(1));
    for (let t = 0; t < 30 && g.mbState !== "mrest"; t++) tick(app, 0.05);
    assert.equal(g.mbState, "mrest", "après la charge : PAUSE de 2 s (le temps de le frapper)");
    const xMrest = g.x;
    tick(app, 0.05, 20); /* 1 s de pause */
    assert.equal(g.mbState, "mrest", "toujours en pause 1 s après la charge");
    assert.equal(g.x, xMrest, "immobile pendant la pause post-charge");
    for (let t = 0; t < 30 && g.mbState !== "seq"; t++) tick(app, 0.05);
    assert.equal(g.mbState, "seq", "après la pause de 2 s : nouvelle série de sauts");
    assert.equal(g.mbJumps, 0, "la série repart de zéro (le 1er saut re-visera le joueur)");
  });

  it("la chauve-souris EST ralentie par la Lame visqueuse (bug remonté en partie test)", () => {
    const T = app.T, d = T.dg();
    d.x = 5; d.y = 0;
    const bat1 = { t: "bat", x: 20, hp: 10, maxHp: 10, dmg: 1, gold: 1, spd: 2.6, cd: 0, hurt: 0, flyY: 150 };
    d.entities.push(bat1);
    T.dungeonFloorsTick(0.05);
    const gainNormal = 20 - bat1.x;
    const bat2 = { t: "bat", x: 20, hp: 10, maxHp: 10, dmg: 1, gold: 1, spd: 2.6, cd: 0, hurt: 0, flyY: 150, slowT: 3 };
    d.entities = [bat2];
    T.dungeonFloorsTick(0.05);
    const gainSlow = 20 - bat2.x;
    assert.ok(gainNormal > 0, "elle fonce vers le héros");
    assert.ok(gainSlow < gainNormal * 0.6, "ralentie à 40 % : " + gainSlow.toFixed(3) + " contre " + gainNormal.toFixed(3));
  });

  it("Coup chargé : la recharge reste figée tant que le coup n'a pas été porté", () => {
    const T = app.T;
    const prev = T.dg();
    if (prev.active) { prev.active = false; if (prev.loop) { app.win.clearInterval(prev.loop); prev.loop = null; } }
    T.setState({ ...T.state(), hero: heroState().hero, combo: "rhino" });
    T.dungeonStart();
    const d = T.dg();
    if (d.loop) { app.win.clearInterval(d.loop); d.loop = null; }
    try {
      d.entities = [];
      makeEnemy(app, d.x + 12, 100); /* loin : aucun coup ne part */
      T.dungeonCast("z");
      assert.equal(d.chargeNext, true, "coup chargé armé");
      assert.equal(d.spellCd.z, 3);
      T.dungeonTick(0.1); T.dungeonTick(0.1); T.dungeonTick(0.1);
      assert.equal(d.spellCd.z, 3, "la recharge n'a PAS avancé tant que le coup n'est pas porté");
      assert.ok(T.dgSpellCdHeld("z"), "recharge gelée");
      d.entities[0].x = d.x + 1.2; /* à portée : la frappe automatique porte le coup chargé */
      d.strikeCd = 0;
      T.dungeonTick(0.1);
      assert.equal(d.chargeNext, false, "coup porté : affuté consommé");
      assert.ok(!T.dgSpellCdHeld("z"), "recharge relancée");
      T.dungeonTick(0.1); /* la recharge se remet a couler au tick suivant le coup */
      const after = d.spellCd.z;
      assert.ok(after < 3, "la recharge coule maintenant : " + after);
      T.dungeonTick(0.5);
      assert.ok(d.spellCd.z < after, "elle continue de descendre");
    } finally { closeApp(app); }
  });
});
