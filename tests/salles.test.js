/* Suite "salles" : spécificités des monstres EN SALLE (mode Étages) et rework du Chien de l'ombre.
   - Anti-superposition : les spawns ne se collent ni ne se superposent jamais
   - Slime vert : 3 avances -> concentration 1,5 s (il clignote) -> petit bond de 1/8 de salle
   - Slime bleu : 3 bonds rapides puis LE MÊME petit saut que le vert
   - Squelette dès l'étage 1 : salles marquées, os projectiles gênants mais peu dammageables
   - Mini-boss : PAUSE de 2 s après sa charge (fenêtre de tir du joueur)
   - Chien de l'ombre : les monstres peuvent tuer les serviteurs ; la salle se purge malgré eux */
import { describe, it, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import { loadApp, closeApp, heroState } from "./helpers.js";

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

describe("salles — anti-superposition des spawns (mode Étages)", () => {
  let app;
  beforeEach(() => { app = loadApp({ save: heroState() }); startFloors(app); });
  afterEach(() => closeApp(app));

  it("les monstres au sol ne sont jamais collés ni superposés (écart >= 2,2 tuiles)", () => {
    const T = app.T, d = T.dg();
    d.x = 13; d.y = 0;
    for (let i = 0; i < 6; i++) T.dungeonFloorSpawnMonster(d.fl.floor, i, "slime", "R");
    assert.equal(d.entities.length, 6);
    for (let a = 0; a < d.entities.length; a++) {
      for (let b = a + 1; b < d.entities.length; b++) {
        const gap = Math.abs(d.entities[a].x - d.entities[b].x);
        assert.ok(gap >= 2.2, "écart " + gap.toFixed(2) + " entre les monstres " + a + " et " + b + " : trop collés");
      }
      assert.ok(Math.abs(d.entities[a].x - 13) >= 4, "jamais sur le héros");
    }
  });

  it("un volant et un monstre au sol ne partagent pas non plus la même colonne", () => {
    const T = app.T, d = T.dg();
    d.x = 13; d.y = 0;
    T.dungeonFloorSpawnMonster(d.fl.floor, 0, "slime", "R");
    for (let i = 0; i < 6; i++) T.dungeonFloorSpawnMonster(d.fl.floor, i + 1, "bat", "R");
    const slime = d.entities.find((e) => e.t === "slime");
    for (const b of d.entities) {
      if (b === slime) continue;
      assert.ok(Math.abs(b.x - slime.x) >= 1.5, "écart " + Math.abs(b.x - slime.x).toFixed(2) + " : superposition refusée");
    }
  });
});

describe("salles — le Slime vert concentre puis fait un petit bond", () => {
  let app;
  beforeEach(() => { app = loadApp({ save: heroState() }); startFloors(app); });
  afterEach(() => closeApp(app));

  it("3 avances -> concentration 1,5 s (immobile, il clignote) -> bond de ~1/8 de salle vers le héros", () => {
    const T = app.T, d = T.dg();
    const s = { t: "slime", x: 20, hp: 60, maxHp: 60, dmg: 3, gold: 2, spd: 1.1, cd: 0, hurt: 0, waitT: 0 };
    d.entities = [s];
    d.x = 5; d.y = 0; d.hp = 100;
    for (let t = 0; t < 300 && (s.focusT || 0) <= 0; t++) tick(app, 0.05); /* ~4,9 s : 3 avances de 1,8 tuile */
    assert.ok((s.focusT || 0) > 0, "après 3 avances, il se concentre");
    const x0 = s.x;
    tick(app, 0.05, 10); /* 0,5 s de concentration */
    assert.equal(s.x, x0, "immobile pendant sa concentration");
    let blink = false;
    for (let i = 0; i < 30 && !blink; i++) {
      T.dungeonFloorsRender();
      blink = app.doc.getElementById("dg-viewport").innerHTML.indexOf("opacity:.3") !== -1;
      tick(app, 0.05);
    }
    assert.ok(blink, "il CLIGNOTE pendant sa concentration");
    for (let t = 0; t < 60 && (s.lungeT || 0) <= 0; t++) tick(app, 0.05);
    assert.ok((s.lungeT || 0) > 0, "après la concentration : le petit bond part");
    const x1 = s.x;
    for (let t = 0; t < 10 && (s.lungeT || 0) > 0; t++) tick(app, 0.05);
    const bond = x1 - s.x;
    assert.ok(s.x < x1, "il bondit VERS le héros (à gauche)");
    assert.ok(bond > 2.8 && bond < 4.2, "bond de 1/8 de salle (~3,25 tuiles), pas 1/4 : " + bond.toFixed(2));
    assert.equal(s.wSteps, 0, "le compteur d'avances repart de zéro");
  });
});

describe("salles — le Slime bleu enchaîne 3 bonds rapides puis le même petit saut", () => {
  let app;
  beforeEach(() => { app = loadApp({ save: heroState() }); startFloors(app); });
  afterEach(() => closeApp(app));

  it("3 bonds -> au sol il déclenche le petit bond (pas un 4e rebond)", () => {
    const T = app.T, d = T.dg();
    const h = { t: "hop", x: 20, hp: 60, maxHp: 60, dmg: 3, gold: 3, spd: 1.0, cd: 0, hurt: 0, waitT: 0 };
    d.entities = [h];
    d.x = 5; d.y = 0; d.hp = 100;
    for (let t = 0; t < 400 && (h.lungeT || 0) <= 0; t++) tick(app, 0.05);
    assert.ok((h.lungeT || 0) > 0, "après 3 bonds rapides : le petit saut part");
    assert.ok((h.hopN || 0) < 3, "il ne rebondit pas une 4e fois avant son saut");
    const x1 = h.x;
    for (let t = 0; t < 10 && (h.lungeT || 0) > 0; t++) tick(app, 0.05);
    const bond = x1 - h.x;
    assert.ok(h.x < x1, "il saute VERS le héros");
    assert.ok(bond > 2.8 && bond < 4.2, "LE MÊME petit saut que le vert (~3,25 tuiles) : " + bond.toFixed(2));
  });
});

describe("salles — le Squelette dès l'étage 1 : salles marquées + os", () => {
  let app;
  beforeEach(() => { app = loadApp({ save: heroState() }); startFloors(app); });
  afterEach(() => closeApp(app));

  it("chaque étage marque 1 à 2 salles 'skel' (les plus lointaines)", () => {
    const T = app.T, d = T.dg();
    for (let i = 0; i < 12; i++) {
      T.floorGenerate(1 + (i % 3));
      const marked = d.fl.rooms.filter((r) => r.skel);
      assert.ok(marked.length >= 1 && marked.length <= 2, "1 à 2 salles squelettes par étage : " + marked.length);
    }
  });

  it("une salle marquée 'skel' force un squelette dans la première vague (même à l'étage 1)", () => {
    const T = app.T, d = T.dg();
    d.fl.miniBossDone = true; /* hors salle géant : on teste le forçage du squelette, pas le tirage du géant */
    const waves = T.dgFloorRoomWaves({ type: "fight", skel: true }, 1);
    assert.ok(waves.length >= 1);
    assert.ok(waves[0].includes("skeleton"), "vague : " + JSON.stringify(waves[0]));
  });

  it("en avançant, le squelette lance des os : projectiles gênants mais à 50 % de ses dégâts", () => {
    const T = app.T, d = T.dg();
    const sk = { t: "skeleton", x: 20, hp: 60, maxHp: 60, dmg: 4, gold: 6, spd: 1.3, cd: 0, hurt: 0, waitT: 0 };
    d.entities = [sk];
    d.x = 5; d.y = 0; d.hp = 100;
    d.projectiles = [];
    for (let t = 0; t < 100 && d.projectiles.length === 0; t++) tick(app, 0.05);
    assert.ok(d.projectiles.length > 0, "il lance un os");
    const bone = d.projectiles[0];
    assert.equal(bone.bone, true);
    assert.equal(bone.hostile, true);
    assert.equal(bone.dmg, Math.max(1, Math.round(sk.dmg * 0.5)), "os : 50 % des dégâts du squelette");
    assert.equal(bone.dir, -1, "l'os part vers le héros (à gauche)");
    T.dungeonFloorsRender();
    assert.ok(app.doc.getElementById("dg-viewport").innerHTML.indexOf("dg-bone") !== -1, "l'os est rendu avec sa classe dédiée");
  });
});

describe("salles — mini-boss : PAUSE de 2 s après sa charge", () => {
  let app;
  beforeEach(() => { app = loadApp({ save: heroState() }); startFloors(app); });
  afterEach(() => closeApp(app));

  it("charge finie -> mrest 2 s (immobile) -> nouvelle série de sauts", () => {
    const d = app.T.dg();
    const g = { t: "miniboss", x: 15, hp: 500, maxHp: 500, dmg: 8, gold: 12, spd: 1.2, cd: 0, hurt: 0, waitT: 0, mbState: "charge", mbDir: -1, mbLeft: 0.2 };
    d.entities = [g];
    d.x = 5; d.y = 0; d.hp = 200;
    for (let t = 0; t < 30 && g.mbState !== "mrest"; t++) tick(app, 0.05);
    assert.equal(g.mbState, "mrest", "après sa charge : pause de 2 s");
    const x0 = g.x;
    tick(app, 0.05, 20); /* 1 s */
    assert.equal(g.mbState, "mrest", "toujours en pause à 1 s");
    assert.equal(g.x, x0, "immobile : le joueur peut le frapper");
    for (let t = 0; t < 30 && g.mbState !== "seq"; t++) tick(app, 0.05);
    assert.equal(g.mbState, "seq", "après 2 s de pause : nouvelle série");
    assert.equal(g.mbJumps, 0);
  });
});

describe("salles — Chien de l'ombre : les serviteurs sont mortels, la salle se purge", () => {
  let app;
  beforeEach(() => { app = loadApp({ save: heroState() }); startFloors(app); });
  afterEach(() => closeApp(app));

  it("un monstre au contact frappe le serviteur ; à 0 PV il disparaît", () => {
    const d = app.T.dg();
    const mon = { t: "slime", x: 10, hp: 60, maxHp: 60, dmg: 4, gold: 2, spd: 1.1, cd: 0, hurt: 0, waitT: 0 };
    const dog = { t: "chien", x: 10.2, ally: true, summoned: true, hp: 5, maxHp: 5, dmg: 5, gold: 0, spd: 2, cd: 0, hurt: 0, waitT: 0, allyT: 0 };
    d.entities = [mon, dog];
    d.x = 20; d.y = 0; d.hp = 100;
    tick(app, 0.05);
    assert.ok(dog.hp < 5, "le monstre a frappé le chien : " + dog.hp);
    for (let t = 0; t < 40 && d.entities.indexOf(dog) !== -1; t++) tick(app, 0.05);
    assert.ok(d.entities.indexOf(dog) === -1, "le chien à 0 PV disparaît (les monstres peuvent le tuer)");
  });

  it("le serviteur immortel ne bloque JAMAIS la purge de la salle", () => {
    const d = app.T.dg();
    d.entities = [];
    d.entities.push({ t: "chien", x: 10, ally: true, summoned: true, hp: 10, maxHp: 10, dmg: 5, gold: 0, spd: 2, cd: 0, hurt: 0, waitT: 0, allyT: 0 });
    d.fl.locked = true;
    d.fl.waves = [];
    tick(app, 0.05, 3);
    assert.equal(d.fl.locked, false, "tous les adversaires sont morts : la salle est purgée malgré le chien");
  });

  it("le clone du Mode de l'ombre se dissipe après ses 5 s (le vrai serviteur reste)", () => {
    const d = app.T.dg();
    d.entities = [];
    d.entities.push({ t: "chien", x: 10, ally: true, summoned: true, hp: 10, maxHp: 10, dmg: 5, gold: 0, spd: 2, cd: 0, hurt: 0, waitT: 0, allyT: 0 });
    d.entities.push({ t: "slime", x: 24, hp: 9999, maxHp: 9999, dmg: 0, gold: 2, spd: 0, cd: 0, hurt: 0, waitT: 0 });
    app.T.state().spellSlots.e = "meute";
    app.T.dungeonCast("e"); /* Mode de l'ombre */
    assert.equal(d.ombreT, 5);
    assert.equal(d.entities.filter((e) => e.ally).length, 2, "le serviteur est dédoublé");
    for (let t = 0; t < 110 && d.ombreT > 0; t++) tick(app, 0.05);
    assert.equal(d.ombreT, 0);
    assert.equal(d.entities.filter((e) => e.ally).length, 1, "le clone est dissipé, le vrai reste");
  });
});

describe("salles — équilibrage : direction verrouillée du bond, roulade raccourcie", () => {
  let app;
  beforeEach(() => { app = loadApp({ save: heroState() }); startFloors(app); });
  afterEach(() => closeApp(app));

  it("slime vert : la direction du bond est VERROUILLÉE dès l\'amorce de la concentration (le héros change de côté pendant : le bond ne suit pas)", () => {
    const T = app.T, d = T.dg();
    const s = { t: "slime", x: 13, hp: 60, maxHp: 60, dmg: 3, gold: 2, spd: 1.1, cd: 0, hurt: 0, waitT: 0 };
    d.entities = [s];
    d.x = 25; d.y = 0; d.hp = 100; /* le héros est à DROITE du slime */
    for (let t = 0; t < 300 && (s.focusT || 0) <= 0; t++) tick(app, 0.05);
    assert.ok((s.focusT || 0) > 0, "il se concentre après 3 avances");
    assert.equal(s.lungeDir, 1, "direction figée vers la DROITE (où était le héros à l\'amorce)");
    const xConc = s.x;
    d.x = 5; /* le héros passe de l\'autre côté PENDANT la concentration */
    for (let t = 0; t < 60 && (s.lungeT || 0) <= 0; t++) tick(app, 0.05);
    assert.equal(s.lungeDir, 1, "AUCUN recalcul à la fin de la concentration");
    for (let t = 0; t < 10 && (s.lungeT || 0) > 0; t++) tick(app, 0.05);
    assert.ok(s.x > xConc, "il bondit quand même vers la DROITE (direction d\'origine)");
  });


  it("la roulade rend INVINCIBLE du départ à l'arrivée : aucun dégât sur les 10 ticks, même sur le monstre du point d'arrivée (vulnérable juste après)", () => {
    const T = app.T, d = T.dg();
    d.entities = [];
    d.x = 12.5; d.y = 0; d.onGround = true; d.hp = 100;
    T.dungeonRoll();
    const x0 = d.x;
    const mk = (x) => ({ t: "slime", x: x, hp: 60, maxHp: 60, dmg: 5, gold: 2, spd: 0, cd: 0, hurt: 0, waitT: 0 });
    d.entities.push(mk(x0));        /* un monstre AU point de départ */
    d.entities.push(mk(x0 + 3.9));  /* un monstre AU point d'arrivée */
    tick(app, 0.05, 10);            /* toute la roulade */
    assert.ok(d.rollT <= 0.02, "roulade terminée (résidu flottant toléré)");
    assert.equal(d.hp, 100, "aucun dégât pendant TOUTE la roulade, y compris au point d'arrivée");
    tick(app, 0.05, 2);             /* juste après : il redevient vulnérable */
    assert.ok(d.hp < 100, "vulnérable à nouveau une fois la roulade finie (hp = " + d.hp + ")");
  });

  it("la roulade du joueur parcourt 1/8 de salle + 20 % (~3,9 tuiles) en mode Étages aussi", () => {
    const T = app.T, d = T.dg();
    d.entities = [];
    d.x = 13; d.y = 0; d.onGround = true;
    T.dungeonRoll();
    const x0 = d.x;
    tick(app, 0.05, 10);
    const dist = d.x - x0;
    assert.ok(dist > 3.7 && dist < 4.1, "roulade = 1/8 de salle + 20 % (~3,9 tuiles) : " + dist.toFixed(2));
  });
});

describe("salles — équilibrage 2 : bond ralenti en pleine action, slime bleu verrouillé", () => {
  let app;
  beforeEach(() => { app = loadApp({ save: heroState() }); startFloors(app); });
  afterEach(() => closeApp(app));

  it("slime vert : son bond est RALENTI par la Lame visqueuse PENDANT l\'action", () => {
    const d = app.T.dg();
    const s = { t: "slime", x: 13, hp: 60, maxHp: 60, dmg: 3, gold: 2, spd: 1.1, cd: 0, hurt: 0, waitT: 0, lungeT: 0.35, lungeDir: 1, slowT: 3 };
    d.entities = [s];
    d.x = 5; d.y = 0; d.hp = 100;
    const x0 = s.x;
    for (let t = 0; t < 10 && (s.lungeT || 0) > 0; t++) tick(app, 0.05);
    const bond = s.x - x0;
    assert.ok(bond > 1.0 && bond < 1.7, "bond ralenti (9,3 x 0,4 x 0,35 s ≈ 1,3 tuile) : " + bond.toFixed(2));
  });

  it("slime bleu : la direction de son petit saut est VERROUILLÉE au déclenchement (le héros bouge pendant : le saut ne suit pas)", () => {
    const d = app.T.dg();
    const h = { t: "hop", x: 13, hp: 60, maxHp: 60, dmg: 3, gold: 2, spd: 1.1, cd: 0, hurt: 0, waitT: 0, z: 0, zv: 0, hopN: 3, groundT: 0.05 };
    d.entities = [h];
    d.x = 25; d.y = 0; d.hp = 100; /* le héros est à DROITE */
    for (let t = 0; t < 30 && (h.lungeT || 0) <= 0; t++) tick(app, 0.05);
    assert.ok((h.lungeT || 0) > 0, "le petit saut part après le 3e bond");
    assert.equal(h.lungeDir, 1, "direction figée vers la DROITE (où était le héros)");
    d.x = 5; /* le héros passe de l\'autre côté PENDANT le saut */
    const x0 = h.x;
    for (let t = 0; t < 10 && (h.lungeT || 0) > 0; t++) tick(app, 0.05);
    assert.ok(h.x > x0, "il saute quand même vers la DROITE (direction d\'origine)");
  });
});

describe("salles — Chien de l'ombre : rythme du joueur, PV 40 %, chauve-souris possédée", () => {
  let app;
  beforeEach(() => { app = loadApp({ save: heroState() }); startFloors(app); });
  afterEach(() => closeApp(app));

  it("les serviteurs frappent AU RYTHME de la vitesse d'attaque du joueur (plus de 1,15 s fixe)", () => {
    const T = app.T, d = T.dg();
    const mon = { t: "slime", x: 10, hp: 9999, maxHp: 9999, dmg: 0, gold: 2, spd: 0, cd: 0, hurt: 0, waitT: 0 };
    const dog = { t: "chien", x: 10.1, ally: true, summoned: true, hp: 60, maxHp: 60, dmg: 5, gold: 0, spd: 2, cd: 0, hurt: 0, waitT: 0, allyT: 0 };
    d.entities = [mon, dog];
    d.x = 20; d.y = 0; d.hp = 100;
    const expected = 1 / (1 + T.dungeonTotals().as / 100);
    tick(app, 0.05);
    assert.ok(mon.hp < 9999, "le serviteur frappe le monstre collé");
    assert.ok(Math.abs(dog.cd - expected) < 0.02, "recharge du serviteur = cadence du joueur (" + dog.cd.toFixed(3) + " vs " + expected.toFixed(3) + ")");
    assert.ok(Math.abs(dog.cd - 1.15) > 0.05, "l'ancien 1,15 s fixe ne doit plus exister");
  });

  it("le Chien spectral naît avec 40 % des PV MAX du joueur, même s'il est blessé (source réelle : dungeonTotals, pas dg.maxHp qui vaut 0)", () => {
    const T = app.T, d = T.dg();
    d.hp = 1; /* joueur presque mort : c'est le MAX qui compte, pas les PV actuels */
    T.spawnShadowDog(5);
    const dog = d.entities.find((e) => e.ally);
    assert.ok(dog, "chien non spawné");
    assert.ok(Number.isFinite(dog.maxHp) && dog.maxHp > 1, "PV finis et non triviaux (dg.maxHp vaut 0 en jeu : il ne doit JAMAIS être la source)");
    assert.equal(dog.maxHp, Math.max(1, Math.round(T.dungeonTotals().maxHp * 0.4)), "40 % du MAX réel du joueur");
    assert.equal(dog.hp, dog.maxHp, "il naît avec toute sa vie");
    assert.equal(dog.def, Math.round(T.dungeonTotals().def * 0.7), "70 % de la défense du joueur");
  });

  it("le chien court 120 % de la VITESSE du joueur (il doit rattraper le chacal qui fuit)", () => {
    const T = app.T, d = T.dg();
    T.spawnShadowDog(5);
    const dog = d.entities.find((e) => e.ally);
    assert.ok(dog, "chien non spawné");
    const expected = Math.round(T.dungeonTotals().spd * 1.2 * 10) / 10;
    assert.equal(dog.spd, expected, "120 % de la vitesse réelle du joueur (" + expected + "), plus le vieux 2.0 fixe");
    assert.ok(dog.spd > T.dungeonTotals().spd, "strictement plus rapide que le joueur");
  });

  it("en conditions RÉELLES le chien survit au contact et met des dégâts (régression du one-shot)", () => {
    const T = app.T, d = T.dg();
    const mon = { t: "slime", x: 10, hp: 9999, maxHp: 9999, dmg: 4, gold: 2, spd: 0, cd: 0, hurt: 0, waitT: 0 };
    d.entities = [mon];
    d.x = 20; d.y = 0; d.hp = T.dungeonTotals().maxHp;
    T.spawnShadowDog(9.5); /* spawn SANS toucher à dg.maxHp : exactement comme en jeu */
    const dog = d.entities.find((e) => e.ally);
    tick(app, 0.05, 20); /* 1 seconde de combat au contact */
    assert.ok(mon.hp < 9999, "le chien met des dégâts dès la 1re seconde");
    assert.ok(dog.hp > 0, "le chien survit au contact (plus de 1 PV fantôme)");
  });

  it("le chien encaisse les coups AVEC sa défense (70 % de celle du joueur) : plus de one-shot", () => {
    const T = app.T, d = T.dg();
    const mon = { t: "slime", x: 10, hp: 9999, maxHp: 9999, dmg: 10, gold: 2, spd: 0, cd: 0, hurt: 0, waitT: 0 };
    const dog = { t: "chien", x: 10.1, ally: true, summoned: true, hp: 40, maxHp: 40, dmg: 5, def: 7, gold: 0, spd: 2, cd: 0, hurt: 0, waitT: 0, allyT: 0 };
    d.entities = [mon, dog];
    d.x = 20; d.y = 0; d.hp = 100;
    tick(app, 0.05);
    assert.equal(dog.hp, 37, "10 de dégâts - 7 de défense = 3 subis (40 → 37)");
  });

  it("un allié sans défense propre (monstre possédé) encaisse comme avant", () => {
    const T = app.T, d = T.dg();
    const mon = { t: "slime", x: 10, hp: 9999, maxHp: 9999, dmg: 10, gold: 2, spd: 0, cd: 0, hurt: 0, waitT: 0 };
    const poss = { t: "bat", x: 10.1, ally: true, summoned: true, hp: 60, maxHp: 60, dmg: 5, gold: 0, spd: 2, cd: 0, hurt: 0, waitT: 0, allyT: 0 };
    d.entities = [mon, poss];
    d.x = 20; d.y = 0; d.hp = 100;
    tick(app, 0.05);
    assert.equal(poss.hp, 50, "pas de propriété def = aucun changement de comportement");
  });

  it("la chauve-souris possédée PIQUE vers l'ennemi le plus proche et l'attaque (elle ne reste plus à sa hauteur)", () => {
    const T = app.T, d = T.dg();
    const mon = { t: "slime", x: 12, hp: 9999, maxHp: 9999, dmg: 0, gold: 2, spd: 0, cd: 0, hurt: 0, waitT: 0 };
    const bat = { t: "bat", x: 12, ally: true, summoned: true, hp: 60, maxHp: 60, dmg: 5, gold: 0, spd: 2, cd: 0, hurt: 0, waitT: 0, allyT: 0, flyY: 140 };
    d.entities = [mon, bat];
    d.x = 20; d.y = 0; d.hp = 100;
    tick(app, 0.05, 60);
    assert.ok(bat.flyY < 40, "la chauve-souris doit plonger vers sa cible (flyY=" + Math.round(bat.flyY) + ")");
    assert.ok(mon.hp < 9999, "elle doit attaquer l'ennemi au sol une fois à hauteur");
  });
});
