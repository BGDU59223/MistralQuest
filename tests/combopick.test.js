/* Suite "combopick" : le choix du combo DANS la 1re salle du mode Étages
   (2 cartes au hasard parmi les débloqués, portes scellées jusque-là),
   la pop-up interactive (fiche ouverte accroupi, refermée en partant),
   et le déblocage surprise de la Girafe placide à la 1re victoire de boss. */
import { describe, it, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import { loadApp, closeApp, heroState, plain } from "./helpers.js";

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

function click(app, el) {
  el.dispatchEvent(new app.win.MouseEvent("click", { bubbles: true, cancelable: true }));
}

describe("combopick — base de combos débloqués", () => {
  it("3 combos de départ : escargot, rhino, pingouin", () => {
    const app = loadApp({ save: heroState() });
    try {
      assert.deepEqual(plain(app.T.state().combosUnlocked), ["escargot", "rhino", "pingouin"]);
      assert.deepEqual(plain(app.T.COMBOS_BASE), ["escargot", "rhino", "pingouin"]);
    } finally { closeApp(app); }
  });
});

describe("combopick — le combo se choisit dans la 1re salle", () => {
  let app;
  beforeEach(() => { app = loadApp({ save: heroState() }); startFloors(app); });
  afterEach(() => closeApp(app));

  it("démarrage direct : pas d'écran de choix, 2 cartes au hasard dans la salle de départ", () => {
    const T = app.T, d = T.dg();
    assert.equal(d.comboPick, false, "pas d'écran champion select");
    const start = d.fl.rooms[d.fl.start];
    assert.equal(start.type, "start");
    assert.ok(d.fl.comboSpots, "deux cartes posées");
    assert.equal(d.fl.comboSpots.length, 2);
    const ids = d.fl.comboSpots.map((s) => s.id);
    assert.notEqual(ids[0], ids[1], "deux cartes différentes");
    for (const id of ids) {
      assert.ok(T.COMBOS[id], "combo existant : " + id);
      assert.ok(T.comboIsUnlocked(id), "combo débloqué : " + id);
    }
    assert.equal(T.state().spellSlots.z, null, "Z vide tant que le combo n'est pas choisi");
    assert.equal(T.state().spellSlots.e, null, "E vide tant que le combo n'est pas choisi");
  });

  it("les portes de la salle de départ sont scellées tant que le combo n'est pas choisi", () => {
    const T = app.T, d = T.dg();
    let start = d.fl.rooms[d.fl.cur];
    for (let g = 0; g < 30 && !start.conns.L && !start.conns.R; g++) { /* un étage avec une issue latérale au départ */
      T.dungeonFloorsInit();
      start = d.fl.rooms[d.fl.cur];
    }
    assert.ok(start.conns.L || start.conns.R, "la salle de départ a une issue latérale");
    assert.ok(T.dgFloorComboWait(), "en attente de choix");
    const dir = start.conns.L ? "L" : "R";
    d.x = dir === "L" ? 0.4 : 25.6;
    tick(app);
    assert.equal(d.fl.cur, start.id, "toujours dans la salle de départ");
    assert.equal(d.x, dir === "L" ? 0.9 : 25.1, "le héros est repoussé de la porte");
    assert.ok(T.lastToast().includes("Choisis ton combo"), "rappel affiché");
  });

  it("accroupi sur une carte : la fiche combo s'ouvre ; en partant, elle se referme", () => {
    const T = app.T, d = T.dg();
    const spot = d.fl.comboSpots[0];
    d.x = spot.x; d.y = 0; d.downHeld = true;
    tick(app);
    assert.ok(d.fl.hover && d.fl.hover.kind === "combo", "fiche combo ouverte");
    const vp = app.doc.getElementById("dg-viewport");
    assert.ok(vp.innerHTML.includes("Choisir ce combo"), "la fiche propose de choisir");
    assert.ok(vp.innerHTML.includes('data-action="dg-combo-choose"'), "bouton branché");
    d.downHeld = false; d.x = 3;
    tick(app);
    assert.equal(d.fl.hover, null, "fiche refermée en s'éloignant");
    assert.ok(!app.doc.getElementById("dg-viewport").innerHTML.includes("Choisir ce combo"));
  });

  it("cliquer « Choisir » équipe le combo et rouvre les portes", () => {
    const T = app.T, d = T.dg();
    const spot = d.fl.comboSpots[0];
    const cb = T.COMBOS[spot.id];
    d.x = spot.x; d.y = 0; d.downHeld = true;
    tick(app);
    click(app, app.doc.querySelector('[data-action="dg-combo-choose"]'));
    assert.equal(d.fl.comboChosen, true, "choix acté");
    assert.equal(d.fl.comboSpots, null, "cartes retirées");
    assert.equal(T.state().combo, spot.id);
    assert.equal(T.state().spellSlots.z, cb.z, "actif Z attribué");
    assert.equal(T.state().spellSlots.e, cb.e, "passif E attribué");
    assert.equal(T.dgFloorComboWait(), false, "portes rouvertes");
    assert.ok(T.lastToast().includes(cb.name), "annonce du combo choisi");
  });

  it("après le choix, on peut sortir de la salle de départ normalement", () => {
    const T = app.T, d = T.dg();
    let start = d.fl.rooms[d.fl.cur];
    for (let g = 0; g < 30 && !start.conns.L && !start.conns.R; g++) { /* un étage avec une issue latérale au départ */
      T.dungeonFloorsInit();
      start = d.fl.rooms[d.fl.cur];
    }
    T.dgFloorChooseCombo(d.fl.comboSpots[0].id);
    d.x = start.conns.L ? 0.4 : 25.6;
    tick(app);
    assert.notEqual(d.fl.cur, start.id, "sortie autorisée après le choix");
  });

  it("la paire ne revient pas au 2e étage (un seul choix par partie)", () => {
    const T = app.T, d = T.dg();
    T.dgFloorChooseCombo(d.fl.comboSpots[0].id);
    const boss = d.fl.rooms.find((r) => r.type === "boss");
    T.floorEnter(boss.id, "L");
    d.entities.find((e) => e.boss).hp = 0; /* le boss meurt DANS le tick : la boucle de mort le traite */
    tick(app);
    T.dungeonFloorNext();
    assert.equal(d.fl.comboSpots, null, "pas de nouveau choix à l'étage suivant");
  });
});

describe("combopick — pop-up des objets (piédestaux et coffre)", () => {
  let app;
  beforeEach(() => { app = loadApp({ save: heroState() }); startFloors(app); });
  afterEach(() => closeApp(app));

  function pedRoom(app) {
    const T = app.T, d = T.dg();
    const ped = d.fl.rooms.find((r) => r.type === "ped");
    T.floorEnter(ped.id, "L");
    d.entities = [];
    tick(app);
    return d;
  }

  it("accroupi sur un piédestal : fiche de l'objet avec bouton Ramasser ; partir la referme sans ramasser", () => {
    const d = pedRoom(app);
    d.x = d.fl.loot[0].x; d.y = 0; d.downHeld = true;
    tick(app);
    assert.ok(d.fl.hover && d.fl.hover.kind === "ped", "fiche ouverte");
    const vp = app.doc.getElementById("dg-viewport");
    assert.ok(vp.innerHTML.includes("Ramasser"), "bouton Ramasser visible");
    assert.ok(vp.innerHTML.includes(d.fl.loot[0].item.name), "le nom de l'objet est affiché");
    d.downHeld = false; d.x = 3;
    tick(app);
    assert.equal(d.fl.hover, null, "fiche refermée");
    assert.ok(d.fl.loot, "rien n'a été ramassé");
  });

  it("le bouton Ramasser donne l'objet (stats de run montent)", () => {
    const T = app.T, d = pedRoom(app);
    const item = d.fl.loot[0].item;
    d.x = d.fl.loot[0].x; d.y = 0; d.downHeld = true;
    tick(app);
    click(app, app.doc.querySelector('[data-action="dg-item-take"]'));
    assert.equal(d.fl.loot, null);
    assert.equal(d.fl.itemCount, 1);
    assert.equal(d.fl.items[item.stat], item.val);
  });
});

describe("combopick — déblocage surprise : Girafe placide à la 1re victoire de boss", () => {
  let app;
  beforeEach(() => { app = loadApp({ save: heroState() }); startFloors(app); });
  afterEach(() => closeApp(app));

  it("vaincre le boss débloque la Girafe en silence, annoncée à la fin de la partie", async () => {
    const T = app.T, d = T.dg();
    const boss = d.fl.rooms.find((r) => r.type === "boss");
    T.floorEnter(boss.id, "L");
    d.entities.find((e) => e.boss).hp = 0; /* le boss meurt DANS le tick : la boucle de mort le traite */
    tick(app);
    assert.ok((T.state().combosUnlocked || []).includes("girafe"), "girafe débloquée en cours de run");
    assert.ok(!T.lastToast().includes("Girafe"), "rien n'est révélé pendant la partie");
    T.dungeonEnd(true);
    const run = T.dg().lastResult;
    assert.ok(run.newCombos && run.newCombos.includes("girafe"), "annoncée dans le bilan de partie");
    await new Promise((r) => setTimeout(r, 2800)); /* le toast arrive après celui de fin de partie */
    assert.ok(T.lastToast().includes("NOUVEAU COMBO"), "toast de fin de partie");
  });

  it("le déblocage survit à la fin de partie et un 2e boss ne duplique rien", () => {
    const T = app.T, d = T.dg();
    const boss = d.fl.rooms.find((r) => r.type === "boss");
    T.floorEnter(boss.id, "L");
    d.entities.find((e) => e.boss).hp = 0; /* le boss meurt DANS le tick : la boucle de mort le traite */
    tick(app);
    const before = plain(T.state().combosUnlocked);
    T.dungeonEnd(true);
    assert.ok(T.state().combosUnlocked.includes("girafe"), "persisté après la run");
    assert.equal(before.filter((c) => c === "girafe").length, 1, "pas de doublon en cours de run");
  });

  it("girafe déjà débloquée : un boss vaincu n'ajoute rien", () => {
    const T = app.T, d = T.dg();
    T.setState({ ...T.state(), combosUnlocked: ["escargot", "rhino", "pingouin", "girafe"] });
    const before = plain(T.state().combosUnlocked);
    const boss = d.fl.rooms.find((r) => r.type === "boss");
    T.floorEnter(boss.id, "L");
    d.entities.find((e) => e.boss).hp = 0; /* le boss meurt DANS le tick : la boucle de mort le traite */
    tick(app);
    assert.deepEqual(plain(T.state().combosUnlocked), before);
    T.dungeonEnd(true);
    assert.equal((T.dg().lastResult.newCombos || []).length, 0, "rien de neuf à annoncer");
  });
});
