/* Suite "combos" : les 8 combos (actif Z + passif E), l'ecran de choix, le demarrage de run,
   les effets de chaque sort de combo, la lame jumelle et la matiere de la lame. */
import { describe, it, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import { loadApp, closeApp, heroState, startRun, makeEnemy, plain, SAVE_KEY } from "./helpers.js";

const COMBO_IDS = ["aigle", "araignee", "chien", "escargot", "girafe", "mante", "pingouin", "rhino"];

describe("combos — catalogue des 8 combos", () => {
  const app = loadApp({ save: heroState() });
  const T = app.T;

  it("8 combos existent avec le bon jeu de cles", () => {
    assert.deepEqual(plain(Object.keys(T.COMBOS).sort()), COMBO_IDS);
  });

  it("chaque combo est complet : nom, icone, pitch, actif Z et passif E", () => {
    for (const id of COMBO_IDS) {
      const c = T.COMBOS[id];
      assert.ok(c.name, "nom de " + id);
      assert.ok(c.icon, "icone de " + id);
      assert.ok(c.pitch, "pitch de " + id);
      assert.ok(T.MAGIC_SPELLS[c.z], "actif Z de " + id + " existe dans Magie");
      assert.ok(T.MAGIC_SPELLS[c.e], "passif E de " + id + " existe dans Magie");
      assert.notEqual(c.z, c.e, "Z != E pour " + id);
    }
  });

  it("l'attribution exacte actif/passif de chaque combo", () => {
    assert.deepEqual(plain(Object.fromEntries(COMBO_IDS.map((id) => [id, { z: T.COMBOS[id].z, e: T.COMBOS[id].e }]))), {
      escargot: { z: "jet2", e: "visqueuse" },
      aigle: { z: "volee", e: "fureur" },
      girafe: { z: "intimidation", e: "devlame" },
      araignee: { z: "assass", e: "poison" },
      rhino: { z: "charge", e: "peau" },
      mante: { z: "double", e: "aimant" },
      chien: { z: "serviteur", e: "meute" },
      pingouin: { z: "glace", e: "patinoire" },
    });
  });

  it("table des recharges des 16 sorts de combo", () => {
    const cds = {};
    for (const id of COMBO_IDS) {
      cds[T.COMBOS[id].z] = T.MAGIC_SPELLS[T.COMBOS[id].z].cd;
      cds[T.COMBOS[id].e] = T.MAGIC_SPELLS[T.COMBOS[id].e].cd;
    }
    assert.deepEqual(plain(cds), {
      jet2: 4, visqueuse: 10, volee: 12, fureur: 20, intimidation: 10, devlame: 15,
      assass: 2, poison: 10, charge: 3, peau: 10, double: 7, aimant: 15,
      serviteur: 15, meute: 30, glace: 10, patinoire: 20,
    });
  });

  it("le combo par defaut est l'escargot", () => {
    assert.equal(T.state().combo, "escargot");
  });
});

describe("combos — l'ecran de choix (champion select)", () => {
  const app = loadApp({ save: heroState() });
  const T = app.T;
  const html = T.dungeonComboPickerHTML();

  it("le titre annonce le choix de combo", () => {
    assert.ok(html.includes("CHOISIS TON COMBO"));
  });

  it("8 cartes cliquables dg-launch, une par combo", () => {
    assert.equal((html.match(/data-action="dg-launch"/g) || []).length, 8);
    for (const id of COMBO_IDS) assert.ok(html.includes('data-combo="' + id + '"'), id);
  });

  it("le combo courant porte la classe combo-active", () => {
    assert.ok(html.includes("combo-active"));
  });

  it("chaque carte affiche ses etiquettes Z et E avec nom et recharge", () => {
    assert.ok(html.includes("Z \u2014") && html.includes("Lancer d\u2019arme renforc\u00e9") && html.includes("(4 s)"));
    assert.ok(html.includes("E \u2014") && html.includes("Lame visqueuse") && html.includes("(10 s)"));
    assert.ok(html.includes("Vol\u00e9e de lames") && html.includes("(12 s)"));
    assert.ok(html.includes("Fureur") && html.includes("(20 s)"));
  });

  it("chaque carte affiche son pitch", () => {
    for (const id of COMBO_IDS) assert.ok(html.includes(T.COMBOS[id].pitch), id);
  });
});

describe("combos — demarrage de run", () => {
  let app;
  beforeEach(() => { app = loadApp({ save: heroState() }); });
  afterEach(() => closeApp(app));

  it("dungeonStart assigne Z/E selon le combo et remet les recharges a zero", () => {
    for (const id of COMBO_IDS) {
      const d = startRun(app, id);
      assert.equal(app.T.state().spellSlots.z, app.T.COMBOS[id].z, "Z de " + id);
      assert.equal(app.T.state().spellSlots.e, app.T.COMBOS[id].e, "E de " + id);
      assert.deepEqual(plain(d.spellCd), { z: 0, e: 0, r: 0 });
      assert.equal(d.phase, "fight");
    }
  });

  it("un combo inconnu retombe sur l'escargot (et corrige l'etat)", () => {
    const d = startRun(app, "dragon-invisible");
    assert.equal(app.T.state().combo, "escargot");
    assert.equal(app.T.state().spellSlots.z, "jet2");
    assert.equal(app.T.state().spellSlots.e, "visqueuse");
    assert.ok(d.phase === "fight");
  });

  it("le combo choisi persiste dans l'etat et dans la sauvegarde", () => {
    startRun(app, "rhino");
    assert.equal(app.T.state().combo, "rhino");
    app.T.saveState();
    const raw = JSON.parse(app.win.localStorage.getItem(SAVE_KEY));
    assert.equal(raw.combo, "rhino");
  });
});

describe("combos — effets Z/E de chaque combo", () => {
  let app;
  beforeEach(() => { app = loadApp({ save: heroState() }); });
  afterEach(() => closeApp(app));

  it("escargot : Z = Lancer renforce (pct 1), E = Lame visqueuse (slowT 5 s)", () => {
    const d = startRun(app, "escargot");
    app.T.dungeonCast("z");
    assert.equal(d.thrown.pct, 1);
    app.T.dungeonCast("e");
    assert.equal(d.slowT, 5);
  });

  it("aigle : Z = Volee de lames (volleyT 3 s), E = Fureur (hasteT 5 s)", () => {
    const d = startRun(app, "aigle");
    app.T.dungeonCast("z");
    assert.equal(d.volleyT, 3);
    app.T.dungeonCast("e");
    assert.equal(d.hasteT, 5);
  });

  it("girafe : Z = Intimidation (stun 3 s sur tout le monde), E = Devlame (canalisation 4 s)", () => {
    const d = startRun(app, "girafe");
    makeEnemy(app, 5, 999);
    app.T.dungeonCast("z");
    assert.equal(d.entities[0].stunT, 3);
    app.T.dungeonCast("e");
    assert.equal(d.chanT, 4);
  });

  it("araignee : Z = Assassinat (affute), E = Poison (aura 5 s)", () => {
    const d = startRun(app, "araignee");
    app.T.dungeonCast("z");
    assert.equal(d.assassNext, true);
    app.T.dungeonCast("e");
    assert.equal(d.poisonT, 5);
  });

  it("rhino : Z = Coup charge (affute), E = Peau de pierre (5 s)", () => {
    const d = startRun(app, "rhino");
    app.T.dungeonCast("z");
    assert.equal(d.chargeNext, true);
    app.T.dungeonCast("e");
    assert.equal(d.peauT, 5);
  });

  it("mante : Z = Dedoublement (twinT 5 s), E = Effet aimant (4 s)", () => {
    const d = startRun(app, "mante");
    app.T.dungeonCast("z");
    assert.equal(d.twinT, 5);
    app.T.dungeonCast("e");
    assert.equal(d.aimantT, 4);
  });

  it("chien : Z = Serviteur de l'ombre (fenetre 5 s), E = Mode de l'ombre (5 s)", () => {
    const d = startRun(app, "chien");
    app.T.dungeonCast("z");
    assert.equal(d.servT, 5);
    app.T.dungeonCast("e");
    assert.equal(d.ombreT, 5);
  });

  it("pingouin : Z = Prison de glace (glacon projectile), E = Patinoire (sol gele 5 s)", () => {
    const d = startRun(app, "pingouin");
    app.T.dungeonCast("z");
    assert.equal(d.projectiles.length, 1);
    assert.equal(d.projectiles[0].ice, true);
    app.T.dungeonCast("e");
    assert.equal(d.patinoireT, 5);
  });
});

describe("combos — lame jumelle et matiere de lame", () => {
  let app;
  beforeEach(() => { app = loadApp({ save: heroState() }); });
  afterEach(() => closeApp(app));

  function renderSwinging() {
    const d = startRun(app);
    d.strikeDur = 1;
    d.strikeCd = 1;
    app.T.dungeonRender();
    return app.doc.getElementById("dg-viewport").innerHTML;
  }

  function bladeHtml(html) {
    const m = html.match(/<div class="dg-blade"[^>]*>[\s\S]*?<\/div>/);
    return m ? m[0] : "";
  }

  it("twinT > 0 pendant une frappe : la lame fantome apparait a gauche (miroir exact), bleutee", () => {
    const d = startRun(app);
    d.twinT = 5;
    d.strikeDur = 1;
    d.strikeCd = 1;
    app.T.dungeonRender();
    const html = app.doc.getElementById("dg-viewport").innerHTML;
    assert.ok(html.includes("dg-twinblade"));
    assert.ok(html.includes("left:285px"));
    assert.ok(html.includes("#9be0ff"));
  });

  it("pas de lame fantome sans l'aura (twinT = 0), meme en pleine frappe", () => {
    const d = startRun(app);
    d.twinT = 0;
    d.strikeDur = 1;
    d.strikeCd = 1;
    app.T.dungeonRender();
    assert.ok(!app.doc.getElementById("dg-viewport").innerHTML.includes("dg-twinblade"));
  });

  it("pas de lame fantome hors frappe, meme avec l'aura", () => {
    const d = startRun(app);
    d.twinT = 5;
    d.strikeDur = 1;
    d.strikeCd = 0.5;
    app.T.dungeonRender();
    assert.ok(!app.doc.getElementById("dg-viewport").innerHTML.includes("dg-twinblade"));
  });

  it("la frappe visible obéit a strikeCd > strikeDur * 0.7 (strict)", () => {
    const d = startRun(app);
    d.strikeDur = 1;
    d.strikeCd = 0.7;
    app.T.dungeonRender();
    assert.ok(!bladeHtml(app.doc.getElementById("dg-viewport").innerHTML));
    d.strikeCd = 0.71;
    app.T.dungeonRender();
    assert.ok(bladeHtml(app.doc.getElementById("dg-viewport").innerHTML));
  });

  it("lame du baton : 10 cellules (5 x 2 rangees) en bois #8c5a2b, ancree a droite du heros", () => {
    const html = renderSwinging();
    const blade = bladeHtml(html);
    assert.ok(blade, "lame presente");
    assert.equal((blade.match(/background:#8c5a2b/g) || []).length, 10);
    assert.ok(html.includes("left:340px"));
  });

  it("lame de l'epee d'or : 14 cellules (7 x 2 rangees) en or #ffd54a", () => {
    closeApp(app);
    app = loadApp({ save: { ...heroState(), equipment: { arme: "epee-or" } } });
    const d = startRun(app);
    d.strikeDur = 1;
    d.strikeCd = 1;
    app.T.dungeonRender();
    const blade = bladeHtml(app.doc.getElementById("dg-viewport").innerHTML);
    assert.ok(blade, "lame presente");
    assert.equal((blade.match(/background:#ffd54a/g) || []).length, 14);
  });

  it("lame du katana : 16 cellules (8 x 2 rangees) en acier #8d99ae", () => {
    closeApp(app);
    app = loadApp({ save: { ...heroState(), equipment: { arme: "katana" } } });
    const d = startRun(app);
    d.strikeDur = 1;
    d.strikeCd = 1;
    app.T.dungeonRender();
    const blade = bladeHtml(app.doc.getElementById("dg-viewport").innerHTML);
    assert.ok(blade, "lame presente");
    assert.equal((blade.match(/background:#8d99ae/g) || []).length, 16);
  });

  it("a mains nues : aucune lame visible pendant la frappe", () => {
    closeApp(app);
    app = loadApp({ save: { ...heroState(), equipment: {} } });
    const d = startRun(app);
    d.strikeDur = 1;
    d.strikeCd = 1;
    app.T.dungeonRender();
    assert.ok(!bladeHtml(app.doc.getElementById("dg-viewport").innerHTML));
  });
});

describe("combos — Lancer d'arme classique vs renforce", () => {
  let app;
  beforeEach(() => { app = loadApp({ save: heroState() }); });
  afterEach(() => closeApp(app));

  it("jet (60 %) vole sans pct ; jet2 (100 %) porte pct 1", () => {
    const d = startRun(app);
    app.T.state().spellSlots.z = "jet";
    app.T.dungeonCast("z");
    assert.equal(d.thrown.pct, undefined);
    assert.equal(d.thrown.spd, 16);
    const d2 = startRun(app, "escargot");
    app.T.dungeonCast("z");
    assert.equal(d2.thrown.pct, 1);
  });
});
