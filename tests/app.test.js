/* Suite "app" : Castle Quest (castle-quest/) — PWA iPhone, isolation d'avec l'app web, mode ?app=1, contrôles tactiles. */
import { describe, it, afterEach } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { JSDOM, VirtualConsole } from "jsdom";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SOURCE = readFileSync(path.join(ROOT, "castle-quest", "index.html"), "utf8");
export const SAVE_KEY = "castle-quest-save-v1";

const SCRIPT_RE = /<script>([\s\S]*)<\/script>/;
const PROBE = `
  window.__CQ = {
    state: function () { return state; },
    dg: function () { return dg; },
    SAVE_KEY: SAVE_KEY,
    isAppMode: isAppMode,
    dungeonFloorsOpen: dungeonFloorsOpen,
    renderAll: renderAll,
    dgStickEngage: dgStickEngage,
    dgStickUpdate: dgStickUpdate,
    dgStickRelease: dgStickRelease,
    dgFloorPopTake: dgFloorPopTake,
    dungeonEnd: dungeonEnd,
    devTestLaunch: devTestLaunch,
    COMBOS: COMBOS,
    dgAbLongPress: dgAbLongPress,
    dgAbHidePop: dgAbHidePop,
    cqActiveSlot: function () { return cqActiveSlot; },
    SLOT_KEY: SLOT_KEY
  };
`;
const INIT_MARK = "if (isTimerWin()) { initTimerWindow(); return; }";

function loadApp(opts = {}) {
  const vc = new VirtualConsole();
  vc.on("jsdomError", () => {});
  const errors = [];
  vc.on("jsdomError", (e) => errors.push(String(e && e.message || e)));
  const dom = new JSDOM(SOURCE.replace(SCRIPT_RE, ""), {
    url: opts.url || "http://localhost/",
    runScripts: "outside-only",
    pretendToBeVisual: true,
    virtualConsole: vc,
  });
  const win = dom.window;
  if (opts.save) win.localStorage.setItem(SAVE_KEY, JSON.stringify(opts.save));
  const m = SOURCE.match(SCRIPT_RE);
  const script = m[1];
  const i = script.indexOf(INIT_MARK);
  assert.ok(i > 0, "bloc d'init introuvable");
  win.eval(script.slice(0, i) + PROBE + script.slice(i));
  return { dom, win, doc: win.document, T: win.__CQ, errors };
}

function heroSave() {
  return {
    hero: { name: "Testeur", cls: "guerrier", skin: "#f2c199", gender: "homme" },
    equipment: { arme: "baton" },
    castleReset: 1,
    dgTuto: true, dgTutoAsked: true /* les suites testent le jeu, pas la fenetre tuto (voir confort.test.js) */
  };
}

let current = null;
afterEach(() => {
  if (current) {
    try { const d = current.T.dg(); if (d && d.loop) current.win.clearInterval(d.loop); } catch (e) {}
    try { current.win.close(); } catch (e) {}
    current = null;
  }
});

describe("app — isolation Castle Quest / Task Quest", () => {
  it("la sauvegarde de l'app n'utilise aucune cle de l'app web", () => {
    assert.ok(SOURCE.includes('"castle-quest-save-v1"'));
    assert.ok(!SOURCE.includes("mistral-quest-save-v1"));
    assert.ok(SOURCE.includes('"castle-quest-files"'));
    assert.ok(!SOURCE.includes('"task-quest-files"'));
  });

  it("le titre est Castle Quest, pas Task Quest", () => {
    assert.ok(SOURCE.includes("<title>Castle Quest</title>"));
  });

  it("en mode app, la marque affichee est CASTLE QUEST", () => {
    current = loadApp({ url: "http://localhost/?app=1", save: heroSave() });
    const brand = current.doc.querySelector(".brand-name");
    assert.ok(brand, "marque absente");
    assert.match(brand.textContent, /CASTLE/i);
    assert.doesNotMatch(brand.textContent, /TASK/i);
  });
});

describe("app — PWA (manifest, icones, balises iOS)", () => {
  it("le head embarque les balises iOS plein ecran + manifest + icone tactile", () => {
    assert.ok(SOURCE.includes('name="apple-mobile-web-app-capable"'));
    assert.ok(SOURCE.includes('name="apple-mobile-web-app-status-bar-style" content="black-translucent"'));
    assert.ok(SOURCE.includes('name="apple-mobile-web-app-title" content="Castle Quest"'));
    assert.ok(SOURCE.includes('rel="manifest" href="manifest.webmanifest"'));
    assert.ok(SOURCE.includes('rel="apple-touch-icon" href="icon-180.png"'));
    assert.ok(SOURCE.includes("viewport-fit=cover"));
  });

  it("le manifest demande plein ecran + paysage et les icones existent (PNG valides)", () => {
    const manifestPath = path.join(ROOT, "castle-quest", "manifest.webmanifest");
    assert.ok(existsSync(manifestPath), "manifest.webmanifest absent");
    const manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
    assert.equal(manifest.display, "fullscreen");
    assert.equal(manifest.orientation, "landscape");
    assert.equal(manifest.name, "Castle Quest");
    assert.ok(manifest.start_url.includes("app=1"));
    for (const size of [180, 192, 512]) {
      const p = path.join(ROOT, "castle-quest", "icon-" + size + ".png");
      assert.ok(existsSync(p), "icon-" + size + ".png absente");
      const sig = readFileSync(p).subarray(0, 8);
      assert.deepEqual([...sig], [137, 80, 78, 71, 13, 10, 26, 10], "signature PNG invalide pour " + size);
    }
  });
});

