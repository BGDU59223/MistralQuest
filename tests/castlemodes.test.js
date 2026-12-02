/* Suite "castlemodes" : les deux bases de jeu.
   - Chateau PROD (?castle=1) : combos verrouilles (escargot seul au depart), remise a zero one-shot de la
     progression du Chateau (arme = baton en bois, records a zero) — quetes, or, inventaire et XP intacts.
   - Chateau TEST (?castle=1&test=1) : tout debloque (8 combos + toutes les armes de la boutique au choix),
     AUCUNE recompense : or, records, stats et exploits ne bougent pas. */
import { describe, it, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import { loadApp, closeApp, heroState, startRun, plain, SAVE_KEY } from "./helpers.js";

function click(app, el) {
  el.dispatchEvent(new app.win.MouseEvent("click", { bubbles: true, cancelable: true }));
}

describe("castlemodes — remise a zero one-shot du Chateau (PROD)", () => {
  it("au 1er chargement : les 3 combos de depart debloques, baton en bois equipe, records a zero — quetes, or, XP et inventaire intacts", () => {
    const app = loadApp({
      save: {
        ...heroState(),
        castleReset: 0,
        combo: "rhino",
        equipment: { arme: "epee-diamant", armure: "dragon", tete: "casque-acier", accessoire: "anneau", pieds: "bottes-vent" },
        dungeon: { best: 12, kills: 77, runs: 9, lastResult: { rooms: 12, kills: 30, gold: 100, retreat: true } },
        gold: 500, xp: 40, level: 6,
        inventory: ["epee-or", "katana"],
        tasks: [{ id: "t1", title: "Ma vraie quête", diff: "facile", status: "doing", subtasks: [], createdAt: "", dueDate: null, labels: [], comment: null, gain: null, archived: false, timeSpent: 0, timerStart: null }],
      },
    });
    try {
      const s = app.T.state();
      assert.deepEqual(plain(s.combosUnlocked), ["escargot", "rhino", "pingouin"]);
      assert.equal(s.combo, "escargot");
      assert.deepEqual(plain(s.equipment), { arme: "baton" });
      assert.deepEqual(plain(s.dungeon), { best: 0, kills: 0, runs: 0, lastResult: null });
      assert.equal(s.castleReset, 1);
      assert.equal(s.gold, 500);
      assert.equal(s.xp, 40);
      assert.equal(s.level, 6);
      assert.deepEqual(plain(s.inventory), ["epee-or", "katana"]);
      assert.equal(s.tasks.length, 1);
      assert.equal(s.tasks[0].title, "Ma vraie quête");
      const raw = JSON.parse(app.win.localStorage.getItem(SAVE_KEY));
      assert.equal(raw.castleReset, 1);
    } finally { closeApp(app); }
  });

  it("une sauvegarde deja remise a zero (castleReset 1) n'est jamais re-touchée (les 3 combos de départ sont toujours ajoutés)", () => {
    const app = loadApp({
      save: { ...heroState(), castleReset: 1, equipment: { arme: "katana" }, combosUnlocked: ["escargot", "aigle"], dungeon: { best: 4, kills: 9, runs: 2, lastResult: null } },
    });
    try {
      const s = app.T.state();
      assert.equal(s.equipment.arme, "katana");
      assert.deepEqual(plain(s.combosUnlocked), ["escargot", "aigle", "rhino", "pingouin"]);
      assert.equal(s.dungeon.best, 4);
    } finally { closeApp(app); }
  });
});

describe("castlemodes — l'ecran de choix en PROD verrouille les combos", () => {
  let app;
  beforeEach(() => { app = loadApp({ url: "http://localhost/?castle=1", save: heroState() }); });
  afterEach(() => closeApp(app));

  it("les 3 combos de départ jouables (escargot, rhino, pingouin), les 5 autres marques d'un cadenas", () => {
    for (const id of ["escargot", "rhino", "pingouin"]) {
      assert.ok(!app.doc.querySelector('.dg-combo-card[data-combo="' + id + '"]').classList.contains("dg-combo-locked"), id + " jouable");
    }
    const locked = [...app.doc.querySelectorAll(".dg-combo-card.dg-combo-locked")].map((c) => c.getAttribute("data-combo"));
    assert.equal(locked.length, 5);
    assert.ok(locked.includes("aigle") && locked.includes("girafe"));
    assert.ok(app.doc.body.innerHTML.includes("À débloquer"));
  });

  it("cliquer un combo verrouillé ne lance PAS la partie", () => {
    click(app, app.doc.querySelector('.dg-combo-card[data-combo="aigle"]'));
    assert.equal(app.T.dg().active, false);
    assert.equal(app.T.dg().comboPick, true);
    assert.ok(app.T.lastToast().includes("verrouill"));
  });

  it("cliquer l'escargot lance la partie (et rien d'autre n'est requis)", () => {
    click(app, app.doc.querySelector('.dg-combo-card[data-combo="escargot"]'));
    assert.equal(app.T.dg().active, true);
    app.win.clearInterval(app.T.dg().loop); app.T.dg().loop = null;
  });
});

describe("castlemodes — Chateau TEST (?castle=1&test=1) : tout debloque", () => {
  let app;
  beforeEach(() => { app = loadApp({ url: "http://localhost/?castle=1&test=1", save: heroState() }); });
  afterEach(() => closeApp(app));

  it("l'onglet de test est detecté et annonce le mode", () => {
    assert.equal(app.T.isTestCastleWin(), true);
    assert.ok(app.doc.title.includes("Test"));
    assert.ok(app.doc.body.innerHTML.includes("TOUT EST DÉBLOQUÉ"));
  });

  it("les 8 combos sont proposés SANS cadenas", () => {
    assert.equal(app.doc.querySelectorAll(".dg-combo-card").length, 8);
    assert.equal(app.doc.querySelectorAll(".dg-combo-card.dg-combo-locked").length, 0);
  });

  it("toutes les armes de la boutique sont au choix, même non possédées", () => {
    const wpns = [...app.doc.querySelectorAll(".dg-weapon-card")];
    const attendues = app.T.SHOP_ITEMS.filter((it) => it.type === "gear" && it.slot === "arme");
    assert.equal(wpns.length, attendues.length);
    assert.equal(wpns.length, 7);
    const ids = wpns.map((w) => w.getAttribute("data-weapon"));
    assert.ok(ids.includes("epee-diamant") && ids.includes("katana") && ids.includes("hache"));
    assert.ok(wpns.find((w) => w.getAttribute("data-weapon") === "baton").classList.contains("wpn-active"));
  });

  it("choisir le katana change les stats de la run SANS toucher l'équipement", () => {
    click(app, app.doc.querySelector('.dg-weapon-card[data-weapon="katana"]'));
    assert.ok(app.doc.querySelector('.dg-weapon-card[data-weapon="katana"]').classList.contains("wpn-active"));
    assert.equal(app.T.gearStats().atk, 7);
    assert.equal(app.T.gearStats().len, 8);
    assert.equal(app.T.state().equipment.arme, "baton");
    const d = startRun(app);
    assert.equal(app.T.dungeonTotals().atk, 3 + 7);
    assert.ok(d.active);
  });

  it("fin de partie test : AUCUNE récompense — or, records, stats et sauvegarde intacts", () => {
    const avant = app.win.localStorage.getItem(SAVE_KEY);
    const s0 = app.T.state();
    startRun(app);
    app.T.dg().purse = 120;
    app.T.dg().kills = 9;
    app.T.dungeonEnd(true);
    const s = app.T.state();
    assert.equal(s.gold, s0.gold);
    assert.equal(s.dungeon.runs, s0.dungeon.runs);
    assert.equal(s.dungeon.kills, s0.dungeon.kills);
    assert.equal(s.dungeon.best, s0.dungeon.best);
    assert.equal(app.win.localStorage.getItem(SAVE_KEY), avant);
    assert.ok(app.T.lastToast().includes("TEST"));
    assert.equal(app.T.dg().active, false);
  });

  it("cliquer un combo quelconque en TEST lance toujours la partie", () => {
    click(app, app.doc.querySelector('.dg-combo-card[data-combo="pingouin"]'));
    assert.equal(app.T.dg().active, true);
    assert.equal(app.T.state().spellSlots.e, "patinoire");
    app.win.clearInterval(app.T.dg().loop); app.T.dg().loop = null;
  });
});

describe("castlemodes — onglet 🧪 Château Test de l'app", () => {
  it("l'onglet existe et sa vue propose de lancer une partie test", () => {
    const app = loadApp({ save: { ...heroState(), view: "castletest" } });
    try {
      assert.ok(app.doc.body.innerHTML.includes("Le Château — TEST"));
      assert.ok(app.doc.querySelector('[data-action="dg-test-enter"]'));
      assert.ok(app.doc.body.innerHTML.includes("Château Prod"));
    } finally { closeApp(app); }
  });
});
