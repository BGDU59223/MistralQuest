/* Suite "devtest" : l'onglet 🧪 Labo développeur — sélection cible (boss / mini-boss) + combo,
   lancement direct du combat dans la page (pas de popup), pour tester chaque nouveauté sans
   rejouer tout un étage. S'applique au jeu ordinateur (mistral-quest.html) ; l'app iPhone est
   couverte par tests/app.test.js (même code de combat, fourche castle-quest/). */
import { describe, it, afterEach } from "node:test";
import assert from "node:assert/strict";
import { loadApp, closeApp, SAVE_KEY } from "./helpers.js";

let current = null;
afterEach(() => { if (current) { closeApp(current); current = null; } });

function heroSave() {
  return {
    hero: { name: "Testeur", cls: "guerrier", skin: "#f2c199", gender: "homme" },
    equipment: { arme: "baton" },
    castleReset: 1
  };
}

describe("devtest — onglet 🧪 Labo développeur", () => {
  it("l'onglet Labo existe dans les TABS et sa vue propose cible + combos + lancement", () => {
    current = loadApp({ url: "http://localhost/", save: heroSave() });
    const tabBtns = [...current.doc.querySelectorAll("#tabs .tab")].map((b) => b.textContent.trim());
    assert.ok(tabBtns.some((t) => t.includes("Labo")), "onglet Labo absent du menu : " + JSON.stringify(tabBtns));
    current.T.state().view = "devtest";
    current.T.renderAll();
    const html = current.doc.body.innerHTML;
    assert.ok(html.includes("Labo d\u00e9veloppeur"), "titre de la vue Labo absent");
    assert.ok(current.doc.querySelector('[data-action="dev-pick"][data-target="boss"]'), "bouton cible boss absent");
    assert.ok(current.doc.querySelector('[data-action="dev-pick"][data-target="miniboss"]'), "bouton cible miniboss absent");
    const combos = [...current.doc.querySelectorAll('[data-action="dev-combo"]')];
    assert.equal(combos.length, Object.keys(current.T.COMBOS).length, "la grille doit proposer TOUS les combos (labo = tout d\u00e9bloqu\u00e9)");
    assert.ok(current.doc.querySelector('[data-action="dev-launch"]'), "bouton LANCER LE TEST absent");
    assert.ok(current.doc.querySelector(".dev-opts"), "les options doivent utiliser .dev-opts (.tabs est cache en mode app)");
    assert.ok(!current.doc.querySelector(".panel .tabs"), "aucun conteneur .tabs dans la vue Labo (invisible sur iPhone)");
  });

  it("devTestLaunch boss : entit\u00e9 boss en t\u00e9l\u00e9portation (bsState tp + tpHide), combo impos\u00e9, portes ouvertes", () => {
    current = loadApp({ url: "http://localhost/", save: heroSave() });
    const T = current.T;
    T.state().devTarget = "boss";
    T.state().devCombo = "aigle"; /* combo verrouill\u00e9 en prod : le labo l'autorise quand m\u00eame */
    T.devTestLaunch();
    const d = T.dg();
    const st = T.state();
    assert.equal(d.mode, "floors", "le labo joue en mode \u00c9tages");
    assert.equal(st.view, "floors", "le combat se lance DANS la page (pas de popup)");
    assert.equal(st.combo, "aigle", "le combo choisi doit \u00eatre impos\u00e9");
    assert.ok(d.fl.comboChosen === true && d.fl.comboSpots === null, "pas de cartes combo : le choix est d\u00e9j\u00e0 fait");
    assert.equal(st.spellSlots.z, "volee", "Z doit \u00eatre arm\u00e9 avec le sort du combo choisi");
    assert.equal(st.spellSlots.e, "fureur", "E doit \u00eatre arm\u00e9 avec le passif du combo choisi");
    const boss = d.entities.find((e) => e.t === "boss");
    assert.ok(boss, "aucun boss dans la salle");
    assert.equal(boss.bsState, "tp", "le boss doit d\u00e9marrer en t\u00e9l\u00e9portation (salle vide \u00e0 l'entr\u00e9e)");
    assert.equal(boss.tpHide, true, "le boss doit \u00eatre cach\u00e9 pendant la t\u00e9l\u00e9portation");
    assert.equal(d.fl.locked, true, "portes referm\u00e9es : salle verrouill\u00e9e");
    const bossRoom = d.fl.rooms[d.fl.cur];
    assert.ok(bossRoom.conns.U || d.fl.platforms.length === 0, "aucune passerelle dans la salle du boss (sauf si une sortie au plafond l'exige)");
  });

  it("devTestLaunch miniboss : le g\u00e9ant est SEUL (1 entit\u00e9, aucune vague en attente, salle verrouill\u00e9e)", () => {
    current = loadApp({ url: "http://localhost/", save: heroSave() });
    const T = current.T;
    T.state().devTarget = "miniboss";
    T.state().devCombo = "rhino";
    T.devTestLaunch();
    const d = T.dg();
    assert.equal(d.entities.length, 1, "le mini-boss doit \u00eatre seul dans sa salle");
    assert.equal(d.entities[0].t, "miniboss");
    assert.equal(d.fl.waves.length, 0, "aucune deuxi\u00e8me vague ne doit \u00eatre en r\u00e9serve");
    assert.equal(d.fl.locked, true, "salle verrouill\u00e9e tant que le g\u00e9ant vit");
    assert.ok(d.entities[0].x > 5, "le g\u00e9ant doit surgir loin du h\u00e9ros (entr\u00e9e \u00e0 gauche)");
  });

  it("devTestLaunch rejouable : un deuxi\u00e8me lancement repart d'un \u00e9tage propre", () => {
    current = loadApp({ url: "http://localhost/", save: heroSave() });
    const T = current.T;
    T.devTestLaunch(); /* cible par d\u00e9faut = boss */
    let d = T.dg();
    assert.ok(d.entities.find((e) => e.t === "boss"));
    T.devTestLaunch();
    d = T.dg();
    assert.equal(d.entities.filter((e) => e.t === "boss").length, 1, "un seul boss apr\u00e8s relance");
    assert.equal(d.fl.comboChosen, true, "combo toujours impos\u00e9 apr\u00e8s relance");
  });
});
