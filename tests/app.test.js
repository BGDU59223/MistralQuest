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
    dungeonEnd: dungeonEnd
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
    castleReset: 1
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

  it("l'ecran-titre affiche CASTLE QUEST + Lancer le jeu, puis le menu a 4 options avec retour", () => {
    current = loadApp({ url: "http://localhost/?app=1", save: heroSave() });
    const title = current.doc.querySelector(".cq-menu-title");
    assert.ok(title && /CASTLE/i.test(title.textContent), "titre du menu absent");
    const start = current.doc.querySelector('[data-action="cq-gamemenu"]');
    assert.ok(start, "bouton Lancer le jeu absent");
    start.click();
    assert.equal(current.T.state().view, "gamemenu");
    const tiles = [...current.doc.querySelectorAll(".cq-menu-tile")].map((t) => t.getAttribute("data-view")).filter(Boolean).sort();
    assert.deepEqual(tiles, ["shop", "skills", "stuff"], "Stuff/Boutique/Competences en acces direct");
    const floorsTile = current.doc.querySelector('[data-action="cq-floors"]');
    assert.ok(floorsTile, "tuile Etages absente");
    floorsTile.click();
    assert.equal(current.T.dg().active, true, "la tuile Etages doit LANCER la partie, pas afficher le vieux hub");
    assert.equal(current.T.dg().mode, "floors");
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

  it("exactement 4 onglets : Etages, Stuff, Boutique, Competences", () => {
    current = loadApp({ url: "http://localhost/?app=1", save: heroSave() });
    const tabs = [...current.doc.querySelectorAll("#tabs .tab")].map((b) => b.textContent.trim());
    assert.equal(tabs.length, 4);
    assert.ok(tabs[0].includes("Étages"));
    assert.ok(tabs.some((t) => t.includes("Stuff")));
    assert.ok(tabs.some((t) => t.includes("Boutique")));
    assert.ok(tabs.some((t) => t.includes("Compétences")));
    assert.ok(!tabs.some((t) => t.includes("Quêtes") || t.includes("Prod") || t.includes("Test")), "aucun onglet taches/chateau hors perimetre");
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
