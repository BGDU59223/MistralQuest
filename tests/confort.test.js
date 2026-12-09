/* Suite "confort" : confort & ambiance du premier étage.
   1) Tuto intégré joué : toasts/pill pas à pas dans la 1re salle, s'adapte aux actions,
      une seule fois (flag persisté state.dgTuto).
   2) Explications des sorts : fiches Z/E sous la fiche combo, écran d'aide « Sorts & combos ».
   3) Ressenti de récompense : fanfare, bandeau doré, écran de fin festif (confettis),
      progression visible (prochaine compétence à X kills, prochain slot à Y niveaux). */
import { describe, it, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { loadApp, closeApp, heroState } from "./helpers.js";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const APP_SOURCE = readFileSync(path.join(ROOT, "mistral-quest.html"), "utf8");
const CQ_SOURCE = readFileSync(path.join(ROOT, "castle-quest", "index.html"), "utf8");

function startFloors(app, keepAsk) {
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
  if (d.fl && d.fl.tutoAsk && !keepAsk) d.fl.tutoAsk = false; /* les suites testent le jeu, pas la fenetre tuto */
  return d;
}

function tick(app, dt = 0.05, n = 1) {
  for (let i = 0; i < n; i++) app.T.dungeonFloorsTick(dt);
}

describe("confort — tuto intégré joué (1re salle, une seule fois)", () => {
  let app = null;
  beforeEach(() => { app = loadApp({ save: heroState() }); });
  afterEach(() => closeApp(app));

  it("une fenêtre demande au joueur s'il veut de l'aide ; le tuto ne démarre pas tout seul et le temps est en pause", () => {
    const d = startFloors(app, true);
    assert.ok(d.fl.tutoAsk, "la question doit être posée au premier lancement");
    assert.equal(d.tuto, null, "le tuto ne doit pas démarrer sans réponse");
    app.T.dungeonFloorsRender();
    const yes = app.doc.querySelector('[data-action="dg-tuto-yes"]');
    const no = app.doc.querySelector('[data-action="dg-tuto-no"]');
    assert.ok(yes && no, "les deux boutons de la fenêtre tuto doivent être affichés");
    assert.ok(yes.textContent.includes("Avec grand plaisir"), "libellé du bouton Oui inattendu");
    assert.ok(no.textContent.includes("Pour qui tu me prends"), "libellé du bouton Non inattendu");
    const x0 = d.x;
    d.holdMoving = 1;
    tick(app);
    assert.equal(d.x, x0, "le temps doit être en pause tant que la question est ouverte");
  });

  it("« Avec grand plaisir ! » lance le tuto pas à pas dans la salle de départ", () => {
    const d = startFloors(app, true);
    app.T.dungeonFloorsRender();
    app.doc.querySelector('[data-action="dg-tuto-yes"]').click();
    assert.equal(d.fl.tutoAsk, false, "la fenêtre doit se fermer");
    assert.ok(d.tuto, "le tuto doit être actif après acceptation");
    assert.equal(d.tuto.step, 0);
    tick(app);
    assert.ok(app.doc.querySelector(".dg-tuto"), "pill de tuto absente du viewport");
    assert.ok(app.doc.querySelector(".dg-tuto").textContent.includes("Cours"), "1re étape = bouger");
  });

  it("s'adapte aux actions : bouger/sauter/rouler fait avancer les étapes", () => {
    const d = startFloors(app, true);
    app.T.dungeonFloorsRender();
    app.doc.querySelector('[data-action="dg-tuto-yes"]').click();
    d.holdMoving = 1;
    tick(app);
    assert.ok(d.tuto.step >= 1, "bouger doit valider l'étape 1 (step=" + d.tuto.step + ")");
    d.onGround = true; d.crouch = false; d.rollT = 0; d.chanT = 0;
    app.T.dungeonJumpStart();
    assert.ok(d.tuto.step >= 2, "sauter doit valider l'étape 2 (step=" + d.tuto.step + ")");
    app.T.dungeonRoll();
    assert.ok(d.tuto.step >= 3, "rouler doit valider l'étape 3 (step=" + d.tuto.step + ")");
  });

  it("se termine (fanfare + bandeau), pose le flag persisté et ne revient plus jamais", () => {
    const T = app.T;
    const d = startFloors(app, true);
    app.T.dungeonFloorsRender();
    app.doc.querySelector('[data-action="dg-tuto-yes"]').click();
    T.dgTutoMark("bouge");
    T.dgTutoMark("saute");
    T.dgTutoMark("roule");
    T.dgTutoMark("fiche");
    T.dgTutoMark("combo");
    T.dgTutoMark("sort");
    assert.equal(d.tuto, null, "le tuto doit être terminé");
    assert.equal(T.state().dgTuto, true, "flag persisté");
    assert.ok(app.doc.getElementById("dg-banner"), "bandeau « Tuto terminé » absent");
    assert.ok(app.doc.getElementById("dg-banner").textContent.includes("Tuto terminé"));
    const d2 = startFloors(app, true);
    assert.ok(!d2.tuto, "le tuto ne doit JAMAIS revenir une fois le flag posé");
    assert.ok(!d2.fl.tutoAsk, "plus de question une fois le tuto terminé");
  });

  it("« Pour qui tu me prends ?? » saute le tuto définitivement (flag persisté, plus jamais de question)", () => {
    const T = app.T;
    const d = startFloors(app, true);
    app.T.dungeonFloorsRender();
    app.doc.querySelector('[data-action="dg-tuto-no"]').click();
    assert.equal(d.fl.tutoAsk, false, "la fenêtre doit se fermer");
    assert.ok(!d.tuto, "pas de tuto après refus");
    assert.equal(T.state().dgTuto, true, "flag persisté après refus");
    const d2 = startFloors(app, true);
    assert.ok(!d2.fl.tutoAsk, "plus JAMAIS de question après refus");
    assert.ok(!d2.tuto, "pas de tuto après refus (nouvelle partie)");
  });

  it("un ancien save (tuto d'avant l'opt-in : dgTuto vrai, jamais interrogé) reçoit QUAND MÊME la question", () => {
    closeApp(app);
    app = loadApp({ save: { ...heroState(), dgTuto: true } });
    const T = app.T;
    const d = startFloors(app, true);
    assert.ok(d.fl.tutoAsk, "la question doit s'afficher : elle n'a jamais été posée");
    app.T.dungeonFloorsRender();
    const yes = app.doc.querySelector('[data-action="dg-tuto-yes"]');
    const no = app.doc.querySelector('[data-action="dg-tuto-no"]');
    assert.ok(yes && no, "les deux boutons doivent être affichés");
    no.click();
    assert.ok(!d.tuto, "refus = pas de tuto");
    const d2 = startFloors(app, true);
    assert.ok(!d2.fl.tutoAsk, "après la réponse, plus JAMAIS de question");
  });

  it("un save déjà interrogé (dgTutoAsked) n'est plus jamais questionné", () => {
    closeApp(app);
    app = loadApp({ save: { ...heroState(), dgTuto: true, dgTutoAsked: true } });
    const d = startFloors(app, true);
    assert.ok(!d.fl.tutoAsk, "pas de question : le joueur a déjà répondu non");
    assert.ok(!d.tuto, "pas de tuto");
  });

  it("a dit OUI mais n'a pas terminé le tuto : relance automatique SANS re-poser la question", () => {
    closeApp(app);
    app = loadApp({ save: { ...heroState(), dgTutoAsked: true, dgTutoYes: true } });
    const d = startFloors(app, true);
    assert.ok(!d.fl.tutoAsk, "pas de nouvelle question");
    assert.ok(d.tuto, "le tuto accepté reprend automatiquement");
    assert.equal(d.tuto.step, 0);
  });
});

describe("confort — explications détaillées des sorts", () => {
  let app = null;
  beforeEach(() => { app = loadApp({ save: heroState() }); });
  afterEach(() => closeApp(app));

  it("la fiche de choix de combo affiche deux fiches Z/E avec la description des sorts", () => {
    const d = startFloors(app);
    d.fl.hover = { kind: "combo", idx: 0 };
    const html = app.T.dgFloorHoverHTML(26);
    assert.ok(html.includes("dg-pop-spells"), "bloc fiches Z/E absent de la fiche combo");
    assert.ok(html.includes("dg-pop-spell"), "fiche sort absente");
    const cb = app.T.COMBOS[d.fl.comboSpots[0].id];
    assert.ok(html.includes(cb.name), "nom du combo absent");
    assert.ok(html.includes(app.T.MAGIC_SPELLS[cb.z].desc), "description du sort Z absente");
    assert.ok(html.includes(app.T.MAGIC_SPELLS[cb.e].desc), "description du sort E absente");
  });

  it("l'écran d'aide « Sorts & combos » liste le combo courant, ses sorts, les autres combos et les compétences", () => {
    const html = app.T.dgHelpHTML(true);
    assert.ok(html.includes("Sorts & combos"), "titre de l'aide absent");
    assert.ok(html.includes("Escargot chevalier"), "combo courant absent");
    assert.ok(html.includes("Z — Lancer d’arme renforcé"), "sort Z absent de l'aide");
    assert.ok(html.includes("E — Lame visqueuse"), "sort E absent de l'aide");
    assert.ok(html.includes("Autres combos débloqués"), "section autres combos absente");
    assert.ok(html.includes("Rhinocéros blindé"), "autre combo débloqué absent");
    assert.ok(html.includes("Coup chargé (3 s)"), "cooldown du sort Z d'un autre combo absent");
    assert.ok(html.includes("Peau de pierre (10 s)"), "cooldown du sort E d'un autre combo absent");
    assert.ok(APP_SOURCE.includes("⏳ Recharge : ") && CQ_SOURCE.includes("⏳ Recharge : "), "fiche de la carte combo sans cooldown (web ou app)");
    assert.ok(html.includes("Compétences"), "section compétences absente");
    assert.ok(html.includes("Sève vitale"), "compétence absente de l'aide");
  });

  it("en run, l'aide se reçoit via le bouton ❓/touche H et MET EN PAUSE le temps (comme la carte)", () => {
    const d = startFloors(app);
    tick(app);
    assert.ok(app.doc.querySelector('[data-action="dg-help"]'), "bouton ❓ absent du HUD de run");
    d.entities.push({ t: "slime", x: 5, hp: 5, maxHp: 5, dmg: 1, gold: 1, spd: 1, cd: 0, hurt: 0, waitT: 0 });
    d.fl.locked = true;
    const before = d.entities[0].x;
    d.fl.helpOpen = true;
    app.T.dungeonFloorsRender();
    assert.ok(app.doc.querySelector(".dg-helpover"), "aide non rendue dans le viewport");
    tick(app, 0.05, 10);
    assert.equal(d.entities[0].x, before, "le temps doit être en pause quand l'aide est ouverte");
  });

  it("les deux fichiers (web + app iPhone) portent les fiches Z/E et l'aide", () => {
    for (const [name, src] of [["web", APP_SOURCE], ["app", CQ_SOURCE]]) {
      assert.ok(src.includes("dg-pop-spells"), name + " : fiches Z/E absentes");
      assert.ok(src.includes("dgHelpHTML"), name + " : écran d'aide absent");
      assert.ok(src.includes('data-action="dg-help"'), name + " : bouton d'aide en run absent");
      assert.ok(src.includes("soundFanfare"), name + " : fanfare absente");
      assert.ok(src.includes("dgGoldBanner"), name + " : bandeau doré absent");
      assert.ok(src.includes("dgConfettiHTML"), name + " : confettis absents");
      assert.ok(src.includes("dgTutoStart"), name + " : tuto absent");
    }
    assert.ok(CQ_SOURCE.includes("dgAbLongPress"), "app : long-press des sorts absent");
    assert.ok(CQ_SOURCE.includes('data-view="dghelp"'), "app : tuile menu Sorts & combos absente");
  });
});

describe("confort — ressenti de récompense", () => {
  let app = null;
  beforeEach(() => { app = loadApp({ save: heroState() }); });
  afterEach(() => closeApp(app));

  it("progression visible : prochaine compétence à X kills, prochain slot à Y niveaux", () => {
    const s = app.T.state();
    app.T.setState({ ...s, dungeon: { ...s.dungeon, kills: 45 } });
    const html = app.T.dgNextUnlockHTML();
    assert.ok(html.includes("Sève vitale"), "nom de la prochaine compétence absent");
    assert.ok(html.includes("50 kills"), "seuil kills absent");
    assert.ok(html.includes("5 restants"), "kills restants absents");
    assert.ok(html.includes("niveau 2"), "prochain slot (niveau 2) absent");
    const s2 = app.T.state();
    app.T.setState({ ...s2, dungeon: { ...s2.dungeon, kills: 500 } });
    const html2 = app.T.dgNextUnlockHTML();
    assert.ok(!html2.includes("kills ("), "toutes les compétences sont débloquées : plus de compteur kills");
  });

  it("déblocage de compétence en cours de run = fanfare + bandeau doré", () => {
    const T = app.T;
    const d = startFloors(app);
    const s = T.state();
    T.setState({ ...s, dungeon: { ...s.dungeon, kills: 60 } });
    d.knownSkills = [];
    T.dgCheckSkillUnlocks();
    const b = app.doc.getElementById("dg-banner");
    assert.ok(b, "bandeau doré absent après déblocage");
    assert.ok(b.textContent.includes("Compétence débloquée"), "texte du bandeau incorrect");
    assert.ok(d.knownSkills.includes("vitalite"), "competences connues non mises a jour");
  });

  it("écran de fin festif : confettis + récompenses qui apparaissent + progression", () => {
    const d = app.T.dg();
    d.mode = "floors";
    app.T.state().dungeon.lastResult = { rooms: 4, floors: 1, gold: 30, kills: 12, retreat: true, xp: 20 };
    d.lastResult = { rooms: 4, floors: 1, gold: 30, kills: 12, retreat: true, xp: 20 };
    const html = app.T.dgEndScreenHTML();
    assert.ok(html.includes("dg-festif"), "classe festive absente");
    assert.ok(html.includes("dg-confetti"), "confettis absents");
    assert.ok(html.includes("dg-end-next"), "progression visible absente de l'écran de fin");
  });

  it("la fanfare et le bandeau sont jouables sans erreur", () => {
    app.T.soundFanfare();
    app.T.dgGoldBanner("🏆", "Test", "sous-titre");
    const b = app.doc.getElementById("dg-banner");
    assert.ok(b, "bandeau non inséré");
    assert.ok(b.textContent.includes("Test"));
  });
});
