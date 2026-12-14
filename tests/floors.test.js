/* Suite "floors" : le mode Étages du Château (exploration metroidvania).
   Génération d'étage (grille, connexités, boss écarté), physique (saut à hauteur
   variable, plateformes, trous plafond/sol), verrouillage des salles, butin
   (piédestaux / coffre), boss et passage d'étage, carte façon Castlevania,
   accroupi qui esquive les boules de feu, et mode linéaire intact à côté. */
import { describe, it, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import { loadApp, closeApp, heroState, startRun, plain } from "./helpers.js";

/* Comme startRun, mais pour le mode Étages (dungeonFloorsStart pose pendingMode). */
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

/* Purge la salle courante : les monstres disparaissent, le tick constate et rouvre. */
function clearRoom(app) {
  const d = app.T.dg();
  d.fl.waves = []; /* purge TOUTES les vagues (les salles a objet en ont deux) */
  d.entities = [];
  tick(app);
}

const OPP = { L: "R", R: "L", U: "D", D: "U" };

describe("floors — génération d'étage (20 tirages)", () => {
  let app;
  beforeEach(() => { app = loadApp({ save: heroState() }); startFloors(app); });
  afterEach(() => closeApp(app));

  it("12 salles, cellules uniques, connexités symétriques (même hx), 1 départ + 1 boss à 4+ salles, tout est atteignable", () => {
    const T = app.T;
    for (let seed = 0; seed < 20; seed++) {
      T.dungeonFloorsInit();
      if (T.dg().fl.tutoAsk) T.dg().fl.tutoAsk = false; /* regen d'etage : on releve la question tuto (voir startFloors) */
      const rooms = T.dg().fl.rooms;
      assert.equal(rooms.length, T.DG_FLOOR_ROOMS, "12 salles");
      const cells = new Set(rooms.map((r) => r.gx + "," + r.gy));
      assert.equal(cells.size, rooms.length, "cellules uniques");
      const starts = rooms.filter((r) => r.type === "start");
      const bosses = rooms.filter((r) => r.type === "boss");
      assert.equal(starts.length, 1, "une seule salle de départ");
      assert.equal(bosses.length, 1, "une seule chambre de boss");
      assert.equal(starts[0].id, 0, "le départ est la salle 0");
      /* connexités symétriques : L<->R, U<->D, même hx des deux côtés */
      for (const r of rooms) {
        for (const dir of Object.keys(r.conns)) {
          const c = r.conns[dir];
          const back = rooms[c.to].conns[OPP[dir]];
          assert.ok(back, "connexion retour présente");
          assert.equal(back.to, r.id, "connexion retour vers la bonne salle");
          assert.equal(back.hx, c.hx, "même hx des deux côtés (grilles alignées)");
        }
      }
      /* tout est atteignable depuis le départ */
      const dist = T.dgFloorDist(rooms, 0);
      for (const r of rooms) assert.notEqual(dist[r.id], undefined, "salle atteignable");
      /* boss écarté d'au moins 4 salles du départ */
      assert.ok(dist[bosses[0].id] >= T.DG_FLOOR_BOSS_DIST, "boss à distance >= 4");
      /* au moins 2 coffres + 3 piédestaux (les culs-de-sac convertis en rajoutent) */
      const types = rooms.map((r) => r.type);
      assert.ok(types.filter((t) => t === "chest").length >= 2, "au moins 2 salles coffre");
      assert.ok(types.filter((t) => t === "ped").length >= 3, "au moins 3 salles piédestaux");
    }
  });
});

describe("floors — salle de départ et verrouillage des salles gardées", () => {
  let app;
  beforeEach(() => { app = loadApp({ save: heroState() }); startFloors(app); });
  afterEach(() => closeApp(app));

  it("la salle de départ n'a aucun monstre et ses portes sont ouvertes", () => {
    const d = app.T.dg();
    assert.equal(d.mode, "floors");
    assert.equal(app.T.state().view, "floors");
    assert.equal(d.fl.cur, d.fl.start);
    assert.equal(d.fl.rooms[0].type, "start");
    assert.equal(d.entities.length, 0, "aucun monstre au départ");
    assert.equal(d.fl.locked, false, "portes ouvertes");
    assert.equal(d.fl.visited[0], true, "salle visitée");
  });

  it("entrer dans une salle gardée ferme les portes et fait apparaître les monstres ; purge = portes rouvertes", () => {
    const T = app.T;
    const d = T.dg();
    let fight = d.fl.rooms.find((r) => r.type === "fight");
    for (let g = 0; g < 30 && !fight; g++) { /* un étage peut n'avoir aucune salle gardée (culs-de-sac reconvertis) */
      T.dungeonFloorsInit();
      if (T.dg().fl.tutoAsk) T.dg().fl.tutoAsk = false; /* regen d'etage : on releve la question tuto (voir startFloors) */
      fight = d.fl.rooms.find((r) => r.type === "fight");
    }
    T.floorEnter(fight.id, "L");
    assert.equal(d.fl.cur, fight.id);
    assert.equal(d.fl.locked, true, "portes fermées");
    assert.ok(d.entities.length > 0, "monstres apparus");
    clearRoom(app);
    assert.equal(d.fl.locked, false, "portes rouvertes après purge");
    assert.equal(fight.cleared, true);
  });

  it("les portes fermées bloquent la sortie : impossible de changer de salle tant qu'il reste des monstres", () => {
    const T = app.T;
    const d = T.dg();
    let fight = d.fl.rooms.find((r) => r.type === "fight" && r.conns.R);
    for (let g = 0; g < 30 && !fight; g++) { /* un étage avec une salle gardée à issue droite */
      T.dungeonFloorsInit();
      if (T.dg().fl.tutoAsk) T.dg().fl.tutoAsk = false; /* regen d'etage : on releve la question tuto (voir startFloors) */
      fight = d.fl.rooms.find((r) => r.type === "fight" && r.conns.R);
    }
    assert.ok(fight, "l'étage généré a une salle gardée avec issue à droite");
    T.floorEnter(fight.id, "L");
    d.x = 25.4; /* collé à la porte de droite, portes fermées */
    tick(app);
    assert.equal(d.fl.cur, fight.id, "toujours dans la même salle");
    d.entities = [];
    d.x = 25.4;
    tick(app);
    assert.notEqual(d.fl.cur, fight.id, "sorti après purge");
  });
});

describe("floors — physique : saut à hauteur variable et plateformes", () => {
  let app;
  beforeEach(() => { app = loadApp({ save: heroState() }); startFloors(app); });
  afterEach(() => closeApp(app));

  function jumpApex(release) {
    const T = app.T, d = T.dg();
    d.x = 1.5; d.y = 0; d.vy = 0; d.onGround = true; d.crouch = false;
    T.dungeonJumpStart();
    assert.equal(d.vy, 830, "impulsion de saut");
    if (release) d.jumpHeld = false;
    let maxY = 0, steps = 0;
    while (!d.onGround && steps++ < 100) {
      T.dungeonFloorsTick(0.05);
      maxY = Math.max(maxY, d.y);
    }
    return maxY;
  }

  it("saut maintenu : apex ~132 px (au-dessus des plateformes basses)", () => {
    const apex = jumpApex(false);
    assert.ok(apex > 110 && apex < 150, "apex plein saut ~132, obtenu " + Math.round(apex));
  });

  it("saut relâché tôt : l'élan est coupé, apex nettement plus bas", () => {
    const apex = jumpApex(true);
    assert.ok(apex < 90, "apex coupé bas, obtenu " + Math.round(apex));
  });

  it("plateformes : 3 à 4 par salle, styles variés, celle du haut toujours centrée sous le trou de plafond", () => {
    const T = app.T, d = T.dg();
    for (const r of d.fl.rooms) {
      const plats = T.floorRoomPlatforms(r);
      assert.ok(plats.length >= 3 && plats.length <= 4, "3 ou 4 plateformes");
      assert.ok(plats.every((p) => p.s === 0 || p.s === 1 || p.s === 2), "chaque plateforme a un style");
      if (r.conns.U) {
        assert.equal(plats[0].x, r.conns.U.hx, "plateforme du haut sous le trou");
        assert.ok(plats.slice(1).every((p) => p.y < plats[0].y - 40), "les autres plateformes sont en dessous");
      }
    }
    const styles = new Set();
    for (const r of d.fl.rooms) for (const p of T.floorRoomPlatforms(r)) styles.add(p.s);
    assert.ok(styles.size >= 2, "plusieurs styles de plateformes dans l'étage (" + styles.size + ")");
  });
});

describe("floors — trous : plafond (monter) et sol (descendre)", () => {
  let app;
  beforeEach(() => { app = loadApp({ save: heroState() }); startFloors(app); });
  afterEach(() => closeApp(app));

  function enterCleared(id, side) {
    const T = app.T, d = T.dg();
    T.floorEnter(id, side);
    clearRoom(app);
    return d.fl.rooms[id];
  }

  it("sauté dans le trou du plafond : on arrive DANS la salle du dessus, à CÔTÉ du trou (jamais au-dessus)", () => {
    const T = app.T, d = T.dg();
    const rooms = d.fl.rooms;
    const lower = rooms.find((r) => r.conns.U && r.type !== "start");
    assert.ok(lower, "l'étage généré a au moins une connexion verticale");
    enterCleared(lower.id, "L");
    const upper = rooms[lower.conns.U.to];
    const hx = lower.conns.U.hx;
    /* posé sur la plateforme du haut (centrée sous le trou), on saute dans le trou */
    d.x = hx; d.y = 240; d.vy = 0; d.onGround = true;
    T.dungeonJumpStart();
    let steps = 0;
    while (d.fl.cur === lower.id && steps++ < 40) T.dungeonFloorsTick(0.05);
    assert.equal(d.fl.cur, upper.id, "passé dans la salle du dessus");
    assert.ok(Math.abs(d.x - upper.conns.D.hx) > 1.2, "arrivé À CÔTÉ du trou, pas au-dessus");
    assert.equal(d.y, 0, "posé au sol, pas en l'air");
    assert.equal(d.onGround, true);
  });

  it("tombé dans le trou du sol : on arrive dans la salle du dessous, en hauteur, avec une garde anti re-chute", () => {
    const T = app.T, d = T.dg();
    const rooms = d.fl.rooms;
    const upper = rooms.find((r) => r.conns.D && r.type !== "start");
    assert.ok(upper, "au moins une connexion vers le bas");
    enterCleared(upper.id, "L");
    const lower = rooms[upper.conns.D.to];
    const hx = upper.conns.D.hx;
    d.x = hx; d.y = 0; d.vy = 0; d.onGround = true; d.fl.spawnGuard = 0;
    tick(app);
    assert.equal(d.fl.cur, lower.id, "tombé dans la salle du dessous");
    assert.ok(d.y > 200, "arrivé en hauteur (y=300), pas en train de re-tomber");
    assert.ok(d.fl.spawnGuard > 0, "garde anti-chute en chaîne active");
    assert.equal(Math.abs(d.x - lower.conns.U.hx), 0, "tombé pile dans le trou du plafond de la salle du bas");
  });

  it("la garde anti-chute empêche de retraverser immédiatement le trou", () => {
    const T = app.T, d = T.dg();
    const rooms = d.fl.rooms;
    const upper = rooms.find((r) => r.conns.D && r.type !== "start");
    T.floorEnter(upper.id, "L");
    clearRoom(app);
    const hx = upper.conns.D.hx;
    d.x = hx; d.y = 0; d.vy = 0; d.onGround = true; d.fl.spawnGuard = 0.4;
    tick(app);
    assert.equal(d.fl.cur, upper.id, "le sol est solide pendant la garde");
  });
});

describe("floors — butin : piédestaux (choix) et coffre (pas de choix)", () => {
  let app;
  beforeEach(() => { app = loadApp({ save: heroState() }); startFloors(app); });
  afterEach(() => closeApp(app));

  it("salle piédestaux : 2 objets proposés, on n'en prend qu'un (les stats de run montent)", () => {
    const T = app.T, d = T.dg();
    const ped = d.fl.rooms.find((r) => r.type === "ped");
    T.floorEnter(ped.id, "L");
    assert.equal(d.fl.locked, true);
    clearRoom(app);
    assert.ok(d.fl.loot, "piédestaux apparus après purge");
    assert.equal(d.fl.loot.length, 2, "deux objets au choix");
    assert.notEqual(d.fl.loot[0].item, d.fl.loot[1].item, "deux objets différents");
    const item = d.fl.loot[0].item;
    d.x = d.fl.loot[0].x; d.y = 0; d.downHeld = false;
    tick(app);
    assert.ok(d.fl.hover && d.fl.hover.kind === "ped", "marcher dessus : la fiche s'ouvre");
    assert.ok(d.fl.loot, "la fiche ouverte ne ramasse pas toute seule");
    d.downHeld = true;
    tick(app);
    d.downHeld = false;
    assert.equal(d.fl.loot, null, "butin récupéré en s'accroupissant");
    assert.equal(d.fl.itemCount, 1, "un seul objet pris");
    assert.equal(d.fl.items[item.stat], item.val, "la stat de l'objet pris a augmenté");
    const other = Object.keys(d.fl.items).filter((k) => k !== item.stat);
    assert.ok(other.every((k) => d.fl.items[k] === 0), "les autres stats de run intactes");
  });

  it("les objets de run s'ajoutent bien aux stats totales en mode floors", () => {
    const T = app.T, d = T.dg();
    const before = T.dungeonTotals();
    d.fl.items.atk = 3; d.fl.items.hp = 16; d.fl.items.def = 2;
    const after = T.dungeonTotals();
    assert.equal(after.atk, before.atk + 3);
    assert.equal(after.maxHp, before.maxHp + 16);
    assert.equal(after.def, before.def + 2);
  });

  it("salle coffre : fermé tant que la salle est gardée, ouvert après purge, objet plus fort au ramassage", () => {
    const T = app.T, d = T.dg();
    const chestRoom = d.fl.rooms.find((r) => r.type === "chest");
    T.floorEnter(chestRoom.id, "R");
    assert.ok(d.fl.chest, "coffre présent");
    assert.equal(d.fl.chest.open, false, "coffre fermé");
    const pool = Object.values(T.DG_RUN_ITEMS).filter((i) => i.pool === "chest");
    assert.ok(pool.includes(d.fl.chest.item), "objet tiré du pool coffre (plus fort)");
    clearRoom(app);
    assert.equal(d.fl.chest.open, true, "coffre ouvert après purge");
    d.x = d.fl.chest.x; d.y = 0; d.downHeld = true;
    tick(app);
    assert.equal(d.fl.chest, null, "coffre vidé en s'accroupissant dessus");
    assert.equal(d.fl.itemCount, 1);
    assert.ok(Object.values(d.fl.items).some((v) => v > 0));
  });
});

describe("floors — boss et passage d'étage", () => {
  let app;
  beforeEach(() => { app = loadApp({ save: heroState() }); startFloors(app); });
  afterEach(() => closeApp(app));

  it("la chambre du boss est fermée, le boss apparaît ; vaincu = écran d'étage puis étage 2 régénéré", () => {
    const T = app.T, d = T.dg();
    const bossRoom = d.fl.rooms.find((r) => r.type === "boss");
    T.floorEnter(bossRoom.id, "R");
    assert.equal(d.fl.locked, true, "portes fermées");
    assert.equal(d.entities.length, 1);
    assert.equal(d.entities[0].boss, true);
    assert.equal(d.entities[0].maxHp, 60 + d.fl.floor * 40, "PV du boss d'étage 1");
    d.entities = [];
    tick(app);
    assert.equal(d.phase, "fight", "le boss vaincu, la salle reste ouverte : choix monter / explorer");
    assert.equal(d.fl.locked, false);
    assert.ok(d.fl.stairs, "un escalier apparaît dans la chambre du boss");
    const purseAfterBoss = d.purse;
    assert.ok(purseAfterBoss > 0, "jackpot de boss");
    d.x = d.fl.stairs.x; d.y = 0;
    tick(app);
    assert.equal(d.phase, "fight", "marcher sur l'échelle ouvre une pop-up : la partie CONTINUE");
    const ladder = app.doc.getElementById("dg-ladder");
    assert.ok(ladder, "la pop-up « Grimper au prochain étage » est affichée");
    assert.ok(ladder.textContent.includes("Grimper au prochain étage (étage 2)"), "le libellé exact de la pop-up");
    tick(app, 0.05, 5);
    assert.equal(d.fl.floor, 1, "sans cliquer, il ne se passe rien : on reste à l'étage 1");
    d.x = 3; d.y = 0; d.vy = 0;
    tick(app);
    assert.ok(!app.doc.getElementById("dg-ladder"), "s'éloigner de l'échelle referme la pop-up");
    d.x = d.fl.stairs.x; d.y = 0; d.vy = 0;
    tick(app);
    app.doc.querySelector('[data-action="dg-floor-next"]').click();
    assert.equal(d.fl.floor, 2, "le clic sur la pop-up fait grimper à l'étage 2");
    assert.ok(!app.doc.getElementById("dg-ladder"), "la pop-up disparaît après le clic");
    assert.equal(d.fl.stairs, null, "l'escalier disparaît à l'étage suivant");
    assert.equal(d.phase, "fight");
    assert.equal(d.fl.cur, d.fl.start, "on recommence à la salle de départ");
    assert.equal(Object.keys(d.fl.visited).length, 1, "la carte de l'étage 2 repart de zéro");
    assert.equal(d.fl.rooms.length, T.DG_FLOOR_ROOMS, "12 salles régénérées");
    assert.ok(d.hp > 0, "PV récupérés en partie");
  });

  it("les objets de run sont conservés d'un étage à l'autre", () => {
    const T = app.T, d = T.dg();
    T.dgFloorGrantItem(T.DG_RUN_ITEMS.c_atk);
    assert.equal(d.fl.items.atk, 3);
    const bossRoom = d.fl.rooms.find((r) => r.type === "boss");
    T.floorEnter(bossRoom.id, "R");
    d.entities = [];
    tick(app);
    d.x = d.fl.stairs.x; d.y = 0;
    tick(app);
    app.doc.querySelector('#dg-ladder [data-action="dg-floor-next"]').click(); /* grimper via la pop-up échelle */
    assert.equal(d.fl.items.atk, 3, "objet conservé");
    assert.equal(d.fl.itemCount, 1, "compteur conservé");
    const boss2 = d.fl.rooms.find((r) => r.type === "boss");
    T.floorEnter(boss2.id, "R");
    assert.equal(d.entities[0].maxHp, 60 + 2 * 40, "même boss, plus fort à l'étage 2");
  });

  it("fin de partie en mode floors : la run enregistre l'étage, le nombre d'objets et les salles explorées", () => {
    const T = app.T, d = T.dg();
    T.dgFloorGrantItem(T.DG_RUN_ITEMS.p_hp);
    d.purse = 123;
    const visited = Object.keys(d.fl.visited).length;
    T.dungeonEnd(true);
    const run = T.dg().lastResult;
    assert.equal(run.room, 1, "étage atteint");
    assert.equal(run.items, 1, "objets de run");
    assert.equal(run.rooms, visited, "salles explorées");
    assert.equal(run.retreat, true);
    assert.equal(app.T.state().dungeon.lastResult.room, 1);
  });
});

describe("floors — carte façon Castlevania", () => {
  let app;
  beforeEach(() => { app = loadApp({ save: heroState() }); startFloors(app); });
  afterEach(() => closeApp(app));

  it("l'écran de run affiche le bouton Carte et le badge d'étage", () => {
    const html = app.T.dungeonRunHTML();
    assert.ok(html.includes('data-action="dg-map"'), "bouton carte");
    assert.ok(html.includes("data-dg-floor"), "badge étage");
    assert.ok(html.includes("data-dg-items"), "compteur d'objets");
  });

  it("la carte montre les cases découvertes, le point rouge du héros et des traits vers les issues non explorées", () => {
    const T = app.T, d = T.dg();
    d.fl.mapOpen = true;
    T.dungeonFloorsRender();
    const doc = app.doc;
    assert.ok(doc.querySelector(".dg-mapover"), "overlay carte");
    assert.equal(doc.querySelectorAll(".dgmap-cell.dgmap-on").length, 1, "une seule salle découverte");
    assert.ok(doc.querySelector(".dgmap-dot"), "point rouge du héros");
    const exits = doc.querySelectorAll(".dgmap-exit");
    const startConns = Object.keys(d.fl.rooms[0].conns).length;
    assert.equal(exits.length, startConns * 2, "deux traits par issue non explorée");
    assert.ok(exits.length >= 2, "au moins une issue indiquée");
    assert.ok(!doc.querySelector(".dgmap-boss"), "le boss n'est pas révélé tant qu'il n'est pas découvert");
    /* une salle de plus découverte : la carte grandit */
    const next = d.fl.rooms[d.fl.rooms[0].conns[Object.keys(d.fl.rooms[0].conns)[0]].to];
    T.floorEnter(next.id, "L");
    d.fl.mapOpen = true;
    T.dungeonFloorsRender();
    assert.ok(doc.querySelector(".dgmap-on.dgmap-cur"), "la salle courante est marquée");
    assert.ok(doc.querySelectorAll(".dgmap-cell.dgmap-on").length >= 2);
  });

  it("le bouton Carte ouvre/ferme la carte ; la carte ouverte met le temps en pause", () => {
    const T = app.T, d = T.dg();
    const btn = app.doc.querySelector('[data-action="dg-map"]');
    assert.ok(btn, "bouton carte présent à l'écran");
    btn.dispatchEvent(new app.win.MouseEvent("click", { bubbles: true, cancelable: true }));
    assert.equal(d.fl.mapOpen, true);
    tick(app);
    const xBefore = d.x;
    d.holdMoving = 1;
    tick(app);
    assert.equal(d.x, xBefore, "déplacement en pause carte ouverte");
    d.holdMoving = 0;
    btn.dispatchEvent(new app.win.MouseEvent("click", { bubbles: true, cancelable: true }));
    assert.equal(d.fl.mapOpen, false);
  });
});

describe("floors — accroupi : esquive des boules de feu", () => {
  let app;
  beforeEach(() => { app = loadApp({ save: heroState() }); startFloors(app); });
  afterEach(() => closeApp(app));

  function fireballAt(app, dx) {
    const d = app.T.dg();
    d.projectiles.push({ x: d.x + dx, dir: -1, spd: 6, hostile: true, dmg: 5 });
    return d.projectiles[0];
  }

  it("debout : la boule de feu touche", () => {
    const d = app.T.dg();
    d.x = 1.5; d.y = 0; d.vy = 0; d.onGround = true; /* x=1.5 : jamais au-dessus d'un trou (hx >= 6) */
    d.hp = 100; d.downHeld = false; d.crouch = false;
    fireballAt(app, 0);
    tick(app);
    assert.ok(d.hp < 100, "touché debout");
  });

  it("accroupi : la boule de feu passe au-dessus", () => {
    const d = app.T.dg();
    d.x = 1.5; d.y = 0; d.vy = 0; d.onGround = true;
    d.hp = 100;
    fireballAt(app, 0);
    d.downHeld = true;
    tick(app);
    assert.equal(d.crouch, true, "héros accroupi");
    assert.equal(d.hp, 100, "esquive : aucun dégât");
    d.downHeld = false;
  });
});

describe("floors — apparition des monstres", () => {
  it("aucun monstre ne spawn sur le héros : au moins 4 tuiles de distance", () => {
    const app = loadApp({ save: heroState() });
    try {
      startFloors(app);
      const d = app.T.dg();
      d.x = 13;
      for (let i = 0; i < 60; i++) app.T.dungeonFloorSpawnMonster(d.fl.floor, i);
      for (const en of d.entities) {
        assert.ok(Math.abs(en.x - 13) >= 4, "monstre à " + en.x.toFixed(1) + " : trop près du héros");
        assert.ok(en.x >= 0.8 && en.x <= 24.4, "monstre dans la salle (bornes de clamp du jeu)");
      }
    } finally { closeApp(app); }
  });
});

describe("floors — retours de partie : salles purgées, PV en coups, contrôles, carte", () => {
  let app;
  beforeEach(() => { app = loadApp({ save: heroState() }); startFloors(app); });
  afterEach(() => closeApp(app));

  it("salle purgée : la revisiter ne re-verrouille pas et ne fait pas réapparaître de monstres", () => {
    const T = app.T, d = T.dg();
    let room = d.fl.rooms.find((r) => r.type === "fight");
    for (let g = 0; g < 30 && !room; g++) { /* un étage peut n'avoir aucune salle gardée (culs-de-sac reconvertis) */
      T.dungeonFloorsInit();
      if (T.dg().fl.tutoAsk) T.dg().fl.tutoAsk = false; /* regen d'etage : on releve la question tuto (voir startFloors) */
      room = d.fl.rooms.find((r) => r.type === "fight");
    }
    T.floorEnter(room.id, "L");
    assert.equal(d.fl.locked, true);
    assert.ok(d.entities.length > 0, "monstres à la première entrée");
    clearRoom(app);
    assert.equal(room.cleared, true);
    T.floorEnter(room.id, "R");
    assert.equal(d.fl.locked, false, "portes rouvertes définitivement");
    assert.equal(d.entities.length, 0, "aucun monstre en revisitant");
  });

  it("coffre persistant : revisiter la salle garde le même objet (jamais re-tiré)", () => {
    const T = app.T, d = T.dg();
    const chestRoom = d.fl.rooms.find((r) => r.type === "chest");
    T.floorEnter(chestRoom.id, "R");
    assert.ok(d.fl.chest, "coffre présent");
    const item1 = d.fl.chest.item;
    T.floorEnter(chestRoom.id, "R");
    assert.ok(d.fl.chest, "coffre toujours présent");
    assert.equal(d.fl.chest.item, item1, "même objet qu'à la première entrée");
  });

  it("pas de connexion L ou R : aucun cadre de porte fantôme (mur nu)", () => {
    const T = app.T, d = T.dg();
    const noL = d.fl.rooms.find((r) => !r.conns.L);
    assert.ok(noL, "au moins une salle sans porte à gauche");
    T.floorEnter(noL.id, null);
    T.dungeonFloorsRender();
    const vp = app.doc.getElementById("dg-viewport");
    assert.ok(vp, "viewport rendu");
    assert.ok(!vp.querySelector(".dg-doorx-l"), "pas de porte gauche fictive");
    const noR = d.fl.rooms.find((r) => !r.conns.R);
    assert.ok(noR, "au moins une salle sans porte à droite");
    T.floorEnter(noR.id, null);
    T.dungeonFloorsRender();
    assert.ok(!vp.querySelector(".dg-doorx-r"), "pas de porte droite fictive");
  });

  it("PV en coups : chauve-souris 2 coups, slime 3 coups, squelette 4 coups (relatif à l'attaque)", () => {
    const T = app.T, d = T.dg();
    d.fl.floor = 2; /* le squelette n'apparaît qu'à partir de l'étage 2 */
    for (let i = 0; i < 60; i++) T.dungeonFloorSpawnMonster(d.fl.floor, i);
    const atk = T.dungeonTotals().atk;
    const seen = {};
    for (const en of d.entities) seen[en.t] = en.maxHp;
    assert.equal(seen.bat, atk + 1, "chauve-souris : meurt en 2 coups");
    assert.equal(seen.slime, 2 * atk + 1, "slime : 3 coups");
    assert.equal(seen.skeleton, 3 * atk + 1, "squelette : 4 coups");
  });

  it("clavier floors : Espace = saut (hauteur variable), A = roulade", () => {
    const T = app.T, d = T.dg();
    d.x = 1.5; d.onGround = true; d.crouch = false;
    app.doc.dispatchEvent(new app.win.KeyboardEvent("keydown", { key: " ", bubbles: true, cancelable: true }));
    assert.equal(d.vy, 830, "Espace fait sauter");
    assert.equal(d.jumpHeld, true, "saut maintenu : hauteur variable");
    app.doc.dispatchEvent(new app.win.KeyboardEvent("keyup", { key: " ", bubbles: true }));
    assert.equal(d.jumpHeld, false, "relâcher Espace coupe l'élan");
    app.doc.dispatchEvent(new app.win.KeyboardEvent("keydown", { key: "a", bubbles: true, cancelable: true }));
    assert.equal(d.rollT, 0.28, "A apr\u00e8s le saut (en l'air) : dash a\u00e9rien COURT (0,28 s)");
  });

  it("coup vers le haut (↑) : la lame pique au-dessus du héros et touche les volants", () => {
    const T = app.T, d = T.dg();
    d.x = 13; d.y = 0; d.upHeld = true; d.strikeCd = 0;
    const bat = { t: "bat", x: 13, hp: 10, maxHp: 10, flyY: 110, dmg: 1, gold: 1, spd: 1, cd: 0, hurt: 0 };
    d.entities.push(bat);
    T.dungeonStrike();
    assert.ok(bat.hp < 10, "volant touché vers le haut");
    d.strikeCd = 0; d.upHeld = false;
    const bat2 = { t: "bat", x: 13, hp: 10, maxHp: 10, flyY: 110, dmg: 1, gold: 1, spd: 1, cd: 0, hurt: 0 };
    d.entities.push(bat2);
    T.dungeonStrike();
    assert.equal(bat2.hp, 10, "sans ↑, la lame au sol n'atteint pas un volant en hauteur");
  });

  it("carte : la chambre du boss découverte est signalée dans le titre", () => {
    const T = app.T, d = T.dg();
    d.fl.mapOpen = true;
    T.dungeonFloorsRender();
    assert.ok(!app.doc.querySelector(".dgmap-boss"), "pas révélé avant découverte");
    const bossRoom = d.fl.rooms.find((r) => r.type === "boss");
    T.floorEnter(bossRoom.id, "R");
    d.fl.mapOpen = true;
    T.dungeonFloorsRender();
    const title = app.doc.querySelector(".dgmap-title");
    assert.ok(title && title.textContent.includes("chambre du boss trouvée"), "indication dans le titre");
    assert.ok(app.doc.querySelector(".dgmap-cell.dgmap-boss"), "case du boss marquée");
  });

  it("mode linéaire intact : Espace = roulade, aucun saut", () => {
    const app2 = loadApp({ save: heroState() });
    try {
      startRun(app2, "escargot");
      const d = app2.T.dg();
      app2.doc.dispatchEvent(new app2.win.KeyboardEvent("keydown", { key: " ", bubbles: true, cancelable: true }));
      assert.equal(d.rollT, 0.5, "Espace = roulade en linéaire");
      assert.equal(d.vy, 0, "pas de saut en linéaire");
    } finally { closeApp(app2); }
  });
});

describe("floors — retours de partie 2 : plateformes grimpables, saut, chauves-souris radar, butin unique", () => {
  let app;
  beforeEach(() => { app = loadApp({ save: heroState() }); startFloors(app); });
  afterEach(() => closeApp(app));

  it("chaîne de plateformes grimpable : la première part du sol, chaque marche est atteignable de la précédente", () => {
    const T = app.T, d = T.dg();
    for (const r of d.fl.rooms) {
      const plats = T.floorRoomPlatforms(r);
      const lowest = plats[plats.length - 1];
      assert.ok(lowest.y <= 110, "la marche la plus basse est atteignable du sol (apex ~132, y=" + lowest.y + ")");
      assert.ok(plats.every((p) => p.x - p.w / 2 >= 1.2 && p.x + p.w / 2 <= 24.8), "aucune plateforme ne touche un mur");
      for (let i = 1; i < plats.length; i++) {
        const rise = plats[i - 1].y - plats[i].y;
        assert.ok(rise > 0, "hauteurs décroissantes");
        assert.ok(rise <= 110, "marche verticale atteignable, apex ~132 (obtenu " + rise + ")");
        assert.ok(Math.abs(plats[i].x - plats[i - 1].x) <= 4.3, "portée horizontale atteignable");
      }
    }
  });

  it("maintenir Espace ne fait pas sauter en boucle (auto-repeat ignoré)", () => {
    const T = app.T, d = T.dg();
    d.x = 1.5; d.onGround = true; d.vy = 0; d.crouch = false;
    app.doc.dispatchEvent(new app.win.KeyboardEvent("keydown", { key: " ", bubbles: true, cancelable: true }));
    assert.equal(d.vy, 830, "un appui = un saut");
    let steps = 0;
    while (!d.onGround && steps++ < 60) T.dungeonFloorsTick(0.05);
    assert.ok(d.onGround, "atterri");
    d.vy = 0;
    app.doc.dispatchEvent(new app.win.KeyboardEvent("keydown", { key: " ", bubbles: true, cancelable: true, repeat: true }));
    assert.equal(d.vy, 0, "keydown répété ignoré : pas de rebond");
    d.jumpHeld = false;
  });

  it("chauves-souris : elles foncent moins vite que la course du héros, et se retirent après un contact", () => {
    const T = app.T, d = T.dg();
    const bat = { t: "bat", x: 20, hp: 1, maxHp: 1, dmg: 1, gold: 1, spd: 2.6, cd: 0, hurt: 0, flyY: 150 };
    d.entities.push(bat);
    d.x = 5; d.y = 0;
    T.dungeonFloorsTick(0.05);
    const gain = 20 - bat.x;
    const runSpd = T.dungeonTotals().spd;
    assert.ok(gain > 0, "elle fonce vers le héros");
    assert.ok(gain < runSpd * 0.05, "moins vite que la course : " + gain.toFixed(2) + " tuiles/tick (course " + (runSpd * 0.05).toFixed(2) + ")");
    assert.ok(bat.flyY < 150, "elle descend vers sa hauteur");
    const shy = { t: "bat", x: 5.5, hp: 5, maxHp: 5, dmg: 1, gold: 1, spd: 2.6, cd: 0, hurt: 0, flyY: 30 };
    d.entities = [shy];
    T.dungeonFloorsTick(0.05);
    assert.ok(shy.retreatT > 0, "touché : elle pique puis se retire");
    const after = shy.x;
    T.dungeonFloorsTick(0.05);
    assert.ok(shy.x > after, "en repli, elle s'éloigne du héros");
  });

  it("grâce à l'entrée de salle : les monstres attendent un instant avant de bouger ou d'attaquer", () => {
    const T = app.T, d = T.dg();
    const near = { t: "slime", x: 5.5, hp: 50, maxHp: 50, dmg: 3, gold: 1, spd: 2, cd: 0, hurt: 0, waitT: 0.7 };
    d.entities.push(near);
    d.x = 5; d.y = 0; d.hp = 20;
    tick(app, 0.05);
    assert.equal(d.hp, 20, "pas de dégât pendant la grâce");
    assert.equal(near.x, 5.5, "il ne bouge pas pendant la grâce");
    const far = { t: "slime", x: 20, hp: 50, maxHp: 50, dmg: 3, gold: 1, spd: 2, cd: 0, hurt: 0, waitT: 0.7 };
    d.entities = [far];
    tick(app, 0.05, 20);
    assert.ok(far.x < 20, "une fois la grâce passée, il avance");
  });

  it("culs-de-sac : toute impasse (hors départ et boss) offre un objet (coffre ou piédestaux)", () => {
    const T = app.T, d = T.dg();
    for (let i = 0; i < 20; i++) {
      T.floorGenerate(1 + (i % 3));
      for (const r of d.fl.rooms) {
        const deg = Object.keys(r.conns).length;
        if (deg === 1 && r.type !== "start" && r.type !== "boss") {
          assert.ok(r.type === "chest" || r.type === "ped", "impasse utile, pas une salle vide (étage " + (1 + (i % 3)) + ")");
        }
      }
    }
  });

  it("coup vers le haut : portée verticale limitée (rien n'est touché très haut)", () => {
    const T = app.T, d = T.dg();
    d.x = 13; d.y = 0; d.upHeld = true; d.strikeCd = 0;
    const high = { t: "bat", x: 13, hp: 10, maxHp: 10, flyY: 250, dmg: 1, gold: 1, spd: 1, cd: 0, hurt: 0 };
    d.entities.push(high);
    T.dungeonStrike();
    assert.equal(high.hp, 10, "trop haut : intouchable depuis le sol");
    d.strikeCd = 0;
    const low = { t: "bat", x: 13, hp: 10, maxHp: 10, flyY: 90, dmg: 1, gold: 1, spd: 1, cd: 0, hurt: 0 };
    d.entities.push(low);
    T.dungeonStrike();
    assert.ok(low.hp < 10, "à portée de la lame verticale : touché");
  });

  it("ramassage : marcher dessus ouvre la fiche, s'accroupir prend l'objet (pas de clic)", () => {
    const T = app.T, d = T.dg();
    const ped = d.fl.rooms.find((r) => r.type === "ped");
    T.floorEnter(ped.id, "L");
    clearRoom(app);
    d.x = d.fl.loot[0].x; d.y = 0; d.downHeld = false;
    tick(app);
    assert.ok(d.fl.hover && d.fl.hover.kind === "ped", "marcher dessus ouvre la fiche");
    assert.ok(d.fl.loot, "la fiche ouverte ne ramasse pas toute seule");
    d.downHeld = true;
    tick(app);
    d.downHeld = false;
    assert.equal(d.fl.loot, null, "accroupi dessus : ramassé");
  });

  it("PV max : les PV actuels suivent la proportion de la barre (+16 sur 20 = +80 % des PV en cours)", () => {
    const T = app.T, d = T.dg();
    d.hp = 11;
    const before = T.dungeonTotals().maxHp;
    const item = T.DG_RUN_ITEMS.c_hp; /* Cœur de pierre : +16 PV max */
    T.dgFloorGrantItem(item);
    const after = T.dungeonTotals().maxHp;
    assert.equal(after, before + item.val);
    assert.equal(d.hp, Math.round(11 * after / before), "PV actuels mis à l'échelle de la nouvelle barre");
  });

  it("lancer d'armes : la lame vole à la hauteur du héros (pas au sol)", () => {
    const T = app.T, d = T.dg();
    d.x = 5; d.y = 150;
    const ground = { t: "slime", x: 14, hp: 50, maxHp: 50, dmg: 1, gold: 1, spd: 1, cd: 0, hurt: 0 };
    const air = { t: "bat", x: 8, hp: 50, maxHp: 50, dmg: 1, gold: 1, spd: 1, cd: 0, hurt: 0, flyY: 150 };
    d.entities.push(ground, air);
    d.thrown = { x: 6, dir: 1, spd: 16, hitmap: [], y: 150 };
    tick(app, 0.05, 20);
    assert.equal(ground.hp, 50, "la lame vole en hauteur : le monstre au sol n'est pas touché");
    assert.ok(air.hp < 50, "le volant à hauteur du héros est touché");
  });

  it("butin unique : l'objet pris ne réapparaît pas en revisitant la salle (coffre et piédestaux)", () => {
    const T = app.T, d = T.dg();
    const chestRoom = d.fl.rooms.find((r) => r.type === "chest");
    T.floorEnter(chestRoom.id, "R");
    clearRoom(app);
    assert.equal(d.fl.chest.open, true);
    d.x = d.fl.chest.x; d.y = 0; d.downHeld = true;
    tick(app);
    assert.equal(d.fl.chest, null, "coffre vidé");
    T.floorEnter(chestRoom.id, "R");
    assert.equal(d.fl.chest, null, "l'objet du coffre ne réapparaît pas");
    const ped = d.fl.rooms.find((r) => r.type === "ped");
    T.floorEnter(ped.id, "L");
    clearRoom(app);
    assert.ok(d.fl.loot && d.fl.loot.length === 2, "deux piédestaux");
    d.x = d.fl.loot[0].x; d.y = 0; d.downHeld = true;
    tick(app);
    assert.equal(d.fl.loot, null, "un objet pris");
    T.floorEnter(ped.id, "L");
    assert.equal(d.fl.loot, null, "les piédestaux ne se re-remplissent pas");
  });
});

describe("floors — fenêtre plein écran (?castle=1)", () => {
  it("démarrer une run d'étages DANS la fenêtre castle : pas de crash, viewport rendu, sorts Z/E visibles", () => {
    const app = loadApp({ url: "http://localhost/?castle=1&floors=1", save: heroState() });
    try {
      const T = app.T;
      T.dungeonFloorsStart();
      const d = T.dg();
      assert.equal(d.mode, "floors");
      assert.ok(d.fl && d.fl.rooms, "étage initialisé avant le premier rendu");
      const vp = app.doc.getElementById("dg-viewport");
      assert.ok(vp && vp.innerHTML.includes("dg-floor"), "sol rendu dans le viewport");
      assert.ok(vp.innerHTML.includes("dg-hero"), "héros rendu dans le viewport");
      for (const slot of ["z", "e"]) {
        const el = app.doc.querySelector('[data-dg-ab="' + slot + '"]');
        assert.ok(el, "tuile " + slot + " présente");
        assert.equal(el.parentNode.style.display, "none", "tuile " + slot + " masquée tant que le combo n'est pas choisi");
      }
      T.dgFloorChooseCombo(d.fl.comboSpots[0].id);
      for (const slot of ["z", "e"]) {
        const el = app.doc.querySelector('[data-dg-ab="' + slot + '"]');
        assert.ok(el, "tuile " + slot + " présente");
        assert.notEqual(el.parentNode.style.display, "none", "tuile " + slot + " visible après choix du combo");
      }
      T.dungeonEnd(true);
    } finally { closeApp(app); }
  });

  it("démarrer une run linéaire DANS la fenêtre castle (?castle=1) : viewport rendu, sorts Z/E visibles", () => {
    const app = loadApp({ url: "http://localhost/?castle=1", save: heroState() });
    try {
      const card = app.doc.querySelector('.dg-combo-card[data-combo="escargot"]');
      card.dispatchEvent(new app.win.MouseEvent("click", { bubbles: true, cancelable: true }));
      const d = app.T.dg();
      assert.equal(d.active, true);
      assert.equal(d.mode, "linear");
      const vp = app.doc.getElementById("dg-viewport");
      assert.ok(vp && vp.innerHTML.includes("dg-hero"), "héros rendu en linéaire");
      const z = app.doc.querySelector('[data-dg-ab="z"]');
      assert.ok(z && z.parentNode.style.display !== "none", "tuile Z visible");
      app.T.dungeonEnd(true);
    } finally { closeApp(app); }
  });
});

describe("floors — l'ancien mode linéaire reste intact", () => {
  it("dungeonStart sans pendingMode ouvre bien le mode linéaire", () => {
    const app = loadApp({ save: heroState() });
    try {
      startRun(app, "escargot");
      const d = app.T.dg();
      assert.equal(d.mode, "linear");
      assert.equal(app.T.state().view, "dungeon");
      assert.equal(d.room, 1);
      assert.ok(d.entities.length > 0, "monstres du mode linéaire");
      app.T.dungeonNextRoom();
      assert.equal(d.room, 2);
    } finally { closeApp(app); }
  });

  it("après une run d'étages terminée, la run suivante repart en linéaire (pendingMode consommé)", () => {
    const app = loadApp({ save: heroState() });
    try {
      startFloors(app);
      app.T.dungeonEnd(true);
      startRun(app, "escargot");
      assert.equal(app.T.dg().mode, "linear");
    } finally { closeApp(app); }
  });
});

describe("floors — régression : le boss tué par un SERVITEUR ne fige plus la partie", () => {
  let app;
  beforeEach(() => { app = loadApp({ save: heroState() }); startFloors(app); });
  afterEach(() => closeApp(app));

  it("chien spectral tue le boss héros sur l'escalier : mort traitée, bossDown posé, pas de cadavre, écran d'étage actif", () => {
    const T = app.T, d = T.dg();
    const bossRoom = d.fl.rooms.find((r) => r.type === "boss");
    assert.ok(bossRoom);
    T.floorEnter(bossRoom.id, null);
    tick(app, 0.05, 10); /* le boss se matérialise */
    d.x = 13; d.y = 0; d.vy = 0; d.onGround = true; /* le héros est là où l'escalier va apparaître */
    T.spawnShadowDog(16);
    const boss = d.entities.find((e) => e.boss);
    assert.ok(boss, "boss absent");
    boss.x = 16; boss.hp = 3;
    tick(app, 0.05, 200);
    assert.ok(!d.entities.some((e) => !e.ally && e.hp <= 0), "aucun cadavre ne doit rester (la mort doit être traitée)");
    assert.equal(d.fl.bossDown, true, "bossDown doit être posé même quand c'est le serviteur qui tue");
    assert.equal(T.state().stats.bossKills || 0, 1, "le boss compte exactement UNE fois");
    assert.ok(d.fl.stairs, "l'escalier doit apparaître");
    if (!app.doc.getElementById("dg-ladder")) { /* l'échelle peut apparaître décalée (trou au centre) : on y marche */
      d.x = d.fl.stairs.x; d.y = 0; d.vy = 0; d.onGround = true;
      tick(app);
    }
    assert.equal(d.phase, "fight", "la pop-up de l'échelle s'affiche SANS figer la partie");
    app.T.dungeonFloorsRender();
    const nextBtn = app.doc.querySelector('#dg-ladder [data-action="dg-floor-next"]');
    assert.ok(nextBtn, "le bouton « Grimper au prochain étage » doit être présent");
    nextBtn.click();
    assert.equal(d.fl.floor, 2, "Monter doit passer à l'étage 2 (plus de freeze)");
    assert.equal(d.phase, "fight");
  });

  it("chien spectral tue le boss loin de l'escalier : fanfare + bossDown une seule fois, puis l'escalier marche", () => {
    const T = app.T, d = T.dg();
    const bossRoom = d.fl.rooms.find((r) => r.type === "boss");
    T.floorEnter(bossRoom.id, null);
    tick(app, 0.05, 10);
    d.x = 3; d.y = 0; d.vy = 0; d.onGround = true;
    T.spawnShadowDog(21);
    const boss = d.entities.find((e) => e.boss);
    boss.x = 21; boss.hp = 3;
    tick(app, 0.05, 200);
    assert.equal(d.fl.bossDown, true);
    assert.equal(d.phase, "fight", "le héros n'est pas sur l'escalier : la partie continue");
    assert.ok(!d.entities.some((e) => e.boss), "le boss est bien retiré");
    d.x = d.fl.stairs.x; d.y = 0; d.vy = 0;
    tick(app);
    assert.equal(d.phase, "fight", "marcher sur l'échelle ouvre la pop-up sans figer la partie");
    assert.ok(app.doc.getElementById("dg-ladder"), "la pop-up « Grimper au prochain étage » est là");
  });
});

describe("floors — l'échelle du boss : pop-up « Grimper au prochain étage » (l'écran figé rester/changer est supprimé)", () => {
  let app;
  beforeEach(() => { app = loadApp({ save: heroState() }); startFloors(app); });
  afterEach(() => closeApp(app));

  function purgerBoss() { /* arrive dans la chambre du boss, tue le boss, laisse l'échelle apparaître */
    const T = app.T, d = T.dg();
    const bossRoom = d.fl.rooms.find((r) => r.type === "boss");
    T.floorEnter(bossRoom.id, null);
    tick(app, 0.05, 10);
    d.entities = []; /* le boss tombe : le tick constate et purge */
    tick(app, 0.05, 5);
    assert.ok(d.fl.stairs, "l'échelle apparaît dans la chambre du boss");
    return d;
  }

  it("marcher sur l'échelle ouvre la pop-up ; la partie reste EN JEU (phase fight)", () => {
    const d = purgerBoss();
    d.x = d.fl.stairs.x; d.y = 0; d.vy = 0; d.onGround = true;
    tick(app);
    assert.equal(d.phase, "fight", "plus d'écran figé : le jeu continue");
    const ladder = app.doc.getElementById("dg-ladder");
    assert.ok(ladder, "la pop-up est affichée");
    assert.ok(ladder.textContent.includes("Grimper au prochain étage (étage 2)"), "libellé demandé");
    assert.ok(ladder.querySelector('[data-action="dg-floor-next"]'), "le bouton est cliquable");
  });

  it("ne pas cliquer ne fait RIEN, et s'éloigner referme la pop-up : on peut finir d'explorer l'étage", () => {
    const T = app.T, d = purgerBoss();
    d.x = d.fl.stairs.x; d.y = 0; d.vy = 0; d.onGround = true;
    tick(app, 0.05, 20); /* 1 s posé sur l'échelle sans cliquer */
    assert.equal(d.fl.floor, 1, "pas de clic = pas de changement d'étage");
    assert.equal(d.phase, "fight");
    d.x = 3; d.y = 0; d.vy = 0;
    tick(app);
    assert.ok(!app.doc.getElementById("dg-ladder"), "la pop-up se referme quand on s'éloigne");
    T.floorEnter(d.fl.rooms.find((r) => r.id !== d.fl.cur).id, "L"); /* on va visiter une autre salle */
    tick(app);
    assert.ok(!app.doc.getElementById("dg-ladder"), "toujours aucune pop-up hors de la chambre du boss");
    assert.equal(d.phase, "fight", "on peut continuer à se balader entre les salles");
  });

  it("cliquer « Grimper » fait monter à l'étage suivant et ferme la pop-up", () => {
    const d = purgerBoss();
    d.x = d.fl.stairs.x; d.y = 0; d.vy = 0; d.onGround = true;
    tick(app);
    app.doc.querySelector('#dg-ladder [data-action="dg-floor-next"]').click();
    assert.equal(d.fl.floor, 2, "étage 2 atteint");
    assert.equal(d.phase, "fight");
    assert.ok(!app.doc.getElementById("dg-ladder"), "pop-up fermée après le clic");
    assert.ok(!app.doc.querySelector('[data-action="dg-floor-stay"]'), "l'ancien bouton « Continuer à explorer » n'existe plus");
  });
});

describe("floors — échelle confinée à la chambre du boss, emoji boss sur la carte, plus de soin auto d'étage", () => {
  let app;
  beforeEach(() => { app = loadApp({ save: heroState() }); startFloors(app); });
  afterEach(() => closeApp(app));

  function purgerBoss() { /* tue le boss de l'étage 1 (vraie mort : hp = 0) et laisse l'échelle apparaître */
    const T = app.T, d = T.dg();
    const bossRoom = d.fl.rooms.find((r) => r.type === "boss");
    T.floorEnter(bossRoom.id, null);
    tick(app, 0.05, 10);
    const boss = d.entities.find((e) => e.boss);
    assert.ok(boss, "boss présent dans sa chambre");
    boss.hp = 0; /* le coup fatal du héros : mort traitée au tick suivant */
    tick(app, 0.05, 30);
    assert.equal(d.fl.bossDown, true, "bossDown posé par la vraie mort du boss");
    assert.ok(d.fl.stairs, "l'échelle est apparue dans la chambre du boss");
    return d;
  }

  it("l'échelle n'existe QUE dans la chambre du boss : ni rendu ni pop-up dans les autres salles", () => {
    const T = app.T, d = purgerBoss();
    const stairsX = d.fl.stairs.x;
    /* salle "normale" (fight) : NI le boss NI la salle de départ — rentrer au départ re-pose la fenêtre tuto (state.dgTutoAsked est falsy dans le harnais) qui met le jeu en pause, ce qui n'est pas un état atteignable par un vrai joueur */
    const autre = d.fl.rooms.find((r) => r.type !== "boss" && r.id !== d.fl.start);
    T.floorEnter(autre.id, "L");
    tick(app, 0.05, 3);
    T.dungeonFloorsRender();
    assert.ok(!app.doc.getElementById("dg-viewport").innerHTML.includes("dg-stairs"), "pas d'échelle dessinée hors de la chambre du boss");
    d.x = stairsX; d.y = 0; d.vy = 0; d.onGround = true; /* on marche à l'endroit où l'échelle SERAIT : rien ne doit se passer */
    tick(app, 0.05, 5);
    assert.ok(!app.doc.getElementById("dg-ladder"), "pas de pop-up Grimper hors de la chambre du boss");
    assert.equal(d.phase, "fight");
    const bossRoom = d.fl.rooms.find((r) => r.type === "boss");
    T.floorEnter(bossRoom.id, null);
    tick(app, 0.05, 3);
    T.dungeonFloorsRender();
    assert.ok(app.doc.getElementById("dg-viewport").innerHTML.includes("dg-stairs"), "l'échelle est bien là, dans SA salle");
  });

  it("la carte affiche l'emoji boss SEULEMENT quand le boss est vaincu", () => {
    const T = app.T, d = T.dg();
    const bossRoom = d.fl.rooms.find((r) => r.type === "boss");
    T.floorEnter(bossRoom.id, null); /* découverte de la chambre, boss VIVANT */
    tick(app, 0.05, 5);
    const avant = T.dgFloorMapHTML();
    assert.ok(avant.includes("dgmap-boss"), "la chambre du boss reste marquée (cadre rouge)");
    assert.ok(!avant.includes("dgmap-bossdone"), "pas encore d'emoji boss vaincu");
    const boss = d.entities.find((e) => e.boss);
    boss.hp = 0;
    tick(app, 0.05, 30); /* le boss tombe (vraie mort) */
    assert.equal(d.fl.bossDown, true);
    const apres = T.dgFloorMapHTML();
    assert.ok(apres.includes("dgmap-bossdone"), "l'emoji boss vaincu apparaît sur la carte");
  });

  it("changer d'étage ne soigne PLUS automatiquement ; avec la Sève vitale équipée : exactement +10 %", () => {
    const T = app.T, d = purgerBoss();
    d.hp = 10; d.y = 0; d.vy = 0; d.onGround = true;
    T.state().skills = []; /* aucune compétence équipée */
    d.x = d.fl.stairs.x;
    tick(app);
    app.doc.querySelector('#dg-ladder [data-action="dg-floor-next"]').click();
    assert.equal(d.fl.floor, 2);
    assert.equal(d.hp, 10, "sans Sève vitale : ZÉRO soin au changement d'étage (fini le +40 %)");
    /* avec la Sève vitale : la salle de départ du nouvel étage est une nouvelle salle -> +10 % */
    d.hp = 10;
    const bossRoom2 = d.fl.rooms.find((r) => r.type === "boss");
    T.floorEnter(bossRoom2.id, null);
    tick(app, 0.05, 10);
    const boss2 = d.entities.find((e) => e.boss);
    assert.ok(boss2, "boss de l'étage 2 présent");
    boss2.hp = 0;
    tick(app, 0.05, 30);
    T.state().skills = ["vitalite"];
    d.x = d.fl.stairs.x; d.y = 0; d.vy = 0; d.onGround = true;
    tick(app);
    app.doc.querySelector('#dg-ladder [data-action="dg-floor-next"]').click();
    const attendu = 10 + Math.max(1, Math.round(T.dungeonTotals().maxHp * 0.1));
    assert.equal(d.hp, attendu, "Sève vitale équipée : exactement +10 % des PV max (via la nouvelle salle de départ), rien de plus");
  });
});

describe("floors — roulade et saut combinés", () => {
  let app;
  beforeEach(() => { app = loadApp({ save: heroState() }); startFloors(app); });
  afterEach(() => closeApp(app));

  it("roulade puis saut : la roulade s'arrête NET et le saut part instantanément", () => {
    const T = app.T, d = T.dg();
    d.onGround = true; d.crouch = false; d.rollT = 0; d.rollCd = 0; d.chanT = 0; d.phase = "fight";
    T.dungeonRoll();
    assert.ok(d.rollT > 0, "roulade en cours");
    T.dungeonJumpStart();
    assert.equal(d.rollT, 0, "la roulade doit s'interrompre");
    assert.ok(d.vy > 0, "le saut doit partir immédiatement");
    assert.equal(d.onGround, false);
  });

  it("saut puis roulade : dash aérien — la roulade part en l'air, le saut continue", () => {
    const T = app.T, d = T.dg();
    d.onGround = true; d.crouch = false; d.rollT = 0; d.rollCd = 0; d.chanT = 0; d.phase = "fight";
    T.dungeonJumpStart();
    tick(app, 0.05);
    assert.ok(!d.onGround, "le héros est en l'air");
    const x0 = d.x;
    T.dungeonRoll();
    assert.ok(d.rollT > 0, "la roulade doit pouvoir partir en l'air (dash aérien)");
    tick(app, 0.05);
    assert.ok(d.x > x0, "le dash déplace le héros");
    assert.ok(!d.onGround, "le saut continue pendant le dash");
  });

  it("dash aérien façon Hollow Knight : hauteur GELÉE pendant le dash, la chute ne reprend qu'à la fin", () => {
    const T = app.T, d = T.dg();
    d.onGround = true; d.crouch = false; d.rollT = 0; d.rollCd = 0; d.chanT = 0; d.phase = "fight";
    T.dungeonJumpStart();
    tick(app, 0.05, 6); /* montée puis proche apex */
    const y0 = d.y;
    T.dungeonRoll();
    assert.ok(d.rollT > 0, "dash aérien déclenché");
    tick(app, 0.05, 4); /* 0,2 s de dash */
    assert.ok(Math.abs(d.y - y0) < 1, "pendant le dash le héros garde SA hauteur (y=" + d.y.toFixed(1) + " vs " + y0.toFixed(1) + ")");
    assert.ok(!d.onGround, "toujours en l'air pendant le dash");
    const xDash0 = d.x;
    tick(app, 0.05, 8); /* le dash se termine (0,5 s) */
    assert.ok(d.rollT <= 0, "dash terminé");
    assert.ok(d.x > xDash0 || d.y < y0 - 2, "après le dash : il retombe (la gravité reprend)");
    tick(app, 0.05, 20);
    assert.ok(d.y <= y0, "il est retombé plus bas que son point de dash");
  });
});

describe("floors — la fenêtre tuto opt-in s'affiche dès le lancement et ses boutons sont cliquables", () => {
  it("la question est DÉJÀ dans le viewport au démarrage, sans attendre un tick (les re-renders 20x/s cassaient les clics)", () => {
    const app = loadApp({ save: heroState() });
    try {
      const T = app.T;
      const prev = T.dg();
      if (prev.active) { prev.active = false; if (prev.loop) { app.win.clearInterval(prev.loop); prev.loop = null; } }
      T.dungeonFloorsStart();
      const d = T.dg();
      if (d.loop) { app.win.clearInterval(d.loop); d.loop = null; }
      const vp = app.doc.getElementById("dg-viewport");
      assert.ok(vp.innerHTML.includes("veux-tu de l’aide"), "la question doit être rendue dès dungeonFloorsStart");
      const yes = app.doc.querySelector('[data-action="dg-tuto-yes"]');
      assert.ok(yes, "bouton Oui présent");
      yes.click();
      assert.ok(d.tuto, "le clic sur le bouton rendu démarre le tuto");
      assert.equal(d.fl.tutoAsk, false);
    } finally { closeApp(app); }
  });
});

describe("floors — monstres sur les plateformes (spawn en hauteur, chute au bord, verticalité)", () => {
  let app;
  beforeEach(() => { app = loadApp({ save: heroState() }); startFloors(app); });
  afterEach(() => closeApp(app));

  it("les marcheurs (slime, squelette) peuvent spawn SUR une plateforme, jamais les volants ni les sauteurs", () => {
    const T = app.T, d = T.dg();
    /* plateformes EXPLICITES : le layout reels depend du graphe aleatoire de l'etage
       (1re plateforme calcee sous le trou de plafond, position tiree au hasard) — un test
       qui compterait dessus serait flaky en CI. */
    d.fl.platforms = [{ x: 5, y: 150, w: 6, s: 0 }, { x: 18, y: 90, w: 5, s: 1 }];
    /* UN essai = salle vide : si on accumule 150 monstres, la salle sature et le filet
       anti-superposition devient deterministe (meme X a chaque essai) -> test flaky en CI. */
    const raised = [];
    for (let i = 0; i < 200 && raised.length < 3; i++) {
      d.entities = [];
      T.dungeonFloorSpawnMonster(2, i, i % 2 ? "slime" : "skeleton", "R");
      const en = d.entities[0];
      if (en.groundY != null) raised.push(en);
    }
    d.entities = [];
    for (let i = 0; i < 40; i++) T.dungeonFloorSpawnMonster(2, 200 + i, i % 2 ? "bat" : "hop", "R");
    assert.ok(raised.length > 0, "au moins un marcheur spawn en hauteur (200 essais)");
    for (const en of raised) {
      const p = d.fl.platforms.find((p) => Math.abs(en.x - p.x) <= p.w / 2 - 0.3 && p.y === en.groundY);
      assert.ok(p, "le monstre en hauteur est bien pose sur une plateforme");
    }
    assert.ok(d.entities.filter((en) => en.t === "bat").every((en) => en.groundY == null), "les volants ne spawn pas sur les plateformes");
    assert.ok(d.entities.filter((en) => en.t === "hop").every((en) => en.groundY == null), "les sauteurs non plus");
  });

  it("un monstre sur une plateforme y RESTE tant qu'il est au-dessus, et TOMBE des qu'il en sort (gravite, atterrissage au sol)", () => {
    const T = app.T, d = T.dg();
    const p = d.fl.platforms[0];
    const mon = { t: "slime", x: p.x, hp: 9999, maxHp: 9999, dmg: 1, gold: 1, spd: 0, cd: 0, hurt: 0, waitT: 0, groundY: p.y };
    d.entities = [mon];
    d.x = p.x + 10; d.y = 0; d.hp = 100;
    tick(app, 0.05, 10);
    assert.equal(mon.groundY, p.y, "immobile sur sa plateforme : aucune chute");
    mon.x = p.x + p.w / 2 + 0.5; /* au-dela du bord */
    tick(app, 0.05, 40); /* 2 s : largement assez pour retomber au sol */
    assert.ok(mon.groundY == null || mon.groundY <= 0, "hors plateforme : il tombe jusqu'au sol");
  });

  it("verticalité : un monstre en hauteur ne touche pas le héros au sol et sa lame ne l'atteint pas non plus", () => {
    const T = app.T, d = T.dg();
    const mon = { t: "slime", x: 13, hp: 100, maxHp: 100, dmg: 5, gold: 1, spd: 0, cd: 0, hurt: 0, waitT: 0, groundY: 233 };
    d.entities = [mon];
    d.x = 13; d.y = 0; d.hp = 100;
    tick(app, 0.05);
    assert.equal(d.hp, 100, "en hauteur : il ne touche pas le héros resté au sol");
    T.dungeonStrike();
    assert.equal(mon.hp, 100, "en hauteur : la lame au sol ne l'atteint pas");
    const low = { t: "slime", x: 13, hp: 100, maxHp: 100, dmg: 5, gold: 1, spd: 0, cd: 0, hurt: 0, waitT: 0, groundY: 66 };
    d.entities = [low];
    d.strikeCd = 0;
    T.dungeonStrike();
    assert.ok(low.hp < 100, "plateforme basse : à portée de la lame (hitboxes généreuses)");
  });

  it("le chien au sol ne peut pas frapper une cible en hauteur ; le serviteur volant pique vers elle", () => {
    const T = app.T, d = T.dg();
    const p = d.fl.platforms[0]; /* la plateforme du HAUT (~233 px) : le slime y reste pose pendant tout le test */
    const mon = { t: "slime", x: p.x, hp: 100, maxHp: 100, dmg: 1, gold: 1, spd: 0, cd: 0, hurt: 0, waitT: 0, groundY: p.y };
    const dog = { t: "chien", x: p.x + 0.1, ally: true, summoned: true, hp: 60, maxHp: 60, dmg: 5, gold: 0, spd: 2, cd: 0, hurt: 0, waitT: 0, allyT: 0 };
    d.entities = [mon, dog];
    d.x = 20; d.y = 0; d.hp = 100;
    tick(app, 0.05, 10);
    assert.equal(mon.hp, 100, "cible en hauteur : le chien resté au sol ne fait rien");
    const bat = { t: "bat", x: 12, ally: true, summoned: true, hp: 60, maxHp: 60, dmg: 5, gold: 0, spd: 2, cd: 0, hurt: 0, waitT: 0, allyT: 0, flyY: 140 };
    d.entities = [mon, bat];
    d.x = 20;
    tick(app, 0.05, 10);
    assert.ok(bat.flyY > 140, "le serviteur volant pique VERS la cible en hauteur");
  });
});

describe("floors \u2014 grimoires de run (pi\u00e9destaux et coffres)", () => {
  it("un grimoire ramasse en salle ajoute sa reduction de recharge pour toute la partie", () => {
    const app = loadApp({ save: heroState() });
    try {
      startFloors(app);
      const T = app.T;
      assert.equal(T.dungeonTotals().cdR, 0);
      T.dgFloorGrantItem({ name: "Grimoire ancien", icon: "\U0001F4D7", stat: "cdR", val: 10, pool: "chest" });
      assert.equal(T.dungeonTotals().cdR, 10);
      assert.equal(T.DG_RUN_ITEMS.c_grim.stat, "cdR");
      assert.equal(T.DG_RUN_ITEMS.p_grim.pool, "ped");
    } finally { closeApp(app); }
  });
});

describe("floors \u2014 dash a\u00e9rien : plus court (2/3 de la roulade) et plus vif (+20 %)", () => {
  it("la distance du dash a\u00e9rien vaut ~2/3 de celle de la roulade au sol, \u00e0 vitesse +20 %", () => {
    const app = loadApp({ save: heroState() });
    try {
      const T = app.T;
      startFloors(app);
      const d = T.dg();
      d.entities = []; d.phase = "fight"; d.rollT = 0; d.rollCd = 0; d.chanT = 0; d.crouch = false;

      /* roulade au sol (r\u00e9f\u00e9rence) */
      d.onGround = true; d.x = 13; d.facing = 1; d.rollDir = 1;
      T.dungeonRoll();
      let g = 0;
      for (let i = 0; i < 30 && d.rollT > 0; i++) { const x0 = d.x; tick(app, 0.05); g += d.x - x0; }
      assert.ok(g > 3.4 && g < 4.4, "roulade au sol ~3,9 tuiles (mesur\u00e9 : " + g.toFixed(2) + ")");

      /* dash a\u00e9rien : m\u00eame parcours mais en l'air */
      d.rollT = 0; d.rollCd = 0; d.onGround = true; d.x = 13; d.facing = 1;
      T.dungeonJumpStart();
      tick(app, 0.05);
      assert.ok(!d.onGround, "le h\u00e9ros est en l'air avant le dash");
      T.dungeonRoll();
      assert.ok(d.rollT > 0 && d.rollT <= 0.3, "le dash a\u00e9rien est PLUS COURT (0,28 s, mesur\u00e9 : " + d.rollT.toFixed(2) + ")");
      let a = 0, airTicks = 0;
      for (let i = 0; i < 30 && d.rollT > 0; i++) { const x0 = d.x; tick(app, 0.05); a += d.x - x0; airTicks++; }
      assert.ok(a > 2.1 && a < 3.0, "dash a\u00e9rien ~2/3 de la roulade, ~2,6 tuiles (mesur\u00e9 : " + a.toFixed(2) + ")");
      assert.ok(airTicks <= 7, "le dash a\u00e9rien dure ~0,28 s (plus vif), pas 0,5 s");
    } finally { closeApp(app); }
  });
});
