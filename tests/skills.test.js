/* Suite « skills » : compétences permanentes (slots par niveau, déblocage par kills totaux,
   effets Sève vitale / Berserker / Garde fantôme), pièces lâchées par les monstres
   (bronze/argent/or) et XP de fin de run (mode Étages uniquement). */
import { describe, it, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import { loadApp, closeApp, heroState, SAVE_KEY, plain } from "./helpers.js";

/* Comme startFloors (floors.test.js) : démarre une run Étages et coupe la boucle 50 ms. */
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
  if (d.fl && d.fl.tutoAsk) d.fl.tutoAsk = false; /* les suites testent le jeu, pas la fenetre tuto (voir confort.test.js) */
  return d;
}

function tick(app, dt = 0.05, n = 1) {
  for (let i = 0; i < n; i++) app.T.dungeonFloorsTick(dt);
}

describe("skills — écran Compétences : slots par niveau, déblocage par kills", () => {
  let app;
  beforeEach(() => { app = loadApp({ save: heroState() }); });
  afterEach(() => closeApp(app));

  it("slots : niveau 1 = 0, niveau 2 = 1, niveau 5 = 2, niveau 10 = 3", () => {
    const T = app.T;
    for (const [lvl, want] of [[1, 0], [2, 1], [4, 1], [5, 2], [9, 2], [10, 3], [15, 3]]) {
      T.setState({ ...T.state(), level: lvl });
      assert.equal(T.skillSlotCount(), want, "niveau " + lvl);
    }
  });

  it("déblocage : 50 kills = Sève vitale, 100 = Berserker, 150 = Garde fantôme (toutes parties)", () => {
    const T = app.T;
    T.setState({ ...T.state(), dungeon: { best: 0, kills: 49, runs: 0 } });
    assert.equal(T.skillIsUnlocked("vitalite"), false);
    T.setState({ ...T.state(), dungeon: { best: 0, kills: 50, runs: 0 } });
    assert.equal(T.skillIsUnlocked("vitalite"), true);
    assert.equal(T.skillIsUnlocked("berserker"), false);
    T.setState({ ...T.state(), dungeon: { best: 0, kills: 100, runs: 0 } });
    assert.equal(T.skillIsUnlocked("berserker"), true);
    T.setState({ ...T.state(), dungeon: { best: 0, kills: 150, runs: 0 } });
    assert.equal(T.skillIsUnlocked("garde"), true);
  });

  it("équiper / déséquiper : refus si verrouillée, refus si plus de slot, toggle OK", () => {
    const T = app.T;
    T.setState({ ...T.state(), level: 2, dungeon: { best: 0, kills: 100, runs: 0 } });
    T.skillToggle("garde"); /* verrouillée (150 kills) */
    assert.deepEqual(plain(T.state().skills), []);
    T.skillToggle("vitalite");
    assert.deepEqual(plain(T.state().skills), ["vitalite"]);
    T.skillToggle("berserker"); /* 1 seul slot au niveau 2 : refusé */
    assert.deepEqual(plain(T.state().skills), ["vitalite"]);
    assert.ok(T.lastToast().includes("slot"), "message d'aide slots");
    T.skillToggle("vitalite");
    assert.deepEqual(plain(T.state().skills), []);
    T.skillToggle("berserker");
    assert.deepEqual(plain(T.state().skills), ["berserker"]);
  });

  it("l'écran Compétences existe : tuiles depuis l'accueil Étages, cartes + boutons Équiper", () => {
    const T = app.T;
    T.setState({ ...T.state(), view: "floors" });
    T.renderAll();
    let html = app.doc.body.innerHTML;
    assert.ok(html.includes('data-view="skills"'), "tuile Compétences");
    assert.ok(html.includes('data-view="shop"'), "tuile Boutique");
    assert.ok(html.includes('data-view="stuff"'), "tuile Stuff");
    assert.ok(!html.includes("Le mode salles linéaires"), "plus de tuile Château Prod sur l'accueil Étages");
    T.setState({ ...T.state(), view: "skills", dungeon: { best: 0, kills: 60, runs: 0 }, level: 2 });
    T.renderAll();
    html = app.doc.body.innerHTML;
    assert.ok(html.includes("Sève vitale") && html.includes("Berserker") && html.includes("Garde fantôme"));
    assert.ok(html.includes("Équiper"), "bouton d'équipement");
    const cards = app.doc.querySelectorAll(".skill-card");
    assert.equal(cards.length, 3);
  });

  it("migrate : skills invalides filtrées, vue skills acceptée", () => {
    const T = app.T;
    const out = T.migrate({ ...T.initialState(), skills: ["vitalite", "nimportequoi", 42], view: "skills" });
    assert.deepEqual(out.skills, ["vitalite"]);
    assert.equal(out.view, "skills");
  });
});

