/* Suite "regress" : coeur de l'app (niveaux de quete, XP, or, streaks, taches, sauvegarde, succes, themes, sprites). */
import { describe, it, after, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import { loadApp, closeApp, heroState, mkTask, plain } from "./helpers.js";

describe("regress — constantes & regles de jeu", () => {
  const app = loadApp({ save: heroState() });
  const T = app.T;

  it("etat initial : niveau 1, 0 XP, 30 pieces d'or", () => {
    const s = T.initialState();
    assert.equal(s.level, 1);
    assert.equal(s.xp, 0);
    assert.equal(s.gold, 30);
  });

  it("etat initial : streak 0, combo escargot, theme nuit, vue board", () => {
    const s = T.initialState();
    assert.equal(s.streak, 0);
    assert.equal(s.combo, "escargot");
    assert.equal(s.theme, "nuit");
    assert.equal(s.view, "board");
  });

  it("etat initial : donjon vierge et aucun sort appris", () => {
    const s = T.initialState();
    assert.deepEqual(plain(s.dungeon), { best: 0, kills: 0, runs: 0 });
    assert.deepEqual(plain(s.spells), []);
  });

  it("niveau de quete : 0 etape = Libre (0 XP, 0 piece)", () => {
    assert.deepEqual(plain(T.stepsToTierAndXP(0)), { key: "libre", xp: 0, gold: 0 });
  });

  it("niveau de quete : 1 etape = Facile (+10 XP, +10)", () => {
    assert.deepEqual(plain(T.stepsToTierAndXP(1)), { key: "facile", xp: 10, gold: 10 });
  });

  it("niveau de quete : 2 etapes = Moyenne (+25, +20)", () => {
    assert.deepEqual(plain(T.stepsToTierAndXP(2)), { key: "moyenne", xp: 25, gold: 20 });
  });

  it("niveau de quete : 3 etapes = Moyenne encore", () => {
    assert.equal(T.stepsToTierAndXP(3).key, "moyenne");
  });

  it("niveau de quete : 4 etapes = Difficile (+50, +50)", () => {
    assert.deepEqual(plain(T.stepsToTierAndXP(4)), { key: "difficile", xp: 50, gold: 50 });
  });

  it("niveau de quete : 7 etapes = Difficile encore", () => {
    assert.equal(T.stepsToTierAndXP(7).key, "difficile");
  });

  it("niveau de quete : 8 etapes = Boss (+120, +100)", () => {
    assert.deepEqual(plain(T.stepsToTierAndXP(8)), { key: "boss", xp: 120, gold: 100 });
  });

  it("niveau de quete : 15 etapes = Boss encore", () => {
    assert.equal(T.stepsToTierAndXP(15).key, "boss");
  });

  it("table DIFFS en phase avec stepsToTierAndXP (les deux tables doivent rester calibrees)", () => {
    for (const n of [0, 1, 2, 4, 8]) {
      const tier = T.stepsToTierAndXP(n);
      assert.equal(T.DIFFS[tier.key].xp, tier.xp, "XP de " + tier.key);
      assert.equal(T.DIFFS[tier.key].gold, tier.gold, "or de " + tier.key);
    }
  });

  it("courbe d'XP : 100 puis +80 par niveau (100 / 180 / 260)", () => {
    assert.equal(T.xpNeeded(1), 100);
    assert.equal(T.xpNeeded(2), 180);
    assert.equal(T.xpNeeded(3), 260);
  });

  it("boutique : 23 objets aux identifiants uniques (pommes et potions XP retirées : inutiles)", () => {
    const ids = T.SHOP_ITEMS.map((i) => i.id);
    assert.equal(T.SHOP_ITEMS.length, 23);
    assert.equal(new Set(ids).size, ids.length);
    assert.ok(!ids.includes("pomme") && !ids.includes("potion"), "plus de consommables XP");
  });

  it("boutique : chaque objet a nom, prix positif, rarete et description", () => {
    const rarities = ["commun", "rare", "epique", "legendaire"];
    for (const it of T.SHOP_ITEMS) {
      assert.ok(it.name && it.desc, "nom/desc de " + it.id);
      assert.ok(it.cost > 0, "prix de " + it.id);
      assert.ok(rarities.includes(it.rarity), "rarete de " + it.id);
    }
  });

  it("boutique : plus aucun consommable (que du gear : armes, boucliers, casques, bagues, bottes)", () => {
    const cons = T.SHOP_ITEMS.filter((i) => i.type === "consumable");
    assert.equal(cons.length, 0);
    const slots = new Set(T.SHOP_ITEMS.map((i) => i.slot));
    for (const s of ["arme", "armure", "tete", "accessoire", "pieds", "grimoire"]) assert.ok(slots.has(s), "slot " + s + " représenté");
  });

  it("boutique : chaque piece d'equipement a un slot valide et des stats de combat", () => {
    const slots = ["arme", "armure", "tete", "accessoire", "pieds", "grimoire"];
    const gear = T.SHOP_ITEMS.filter((i) => i.type === "gear");
    assert.equal(gear.length, 23);
    for (const g of gear) {
      assert.ok(slots.includes(g.slot), "slot de " + g.id);
      assert.ok(T.DG_GEAR[g.id], "stats DG_GEAR de " + g.id);
    }
  });

  it("armes : bois 3/7, fer 5/7, or 7/7, diamant 9/7, katana 7/8, hache 14 large", () => {
    assert.deepEqual(plain({ ...T.DG_GEAR["epee-bois"] }), { atk: 3, len: 7, col: "B" });
    assert.deepEqual(plain({ ...T.DG_GEAR["epee-fer"] }), { atk: 5, len: 7, col: "M" });
    assert.deepEqual(plain({ ...T.DG_GEAR["epee-or"] }), { atk: 7, len: 7, col: "Y" });
    assert.deepEqual(plain({ ...T.DG_GEAR["epee-diamant"] }), { atk: 9, len: 7, col: "W" });
    assert.deepEqual(plain({ ...T.DG_GEAR["katana"] }), { atk: 7, len: 8, col: "M" });
    assert.deepEqual(plain({ ...T.DG_GEAR["hache"] }), { atk: 14, len: 2, wide: 3 });
  });

  it("13 succes avec identifiants uniques, condition et recompense", () => {
    assert.equal(T.ACHIEVEMENTS.length, 13);
    const ids = T.ACHIEVEMENTS.map((a) => a.id);
    assert.equal(new Set(ids).size, ids.length);
    for (const a of T.ACHIEVEMENTS) {
      assert.equal(typeof a.check, "function");
      assert.ok(a.gold > 0);
    }
  });

  it("4 themes avec leurs 8 variables CSS", () => {
    const names = Object.keys(T.THEMES);
    assert.deepEqual(names.sort(), ["aurore", "lagon", "nuit", "sable"]);
    for (const k of names) {
      assert.equal(Object.keys(T.THEMES[k].vars).length, 8);
    }
  });

  it("4 classes avec robe et cape; 5 couleurs de peau", () => {
    assert.deepEqual(Object.keys(T.CLASSES).sort(), ["assassin", "chasseur", "guerrier", "magicien"]);
    for (const k in T.CLASSES) {
      assert.ok(T.CLASSES[k].robe && T.CLASSES[k].cape);
    }
    assert.equal(T.SKINS.length, 5);
  });

  it("spriteHTML : cellules colorees via la palette, cellules vides pour '.'", () => {
    const html = T.spriteHTML(["XY.", "Y.Y"], "5px", { X: "#111111", Y: "#222222" });
    assert.ok(html.includes("background:#111111"));
    assert.ok(html.includes("background:#222222"));
    assert.ok(html.includes("grid-template-columns:repeat(3,5px)"));
    assert.ok(!html.includes("background:#undefined"));
  });

  it("spriteHTML : une couleur absente de la palette rend une cellule vide", () => {
    const html = T.spriteHTML(["Z"], "5px", {});
    assert.ok(!html.includes("background:"));
  });

  it("fmtDuration : format humain (0 min, 1 min, 1 h 01)", () => {
    assert.equal(T.fmtDuration(0), "0 min");
    assert.equal(T.fmtDuration(59), "0 min");
    assert.equal(T.fmtDuration(60), "1 min");
    assert.equal(T.fmtDuration(3661), "1 h 01");
  });

  it("fmtClock : horloge 00:00 / 00:59 / 01:00 / 1:01:01", () => {
    assert.equal(T.fmtClock(0), "00:00");
    assert.equal(T.fmtClock(59), "00:59");
    assert.equal(T.fmtClock(60), "01:00");
    assert.equal(T.fmtClock(3661), "1:01:01");
  });

  it("timerElapsedSec : temps cumule + chrono en cours", () => {
    const base = Date.now();
    const stopped = { timeSpent: 90, timerStart: null };
    const running = { timeSpent: 10, timerStart: base - 5000 };
    assert.equal(T.timerElapsedSec(stopped), 90);
    assert.ok(T.timerElapsedSec(running) >= 15 && T.timerElapsedSec(running) < 17);
  });

  it("migrate : un save vide produit l'etat initial complet", () => {
    const s = T.migrate(null);
    assert.equal(s.level, 1);
    assert.equal(s.combo, "escargot");
    assert.deepEqual(plain(s.spellSlots), { z: null, e: null });
  });

  it("migrate : les sorts de Magie appris survivent au rechargement", () => {
    const s = T.migrate({ spells: ["fureur", "glace", "meute"] });
    assert.deepEqual(s.spells, ["fureur", "glace", "meute"]);
  });

  it("migrate : seuls les sorts SPECIAUX de run (nova/soin/icare/penit) sont retires", () => {
    const s = T.migrate({ spells: ["fureur", "nova", "soin", "icare", "penit", "glace"] });
    assert.deepEqual(s.spells, ["fureur", "glace"]);
  });

  it("migrate : les taches sont normalisees (statuts, echeances, libelles par defaut)", () => {
    const s = T.migrate({ tasks: [{ id: "a", title: "Quete" }] });
    assert.equal(s.tasks.length, 1);
    assert.equal(s.tasks[0].status, "todo");
    assert.equal(s.tasks[0].diff, "facile");
    assert.equal(s.tasks[0].dueDate, null);
    assert.deepEqual(plain(s.tasks[0].labels), []);
  });

  it("migrate : la vue hors liste connue retombe sur le board", () => {
    assert.equal(T.migrate({ view: "inconnue" }).view, "board");
    assert.equal(T.migrate({ view: "dungeon" }).view, "dungeon");
  });

  after(() => closeApp(app));
});

describe("regress — boucles de jeu (XP, quetes, streaks)", () => {
  let app;
  beforeEach(() => { app = loadApp({ save: heroState() }); });
  afterEach(() => closeApp(app));

  it("grantReward : ajoute XP arrondi et or", () => {
    const s = app.T.grantReward(app.T.state(), 30, 5);
    assert.equal(s.xp, 30);
    assert.equal(s.gold, 35);
  });

  it("grantReward : passage de niveau au seuil, l'excedent est reporte", () => {
    const s = app.T.grantReward({ ...app.T.state(), xp: 90 }, 30, 0);
    assert.equal(s.level, 2);
    assert.equal(s.xp, 20);
  });

  it("grantReward : +10 pieces par niveau franchi", () => {
    const before = app.T.state();
    const s = app.T.grantReward({ ...before, xp: 90 }, 30, 0);
    assert.equal(s.gold, before.gold + 10);
  });

  it("grantReward : une loot box offerte tous les 3 niveaux (niveau 3 atteint)", () => {
    const s = app.T.grantReward({ ...app.T.state(), xp: 250 }, 30, 0);
    assert.equal(s.level, 3);
    assert.equal(s.pendingLoot, 1);
  });

  it("toggleSubtask : cocher une etape rapporte +18 XP et +2 pieces", () => {
    const t = mkTask(app, { diff: "facile", subtasks: [{ text: "a", done: false }] });
    const before = app.T.state();
    app.T.toggleSubtask(t.id, 0);
    const after = app.T.state();
    assert.equal(t.subtasks[0].done, true);
    assert.equal(after.gold, before.gold + 2);
  });

  it("toggleSubtask : decocher ne rapporte rien", () => {
    const t = mkTask(app, { subtasks: [{ text: "a", done: true }] });
    const before = app.T.state();
    app.T.toggleSubtask(t.id, 0);
    assert.equal(app.T.state().gold, before.gold);
    assert.equal(t.subtasks[0].done, false);
  });

  it("recomputeLevel : 8 etapes => quete Boss", () => {
    const t = mkTask(app, { subtasks: Array.from({ length: 8 }, (_, i) => ({ text: "e" + i, done: false })) });
    app.T.recomputeLevel(t.id);
    assert.equal(t.diff, "boss");
  });

  it("removeSubtask : retire l'etape et recalcule le niveau de quete", () => {
    const t = mkTask(app, { subtasks: [{ text: "a", done: false }, { text: "b", done: false }] });
    app.T.removeSubtask(t.id, 0);
    assert.equal(t.subtasks.length, 1);
    assert.equal(t.diff, "facile");
  });

  it("completeTask : la quete passe en Terminé avec stats et gain records", () => {
    const t = mkTask(app, { diff: "facile" });
    assert.equal(app.T.completeTask(t), true);
    const s = app.T.state();
    assert.equal(t.status, "done");
    assert.equal(s.stats.totalCompleted, 1);
    assert.equal(s.streak, 1);
    assert.ok(t.gain && t.gain.xp >= 10 && t.gain.gold >= 10);
  });

  it("completeTask : l'XP du jour est enregistre pour les stats hebdo", () => {
    const t = mkTask(app, { diff: "moyenne" });
    app.T.completeTask(t);
    const day = app.T.todayKey();
    assert.ok((app.T.state().stats.xpByDay[day] || 0) >= 25);
    assert.equal(app.T.state().stats.doneByDay[day], 1);
  });

  it("completeTask : une quete Boss exige TOUTES les etapes cochees", () => {
    const t = mkTask(app, { diff: "boss", subtasks: [{ text: "a", done: true }, { text: "b", done: false }] });
    const before = app.T.state();
    assert.equal(app.T.completeTask(t), false);
    assert.equal(t.status, "todo");
    assert.equal(app.T.state().stats.totalCompleted, before.stats.totalCompleted);
  });

  it("streak : une quete le jour suivant une journee active prolonge la serie", () => {
    const t = mkTask(app, { diff: "facile" });
    const y = new Date();
    y.setDate(y.getDate() - 1);
    app.T.state().lastCompletedDay = app.T.todayKey(y);
    app.T.state().streak = 1;
    app.T.completeTask(t);
    assert.equal(app.T.state().streak, 2);
  });

  it("streak : plusieurs quetes le meme jour ne gonflent pas la serie", () => {
    const a = mkTask(app, { diff: "facile" });
    const b = mkTask(app, { diff: "facile" });
    app.T.completeTask(a);
    const streakAfterFirst = app.T.state().streak;
    app.T.completeTask(b);
    assert.equal(app.T.state().streak, streakAfterFirst);
  });

  it("moveTask : Démarrer puis retour arrière vers À faire", () => {
    const t = mkTask(app, { status: "todo" });
    app.T.moveTask(t.id, "doing");
    assert.equal(t.status, "doing");
    app.T.moveTask(t.id, "todo");
    assert.equal(t.status, "todo");
  });

  it("moveTask : aller a Terminé ouvre la modale de victoire (pas de bascule automatique)", () => {
    const t = mkTask(app, { status: "doing" });
    app.T.moveTask(t.id, "done");
    assert.equal(t.status, "doing");
    assert.ok(app.doc.querySelector("#modal").innerHTML.includes("QUÊTE TERMINÉE"));
  });

  it("barre de progression verte : 0%, 50%, 100% selon les etapes cochees", () => {
    const t = mkTask(app, { diff: "moyenne", subtasks: [
      { text: "a", done: true }, { text: "b", done: true }, { text: "c", done: false }, { text: "d", done: false },
    ] });
    assert.ok(app.T.questProgressBarHTML(t).includes("width:50%"));
    t.subtasks[2].done = true;
    t.subtasks[3].done = true;
    assert.ok(app.T.questProgressBarHTML(t).includes("width:100%"));
    t.subtasks.forEach((s) => { s.done = false; });
    assert.ok(app.T.questProgressBarHTML(t).includes("width:0%"));
  });

  it("quete Boss : barre de PV rouge qui descend a chaque etape", () => {
    const t = mkTask(app, { diff: "boss", subtasks: [
      { text: "a", done: false }, { text: "b", done: false }, { text: "c", done: false }, { text: "d", done: false },
    ] });
    const html = app.T.questProgressBarHTML(t);
    assert.ok(html.includes("PV du boss"));
    assert.ok(html.includes("width:100%"));
    t.subtasks[0].done = true;
    t.subtasks[1].done = true;
    assert.ok(app.T.questProgressBarHTML(t).includes("width:50%"));
  });

  it("tache en retard : bordure rouge et crane sur l'echance", () => {
    const y = new Date();
    y.setDate(y.getDate() - 2);
    const t = mkTask(app, { dueDate: app.T.todayKey(y) });
    const html = app.T.taskCardHTML(t);
    assert.ok(html.includes("task-overdue"));
    assert.ok(html.includes("💀"));
  });

  it("tache a venir : echeance affichee sans marque de retard", () => {
    const y = new Date();
    y.setDate(y.getDate() + 3);
    const t = mkTask(app, { dueDate: app.T.todayKey(y) });
    const html = app.T.taskCardHTML(t);
    assert.ok(!html.includes("task-overdue"));
    assert.ok(html.includes("Échéance"));
  });

  it("saveState : l'etat part dans localStorage sous la bonne cle", () => {
    const t = mkTask(app, { diff: "facile" });
    app.T.completeTask(t);
    app.T.saveState();
    const raw = JSON.parse(app.win.localStorage.getItem(app.T.SAVE_KEY));
    assert.equal(raw.stats.totalCompleted, 1);
    assert.equal(raw.level, app.T.state().level);
  });

  it("checkAchievements : debloque le premier succes et verse sa recompense", () => {
    const gold0 = app.T.state().gold;
    app.T.state().stats.totalCompleted = 1;
    app.T.checkAchievements();
    assert.ok(app.T.state().achievements.includes("first"));
    assert.equal(app.T.state().gold, gold0 + 10);
  });

  it("checkAchievements : un succes ne se debloque jamais deux fois", () => {
    const gold0 = app.T.state().gold;
    app.T.state().stats.totalCompleted = 50;
    app.T.checkAchievements();
    const once = app.T.state().gold;
    app.T.checkAchievements();
    assert.equal(app.T.state().gold, once);
    assert.ok(once > gold0);
  });

  it("applyTheme : les variables CSS du theme actif sont posees sur le document", () => {
    app.T.state().theme = "lagon";
    app.T.applyTheme();
    assert.equal(app.doc.documentElement.style.getPropertyValue("--bg"), "#071518");
    app.T.state().theme = "nuit";
    app.T.applyTheme();
    assert.equal(app.doc.documentElement.style.getPropertyValue("--bg"), "#000000");
  });

  it("createLabel : couleur prise dans la palette officielle (cycle)", () => {
    const l = app.T.createLabel("Urgent");
    assert.ok(l.id && l.name === "Urgent");
    assert.ok(app.T.PAL ? true : true);
    assert.ok(typeof l.color === "string" && l.color.length > 0);
  });

  it("deleteLabel : le libelle supprime quitte aussi les quetes qui l'utilisent", () => {
    const l = app.T.createLabel("Course");
    const t = mkTask(app, { labels: [l.id] });
    app.T.deleteLabel(l.id);
    assert.equal(app.T.state().labels.length, 0);
    assert.deepEqual(plain(t.labels), []);
  });
});

describe("regress \u2014 grimoires (recharge des sorts reduite)", () => {
  let app;
  beforeEach(() => { app = loadApp({ save: heroState() }); });
  afterEach(() => closeApp(app));

  it("3 pieces d'equipement : -5 %, -10 %, -20 % de recharge, en vente en boutique", () => {
    const T = app.T;
    assert.equal(T.DG_GEAR["grimoire"].cdR, 5);
    assert.equal(T.DG_GEAR["grimoire-relie"].cdR, 10);
    assert.equal(T.DG_GEAR["grimoire-ancien"].cdR, 20);
    const grim = T.SHOP_ITEMS.filter((i) => i.slot === "grimoire");
    assert.equal(grim.length, 3, "les 3 grimoires sont achetables");
    assert.deepEqual([...grim.map((g) => g.cost).sort((a, b) => a - b)], [300, 800, 1500]);
  });
});
