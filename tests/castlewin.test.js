/* Suite "castlewin" : onglet plein ecran du Chateau (?castle=1), ecran combo, geometrie de l'arene, hitboxes de frappe, fin de run. */
import { describe, it, after, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import { loadApp, closeApp, heroState, startRun, goToRoom, makeEnemy, plain, PX } from "./helpers.js";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SOURCE = readFileSync(path.join(ROOT, "mistral-quest.html"), "utf8");

describe("castlewin — onglet plein ecran (?castle=1)", () => {
  it("la page principale n'est PAS en mode castle", () => {
    const app = loadApp({ save: heroState() });
    try {
      assert.equal(app.T.isCastleWin(), false);
      assert.equal(app.doc.body.className, "");
    } finally { closeApp(app); }
  });

  it("?castle=1 est detecte et l'onglet prend la classe castle-win", () => {
    const app = loadApp({ url: "http://localhost/?castle=1", save: heroState() });
    try {
      assert.equal(app.T.isCastleWin(), true);
      assert.equal(app.doc.body.className, "castle-win");
    } finally { closeApp(app); }
  });

  it("l'onglet castle : titre dedie, #castle-main + toast, AUCUN chrome du board", () => {
    const app = loadApp({ url: "http://localhost/?castle=1", save: heroState() });
    try {
      assert.ok(app.doc.title.includes("Château"));
      assert.ok(app.doc.getElementById("castle-main"));
      assert.ok(app.doc.getElementById("toast"));
      assert.equal(app.doc.getElementById("add-title"), null);
      assert.equal(app.doc.getElementById("logo"), null);
    } finally { closeApp(app); }
  });

  it("l'ecran combo s'affiche a l'entree (dg.comboPick)", () => {
    const app = loadApp({ url: "http://localhost/?castle=1", save: heroState() });
    try {
      assert.equal(app.T.dg().comboPick, true);
      assert.ok(app.doc.querySelector(".dg-combo-grid"));
      assert.ok(app.doc.body.innerHTML.includes("CHOISIS TON COMBO"));
    } finally { closeApp(app); }
  });

  it("8 cartes de combo proposees : les 3 combos de depart debloques en PROD, les 5 autres verrouillees", () => {
    const app = loadApp({ url: "http://localhost/?castle=1", save: heroState() });
    try {
      const cards = app.doc.querySelectorAll(".dg-combo-card");
      assert.equal(cards.length, 8);
      const combos = [...cards].map((c) => c.getAttribute("data-combo"));
      assert.deepEqual(plain(combos), plain(Object.keys(app.T.COMBOS)));
      for (const c of cards) assert.equal(c.getAttribute("data-action"), "dg-launch");
      const locked = [...cards].filter((c) => c.classList.contains("dg-combo-locked"));
      assert.equal(locked.length, 5);
      for (const id of ["escargot", "rhino", "pingouin"]) {
        assert.ok(app.doc.querySelector('.dg-combo-card[data-combo="' + id + '"]:not(.dg-combo-locked)'), id + " jouable");
      }
    } finally { closeApp(app); }
  });

  it("la carte du combo actif est marquee combo-active", () => {
    const app = loadApp({ url: "http://localhost/?castle=1", save: { ...heroState(), combo: "rhino" } });
    try {
      const active = app.doc.querySelector(".dg-combo-card.combo-active");
      assert.ok(active);
      assert.equal(active.getAttribute("data-combo"), "rhino");
      assert.equal(app.doc.querySelectorAll(".dg-combo-card.combo-active").length, 1);
    } finally { closeApp(app); }
  });

  it("chaque carte affiche son actif Z et son passif E avec leur recharge", () => {
    const app = loadApp({ url: "http://localhost/?castle=1", save: heroState() });
    try {
      const card = app.doc.querySelector('.dg-combo-card[data-combo="escargot"]');
      assert.ok(card.innerHTML.includes("Lancer d’arme renforcé"));
      assert.ok(card.innerHTML.includes("(4 s)"));
      assert.ok(card.innerHTML.includes("Lame visqueuse"));
      assert.ok(card.innerHTML.includes("(10 s)"));
    } finally { closeApp(app); }
  });

  it("CSS : #castle-main en colonne flex plein ecran, scrollable (l'ecran combo doit scroller)", () => {
    assert.ok(SOURCE.includes("body.castle-win #castle-main"));
    const rule = SOURCE.match(/body\.castle-win #castle-main \{[^}]*\}/)[0];
    assert.ok(rule.includes("flex-direction: column"));
    assert.ok(rule.includes("height: 100vh"));
    assert.ok(rule.includes("overflow-y: auto"));
  });

  it("CSS : l'arene plein ecran est PLAFONNEE a 676 px (26 tuiles de reference, centree)", () => {
    const rule = SOURCE.match(/\.castle-win \.dg-viewport \{[^}]*\}/)[0];
    assert.ok(rule.includes("max-width: 676px"));
    assert.ok(rule.includes("margin: 0 auto"));
  });

  it("dgPxm : repli a 676/26 = 26 px par tuile hors navigateur", () => {
    const app = loadApp({ save: heroState() });
    try {
      assert.equal(app.T.dgPxm(), PX);
      assert.ok(Math.abs(PX - 26) < 1e-9);
    } finally { closeApp(app); }
  });
});

describe("castlewin — geometrie de combat & hitboxes", () => {
  const app = loadApp({ save: heroState() });
  const T = app.T;

  it("constantes de frappe : grace 14 px devant, 10 px derriere, lame a 15 px du centre", () => {
    assert.equal(T.DG_STRIKE_GRACE, 14);
    assert.equal(T.DG_STRIKE_BACK, 10);
    assert.equal(T.DG_SWORD_BACK, 15);
    assert.equal(T.DG_HERO_HALF, 15);
    assert.equal(T.DG_HERO_CELL, 5);
  });

  it("bande verticale de la lame : 30 a 40 px au-dessus des pieds", () => {
    assert.equal(T.DG_SWORD_LOW, 30);
    assert.equal(T.DG_SWORD_HIGH, 40);
  });

  it("carres englobants : slime 50, chauve-souris 48, squelette 60, boss 96 px", () => {
    assert.equal(T.dgMonBox({ t: "slime" }), 50);
    assert.equal(T.dgMonBox({ t: "bat" }), 48);
    assert.equal(T.dgMonBox({ t: "skeleton" }), 60);
    assert.equal(T.dgMonBox({ t: "boss", boss: true }), 96);
  });

  it("stats de combat de base (baton) : atk 6, PV 20, longueur 5", () => {
    const tot = T.dungeonTotals();
    assert.equal(tot.atk, 6);
    assert.equal(tot.maxHp, 20);
    assert.equal(tot.len, 5);
    assert.equal(tot.def, 0);
  });

  it("hache : +14 atk, portee elargie (len 2 + wide 3)", () => {
    T.state().equipment = { arme: "hache" };
    const tot = T.dungeonTotals();
    assert.equal(tot.atk, 17);
    assert.equal(tot.len, 2);
    assert.equal(tot.wide, 3);
    T.state().equipment = { arme: "baton" };
  });

  it("le bout de lame qui EFFLEURE (13 px au-dela de la pointe) touche", () => {
    const d = startRun(app);
    d.entities = [];
    const e = makeEnemy(app, d.x + 78 / PX, 20);
    d.strikeCd = 0;
    T.dungeonStrike();
    assert.ok(e.hp < 20, "effleurement = degat : " + e.hp);
  });

  it("au-dela de la marge de grace (15 px), le coup ne porte pas", () => {
    const d = startRun(app);
    d.entities = [];
    const e = makeEnemy(app, d.x + 80 / PX, 20);
    d.strikeCd = 0;
    T.dungeonStrike();
    assert.equal(e.hp, 20);
  });

  it("frappe arriere : la lame couvre aussi derriere le heros (marge 10 px)", () => {
    const d = startRun(app);
    d.entities = [];
    d.facing = 1;
    const e = makeEnemy(app, d.x - 19 / PX, 20);
    d.strikeCd = 0;
    T.dungeonStrike();
    assert.ok(e.hp < 20, "contact dissipatif arriere : " + e.hp);
  });

  it("derriere la marge arriere (22 px), aucun degat", () => {
    const d = startRun(app);
    d.entities = [];
    const e = makeEnemy(app, d.x - 21.5 / PX, 20);
    d.strikeCd = 0;
    T.dungeonStrike();
    assert.equal(e.hp, 20);
  });

  it("le heros frappe automatiquement pendant les ticks (1 coup/s)", () => {
    const d = startRun(app);
    d.entities = [];
    const e = makeEnemy(app, d.x + 1.5, 100);
    d.strikeCd = 0;
    for (let i = 0; i < 10; i++) T.dungeonTick(0.05);
    assert.ok(e.hp < 100, "auto-frappe : " + e.hp);
    assert.ok(d.strikeCd > 0, "cadence engagee");
  });

  it("la roulade : dash invincible 0,5 s, recharge 1 s", () => {
    const d = startRun(app);
    T.dungeonRoll();
    assert.equal(d.rollT, 0.5);
    assert.equal(d.rollCd, 1);
    T.dungeonRoll();
    assert.equal(d.rollT, 0.5, "pas de double roulade");
    for (let i = 0; i < 10; i++) T.dungeonTick(0.05);
    assert.ok(d.rollT < 0.01, "roulade terminee : " + d.rollT);
    assert.ok(d.rollCd > 0 && d.rollCd <= 1.05);
  });

  it("la roulade parcourt une distance FIXE de 1/8 de salle (~3,25 tuiles), independante de la vitesse", () => {
    const d = startRun(app);
    if (d.loop) { app.win.clearInterval(d.loop); d.loop = null; } /* fige le loop temps reel : on mesure SOUS controle */
    d.entities = [];
    T.dungeonTick(0.05); /* tick d'echauffement : le 1er tick replace le heros sur son point d'entree */
    d.x = 12.5;
    T.dungeonRoll();
    const x0 = d.x;
    for (let i = 0; i < 10; i++) T.dungeonTick(0.05);
    const dist = d.x - x0;
    assert.ok(dist > 3.7 && dist < 4.1, "roulade = 1/8 de salle + 20 % (~3,9 tuiles) : " + dist.toFixed(2));
  });

  it("la roulade traverse les monstres sans degat (invincible)", () => {
    const d = startRun(app);
    d.entities = [];
    d.hp = 20;
    makeEnemy(app, d.x + 1.2, 20);
    T.dungeonRoll();
    T.dungeonTick(0.05);
    assert.equal(d.hp, 20);
  });

  it("la roulade est invincible du DEPART a l'ARRIVEE : aucun degat sur toute la duree, meme sur le monstre du point d'arrivee", () => {
    const d = startRun(app);
    if (d.loop) { app.win.clearInterval(d.loop); d.loop = null; }
    T.dungeonTick(0.05); /* echauffement : le 1er tick replace le heros sur son point d'entree */
    d.entities = [];
    d.hp = 50;
    const x0 = d.x;
    makeEnemy(app, x0, 20);          /* monstre AU point de depart */
    makeEnemy(app, x0 + 3.9, 20);    /* monstre AU point d'arrivee (~3,9 tuiles) */
    T.dungeonRoll();
    for (let i = 0; i < 10; i++) T.dungeonTick(0.05);
    assert.ok(d.rollT <= 0.02, "roulade terminee (residu flottant tolere)");
    assert.equal(d.hp, 50, "aucun degat pendant TOUTE la roulade, y compris au point d'arrivee");
  });

  after(() => closeApp(app));
});

describe("castlewin — salles, pillage et fin de run", () => {
  let app;
  beforeEach(() => { app = loadApp({ save: heroState() }); });
  afterEach(() => closeApp(app));

  it("salle 1 : 25 pieces de pillage annonces, 2 monstres, phase fight", () => {
    const d = startRun(app);
    assert.equal(d.rewardGold, 25);
    assert.equal(d.entities.length, 2);
    assert.equal(d.phase, "fight");
    assert.equal(d.room, 1);
  });

  it("salle suivante : pillage annonce entre 36 et 50 pieces", () => {
    const d = startRun(app);
    app.T.dungeonNextRoom();
    assert.equal(d.room, 2);
    assert.ok(d.rewardGold >= 36 && d.rewardGold <= 50, "pillage salle 2 : " + d.rewardGold);
  });

  it("salle 5 : BOSS (PV 135, coup 15), jackpot a la cle, pas de pillage annonce", () => {
    const d = goToRoom(app, 5);
    assert.equal(d.room, 5);
    assert.equal(d.entities.length, 1);
    const boss = d.entities[0];
    assert.equal(boss.boss, true);
    assert.equal(boss.hp, 135);
    assert.equal(boss.maxHp, 135);
    assert.equal(boss.dmg, 15);
    assert.equal(d.reward, "boss");
    assert.equal(d.rewardGold, 0);
  });

  it("densite : 2 monstres en salle 1, 3 en salle 3, plafond a 8", () => {
    const d = startRun(app);
    app.T.dungeonSetupRoom(3);
    assert.equal(d.entities.length, 3);
    app.T.dungeonSetupRoom(18);
    assert.equal(d.entities.length, 8);
  });

  it("salle purgée : le pillage tombe dans la bourse et on enchaine", () => {
    const d = startRun(app);
    d.entities = [];
    const purse0 = d.purse;
    app.T.dungeonCleared();
    assert.equal(d.purse, purse0 + 25);
    assert.equal(d.room, 2);
  });

  it("boss vaincu : ecran de sort special (phase choose), pas de salle automatique", () => {
    const d = goToRoom(app, 5);
    d.entities = [];
    app.T.dungeonCleared();
    assert.equal(d.phase, "choose");
    app.T.dungeonRender();
    assert.ok(app.doc.body.innerHTML.includes("Boss vaincu"));
  });

  it("l'ecran de victoire de boss annonce le sort gagne (touche R)", () => {
    const d = goToRoom(app, 5);
    d.entities = [];
    app.T.dungeonCleared();
    app.T.dungeonRender();
    const view = app.doc.body.innerHTML;
    assert.ok(view.includes("Sort spécial gagné"));
    assert.ok(view.includes("Touche R"));
  });

  it("continuer apres le boss : salle 6, nouveaux monstres", () => {
    const d = goToRoom(app, 5);
    d.entities = [];
    app.T.dungeonCleared();
    app.T.dungeonNextRoom();
    assert.equal(d.room, 6);
    assert.equal(d.phase, "fight");
    assert.ok(d.entities.length > 0);
  });

  it("retraite : le pillage part en banque, la run est archivee", () => {
    const d = startRun(app);
    d.purse = 40;
    const gold0 = app.T.state().gold;
    app.T.dungeonEnd(true);
    assert.equal(d.active, false);
    assert.equal(app.T.state().gold, gold0 + 40);
    const res = app.T.state().dungeon.lastResult;
    assert.equal(res.retreat, true);
    assert.equal(res.gold, 40);
    assert.equal(app.T.state().dungeon.runs, 1);
  });

  it("mort : le pillage est perdu, le record de salles reste en memoire", () => {
    const d = startRun(app);
    d.purse = 40;
    d.room = 7;
    const gold0 = app.T.state().gold;
    app.T.dungeonEnd(false);
    assert.equal(app.T.state().gold, gold0 + 90, "pillage perdu ; seuls les succes faille-3 (+30) et faille-6 (+60) tombent");
    const res = app.T.state().dungeon.lastResult;
    assert.equal(res.retreat, false);
    assert.equal(res.rooms, 6);
    assert.equal(app.T.state().dungeon.best, 6);
  });

  it("fin de run : bourse remise a zero, plus de boucle active", () => {
    const d = startRun(app);
    d.purse = 15;
    app.T.dungeonEnd(true);
    assert.equal(d.rewardGold, 0);
    assert.equal(d.loop, null);
  });

  it("les monstres tues alimentent kills et bourse (loot)", () => {
    const d = startRun(app);
    d.entities = [];
    const e = makeEnemy(app, d.x + 1.5, 6);
    app.T.dungeonStrike();
    app.T.dungeonTick(0.05);
    assert.equal(e.hp <= 0, true);
    assert.ok(d.kills >= 1);
    assert.ok(d.purse >= 3, "pillage du monstre : " + d.purse);
  });

  it("le HUD de run affiche salle, PV, bourse et attaque", () => {
    startRun(app);
    app.T.dungeonRender();
    const html = app.doc.body.innerHTML;
    assert.ok(html.includes('data-dg-room'));
    assert.ok(html.includes("20 / 20"));
    assert.ok(html.includes('data-dg-purse'));
    assert.ok(html.includes('data-dg-atk'));
  });

  it("les tuiles roulade/Z/E sont presentes avec leur touche", () => {
    startRun(app);
    const html = app.doc.body.innerHTML;
    assert.ok(html.includes('data-dg-roll'));
    assert.ok(html.includes('data-dg-ab="z"'));
    assert.ok(html.includes('data-dg-ab="e"'));
    assert.ok(html.includes('data-dg-ab="r"'));
    assert.ok(html.includes("ESPACE"));
  });

  it("les boules de feu ne survivent pas au changement de salle", () => {
    const d = startRun(app);
    d.projectiles.push({ x: 5, dir: 1, spd: 6, hostile: true, dmg: 5 });
    app.T.dungeonNextRoom();
    assert.equal(d.projectiles.length, 0);
  });

  it("la lame lancee ne traverse pas les salles non plus", () => {
    const d = startRun(app);
    d.thrown = { x: 5, dir: 1, spd: 16, hitmap: [] };
    app.T.dungeonNextRoom();
    assert.equal(d.thrown, null);
  });
});
