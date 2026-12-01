/* Suite "bossflash" : le boss des salles % 5 — apparition, annonce CLIGNOTE (dg-cast),
   boule de feu, esquive en roulade, peau/penitence, renvoi de la boule par l'epee (-20 % PV). */
import { describe, it, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import { loadApp, closeApp, heroState, startRun, goToRoom, makeEnemy, PX } from "./helpers.js";

describe("bossflash — apparition du boss (salle 5, 10, 15...)", () => {
  let app;
  beforeEach(() => { app = loadApp({ save: heroState() }); });
  afterEach(() => closeApp(app));

  it("le boss apparait en salle 5 avec ses valeurs : PV 135, degats 15, recharge 5 s, pillage boss", () => {
    const d = goToRoom(app, 5);
    assert.equal(d.entities.length, 1);
    const boss = d.entities[0];
    assert.equal(boss.boss, true);
    assert.equal(boss.t, "boss");
    assert.equal(boss.hp, 135);
    assert.equal(boss.maxHp, 135);
    assert.equal(boss.dmg, 15);
    assert.equal(boss.spellCd, 5);
    assert.equal(boss.x, 18.5);
    assert.equal(d.reward, "boss");
  });

  it("le rendu affiche le nom BOSS", () => {
    goToRoom(app, 5);
    app.T.dungeonRender();
    assert.ok(app.doc.body.innerHTML.includes("BOSS"));
  });

  it("la formule du boss monte avec les salles : salle 10 = PV 210, degats 20", () => {
    const d = goToRoom(app, 10);
    const boss = d.entities[0];
    assert.equal(boss.hp, 210);
    assert.equal(boss.dmg, 20);
  });
});

describe("bossflash — annonce CLIGNOTE (classe dg-cast)", () => {
  let app;
  beforeEach(() => { app = loadApp({ save: heroState() }); });
  afterEach(() => closeApp(app));

  function renderBoss(spellCd) {
    const d = goToRoom(app, 5);
    const boss = d.entities[0];
    boss.spellCd = spellCd;
    app.T.dungeonRender();
    const vp = app.doc.getElementById("dg-viewport");
    return vp.innerHTML;
  }

  it("a moins d'1 s du tir : le boss porte la classe dg-cast", () => {
    const html = renderBoss(0.5);
    assert.ok(/class="dg-entity[^"]*dg-cast/.test(html), "dg-cast attendu");
  });

  it("a cd 0.5 : il clignote (opacity .35, car floor(0.5*8) est pair)", () => {
    const html = renderBoss(0.5);
    assert.ok(html.includes("opacity:.35"));
  });

  it("a cd 0.9 : classe dg-cast mais PAS de clignotement (floor(7.2) impair)", () => {
    const html = renderBoss(0.9);
    assert.ok(/class="dg-entity[^"]*dg-cast/.test(html));
    assert.ok(!html.includes("opacity:.35"));
  });

  it("a cd 2 : aucune annonce, le boss est stable", () => {
    const html = renderBoss(2);
    assert.ok(!/dg-cast/.test(html));
    assert.ok(!html.includes("opacity:.35"));
  });
});