describe("skills — effets en run (mode Étages)", () => {
  let app;
  beforeEach(() => { app = loadApp({ save: heroState() }); });
  afterEach(() => closeApp(app));

  it("Sève vitale : découvrir une nouvelle salle récupère 10 % des PV max", () => {
    const T = app.T, d = startFloors(app);
    T.setState({ ...T.state(), level: 2, dungeon: { best: 0, kills: 50, runs: 0 } }); /* 1 slot + compétence débloquée */
    T.skillToggle("vitalite");
    assert.ok(T.dgSkillOn("vitalite"));
    const ped = d.fl.rooms.find((r) => r.type === "ped");
    d.hp = 5;
    T.floorEnter(ped.id, "L");
    assert.ok(d.hp > 5, "PV récupérés : " + d.hp);
    assert.ok(d.hp <= 5 + Math.round(T.dungeonTotals().maxHp * 0.1));
    const again = d.hp;
    T.floorEnter(ped.id, "L"); /* déjà découverte : plus rien */
    assert.equal(d.hp, again);
  });

  it("Berserker : PV de départ moitié, attaque doublée, PV des monstres inchangés", () => {
    const T = app.T;
    T.setState({ ...T.state(), level: 2, dungeon: { best: 0, kills: 100, runs: 0 } });
    const d0 = startFloors(app);
    const atkBase = T.dungeonTotals().atk, maxHp = T.dungeonTotals().maxHp;
    assert.equal(d0.hp, maxHp, "sans berserker : PV pleins");
    closeApp(app);
    app = loadApp({ save: { ...heroState(), level: 2, dungeon: { best: 0, kills: 100, runs: 0 } } });
    const T2 = app.T;
    T2.setState({ ...T2.state(), skills: ["berserker"] });
    const d1 = startFloors(app);
    assert.equal(T2.dungeonTotals().atk, atkBase * 2, "attaque doublée");
    assert.equal(d1.hp, Math.ceil(maxHp / 2), "PV de départ moitié");
    const hpBat = atkBase * (2 - 1) + 1; /* sans berserker, une chauve-souris = 2 coups (formule PV = coups × (hits-1) + 1) */
    let found = null;
    for (let g = 0; g < 30 && !found; g++) {
      T2.dungeonFloorsInit();
      if (T2.dg().fl.tutoAsk) T2.dg().fl.tutoAsk = false; /* regen d'etage : on releve la question tuto (voir startFloors) */
      found = T2.dg().fl.rooms.find((r) => r.type === "fight");
    }
    T2.floorEnter(found.id, "L");
    const bat = T2.dg().entities.find((e) => e.t === "bat");
    if (bat) assert.equal(bat.maxHp, hpBat, "les PV des monstres ne gonflent pas avec le berserker");
  });

  it("Garde fantôme : un dégât déclenche 5 s d'invincibilité, recharge 25 s", () => {
    const T = app.T;
    T.setState({ ...T.state(), level: 5, dungeon: { best: 0, kills: 150, runs: 0 } });
    T.setState({ ...T.state(), skills: ["garde"] });
    const d = startFloors(app);
    let fight = d.fl.rooms.find((r) => r.type === "fight");
    for (let g = 0; g < 30 && !fight; g++) { /* un étage avec au moins une salle gardée (génération aléatoire) */
      T.dungeonFloorsInit();
      if (T.dg().fl.tutoAsk) T.dg().fl.tutoAsk = false; /* regen d'etage : on releve la question tuto (voir startFloors) */
      fight = d.fl.rooms.find((r) => r.type === "fight");
    }
    T.floorEnter(fight.id, "L");
    d.entities = [];
    tick(app);
    const slime = { t: "slime", x: d.x + 1, hp: 50, maxHp: 50, dmg: 6, gold: 2, spd: 0, cd: 0, hurt: 0 };
    d.entities.push(slime);
    d.gardeT = 0; d.gardeCd = 0; d.rollT = 0; d.hp = 20;
    tick(app); /* touché : dégâts + déclenchement */
    assert.ok(d.hp < 20, "dégâts subis une fois");
    assert.ok(d.gardeT > 4.9 && d.gardeT <= 5, "invincibilité 5 s (décrémentée par le tick) : " + d.gardeT);
    assert.ok(d.gardeCd > 24.9 && d.gardeCd <= 25, "recharge 25 s : " + d.gardeCd);
    const hpAfter = d.hp;
    tick(app, 0.05, 20); /* 1 s d'invincibilité : plus aucun dégât */
    assert.equal(d.hp, hpAfter, "invincible pendant la garde");
    d.gardeT = 0; /* garde expirée, recharge en cours */
    slime.cd = 0; d.rollT = 0;
    tick(app);
    assert.ok(d.hp < hpAfter, "recharge passée : les dégâts repassent");
    assert.equal(d.gardeT, 0, "pas de re-déclenchement pendant la recharge");
  });
});