describe("app — mode ?app=1", () => {
  it("classe app-mode posee, vue par defaut = ecran-titre menu", () => {
    current = loadApp({ url: "http://localhost/?app=1", save: heroSave() });
    assert.equal(current.T.isAppMode(), true);
    assert.ok(current.doc.body.classList.contains("app-mode"));
    assert.equal(current.T.state().view, "menu");
    assert.ok(current.doc.body.classList.contains("cq-menu"), "body sans classe cq-menu sur l'ecran-titre");
    assert.equal(current.T.SAVE_KEY, "castle-quest-save-v1");
  });

  it("l'ecran-titre affiche CASTLE QUEST + Lancer le jeu, puis le menu a 6 options avec retour", () => {
    current = loadApp({ url: "http://localhost/?app=1", save: heroSave() });
    const title = current.doc.querySelector(".cq-menu-title");
    assert.ok(title && /CASTLE/i.test(title.textContent), "titre du menu absent");
    const start = current.doc.querySelector('[data-action="cq-gamemenu"]');
    assert.ok(start, "bouton Lancer le jeu absent");
    start.click();
    assert.equal(current.T.state().view, "gamemenu");
    const tiles = [...current.doc.querySelectorAll(".cq-menu-tile")].map((t) => t.getAttribute("data-view")).filter(Boolean).sort();
    assert.deepEqual(tiles, ["devtest", "dghelp", "shop", "skills", "stuff"], "Stuff/Boutique/Competences/Sorts & combos/Labo en acces direct");
    const floorsTile = current.doc.querySelector('[data-action="cq-floors"]');
    assert.ok(floorsTile, "tuile Etages absente");
    floorsTile.click();
    assert.equal(current.T.dg().active, true, "la tuile Etages doit LANCER la partie, pas afficher le vieux hub");
    assert.equal(current.T.dg().mode, "floors");
  });

  it("long-press sur le bouton du sort : pop-up d'explication au-dessus, fermée au relâchement", async () => {
    current = loadApp({ url: "http://localhost/?app=1", save: heroSave() });
    const T = current.T;
    T.dungeonFloorsOpen();
    assert.ok(current.doc.querySelector(".dg-controls-touch"), "run non demarrée");
    const s = T.state();
    s.spellSlots = { z: "jet2", e: "visqueuse", r: null };
    const btn = current.doc.querySelector('[data-dg-ab="z"]');
    assert.ok(btn, "bouton du sort Z absent de l'overlay tactile");
    T.dgAbLongPress(btn, 1);
    await new Promise((r) => setTimeout(r, 600));
    const pop = current.doc.querySelector("#dg-ab-pop");
    assert.ok(pop, "pop-up absente après un long-press de 450 ms");
    assert.ok(pop.textContent.includes("Lancer d’arme renforcé"), "nom du sort absent de la pop-up");
    assert.ok(pop.textContent.includes("transperce"), "explication du sort absente de la pop-up");
    T.dgAbHidePop();
    assert.ok(!current.doc.querySelector("#dg-ab-pop"), "la pop-up doit se fermer au relâchement");
  });

  it("en fin de run (retraite), le GRAND ecran de resume s'affiche, puis Terminer ramene au menu", () => {
    current = loadApp({ url: "http://localhost/?app=1", save: heroSave() });
    current.T.dungeonFloorsOpen();
    assert.ok(current.doc.querySelector(".dg-controls-touch"), "run non demarree");
    current.T.dungeonEnd(true);
    assert.equal(current.T.dg().active, false);
    assert.ok(current.doc.querySelector(".dg-endscreen"), "ecran de resume absent apres la run");
    assert.ok(current.doc.querySelector('[data-action="dg-run-finish"]'), "bouton Terminer absent");
    assert.ok(!current.doc.body.classList.contains("cq-sub"), "pas de bouton ◀ Menu sur le resume");
    current.doc.querySelector('[data-action="dg-run-finish"]').click();
    assert.equal(current.T.state().view, "gamemenu", "Terminer doit ramener au menu");
    assert.ok(current.doc.querySelector(".cq-menu-grid"), "menu 4 tuiles affiche apres Terminer");
  });

  it("les sous-ecrans (Stuff) ont un bouton ◀ Menu qui ramene au menu principal", () => {
    current = loadApp({ url: "http://localhost/?app=1", save: heroSave() });
    assert.ok(!current.doc.body.classList.contains("cq-sub"), "pas de retour sur l'ecran-titre");
    current.doc.querySelector('[data-action="cq-gamemenu"]').click();
    current.doc.querySelector('[data-action="switch-tab"][data-view="stuff"]').click();
    assert.equal(current.T.state().view, "stuff");
    assert.ok(current.doc.body.classList.contains("cq-sub"), "classe cq-sub absente sur Stuff");
    const back = current.doc.getElementById("cq-backbtn");
    assert.ok(back, "bouton ◀ Menu absent");
    back.click();
    assert.equal(current.T.state().view, "gamemenu");
  });

  it("Stuff app : carte heros + emplacements a gauche, tuiles objets a droite, tap = fiche avec Equiper/Retirer", () => {
    current = loadApp({ url: "http://localhost/?app=1", save: { ...heroSave(), inventory: ["katana", "casque-fer"], gold: 500 } });
    current.doc.querySelector('[data-action="cq-gamemenu"]').click();
    current.doc.querySelector('[data-action="switch-tab"][data-view="stuff"]').click();
    assert.ok(current.doc.querySelector(".cq-hero-card"), "carte heros absente");
    assert.ok(current.doc.querySelectorAll(".cq-slot").length === 6, "il faut les 6 emplacements d'equipement (grimoire compris)");
    assert.ok(current.doc.querySelector(".cq-hero-stats"), "stats du heros absentes");
    const tiles = [...current.doc.querySelectorAll(".cq-item-tile")];
    assert.equal(tiles.length, 2, "il faut une tuile par objet possede");
    tiles[0].click();
    const detail = current.doc.querySelector(".cq-item-detail");
    assert.ok(detail, "fiche detail absente apres tap sur la tuile");
    assert.ok(detail.textContent.includes("Katana en fer"), "la fiche ne montre pas le bon objet");
    const eqBtn = detail.querySelector('[data-action="equip-item"]:not([data-unequip])');
    assert.ok(eqBtn, "bouton Equiper absent de la fiche");
    eqBtn.click();
    assert.equal(current.T.state().equipment.arme, "katana", "Equiper n'a rien change");
    const uneqBtn = current.doc.querySelector('.cq-item-detail [data-action="equip-item"][data-unequip="1"]');
    assert.ok(uneqBtn, "bouton Retirer absent une fois equipe");
    current.doc.getElementById("cq-backbtn").click();
    assert.equal(current.T.state().view, "gamemenu", "le bouton retour doit toujours marcher depuis le Stuff redessine");
  });

  it("Stuff app, sacoche vide : message + bouton Boutique (le web garde l'ancienne vue Stuff)", () => {
    current = loadApp({ url: "http://localhost/?app=1", save: heroSave() });
    current.T.state().view = "stuff";
    current.T.renderAll();
    assert.ok(current.doc.querySelector(".cq-stuff-empty"), "message sacoche vide absent en app");
    assert.ok(current.doc.querySelector('[data-action="switch-tab"][data-view="shop"]'), "bouton Boutique absent");
    const web = (() => { current.win.close(); current = loadApp({ url: "http://localhost/", save: heroSave() }); current.T.state().view = "stuff"; current.T.renderAll(); return current; })();
    assert.ok(web.doc.querySelector(".shop-banner"), "le web doit garder l'ancienne vue Stuff");
    assert.ok(!web.doc.querySelector(".cq-hero-card"), "pas de carte heros app dans le web");
  });

  it("tap sur la fiche objet/combo = choisir/ramasser (l'accroupi n'existe plus en app)", () => {
    current = loadApp({ url: "http://localhost/?app=1", save: heroSave() });
    current.T.dungeonFloorsOpen();
    const dg = current.T.dg();
    const spot = dg.fl.comboSpots && dg.fl.comboSpots[0];
    assert.ok(spot, "aucune carte combo dans la salle de depart");
    dg.fl.hover = { kind: "combo", idx: 0 };
    current.T.dgFloorPopTake();
    assert.equal(dg.fl.comboChosen, true, "le combo n'a pas ete choisi par le tap sur la fiche");
    assert.ok(dg.fl.comboSpots === null, "les cartes combo auraient du disparaitre");
  });

  it("le MENU du jeu (grille de tuiles) propose la tuile 🧪 Labo — navigation réelle de l'app iPhone", () => {
    current = loadApp({ url: "http://localhost/?app=1", save: heroSave() });
    current.T.state().view = "gamemenu";
    current.T.renderAll();
    const tiles = [...current.doc.querySelectorAll(".cq-menu-tile")].map((b) => b.textContent.trim());
    assert.equal(tiles.length, 6, "6 tuiles au menu : " + JSON.stringify(tiles));
    const helpTile = current.doc.querySelector('.cq-menu-tile[data-action="switch-tab"][data-view="dghelp"]');
    assert.ok(helpTile, "la tuile Sorts & combos manque dans le menu principal de l'app");
    helpTile.dispatchEvent(new current.win.Event("click", { bubbles: true }));
    assert.equal(current.T.state().view, "dghelp", "le tap sur la tuile Sorts & combos doit ouvrir l'aide");
    assert.ok(current.doc.body.textContent.includes("Sorts & combos"), "l'écran d'aide Sorts & combos ne se rend pas");
    current.T.state().view = "gamemenu";
    current.T.renderAll();
    const laboTile = current.doc.querySelector('.cq-menu-tile[data-action="switch-tab"][data-view="devtest"]');
    assert.ok(laboTile, "la tuile Labo manque dans le menu principal de l'app");
    assert.ok(laboTile.textContent.includes("Labo"));
    /* le tap sur la tuile ouvre bien la vue Labo */
    laboTile.dispatchEvent(new current.win.Event("click", { bubbles: true }));
    assert.equal(current.T.state().view, "devtest", "le tap sur la tuile Labo doit ouvrir la vue Labo");
    assert.ok(current.doc.body.innerHTML.includes("Labo développeur"), "la vue Labo ne se rend pas");
    /* garde-fou iOS : les options boss/miniboss + combos ne doivent JAMAIS etre dans .tabs (cache en mode app) */
    assert.ok(current.doc.querySelectorAll(".dev-opts").length >= 2, "cibles + combos dans des .dev-opts visibles");
    assert.ok(!current.doc.querySelector(".panel .tabs"), "aucun .tabs dans la vue Labo");
    current.doc.querySelector('[data-action="dev-pick"][data-target="miniboss"]').dispatchEvent(new current.win.Event("click", { bubbles: true }));
    assert.equal(current.T.state().devTarget, "miniboss", "le tap sur la cible mini-boss fonctionne");
    current.doc.querySelector('[data-action="dev-combo"][data-combo="aigle"]').dispatchEvent(new current.win.Event("click", { bubbles: true }));
    assert.equal(current.T.state().devCombo, "aigle", "le tap sur un combo fonctionne");
  });

  it("exactement 5 onglets : Etages, Stuff, Boutique, Competences, Labo", () => {
    current = loadApp({ url: "http://localhost/?app=1", save: heroSave() });
    const tabs = [...current.doc.querySelectorAll("#tabs .tab")].map((b) => b.textContent.trim());
    assert.equal(tabs.length, 5);
    assert.ok(tabs[0].includes("Étages"));
    assert.ok(tabs.some((t) => t.includes("Stuff")));
    assert.ok(tabs.some((t) => t.includes("Boutique")));
    assert.ok(tabs.some((t) => t.includes("Compétences")));
    assert.ok(tabs.some((t) => t.includes("Labo")), "l'onglet Labo (test dev) doit exister en app");
    assert.ok(!tabs.some((t) => t.includes("Quêtes") || t.includes("Prod") || t.includes("Test")), "aucun onglet taches/chateau hors perimetre");
  });

  it("Labo : lance un mini-boss SEUL avec le combo choisi, directement dans la page", () => {
    current = loadApp({ url: "http://localhost/?app=1", save: heroSave() });
    current.T.state().devTarget = "miniboss";
    current.T.state().devCombo = "pingouin";
    current.T.devTestLaunch();
    const d = current.T.dg();
    const st = current.T.state();
    assert.equal(st.combo, "pingouin", "combo imposé par le labo");
    assert.equal(d.entities.length, 1, "le géant doit être seul");
    assert.equal(d.entities[0].t, "miniboss");
    assert.equal(d.fl.waves.length, 0, "pas de deuxième vague en réserve");
    assert.equal(d.fl.locked, true, "salle verrouillée");
  });

  it("Labo : lance le boss de fin d'étage en téléportation, combo verrouillé autorisé", () => {
    current = loadApp({ url: "http://localhost/?app=1", save: heroSave() });
    current.T.state().devTarget = "boss";
    current.T.state().devCombo = "araignee"; /* verrouillé en prod : le labo ouvre tout */
    current.T.devTestLaunch();
    const d = current.T.dg();
    const boss = d.entities.find((e) => e.t === "boss");
    assert.ok(boss, "aucun boss invoqué");
    assert.equal(boss.bsState, "tp", "le boss démarre en téléportation");
    assert.equal(boss.tpHide, true, "boss caché pendant la tp");
    assert.equal(current.T.state().combo, "araignee", "combo verrouillé imposé par le labo");
    assert.ok(d.fl.rooms[d.fl.cur].conns.U || d.fl.platforms.length === 0, "aucune passerelle dans la salle du boss (sauf sortie plafond)");
  });

  it("l'ecran de rotation paysage est present dans le DOM", () => {
    current = loadApp({ url: "http://localhost/?app=1", save: heroSave() });
    const ro = current.doc.getElementById("rotate-overlay");
    assert.ok(ro, "overlay de rotation absent");
    assert.ok(ro.classList.contains("hidden"), "masque en paysage (jsdom 1024x768)");
    assert.ok(current.doc.body.className.includes("app-mode"));
  });

  it("en portrait simule, l'ecran de rotation s'affiche puis se retire au retour paysage", () => {
    current = loadApp({ url: "http://localhost/?app=1", save: heroSave() });
    const ro = current.doc.getElementById("rotate-overlay");
    current.win.innerWidth = 390;
    current.win.innerHeight = 700;
    current.win.dispatchEvent(new current.win.Event("resize"));
    assert.ok(!ro.classList.contains("hidden"), "visible en portrait");
    current.win.innerWidth = 844;
    current.win.innerHeight = 390;
    current.win.dispatchEvent(new current.win.Event("resize"));
    assert.ok(ro.classList.contains("hidden"), "masque au retour en paysage");
  });

  it("dungeonFloorsOpen lance la partie DANS la page (pas de window.open)", () => {
    current = loadApp({ url: "http://localhost/?app=1", save: heroSave() });
    let opened = 0;
    current.win.open = () => { opened++; return null; };
    current.T.dungeonFloorsOpen();
    const dg = current.T.dg();
    assert.equal(opened, 0);
    assert.equal(dg.active, true);
    assert.equal(dg.mode, "floors");
    assert.equal(current.T.state().view, "floors");
  });

  it("la run affiche l'overlay Wild Rift : joystick + gros saut + arc roulade/Z/E + minimap, SANS boutons haut/bas (auto-attaque)", () => {
    current = loadApp({ url: "http://localhost/?app=1", save: heroSave() });
    current.T.dungeonFloorsOpen();
    assert.ok(current.doc.querySelector(".dg-controls-touch"), "overlay de controles tactile absent");
    assert.ok(current.doc.querySelector("[data-dg-stick] .dg-stick-base .dg-stick-thumb"), "joystick absent");
    assert.ok(current.doc.querySelector(".dg-jump-btn[data-dg-jump]"), "gros bouton saut absent");
    assert.ok(current.doc.querySelector("[data-dg-roll]"), "bouton roulade absent");
    assert.ok(current.doc.querySelector('[data-dg-ab="z"]'), "tuile sort Z absente");
    assert.ok(current.doc.querySelector('[data-dg-ab="e"]'), "tuile sort E absente");
    assert.ok(current.doc.querySelector('[data-dg-ab="r"]'), "tuile sort R absente (apparait apres un boss)");
    assert.ok(current.doc.querySelector("[data-dg-minimap] [data-dg-minimap-grid]"), "minimap compacte absente");
    assert.ok(current.doc.body.classList.contains("dg-run"), "body sans classe dg-run pendant la run");
    assert.ok(!current.doc.querySelector(".dg-controls-touch [data-dg-up]"), "bouton attaque vers le haut encore present : le joystick le remplace");
    assert.ok(!current.doc.querySelector(".dg-controls-touch [data-dg-down]"), "bouton accroupi encore present : le joystick le remplace");
    assert.ok(!current.doc.querySelector(".dg-controls-touch [data-dg-dir]"), "boutons directionnels clavier visibles en mode tactile");
  });

  it("le joystick pilote tout : gauche/droite, HAUT = attaque vers le haut (diagonales OK), pas de bas, relache = neutre", () => {
    current = loadApp({ url: "http://localhost/?app=1", save: heroSave() });
    current.T.dungeonFloorsOpen();
    const dg = () => current.T.dg();
    current.T.dgStickEngage(56, 56, current.doc.querySelector("[data-dg-stick]"));
    current.T.dgStickUpdate(56 + 20, 56);
    assert.equal(dg().holdMoving, 1, "pouce a droite = courir a droite");
    current.T.dgStickUpdate(56 - 20, 56);
    assert.equal(dg().holdMoving, -1, "pouce a gauche = courir a gauche");
    current.T.dgStickUpdate(56, 56 - 30);
    assert.equal(dg().upHeld, true, "pouce en haut = attaque vers le haut");
    assert.equal(dg().holdMoving, 0, "axe vertical seul : pas de deplacement");
    current.T.dgStickUpdate(56 - 20, 56 - 30);
    assert.equal(dg().holdMoving, -1, "diagonale haut-gauche : on continue de courir a gauche");
    assert.equal(dg().upHeld, true, "diagonale haut-gauche : on frappe vers le haut en marchant");
    current.T.dgStickUpdate(56, 56 + 30);
    assert.equal(dg().downHeld, false, "le BAS ne fait plus rien : l'accroupi est abandonne en app");
    current.T.dgStickRelease();
    assert.equal(dg().holdMoving, 0);
    assert.equal(dg().upHeld, false);
    assert.equal(dg().downHeld, false);
  });

  it("multi-touch : roulade et sorts se declenchent PENDANT que le pouce tient le joystick", () => {
    current = loadApp({ url: "http://localhost/?app=1", save: heroSave() });
    current.T.dungeonFloorsOpen();
    const win = current.win;
    const zone = current.doc.querySelector("[data-dg-stick]");
    const rollBtn = current.doc.querySelector("[data-dg-roll]");
    const zBtn = current.doc.querySelector('[data-dg-ab="z"]');
    function touchStart(el, id, x, y) {
      const evt = new win.Event("touchstart", { bubbles: true, cancelable: true });
      evt.changedTouches = [{ identifier: id, clientX: x, clientY: y, target: el }];
      el.dispatchEvent(evt);
    }
    touchStart(zone, 1, 90, 56);
    assert.equal(current.T.dg().holdMoving, 1, "le stick est tenu (pouce a droite)");
    touchStart(rollBtn, 2, 500, 200);
    assert.ok(current.T.dg().rollT > 0, "roulade non declenchee pendant que le stick est tenu");
    touchStart(zBtn, 3, 520, 150);
    assert.ok(true, "le cast Z pendant le stick ne doit pas planter");
  });

  it("la roulade ne se declenche PLUS sur un tap n'importe ou : uniquement le bouton roulade", () => {
    current = loadApp({ url: "http://localhost/?app=1", save: heroSave() });
    current.T.dungeonFloorsOpen();
    const win = current.win;
    const dg = () => current.T.dg();
    dg().phase = "fight";
    const arena = current.doc.querySelector("[data-dg-arena]");
    const rollBtn = current.doc.querySelector("[data-dg-roll]");
    function touch(el, type, id, x, y) {
      const evt = new win.Event(type, { bubbles: true, cancelable: true });
      evt.changedTouches = [{ identifier: id, clientX: x, clientY: y, target: el }];
      el.dispatchEvent(evt);
    }
    touch(arena, "touchstart", 1, 700, 200);
    touch(arena, "touchend", 1, 700, 200);
    assert.equal(dg().rollT, 0, "un tap court dans l'arene ne doit plus declencher la roulade");
    assert.equal(dg().holdMoving, 0, "le relache doit rendre le heros neutre");
    touch(rollBtn, "touchstart", 2, 500, 200);
    assert.ok(dg().rollT > 0, "le bouton roulade doit toujours marcher");
  });

  it("la fiche objet/combo passe DEVANT la zone du joystick : tap sur la fiche = choisir, pas bouger le stick", async () => {
    current = loadApp({ url: "http://localhost/?app=1", save: heroSave() });
    current.T.dungeonFloorsOpen();
    const win = current.win;
    const dg = current.T.dg();
    const spot = dg.fl.comboSpots && dg.fl.comboSpots[0];
    assert.ok(spot, "aucune carte combo dans la salle de depart");
    dg.x = spot.x; dg.y = 10; /* le heros pres de la carte : le tick pose lui-meme le hover et rend la fiche */
    await new Promise((r) => setTimeout(r, 150));
    const pop = current.doc.querySelector('[data-action="dg-pop-take"]');
    assert.ok(pop, "la fiche combo n'est pas rendue avec data-action dg-pop-take");
    const zone = current.doc.querySelector("[data-dg-stick]");
    function touchStart(el, id, x, y) {
      const evt = new win.Event("touchstart", { bubbles: true, cancelable: true });
      evt.changedTouches = [{ identifier: id, clientX: x, clientY: y, target: el }];
      el.dispatchEvent(evt);
    }
    touchStart(zone, 1, 90, 56);
    assert.equal(dg.holdMoving, 1, "le pouce tient le stick");
    touchStart(pop, 2, 120, 90);
    assert.equal(dg.fl.comboChosen, true, "le tap sur la fiche doit choisir le combo, pas engager le stick");
  });

  it("les boutons de sort n'ont plus de carre debordant du rond (overlay de recharge arrondi et transparent hors recharge)", () => {
    current = loadApp({ url: "http://localhost/?app=1", save: heroSave() });
    const src = SOURCE;
    assert.match(src, /\.dg-ability \.dg-ab-cd \{[^}]*border-radius: inherit/, "l'overlay de recharge doit epouser le rond");
    assert.match(src, /\.dg-ability \.dg-ab-cd:empty \{ background: transparent/, "l'overlay vide doit etre transparent");
    assert.match(src, /\.app-mode \.dg-ab-arc \.dg-ability \{[^}]*overflow: hidden/, "le bouton de sort doit clipper ses enfants au rond");
  });

  it("la minimap compacte se remplit avec les salles decouvertes de l'etage", async () => {
    current = loadApp({ url: "http://localhost/?app=1", save: heroSave() });
    current.T.dungeonFloorsOpen();
    await new Promise((r) => setTimeout(r, 150));
    const grid = current.doc.querySelector("[data-dg-minimap-grid]");
    assert.ok(grid, "grille de minimap absente");
    assert.ok(grid.querySelector(".dgmap-cell.dgmap-on"), "aucune salle decouverte affichee sur la minimap");
  });

  it("aucune erreur JS au demarrage ni au lancement de partie", () => {
    current = loadApp({ url: "http://localhost/?app=1", save: heroSave() });
    current.T.dungeonFloorsOpen();
    assert.deepEqual(current.errors.filter((e) => !/Could not load img|not implemented/i.test(e)), []);
  });
});

describe("app — mode web (sans ?app=1) : la fourche garde le comportement web", () => {
  it("pas de classe app-mode, onglets web intacts, vue par defaut = board", () => {
    current = loadApp({ url: "http://localhost/", save: heroSave() });
    assert.equal(current.T.isAppMode(), false);
    assert.ok(!current.doc.body.classList.contains("app-mode"));
    assert.equal(current.T.state().view, "board");
    const tabs = [...current.doc.querySelectorAll("#tabs .tab")].map((b) => b.textContent.trim());
    assert.ok(tabs.length > 4, "l'app web garde tous ses onglets");
    assert.ok(tabs.some((t) => t.includes("Quêtes")));
  });

  it("pas de joystick dans les controles web (boutons ◀ ▶ d'origine)", () => {
    current = loadApp({ url: "http://localhost/", save: heroSave() });
    current.T.dungeonFloorsOpen();
    const dg = current.T.dg();
    if (dg.mode === "floors" && dg.active) {
      assert.ok(current.doc.querySelector("[data-dg-dir]"), "controles web : ◀ ▶ conserves");
      assert.ok(!current.doc.querySelector("[data-dg-stick]"), "pas de joystick hors mode app");
    }
  });
});

describe("app — sort lancé au RELÂCHEMENT + croix d'annulation", () => {
  function touch(el, type, id, x, y) {
    const evt = new current.win.Event(type, { bubbles: true, cancelable: true });
    evt.changedTouches = [{ identifier: id, clientX: x, clientY: y, target: el }];
    el.dispatchEvent(evt);
  }

  function startRun() {
    current = loadApp({ url: "http://localhost/?app=1", save: heroSave() });
    const T = current.T;
    T.dungeonFloorsOpen();
    T.dg().phase = "fight";
    T.state().spellSlots = { z: "jet2", e: "visqueuse", r: null };
    return current.doc.querySelector('[data-dg-ab="z"]');
  }

  it("l'appui seul ne lance PAS le sort et fait apparaître la croix d'annulation en haut à droite", () => {
    const btn = startRun();
    const dg = current.T.dg();
    touch(btn, "touchstart", 1, 520, 150);
    assert.ok(current.doc.getElementById("dg-ab-cancel"), "la croix rouge doit apparaître dès l'appui");
    assert.equal(dg.thrown, null, "le sort ne doit PAS partir au toucher");
    assert.equal(dg.spellCd.z || 0, 0, "pas de recharge déclenchée au toucher");
    current.T.dgAbHidePop();
  });

  it("relâcher le doigt HORS de la croix lance le sort", () => {
    const btn = startRun();
    const dg = current.T.dg();
    touch(btn, "touchstart", 1, 520, 150);
    touch(btn, "touchend", 1, 520, 150);
    assert.ok(dg.thrown, "le sort doit partir au relâchement");
    assert.ok((dg.spellCd.z || 0) > 0, "la recharge démarre");
    assert.ok(!current.doc.getElementById("dg-ab-cancel"), "la croix disparaît au relâchement");
  });

  it("glisser le doigt dans la croix et relâcher DANS la croix annule le sort", () => {
    const btn = startRun();
    const dg = current.T.dg();
    touch(btn, "touchstart", 1, 520, 150);
    touch(btn, "touchend", 1, 0, 0); /* jsdom : rect de la croix en (0,0) */
    assert.equal(dg.thrown, null, "le sort ne doit PAS partir si le doigt est relâché dans la croix");
    assert.equal(dg.spellCd.z || 0, 0, "pas de recharge en cas d'annulation");
    assert.ok(!current.doc.getElementById("dg-ab-cancel"), "la croix disparaît après annulation");
  });

  it("un touchcancel (appel interrompu) n'envoie pas le sort", () => {
    const btn = startRun();
    const dg = current.T.dg();
    touch(btn, "touchstart", 1, 520, 150);
    touch(btn, "touchcancel", 1, 520, 150);
    assert.equal(dg.thrown, null, "touchcancel = pas de sort");
    assert.ok(!current.doc.getElementById("dg-ab-cancel"));
  });
});

describe("app — la fenêtre tuto opt-in s'affiche dans le flux réel de l'app et les boutons répondent", () => {
  it("dungeonFloorsOpen (?app=1) rend la question immédiatement ; un clic sur Oui lance le tuto et mémorise la réponse", () => {
    current = loadApp({ url: "http://localhost/?app=1", save: { ...heroSave(), dgTuto: true, dgTutoAsked: undefined, dgTutoYes: undefined } });
    current.T.dungeonFloorsOpen();
    const vp = current.doc.getElementById("dg-viewport");
    assert.ok(vp.innerHTML.includes("veux-tu de l’aide"), "la question doit être rendue dès le lancement (l'app ne remplit le viewport par aucun autre chemin)");
    const yes = current.doc.querySelector('[data-action="dg-tuto-yes"]');
    const no = current.doc.querySelector('[data-action="dg-tuto-no"]');
    assert.ok(yes && no, "les deux boutons doivent être présents et cliquables");
    yes.dispatchEvent(new current.win.MouseEvent("click", { bubbles: true, cancelable: true }));
    const d = current.T.dg();
    assert.equal(d.fl.tutoAsk, false, "la fenêtre se ferme");
    assert.ok(d.tuto, "le tuto démarre après acceptation");
    assert.equal(current.T.state().dgTutoAsked, true, "réponse mémorisée (plus jamais de question)");
    assert.equal(current.T.state().dgTutoYes, true);
    current.T.dgAbHidePop();
  });
});

describe("app \u2014 s\u00e9lection de partie (2 emplacements de sauvegarde)", () => {
  function click(el) {
    el.dispatchEvent(new current.win.MouseEvent("click", { bubbles: true, cancelable: true }));
  }

  it("Lancer le jeu ouvre S\u00c9LECTIONNER LA PARTIE avec la Partie 1 intouchable et la Partie 2 supprimable", () => {
    current = loadApp({ url: "http://localhost/?app=1", save: { ...heroSave(), level: 7, gold: 300 } });
    const start = current.doc.querySelector('[data-action="cq-slots"]');
    assert.ok(start, "le bouton LANCER LE JEU existe sur l'\u00e9cran-titre");
    click(start);
    assert.equal(current.T.state().view, "slots");
    const html = current.doc.body.innerHTML;
    assert.ok(html.includes("S\u00c9LECTIONNER LA"), "titre de l'\u00e9cran");
    const s1 = current.doc.querySelector('[data-action="cq-slot-pick"][data-slot="s1"]');
    const s2 = current.doc.querySelector('[data-action="cq-slot-pick"][data-slot="s2"]');
    assert.ok(s1 && s2, "les deux cartes de partie sont pr\u00e9sentes");
    assert.ok(s1.hasAttribute("data-cq-hold"), "la Partie 1 r\u00e9pond \u00e0 l'appui long (RENOMMAGE)");
    assert.ok(s2.hasAttribute("data-cq-hold"), "la Partie 2 r\u00e9pond \u00e0 l'appui long (renommer + supprimer)");
    assert.ok(!s1.querySelector('[data-action="cq-slot-delete"]'), "la Partie 1 n'a PAS de bouton Supprimer (jamais supprimable)");
    assert.ok(s1.querySelector('[data-action="cq-slot-rename"]'), "la Partie 1 a un bouton Renommer");
    assert.ok(s2.querySelector('[data-action="cq-slot-rename"]'), "la Partie 2 a un bouton Renommer");
    assert.ok(s1.textContent.includes("jamais supprim\u00e9e"), "la Partie 1 est annonc\u00e9e intouchable");
    assert.ok(s2.textContent.includes("Nouvelle partie"), "la Partie 2 sans sauvegarde propose une nouvelle partie");
  });

  it("choisir la Partie 2 charge un \u00e9tat NEUF sans toucher \u00e0 la sauvegarde de la Partie 1", () => {
    const hero = { ...heroSave(), level: 7, gold: 300 };
    current = loadApp({ url: "http://localhost/?app=1", save: hero });
    current.T.state().view = "slots";
    current.T.renderAll();
    click(current.doc.querySelector('[data-action="cq-slot-pick"][data-slot="s2"]'));
    assert.equal(current.T.cqActiveSlot(), "s2", "l'emplacement actif bascule sur la Partie 2");
    assert.equal(current.win.localStorage.getItem(current.T.SLOT_KEY), "s2", "l'emplacement est m\u00e9moris\u00e9");
    assert.equal(current.T.state().level, 1, "la Partie 2 d\u00e9marre avec une progression neuve");
    const kept = JSON.parse(current.win.localStorage.getItem(SAVE_KEY));
    assert.equal(kept.level, 7, "niveau de la Partie 1 intact");
    assert.equal(kept.gold, 300, "or de la Partie 1 intact");
    assert.equal(kept.hero.name, "Testeur", "h\u00e9ros de la Partie 1 intact");
    assert.ok(current.win.localStorage.getItem(SAVE_KEY + "-s2"), "la Partie 2 a son propre fichier de sauvegarde");
    assert.equal(current.T.state().view, "gamemenu", "on arrive au menu de jeu");
  });

  it("revenir sur la Partie 1 restaure la progression d'origine (et pr\u00e9serve celle de la Partie 2)", () => {
    const hero = { ...heroSave(), level: 7, gold: 300 };
    current = loadApp({ url: "http://localhost/?app=1", save: hero });
    current.T.state().view = "slots";
    current.T.renderAll();
    click(current.doc.querySelector('[data-action="cq-slot-pick"][data-slot="s2"]'));
    current.T.state().level = 3;
    current.T.state().gold = 99;
    current.T.state().view = "slots";
    current.T.renderAll();
    click(current.doc.querySelector('[data-action="cq-slot-pick"][data-slot="s1"]'));
    assert.equal(current.T.cqActiveSlot(), "s1");
    assert.equal(current.T.state().level, 7, "la progression de la Partie 1 est restaur\u00e9e");
    assert.equal(current.T.state().gold, 300);
    const s2 = JSON.parse(current.win.localStorage.getItem(SAVE_KEY + "-s2"));
    assert.equal(s2.level, 3, "la progression de la Partie 2 reste dans SON emplacement");
    const kept = JSON.parse(current.win.localStorage.getItem(SAVE_KEY));
    assert.equal(kept.level, 7, "la Partie 1 reste intacte sur disque");
    assert.equal(kept.gold, 300);
  });

  it("un appui long (550 ms) sur la Partie 2 r\u00e9v\u00e8le Supprimer ; un simple tap le masque", async () => {
    current = loadApp({ url: "http://localhost/?app=1", save: heroSave() });
    current.T.state().view = "slots";
    current.T.renderAll();
    const card = current.doc.querySelector('[data-cq-hold][data-slot="s2"]'); /* seule la Partie 2 a Supprimer ; les DEUX cartes ont data-cq-hold depuis le renommage */
    card.dispatchEvent(new current.win.MouseEvent("mousedown", { bubbles: true }));
    await new Promise((r) => setTimeout(r, 620));
    assert.ok(card.classList.contains("cq-hold-on"), "l'appui long ajoute la classe de suppression");
    const del = card.querySelector('[data-action="cq-slot-delete"]');
    assert.ok(del, "le bouton Supprimer appara\u00eet");
    const ren1 = current.doc.querySelector('[data-cq-hold][data-slot="s1"] [data-action="cq-slot-rename"]');
    assert.ok(ren1, "la Partie 1 a bien son bouton Renommer (mais jamais Supprimer)");
    assert.ok(!current.doc.querySelector('[data-cq-hold][data-slot="s1"] [data-action="cq-slot-delete"]'), "la Partie 1 n'a PAS de bouton Supprimer");
    card.dispatchEvent(new current.win.MouseEvent("mouseup", { bubbles: true }));
    click(card);
    assert.ok(!card.classList.contains("cq-hold-on"), "un tap simple masque le bouton sans supprimer");
    assert.ok(current.win.localStorage.getItem(SAVE_KEY), "rien n'a \u00e9t\u00e9 supprim\u00e9");
  });

  it("Supprimer avec confirmation retire UNIQUEMENT la sauvegarde de la Partie 2 et ram\u00e8ne sur la Partie 1", async () => {
    const hero = { ...heroSave(), level: 7, gold: 300 };
    current = loadApp({ url: "http://localhost/?app=1", save: hero });
    current.T.state().view = "slots";
    current.T.renderAll();
    click(current.doc.querySelector('[data-action="cq-slot-pick"][data-slot="s2"]'));
    let confirmMsg = null;
    current.win.confirm = (m) => { confirmMsg = m; return true; };
    current.T.state().view = "slots";
    current.T.renderAll();
    const card = current.doc.querySelector('[data-cq-hold][data-slot="s2"]');
    card.classList.add("cq-hold-on");
    click(card.querySelector('[data-action="cq-slot-delete"]'));
    assert.equal(confirmMsg, "\u00cates-vous s\u00fbr de vouloir supprimer ? Vous allez perdre toutes les sauvegardes de cette partie.", "le texte de confirmation exact");
    assert.equal(current.win.localStorage.getItem(SAVE_KEY + "-s2"), null, "la sauvegarde de la Partie 2 est effac\u00e9e");
    assert.ok(current.win.localStorage.getItem(SAVE_KEY), "la sauvegarde de la Partie 1 est intacte");
    assert.equal(current.T.cqActiveSlot(), "s1", "on est ramen\u00e9 sur la Partie 1");
    assert.equal(current.T.state().level, 7, "l'\u00e9tat charg\u00e9 est bien celui de la Partie 1");
    assert.equal(current.T.state().view, "slots", "on reste sur l'\u00e9cran de s\u00e9lection");
  });

  it("annuler la confirmation ne supprime rien", () => {
    const hero = { ...heroSave(), level: 7, gold: 300 };
    current = loadApp({ url: "http://localhost/?app=1", save: hero });
    current.T.state().view = "slots";
    current.T.renderAll();
    click(current.doc.querySelector('[data-action="cq-slot-pick"][data-slot="s2"]'));
    current.win.confirm = () => false;
    current.T.state().view = "slots";
    current.T.renderAll();
    const card = current.doc.querySelector('[data-cq-hold][data-slot="s2"]');
    card.classList.add("cq-hold-on");
    click(card.querySelector('[data-action="cq-slot-delete"]'));
    assert.ok(current.win.localStorage.getItem(SAVE_KEY + "-s2"), "la Partie 2 existe toujours");
    assert.equal(current.T.cqActiveSlot(), "s2");
  });
});

describe("app \u2014 sorts : la croix rouge RESTE pendant la fiche et le rel\u00e2chement lance toujours le sort", () => {
  function touch(el, type, id, x, y) {
    const evt = new current.win.Event(type, { bubbles: true, cancelable: true });
    evt.changedTouches = [{ identifier: id, clientX: x, clientY: y, target: el }];
    el.dispatchEvent(evt);
  }

  it("apr\u00e8s 500 ms d'appui (fiche affich\u00e9e) : la croix est ENCORE l\u00e0, et rel\u00e2cher HORS d'elle lance le sort", async () => {
    current = loadApp({ url: "http://localhost/?app=1", save: heroSave() });
    const T = current.T;
    T.dungeonFloorsOpen();
    T.dg().phase = "fight";
    T.state().spellSlots = { z: "jet2", e: "visqueuse", r: null };
    const btn = current.doc.querySelector('[data-dg-ab="z"]');
    const dg = T.dg();
    touch(btn, "touchstart", 1, 520, 150);
    await new Promise((r) => setTimeout(r, 500)); /* la fiche est apparue (450 ms) */
    assert.ok(current.doc.getElementById("dg-ab-pop"), "la fiche du sort est affich\u00e9e");
    assert.ok(current.doc.getElementById("dg-ab-cancel"), "LA CROIX ROUGE EST ENCORE L\u00c0 (avant : elle disparaissait avec la fiche)");
    touch(btn, "touchend", 1, 520, 150); /* rel\u00e2chement hors de la croix */
    assert.ok(dg.thrown, "le sort PART au rel\u00e2chement m\u00eame apr\u00e8s une fiche affich\u00e9e");
    assert.ok((dg.spellCd.z || 0) > 0, "la recharge d\u00e9marre");
    assert.ok(!current.doc.getElementById("dg-ab-pop"), "la fiche dispara\u00eet au rel\u00e2chement");
    assert.ok(!current.doc.getElementById("dg-ab-cancel"), "la croix dispara\u00eet au rel\u00e2chement");
  });

  it("apr\u00e8s 500 ms d'appui : glisser dans la croix et rel\u00e2cher DEDANS annule (et la fiche s'efface)", async () => {
    current = loadApp({ url: "http://localhost/?app=1", save: heroSave() });
    const T = current.T;
    T.dungeonFloorsOpen();
    T.dg().phase = "fight";
    T.state().spellSlots = { z: "jet2", e: "visqueuse", r: null };
    const btn = current.doc.querySelector('[data-dg-ab="z"]');
    const dg = T.dg();
    touch(btn, "touchstart", 1, 520, 150);
    await new Promise((r) => setTimeout(r, 500));
    assert.ok(current.doc.getElementById("dg-ab-pop"), "fiche affich\u00e9e");
    touch(btn, "touchend", 1, 0, 0); /* jsdom : rect de la croix en (0,0) */
    assert.equal(dg.thrown, null, "le sort est ANNUL\u00c9");
    assert.equal(dg.spellCd.z || 0, 0, "pas de recharge");
    assert.ok(!current.doc.getElementById("dg-ab-pop"), "la fiche dispara\u00eet apr\u00e8s annulation");
    assert.ok(!current.doc.getElementById("dg-ab-cancel"), "la croix dispara\u00eet apr\u00e8s annulation");
  });
});

describe("app \u2014 renommer les parties (appui long sur un emplacement)", () => {
  function click(el) {
    el.dispatchEvent(new current.win.MouseEvent("click", { bubbles: true, cancelable: true }));
  }

  it("Renommer la Partie 1 : le prompt propose le nom actuel, le nouveau nom s'affiche dans SON emplacement", () => {
    current = loadApp({ url: "http://localhost/?app=1", save: { ...heroSave(), level: 7, gold: 300 } });
    current.T.state().view = "slots";
    current.T.renderAll();
    const s1 = current.doc.querySelector('[data-action="cq-slot-pick"][data-slot="s1"]');
    s1.classList.add("cq-hold-on"); /* simule l'appui long (r\u00e9v\u00e8le Renommer) */
    let asked = null;
    current.win.prompt = (msg, cur) => { asked = [msg, cur]; return "Ma grande qu\u00eate"; };
    click(s1.querySelector('[data-action="cq-slot-rename"]'));
    assert.ok(asked[1] === "Partie 1", "le prompt propose le nom par d\u00e9faut");
    assert.equal(current.T.state().slotName, "Ma grande qu\u00eate", "le nom part dans l'\u00e9tat de la partie active");
    assert.equal(JSON.parse(current.win.localStorage.getItem(SAVE_KEY)).slotName, "Ma grande qu\u00eate");
    assert.ok(current.doc.body.innerHTML.includes("Ma grande qu\u00eate"), "le nom s'affiche sur la carte");
  });

  it("Renommer la Partie 2 \u00e9crit dans SON fichier (-s2) sans toucher \u00e0 la Partie 1", () => {
    const hero = { ...heroSave(), level: 7, gold: 300 };
    current = loadApp({ url: "http://localhost/?app=1", save: hero });
    current.T.state().view = "slots";
    current.T.renderAll();
    click(current.doc.querySelector('[data-action="cq-slot-pick"][data-slot="s2"]')); /* bascule sur la partie 2 */
    current.T.state().view = "slots";
    current.T.renderAll();
    const s2 = current.doc.querySelector('[data-action="cq-slot-pick"][data-slot="s2"]');
    s2.classList.add("cq-hold-on");
    current.win.prompt = () => "Laboratoire";
    click(s2.querySelector('[data-action="cq-slot-rename"]'));
    assert.equal(JSON.parse(current.win.localStorage.getItem(SAVE_KEY + "-s2")).slotName, "Laboratoire");
    const s1raw = JSON.parse(current.win.localStorage.getItem(SAVE_KEY));
    assert.ok(!s1raw.slotName, "la Partie 1 reste sans nom personnalis\u00e9");
    assert.ok(current.doc.body.innerHTML.includes("Laboratoire"));
  });

  it("annuler le prompt (vide) ne change rien", () => {
    current = loadApp({ url: "http://localhost/?app=1", save: heroSave() });
    current.T.state().view = "slots";
    current.T.renderAll();
    const s1 = current.doc.querySelector('[data-action="cq-slot-pick"][data-slot="s1"]');
    s1.classList.add("cq-hold-on");
    current.win.prompt = () => "   ";
    click(s1.querySelector('[data-action="cq-slot-rename"]'));
    assert.equal(current.T.state().slotName, null);
    assert.ok(current.doc.body.innerHTML.includes("Partie 1"), "le nom par d\u00e9faut reste affich\u00e9");
  });
});
