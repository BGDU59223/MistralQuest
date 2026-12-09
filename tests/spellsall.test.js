/* Suite "spellsall" : les 17 sorts de Magie (Z/E) + 4 sorts speciaux de run (R), effets et recharges. */
import { describe, it, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import { loadApp, closeApp, heroState, startRun, makeEnemy, plain, PX } from "./helpers.js";

describe("spellsall — catalogue de sorts", () => {
  const app = loadApp({ save: heroState() });
  const T = app.T;

  it("17 sorts de Magie existent avec le bon jeu de cles", () => {
    const keys = Object.keys(T.MAGIC_SPELLS).sort();
    assert.deepEqual(plain(keys), [
      "aimant", "assass", "charge", "devlame", "double", "fureur", "glace", "intimidation",
      "jet", "jet2", "meute", "patinoire", "peau", "poison", "serviteur", "visqueuse", "volee",
    ]);
  });

  it("chaque sort de Magie est complet : nom, icone, description, recharge, cout 0 XP", () => {
    for (const id in T.MAGIC_SPELLS) {
      const sp = T.MAGIC_SPELLS[id];
      assert.ok(sp.name, "nom de " + id);
      assert.ok(sp.icon, "icone de " + id);
      assert.ok(sp.desc, "desc de " + id);
      assert.equal(typeof sp.cd, "number", "cd de " + id);
      assert.equal(sp.cost, 0, "cout de " + id);
    }
  });

  it("table des recharges : assass 2 s, charge 3 s, jet 4 s, double 7 s... visqueuse/intimidation/glace 10 s, devlame 15 s, patinoire 20 s", () => {
    const cds = {};
    for (const id in T.MAGIC_SPELLS) cds[id] = T.MAGIC_SPELLS[id].cd;
    assert.deepEqual(plain(cds), {
      fureur: 20, jet: 4, intimidation: 10, visqueuse: 10, double: 7, charge: 3, assass: 2,
      serviteur: 15, glace: 10, jet2: 4, volee: 12, poison: 10, devlame: 15, peau: 10,
      aimant: 15, meute: 30, patinoire: 20,
    });
  });

  it("4 sorts SPECIAUX de run : nova, soin, icare, penit", () => {
    assert.deepEqual(plain(Object.keys(T.RUN_SPELLS).sort()), ["icare", "nova", "penit", "soin"]);
    for (const id in T.RUN_SPELLS) {
      assert.ok(T.RUN_SPELLS[id].name && T.RUN_SPELLS[id].desc);
      assert.ok(T.RUN_SPELLS[id].cd >= 25);
    }
  });

  it("migrate retire nova, soin, icare et penit un a un (perdus en fin de run)", () => {
    for (const run of ["nova", "soin", "icare", "penit"]) {
      const s = T.migrate({ spells: ["fureur", run] });
      assert.deepEqual(plain(s.spells), ["fureur"]);
    }
  });
});

describe("spellsall — lancement des sorts Z/E (combos actifs/passifs)", () => {
  let app;
  beforeEach(() => { app = loadApp({ save: heroState() }); });
  afterEach(() => closeApp(app));

  function castSlot(slot, spellId) {
    app.T.state().spellSlots[slot] = spellId;
    app.T.dungeonCast(slot);
    return app.T.dg();
  }

  it("Fureur (Z) : +50 % de vitesse d'attaque pendant 5 s", () => {
    const d = startRun(app);
    const before = app.T.dungeonTotals().as;
    castSlot("z", "fureur");
    assert.equal(d.hasteT, 5);
    assert.equal(app.T.dungeonTotals().as, before + 50);
  });

  it("Fureur : la recharge tombe pendant les ticks (20 s -> 18 s apres 2 s)", () => {
    const d = startRun(app);
    castSlot("z", "fureur");
    app.T.dungeonTick(2);
    assert.ok(d.spellCd.z > 17 && d.spellCd.z <= 18.01);
  });

  it("Lancer d'arme (jet) : la lame file a 60 % des degats, les auto-attaques continuent", () => {
    const d = startRun(app);
    d.entities = [];
    const e1 = makeEnemy(app, 12.5 + 2, 20);
    const e2 = makeEnemy(app, 12.5 + 5, 20);
    castSlot("z", "jet");
    assert.ok(d.thrown);
    assert.equal(d.thrown.pct, undefined);
    for (let i = 0; i < 20 && d.thrown; i++) app.T.dungeonTick(0.05);
    assert.ok(e1.hp <= 20 - 2, "e1 touche : " + e1.hp);
    assert.ok(e2.hp <= 20 - 2, "e2 traverse aussi : " + e2.hp);
    assert.equal(d.thrown, null);
  });

  it("Lancer d'arme renforce (jet2) : 100 % des degats par ennemi traverse", () => {
    const d = startRun(app);
    d.entities = [];
    const e1 = makeEnemy(app, 12.5 + 5.5, 30);
    castSlot("z", "jet2");
    assert.equal(d.thrown.pct, 1);
    for (let i = 0; i < 10 && d.thrown; i++) app.T.dungeonTick(0.05);
    assert.equal(e1.hp, 30 - 6);
  });

  it("Intimidation : TOUS les ennemis de la salle figes 3 s", () => {
    const d = startRun(app);
    const a = makeEnemy(app, 3, 10);
    const b = makeEnemy(app, 20, 10);
    castSlot("z", "intimidation");
    assert.equal(a.stunT, 3);
    assert.equal(b.stunT, 3);
  });

  it("Intimidation : un boss fige ne tire plus sa boule de feu", () => {
    const d = startRun(app);
    app.T.dungeonSetupRoom(5);
    const boss = d.entities[0];
    boss.x = 18.5;
    castSlot("e", "intimidation");
    assert.equal(boss.stunT, 0.9, "le boss RESISTE : -70 % (3 s -> 0,9 s)");
    app.T.dungeonTick(5.05);
    assert.equal(d.projectiles.filter((p) => p.hostile).length, 0);
  });

  it("Lame visqueuse : 5 s d'aura, l'ennemi touche est ralenti 3 s", () => {
    const d = startRun(app);
    d.entities = [];
    const e = makeEnemy(app, 12.5 + 1.5, 20);
    castSlot("e", "visqueuse");
    assert.equal(d.slowT, 5);
    app.T.dungeonTick(0.05);
    assert.ok(e.slowT > 2.9 && e.slowT <= 3, "ralenti 3 s (decremente du tick) : " + e.slowT);
  });

  it("Dedoublement de l'ame : aura de 5 s, la frappe part des deux cotes", () => {
    const d = startRun(app);
    d.entities = [];
    makeEnemy(app, 12.5 - 2, 20);
    makeEnemy(app, 12.5 + 2, 20);
    castSlot("z", "double");
    assert.equal(d.twinT, 5);
    app.T.dungeonStrike();
    assert.ok(d.entities[0].hp < 20, "frappe a gauche : " + d.entities[0].hp);
    assert.ok(d.entities[1].hp < 20, "frappe a droite : " + d.entities[1].hp);
  });

  it("Coup charge : le prochain coup porte DOUBLE degats", () => {
    const d = startRun(app);
    d.entities = [];
    const e = makeEnemy(app, 12.5 + 1.5, 50);
    castSlot("z", "charge");
    assert.equal(d.chargeNext, true);
    app.T.dungeonStrike();
    assert.equal(e.hp, 50 - 12);
    assert.equal(d.chargeNext, false);
  });

  it("Assassinat : ennemi sous les 10 % PV = mort sur le coup", () => {
    const d = startRun(app);
    d.entities = [];
    const e = makeEnemy(app, 12.5 + 1.5, 6);
    e.hp = 1;
    castSlot("z", "assass");
    assert.equal(d.assassNext, true);
    app.T.dungeonStrike();
    assert.equal(e.hp, 0);
    assert.equal(d.assassNext, false);
  });

  it("Assassinat : au-dessus de 10 % PV le coup manque (aucun degat)", () => {
    const d = startRun(app);
    d.entities = [];
    const e = makeEnemy(app, 12.5 + 1.5, 20);
    castSlot("z", "assass");
    app.T.dungeonStrike();
    assert.equal(e.hp, 20);
  });

  it("Serviteur de l'ombre : tue pendant la fenetre de 5 s = renaissance IMMORTELLE + Chien spectral", () => {
    const d = startRun(app, "chien");
    d.entities = [];
    const e = makeEnemy(app, 12.5 + 1.5, 6);
    e.hp = 1;
    castSlot("z", "serviteur");
    assert.equal(d.servT, 5);
    app.T.dungeonStrike();
    app.T.dungeonTick(0.05);
    assert.equal(d.entities.length, 2, "l'ennemi ressuscite + le chien spectral");
    assert.equal(d.entities[0].ally, true);
    assert.equal(d.entities[0].allyT, 0, "le serviteur ressuscite est immortel (allyT 0)");
    assert.equal(d.entities[1].t, "chien", "un chien spectral surgit a ses cotes");
    assert.equal(d.entities[1].ally, true);
    const tot = app.T.dungeonTotals();
    assert.equal(d.entities[1].hp, Math.max(1, Math.round(tot.maxHp * 0.4)), "chien : 40 % des PV MAX du joueur (dungeonTotals fait foi)");
    assert.equal(d.entities[1].dmg, Math.max(1, Math.round(tot.atk * 0.7)), "chien : 70 % des degats du joueur");
    assert.equal(d.servT, 0, "la fenetre est consume");
  });

  it("Serviteur de l'ombre : fenetre expiree sans kill = un Chien surgit quand meme", () => {
    const d = startRun(app, "chien");
    d.entities = [];
    makeEnemy(app, 2, 9999, { spd: 0 }); /* un ennemi immobile hors de portee : la salle ne se vide pas pendant la fenetre */
    castSlot("z", "serviteur");
    for (let i = 0; i < 101; i++) app.T.dungeonTick(0.05); /* 5,05 s : la fenetre expire */
    assert.equal(d.servT, 0);
    const chiens = d.entities.filter((e2) => e2.t === "chien" && e2.ally);
    assert.equal(chiens.length, 1, "un Chien spectral surgit malgre tout");
    assert.equal(chiens[0].ally, true);
  });

  it("Serviteur : l'allie fonce sur l'ennemi le plus proche et le frappe (70 % de l'attaque)", () => {
    const d = startRun(app);
    d.entities = [];
    d.entities.push({ t: "slime", x: 17.5, ally: true, summoned: true, allyT: 0, hp: 10, maxHp: 10, dmg: 5, gold: 0, spd: 2, cd: 0, hurt: 0 });
    const foe = makeEnemy(app, 17.9, 100);
    app.T.dungeonTick(0.05);
    const atk = Math.round(app.T.dungeonTotals().atk * 0.7);
    assert.ok(foe.hp <= 100 - Math.max(1, atk), "l'allie (et lui seul) a frappe a 70 % : " + foe.hp);
  });

  it("Mode de l'ombre : 5 s d'aura, serviteur dedouble (x2), clones temporaires 5 s", () => {
    const d = startRun(app);
    d.entities = [];
    d.entities.push({ t: "slime", x: 17.5, ally: true, summoned: true, allyT: 0, hp: 10, maxHp: 10, dmg: 5, gold: 0, spd: 2, cd: 0, hurt: 0 });
    castSlot("e", "meute");
    assert.equal(d.ombreT, 5);
    assert.equal(d.entities.length, 2, "le serviteur est dedouble");
    assert.equal(d.entities[1].ally, true);
    assert.equal(d.entities[1].allyT, 5, "le clone est temporaire (5 s)");
  });

  it("Mode de l'ombre : vitesse +100 % et degats a 100 % pendant l'aura", () => {
    const d = startRun(app);
    d.entities = [];
    /* VITESSE : ennemi loin, l'allie court deux fois plus vite pendant l'aura */
    d.entities.push({ t: "slime", x: 10, ally: true, summoned: true, allyT: 0, hp: 10, maxHp: 10, dmg: 5, gold: 0, spd: 2, cd: 0, hurt: 0 });
    makeEnemy(app, 20, 500);
    castSlot("e", "meute");
    app.T.dungeonTick(0.05);
    const xOmbre = d.entities[0].x;
    d.ombreT = 0; /* meme situation SANS l'aura */
    d.entities[0].x = 10;
    app.T.dungeonTick(0.05);
    assert.ok(Math.abs((xOmbre - 10) - 2 * (d.entities[0].x - 10)) < 0.01, "vitesse doublee : " + (xOmbre - 10) + " vs " + (d.entities[0].x - 10));
    /* DEGATS : ennemi adjacent — 100 % dans l'aura, 70 % hors aura */
    d.entities[0].x = 17.5;
    d.entities[0].cd = 0;
    const foe = makeEnemy(app, 17.9, 500);
    d.ombreT = 5;
    app.T.dungeonTick(0.05);
    assert.equal(foe.hp, 500 - Math.max(1, Math.round(app.T.dungeonTotals().atk)), "degats 100 % du joueur en Mode de l'ombre");
    d.ombreT = 0;
    d.entities[0].cd = 0;
    foe.hp = 500;
    app.T.dungeonTick(0.05);
    assert.equal(foe.hp, 500 - Math.max(1, Math.round(app.T.dungeonTotals().atk * 0.7)), "hors aura : 70 %");
  });

  it("Prison de glace : le glaçon file, premier ennemi gele 5 s + 10 % attaque/s", () => {
    const d = startRun(app);
    d.entities = [];
    const e = makeEnemy(app, 12.5 + 2.5, 20);
    const behind = makeEnemy(app, 12.5 + 8, 20);
    castSlot("z", "glace");
    assert.equal(d.projectiles.length, 1);
    assert.equal(d.projectiles[0].ice, true);
    for (let i = 0; i < 30 && d.projectiles.length; i++) app.T.dungeonTick(0.05);
    assert.equal(e.frozenT, 5);
    assert.ok(e.hp < 20, "degats du glaçon : " + e.hp);
    assert.equal(behind.hp, 20, "le glaçon ne traverse pas");
  });

  it("Volee de lames : 3 s d'aura, chaque frappe ejecte une lame qui traverse TOUT le champ (50 %)", () => {
    const d = startRun(app);
    d.entities = [];
    makeEnemy(app, 12.5 + 2, 20);
    makeEnemy(app, 12.5 + 8, 20);
    castSlot("z", "volee");
    assert.equal(d.volleyT, 3);
    app.T.dungeonStrike();
    assert.equal(d.projectiles.filter((p) => p.volley).length, 1);
    for (let i = 0; i < 30 && d.projectiles.length; i++) app.T.dungeonTick(0.05);
    assert.ok(d.entities.every((e) => e.hp < 20), "les deux ennemis traverses");
  });

  it("Poison : 5 s d'aura, l'ennemi touche perd 5 % de sa vie max sur 5 s", () => {
    const d = startRun(app);
    d.entities = [];
    const e = makeEnemy(app, 12.5 + 1.5, 40);
    castSlot("e", "poison");
    assert.equal(d.poisonT, 5);
    app.T.dungeonStrike();
    assert.equal(e.poisonT, 5);
    for (let i = 0; i < 110 && e.poisonT > 0; i++) app.T.dungeonTick(0.05);
    assert.ok(e.hp < 40, "poison rumbe : " + e.hp);
  });

  it("Developpement de la lame : 4 s de canalisation immobile, puis lame DOUBLE +10 % degats", () => {
    const d = startRun(app);
    castSlot("e", "devlame");
    assert.equal(d.chanT, 4);
    d.keyMoving = 1;
    const x0 = d.x;
    app.T.dungeonTick(0.1);
    assert.equal(d.x, x0, "immobile pendant la canalisation");
    for (let i = 0; i < 90 && d.chanT > 0; i++) app.T.dungeonTick(0.05);
    assert.equal(d.longBlade, true);
    const tot = app.T.dungeonTotals();
    assert.equal(tot.len, 10);
    assert.equal(tot.atk, 7);
  });

  it("Peau de pierre : moitie moins de degats subis pendant 5 s", () => {
    const d = startRun(app);
    d.entities = [];
    d.hp = 20;
    makeEnemy(app, 12.5 + 1.5, 20);
    castSlot("e", "peau");
    assert.equal(d.peauT, 5);
    app.T.dungeonTick(0.05);
    assert.equal(d.hp, 20 - 2);
  });

  it("Effet aimant : les ennemis s'entassent sur la lame mais ne touchent PAS le heros", () => {
    const d = startRun(app);
    d.entities = [];
    d.hp = 20;
    const e = makeEnemy(app, 12.5 + 4, 20);
    castSlot("e", "aimant");
    assert.equal(d.aimantT, 4);
    app.T.dungeonTick(0.05);
    assert.ok(e.x < 12.5 + 4, "attire vers le heros : " + e.x);
    assert.equal(d.hp, 20, "aucun degat de contact");
  });

  it("Patinoire : 5 s de sol gele, les ennemis glissent a l'OPPOSE du joueur", () => {
    const d = startRun(app);
    d.entities = [];
    const e = makeEnemy(app, 12.5 + 4, 20);
    castSlot("e", "patinoire");
    assert.equal(d.patinoireT, 5);
    const x0 = e.x;
    app.T.dungeonTick(0.05);
    assert.ok(e.x > x0, "glisse loin : " + x0 + " -> " + e.x);
  });

  it("les recharges de sorts survivent au changement de salle", () => {
    const d = startRun(app);
    castSlot("z", "fureur");
    const cd = d.spellCd.z;
    app.T.dungeonNextRoom();
    assert.equal(d.room, 2);
    assert.equal(d.spellCd.z, cd);
  });

  it("la recharge bloque le relancement (pas de double Fureur)", () => {
    const d = startRun(app);
    castSlot("z", "fureur");
    castSlot("z", "fureur");
    assert.equal(d.spellCd.z, 20);
    assert.equal(d.hasteT, 5);
  });

  it("aucun sort lance hors combat (phase choose)", () => {
    const d = startRun(app);
    d.phase = "choose";
    castSlot("z", "fureur");
    assert.equal(d.hasteT, 0);
    assert.equal(d.spellCd.z, 0);
  });

  it("aucun sort attribue : message d'aide, rien ne se passe", () => {
    const d = startRun(app);
    d.entities = [];
    app.T.state().spellSlots.z = null;
    app.T.dungeonCast("z");
    assert.equal(d.hasteT, 0);
    assert.ok(app.T.lastToast().includes("Aucun sort"));
  });

  it("les tuiles d'aptitude Z/E affichent l'icone du sort du combo", () => {
    startRun(app, "pingouin");
    app.T.dungeonRender();
    const z = app.doc.querySelector('[data-dg-ab-icon="z"]');
    const e = app.doc.querySelector('[data-dg-ab-icon="e"]');
    assert.equal(z.textContent, "❄️");
    assert.equal(e.textContent, "⛸️");
  });
});

describe("spellsall — sorts speciaux de run (touche R)", () => {
  let app;
  beforeEach(() => { app = loadApp({ save: heroState() }); });
  afterEach(() => closeApp(app));

  it("apres un boss : un sort special de run est confie (touche R)", () => {
    const d = startRun(app);
    d.room = 5;
    app.T.dungeonSetupRoom(5);
    app.T.dungeonCleared();
    assert.equal(d.phase, "choose");
    assert.ok(d.runSpellId && Object.keys(app.T.RUN_SPELLS).includes(d.runSpellId));
  });

  it("Nova de feu : TOUS les ennemis prennent 250 % des degats", () => {
    const d = startRun(app);
    d.entities = [];
    const a = makeEnemy(app, 3, 40);
    const b = makeEnemy(app, 21, 40);
    d.runSpellId = "nova";
    app.T.dungeonCast("r");
    assert.equal(a.hp, 40 - 15);
    assert.equal(b.hp, 40 - 15);
  });

  it("Souffle vital : recover 50 % des PV max", () => {
    const d = startRun(app);
    d.hp = 5;
    d.runSpellId = "soin";
    app.T.dungeonCast("r");
    assert.equal(d.hp, 15);
  });

  it("Icare : vol 5 s, premiere rangee de fleches immediate (30 % attaque sur tous)", () => {
    const d = startRun(app);
    d.entities = [];
    makeEnemy(app, 4, 20);
    makeEnemy(app, 20, 20);
    d.runSpellId = "icare";
    app.T.dungeonCast("r");
    assert.equal(d.icareT, 5);
    assert.equal(d.rain.length, 7);
    assert.ok(d.entities.every((e) => e.hp <= 19), "rangee initiale sur tous : " + d.entities.map((e) => e.hp));
    for (let i = 0; i < 21; i++) app.T.dungeonTick(0.05);
    assert.equal(d.rain.length, 7, "seconde rangee tombee (la premiere a atteint le sol)");
  });

  it("Rituel de la Penitence : immunise 10 s puis vulnerable (degats doubles) 5 s", () => {
    const d = startRun(app);
    d.entities = [];
    d.hp = 20;
    makeEnemy(app, 12.5 + 1.5, 10000);
    d.runSpellId = "penit";
    app.T.dungeonCast("r");
    assert.equal(d.penitT, 10);
    app.T.dungeonTick(0.05);
    assert.equal(d.hp, 20, "immune pendant le rituel");
    for (let i = 0; i < 210 && d.penitT > 0; i++) app.T.dungeonTick(0.05);
    assert.equal(d.penitVulnT, 5);
    app.T.dungeonTick(0.05);
    assert.ok(d.hp <= 20 - 8 && d.hp >= 20 - 8, "degats doubles en phase vulnerabilite : " + d.hp);
  });
});

describe("spellsall \u2014 grimoires : la recharge des sorts part plus vite", () => {
  let app;
  beforeEach(() => { app = loadApp({ save: heroState() }); });
  afterEach(() => closeApp(app));

  function castSlot(slot, spellId) {
    app.T.state().spellSlots[slot] = spellId;
    app.T.dungeonCast(slot);
    return app.T.dg();
  }

  it("grimoire ancien (-20 %) : Fureur 20 s -> 16 s ; Lancer d'arme 4 s -> 3 s", () => {
    const d = startRun(app);
    app.T.state().equipment.grimoire = "grimoire-ancien";
    castSlot("z", "fureur");
    assert.equal(d.spellCd.z, 16, "20 s - 20 % = 16 s");
    d.spellCd.z = 0;
    castSlot("z", "jet");
    assert.equal(d.spellCd.z, 3, "4 s - 20 % = 3,2 s -> 3 s");
  });

  it("grimoire reli\u00e9 (-10 %) : Prison de glace 10 s -> 9 s ; plancher de 1 s respect\u00e9", () => {
    const d = startRun(app);
    app.T.state().equipment.grimoire = "grimoire-relie";
    castSlot("z", "glace");
    assert.equal(d.spellCd.z, 9, "10 s - 10 % = 9 s");
    app.T.state().equipment.grimoire = "grimoire";
    d.spellCd.z = 0;
    castSlot("z", "charge"); /* 3 s - 5 % = 2,85 -> 3 s (jamais sous 1 s) */
    assert.ok(d.spellCd.z >= 1 && d.spellCd.z <= 3, "recharge entre 1 s et 3 s : " + d.spellCd.z);
  });
});