describe("bossflash — boule de feu du boss", () => {
  let app;
  beforeEach(() => { app = loadApp({ save: heroState() }); });
  afterEach(() => closeApp(app));

  it("a spellCd 0 : le boss crache une boule de feu hostile et recharge 5 s", () => {
    const d = goToRoom(app, 5);
    const boss = d.entities[0];
    boss.spellCd = 0.05;
    d.strikeCd = 99;
    app.T.dungeonTick(0.05);
    assert.equal(d.projectiles.length, 1);
    const pj = d.projectiles[0];
    assert.equal(pj.hostile, true);
    assert.equal(pj.dmg, 15);
    assert.equal(pj.dir, -1);
    assert.equal(pj.spd, 6);
    assert.equal(boss.spellCd, 5);
  });

  it("un boss fige (intimidation) ne tire pas", () => {
    const d = goToRoom(app, 5);
    const boss = d.entities[0];
    boss.spellCd = 0.05;
    boss.stunT = 1;
    d.strikeCd = 99;
    app.T.dungeonTick(0.05);
    assert.equal(d.projectiles.length, 0);
  });

  it("la boule de feu touche le heros : -15 PV, projectile consomme", () => {
    const d = startRun(app);
    makeEnemy(app, 24, 999);
    d.projectiles.push({ x: d.x, dir: 1, spd: 6, hostile: true, dmg: 15 });
    const hp0 = d.hp;
    d.strikeCd = 99;
    app.T.dungeonTick(0.05);
    assert.equal(d.hp, hp0 - 15);
    assert.equal(d.projectiles.length, 0);
    assert.ok(d.hurtFlash > 0);
  });

  it("la roulade esquive la boule de feu", () => {
    const d = startRun(app);
    makeEnemy(app, 24, 999);
    d.projectiles.push({ x: d.x, dir: 1, spd: 6, hostile: true, dmg: 15 });
    d.rollT = 0.5;
    const hp0 = d.hp;
    d.strikeCd = 99;
    app.T.dungeonTick(0.05);
    assert.equal(d.hp, hp0);
    assert.equal(d.projectiles.length, 1);
  });

  it("peau de pierre : degats de la boule divises (ceil(15/2) = 8)", () => {
    const d = startRun(app);
    makeEnemy(app, 24, 999);
    d.peauT = 5;
    d.projectiles.push({ x: d.x, dir: 1, spd: 6, hostile: true, dmg: 15 });
    const hp0 = d.hp;
    d.strikeCd = 99;
    app.T.dungeonTick(0.05);
    assert.equal(d.hp, hp0 - 8);
  });

  it("penitence en phase vulnerabilite : degats DOUBLES (30)", () => {
    const d = startRun(app);
    makeEnemy(app, 24, 999);
    d.penitVulnT = 5;
    d.projectiles.push({ x: d.x, dir: 1, spd: 6, hostile: true, dmg: 15 });
    const hp0 = d.hp;
    d.strikeCd = 99;
    app.T.dungeonTick(0.05);
    assert.equal(d.hp, hp0 - 30);
  });
});

describe("bossflash — renvoi de la boule de feu a l'epee", () => {
  let app;
  beforeEach(() => { app = loadApp({ save: heroState() }); });
  afterEach(() => closeApp(app));

  it("une boule hostile dans la bande de lame est renvoyee vers l'avant (hostile false, dir = facing)", () => {
    const d = startRun(app);
    d.entities = [];
    d.facing = 1;
    d.strikeCd = 0;
    d.projectiles.push({ x: d.x + 30 / PX, dir: -1, spd: 6, hostile: true, dmg: 15 });
    app.T.dungeonStrike();
    const pj = d.projectiles[0];
    assert.equal(pj.hostile, false);
    assert.equal(pj.dir, 1);
  });

  it("renvoi aussi vers la gauche quand le heros regarde a gauche", () => {
    const d = startRun(app);
    d.entities = [];
    d.facing = -1;
    d.strikeCd = 0;
    d.projectiles.push({ x: d.x - 30 / PX, dir: 1, spd: 6, hostile: true, dmg: 15 });
    app.T.dungeonStrike();
    const pj = d.projectiles[0];
    assert.equal(pj.hostile, false);
    assert.equal(pj.dir, -1);
  });

  it("la boule renvoyee retire 20 % des PV max du boss (135 -> 108)", () => {
    const d = goToRoom(app, 5);
    const boss = d.entities[0];
    boss.x = 14;
    d.projectiles.push({ x: d.x + 1.15, dir: 1, spd: 6, hostile: false, dmg: 0 });
    d.strikeCd = 99;
    app.T.dungeonTick(0.05);
    assert.equal(boss.hp, 108);
    assert.equal(d.projectiles.length, 0);
  });
});

describe("bossflash — divers", () => {
  let app;
  beforeEach(() => { app = loadApp({ save: heroState() }); });
  afterEach(() => closeApp(app));

  it("les projectiles, la lame lancee et la pluie d'icare ne survivent pas au changement de salle", () => {
    const d = startRun(app);
    d.projectiles.push({ x: 5, dir: 1, spd: 6, hostile: true, dmg: 5 });
    d.thrown = { x: 5, dir: 1, spd: 16, hitmap: [] };
    d.rain.push({ x: 10, y: -6 });
    app.T.dungeonSetupRoom(6, "gold");
    assert.equal(d.projectiles.length, 0);
    assert.equal(d.thrown, null);
    assert.equal(d.rain.length, 0);
  });

  it("l'aide de run annonce le clignotement du boss (CLIGNOTE)", () => {
    startRun(app);
    assert.ok(app.T.dungeonRunHTML().includes("CLIGNOTE"));
  });
});