describe("skills — pièces (bronze/argent/or) et XP de fin de run", () => {
  let app;
  beforeEach(() => { app = loadApp({ save: heroState() }); });
  afterEach(() => closeApp(app));

  it("un slime tué lâche 1 pièce de bronze, un squelette 1 d'argent, un boss 3 d'or", () => {
    const T = app.T, d = startFloors(app);
    d.entities.push({ t: "slime", x: 6, hp: 0, maxHp: 10, dmg: 1, gold: 2, spd: 1, cd: 0, hurt: 0 });
    tick(app);
    assert.equal(d.coins.length, 1);
    assert.equal(d.coins[0].tier, "bronze");
    d.entities.push({ t: "skeleton", x: 8, hp: 0, maxHp: 10, dmg: 1, gold: 6, spd: 1, cd: 0, hurt: 0 });
    tick(app);
    assert.equal(d.coins.filter((c) => c.tier === "silver").length, 1);
    d.entities.push({ t: "boss", boss: true, x: 5, hp: 0, maxHp: 10, dmg: 1, gold: 80, spd: 1, cd: 0, hurt: 0, spellCd: 5 }); /* loin du héros : ses pièces ne sont pas ramassées instantanément */
    tick(app);
    const golds = d.coins.filter((c) => c.tier === "gold");
    assert.equal(golds.length, 3, "3 pièces d'or de boss");
    assert.ok(d.coins.every((c) => c.val === ({ bronze: 1, silver: 2, gold: 3 })[c.tier]));
  });

  it("les pièces sont ramassées au contact (aimant) et vont en bourse", () => {
    const T = app.T, d = startFloors(app);
    const purse0 = d.purse;
    d.entities.push({ t: "slime", x: d.x + 4, hp: 0, maxHp: 10, dmg: 1, gold: 2, spd: 1, cd: 0, hurt: 0 });
    tick(app, 0.05, 40); /* 2 s : la pièce tombe puis vole vers le héros */
    assert.equal(d.coins.length, 0, "pièce ramassée");
    assert.equal(d.purse, purse0 + 1, "bronze = 1");
  });

  it("les pièces sont VISIBLES au sol : rendu .dg-coin par tier", () => {
    const T = app.T, d = startFloors(app);
    T.setState({ ...T.state(), view: "floors" });
    T.renderAll();
    d.entities.push({ t: "slime", x: 6, hp: 0, maxHp: 10, dmg: 1, gold: 2, spd: 1, cd: 0, hurt: 0 });
    tick(app);
    T.dungeonFloorsRender();
    const vp = app.doc.getElementById("dg-viewport");
    assert.ok(vp, "viewport rendu");
    assert.equal(vp.querySelectorAll(".dg-coin-bronze").length, 1, "pièce de bronze affichée au sol");
    assert.equal(vp.querySelectorAll(".dg-coin-gold").length, 0, "pas de fausse pièce d'or");
  });

  it("fin de run : résumé complet (salles, étages, pièces, XP) + héros et barre d'XP animée", () => {
    const T = app.T, d = startFloors(app);
    const boss = d.fl.rooms.find((r) => r.type === "boss");
    T.floorEnter(boss.id, "L");
    d.entities.find((e) => e.boss).hp = 0;
    tick(app);
    d.purse = 40;
    T.setState({ ...T.state(), view: "floors" });
    T.dungeonEnd(true);
    assert.equal(T.dg().lastResult.floors, 1, "1 étage terminé (boss vaincu)");
    T.renderAll();
    const html = app.doc.body.innerHTML;
    assert.ok(html.includes("Salles découvertes"), "salles découvertes");
    assert.ok(html.includes("Étages terminés"), "étages terminés");
    assert.ok(html.includes("Pièces gagnées"), "pièces gagnées");
    assert.ok(html.includes("XP gagnée"), "XP gagnée");
    assert.ok(html.includes("dg-xp-hero"), "héros dans le résumé");
    assert.ok(html.includes("dg-xp-anim"), "barre d'XP qui se remplit");
  });

  it("écran de fin IN-GAME : grand résumé + barre d'XP + bouton Terminer (l'onglet ne se ferme plus tout seul)", () => {
    const T = app.T, d = startFloors(app);
    const boss = d.fl.rooms.find((r) => r.type === "boss");
    T.floorEnter(boss.id, "L");
    d.entities.find((e) => e.boss).hp = 0;
    tick(app);
    T.dungeonEnd(false);
    const html = T.dgEndScreenHTML();
    assert.ok(html.includes("Terminer"), "bouton Terminer");
    assert.ok(html.includes("dg-xp-anim"), "barre d'XP animée");
    assert.ok(html.includes("Pièces gagnées"), "pièces gagnées");
    assert.ok(html.includes("Étages terminés"), "étages terminés");
    assert.ok(html.includes("dg-result-dead"), "écran de mort");
  });

  it("fin de run : pièces TOUJOURS en banque (mort comprise) + XP = somme triangulaire × étage (+ boss)", () => {
    const T = app.T, d = startFloors(app);
    d.purse = 40;
    const gold0 = T.state().gold;
    const visited = Object.keys(d.fl.visited).length;
    T.dungeonEnd(false); /* mort : les pièces restent gagnées */
    const s = T.state();
    assert.equal(s.gold, gold0 + 40, "pièces en banque même en mourant");
    const tri = visited * (visited + 1) / 2;
    assert.equal(s.dungeon.lastResult.xp, tri, "XP = 1+2+... n salles, étage 1");
    assert.equal(s.xp, tri, "XP versée au héros");
  });

  it("fin de run avec boss tué : bonus XP de 12 salles ; passage de niveau possible", () => {
    const T = app.T, d = startFloors(app);
    const boss = d.fl.rooms.find((r) => r.type === "boss");
    T.floorEnter(boss.id, "L");
    d.entities.find((e) => e.boss).hp = 0;
    tick(app);
    assert.equal(d.bossKills, 1);
    const visited = Object.keys(d.fl.visited).length;
    T.setState({ ...T.state(), xp: T.xpNeeded(T.state().level) - 1 }); /* 1 XP du passage de niveau */
    T.dungeonEnd(true);
    const s = T.state();
    const tri = visited * (visited + 1) / 2;
    assert.equal(s.dungeon.lastResult.xp, tri + 12, "bonus boss = 12 salles × étage 1");
    assert.equal(s.level, 2, "niveau gagné grâce à l'XP de run");
  });
});

describe("skills — déblocage des combos par la progression (Girafe / Aigle / Chien de l'ombre)", () => {
  let app;
  beforeEach(() => { app = loadApp({ save: heroState() }); });
  afterEach(() => closeApp(app));

  it("boss de l'étage 1 : Girafe ; boss de l'étage 2 : Aigle tempête (et pas Girafe)", () => {
    const T = app.T, d = startFloors(app);
    T.dgFloorChooseCombo(d.fl.comboSpots[0].id);
    const boss1 = d.fl.rooms.find((r) => r.type === "boss");
    T.floorEnter(boss1.id, "L");
    d.entities.find((e) => e.boss).hp = 0;
    tick(app);
    assert.ok(T.state().combosUnlocked.includes("girafe"), "Girafe à l'étage 1");
    assert.ok(!T.state().combosUnlocked.includes("aigle"), "pas d'Aigle encore");
    d.phase = "floorclear";
    T.dungeonFloorNext(); /* étage 2 */
    assert.equal(d.fl.floor, 2);
    assert.equal(d.fl.bossDown, false, "nouvel étage : boss vivant");
    const boss2 = d.fl.rooms.find((r) => r.type === "boss");
    T.floorEnter(boss2.id, "L");
    d.entities.find((e) => e.boss).hp = 0;
    tick(app);
    assert.ok(T.state().combosUnlocked.includes("aigle"), "Aigle tempête à l'étage 2");
  });

  it("Chien de l'ombre : étage ENTIÈREMENT exploré + boss vaincu (peu importe l'ordre)", () => {
    const T = app.T, d = startFloors(app);
    T.dgFloorChooseCombo(d.fl.comboSpots[0].id);
    for (const r of d.fl.rooms) r.disc = true; /* tout exploré, boss pas encore tué */
    T.dgFloorCheckChien();
    assert.ok(!T.state().combosUnlocked.includes("chien"), "boss manquant : pas de Chien");
    const boss = d.fl.rooms.find((r) => r.type === "boss");
    T.floorEnter(boss.id, "L");
    d.entities.find((e) => e.boss).hp = 0;
    tick(app);
    assert.ok(T.state().combosUnlocked.includes("chien"), "tout + boss = Chien de l'ombre");
  });

  it("Chien de l'ombre : tuer le boss PUIS finir d'explorer marche aussi (ordre libre)", () => {
    const T = app.T, d = startFloors(app);
    T.dgFloorChooseCombo(d.fl.comboSpots[0].id);
    const boss = d.fl.rooms.find((r) => r.type === "boss");
    T.floorEnter(boss.id, "L");
    d.entities.find((e) => e.boss).hp = 0;
    tick(app);
    assert.ok(d.fl.bossDown, "boss à terre");
    assert.ok(!T.state().combosUnlocked.includes("chien"));
    const missing = d.fl.rooms.find((r) => !r.disc);
    for (const r of d.fl.rooms) { if (r !== missing) r.disc = true; } /* tout l'étage exploré SAUF une salle */
    T.floorEnter(missing.id, "L"); /* la dernière salle découverte complète le déblocage */
    assert.ok(T.state().combosUnlocked.includes("chien"), "Chien débloqué à la dernière salle");
  });
});
