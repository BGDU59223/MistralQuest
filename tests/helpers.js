/* Harnais de test : charge mistral-quest.html dans jsdom et expose l'etat interne du jeu.
   Le script de l'app est evalue dans la fenetre, avec une sonde `window.__T` injectee
   a la fin de l'IIFE (aucune modification du fichier de l'app : la transformation est
   faite en memoire, au chargement du test). */
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { JSDOM, VirtualConsole } from "jsdom";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SOURCE = readFileSync(path.join(ROOT, "mistral-quest.html"), "utf8");
export const SAVE_KEY = "mistral-quest-save-v1";

/* Repere l'unique bloc <script> de l'app */
const SCRIPT_RE = /<script>([\s\S]*)<\/script>/;

function extractScript() {
  const m = SOURCE.match(SCRIPT_RE);
  if (!m) throw new Error("script de l'app introuvable");
  return m[1];
}

function stripScript() {
  return SOURCE.replace(SCRIPT_RE, "");
}

const PROBE = `
  window.__T = {
    state: function () { return state; },
    setState: function (v) { state = v; },
    dg: function () { return dg; },
    SAVE_KEY: SAVE_KEY,
    SUBTASK_REWARD: SUBTASK_REWARD,
    DIFFS: DIFFS, MAGIC_SPELLS: MAGIC_SPELLS, RUN_SPELLS: RUN_SPELLS, COMBOS: COMBOS,
    SHOP_ITEMS: SHOP_ITEMS, ACHIEVEMENTS: ACHIEVEMENTS, THEMES: THEMES, CLASSES: CLASSES,
    SKINS: SKINS, PAL: PAL, DG_MONS: DG_MONS, DG_SPRITES: DG_SPRITES, DG_GEAR: DG_GEAR,
    DG_STRIKE_GRACE: DG_STRIKE_GRACE, DG_STRIKE_BACK: DG_STRIKE_BACK, DG_SWORD_BACK: DG_SWORD_BACK,
    DG_HERO_HALF: DG_HERO_HALF, DG_HERO_CELL: DG_HERO_CELL, DG_SWORD_LOW: DG_SWORD_LOW, DG_SWORD_HIGH: DG_SWORD_HIGH,
    initialState: initialState, migrate: migrate, saveState: saveState, grantReward: grantReward,
    xpNeeded: xpNeeded, xpMultiplier: xpMultiplier, stepsToTierAndXP: stepsToTierAndXP,
    checkAchievements: checkAchievements, showToast: showToast, lastToast: function () { return lastToast; },
    taskById: taskById, shopById: shopById, completeTask: completeTask, advanceTask: advanceTask,
    moveTask: moveTask, toggleSubtask: toggleSubtask, removeSubtask: removeSubtask, recomputeLevel: recomputeLevel,
    deleteTask: deleteTask, createLabel: createLabel, deleteLabel: deleteLabel,
    renderAll: renderAll, applyTheme: applyTheme, spriteHTML: spriteHTML, heroPal: heroPal,
    weaponPal: weaponPal, heroHTML: heroHTML, questProgressBarHTML: questProgressBarHTML,
    taskCardHTML: taskCardHTML, filterTasks: filterTasks, dungeonComboPickerHTML: dungeonComboPickerHTML,
    dungeonRunHTML: dungeonRunHTML, dungeonView: dungeonView, dungeonStart: dungeonStart,
    dungeonEnd: dungeonEnd, dungeonTick: dungeonTick, dungeonStrike: dungeonStrike,
    dungeonRoll: dungeonRoll, dungeonCast: dungeonCast, dungeonSpellDef: dungeonSpellDef,
    dungeonSetupRoom: dungeonSetupRoom, dungeonNextRoom: dungeonNextRoom, dungeonCleared: dungeonCleared,
    dungeonTotals: dungeonTotals, dgMonBox: dgMonBox, dgPxm: dgPxm, dgHeroGrid: dgHeroGrid,
    dgAbilityUpdate: dgAbilityUpdate, dungeonRender: dungeonRender, dgIcareVolley: dgIcareVolley, gearStats: gearStats,
    fmtDuration: fmtDuration, fmtClock: fmtClock, timerElapsedSec: timerElapsedSec,
    esc: esc, todayKey: todayKey, isCastleWin: isCastleWin, isTestCastleWin: isTestCastleWin,
    runEquip: runEquip, comboIsUnlocked: comboIsUnlocked,
    /* Mode Étages (metroidvania) */
    dungeonFloorsStart: dungeonFloorsStart, dungeonFloorsInit: dungeonFloorsInit, floorEnter: floorEnter,
    dgFloorDist: dgFloorDist, floorGenerate: floorGenerate, floorRoomPlatforms: floorRoomPlatforms,
    dungeonFloorNext: dungeonFloorNext, dungeonFloorCleared: dungeonFloorCleared, dungeonFloorSpawnMonster: dungeonFloorSpawnMonster,
    dgFloorRoomWaves: dgFloorRoomWaves, dgFloorWaveComp: dgFloorWaveComp, dgFloorSpawnWave: dgFloorSpawnWave, dgSpellCdHeld: dgSpellCdHeld,
    dungeonJumpStart: dungeonJumpStart, dungeonFloorsTick: dungeonFloorsTick,
    dungeonFloorsRender: dungeonFloorsRender, dungeonFloorsHome: dungeonFloorsHome,
    DG_FLOOR_ROOMS: DG_FLOOR_ROOMS, DG_FLOOR_BOSS_DIST: DG_FLOOR_BOSS_DIST,
    DG_RUN_ITEMS: DG_RUN_ITEMS, dgFloorRandomItem: dgFloorRandomItem, dgFloorGrantItem: dgFloorGrantItem,
    dgFloorMapHTML: dgFloorMapHTML, mulberry32: mulberry32,
    /* Choix du combo dans la 1re salle (mode Étages) + déblocages */
    COMBOS_BASE: COMBOS_BASE, dgFloorComboPair: dgFloorComboPair, dgFloorChooseCombo: dgFloorChooseCombo,
    dgFloorTakeItem: dgFloorTakeItem, dgFloorUnlockCombo: dgFloorUnlockCombo, dgComboNames: dgComboNames,
    dgFloorComboWait: dgFloorComboWait, dgFloorHoverHTML: dgFloorHoverHTML,
    /* Labo developpeur */
    devTestView: devTestView, devTestLaunch: devTestLaunch,
    /* Compétences permanentes + pièces + XP de run */
    HERO_SKILLS: HERO_SKILLS, skillSlotCount: skillSlotCount, skillIsUnlocked: skillIsUnlocked,
    dgSkillOn: dgSkillOn, skillToggle: skillToggle, skillsView: skillsView,
    dgFloorDropCoins: dgFloorDropCoins, dgFloorCheckChien: dgFloorCheckChien, dgGardeTrigger: dgGardeTrigger,
    spawnShadowDog: spawnShadowDog,
    dgEndScreenHTML: dgEndScreenHTML, dungeonFinish: dungeonFinish,
    /* Confort & ambiance : tuto intégré, aide sorts, ressenti de récompense */
    dgTutoMark: dgTutoMark, dgTutoHTML: dgTutoHTML, dgHelpHTML: dgHelpHTML,
    dgNextUnlockHTML: dgNextUnlockHTML, dgGoldBanner: dgGoldBanner, dgCheckSkillUnlocks: dgCheckSkillUnlocks,
    soundFanfare: soundFanfare, dgConfettiHTML: dgConfettiHTML
  };
`;

/* La sonde est injectee AVANT le bloc d'init (qui fait `return` tot en mode timer/castle,
   sinon __T n'existerait pas dans ces modes). */
const INIT_MARK = "if (isTimerWin()) { initTimerWindow(); return; }";

function instrument(script) {
  const i = script.indexOf(INIT_MARK);
  if (i < 0) throw new Error("bloc d'init introuvable");
  return script.slice(0, i) + PROBE + script.slice(i);
}

export function loadApp(opts = {}) {
  const vc = new VirtualConsole();
  vc.on("jsdomError", () => {});
  const dom = new JSDOM(stripScript(), {
    url: opts.url || "http://localhost/",
    runScripts: "outside-only",
    pretendToBeVisual: true,
    virtualConsole: vc,
  });
  const win = dom.window;
  if (opts.save) win.localStorage.setItem(SAVE_KEY, JSON.stringify(opts.save));
  win.eval(instrument(extractScript()));
  return { dom, win, doc: win.document, T: win.__T };
}

export function closeApp(app) {
  try {
    const d = app.T.dg();
    if (d && d.loop) app.win.clearInterval(d.loop);
  } catch (e) { /* deja ferme */ }
  try { app.win.close(); } catch (e) { /* no-op */ }
}

export function heroState() {
  return {
    hero: { name: "Testeur", cls: "guerrier", skin: "#f2c199", gender: "homme" },
    equipment: { arme: "baton" },
    castleReset: 1, /* l'app pose ce drapeau au 1er chargement : on le pre-positionne pour que le save de test soit respecte tel quel */
  };
}

/* Demarre une run du Chateau puis coupe la boucle 50 ms (les tests pilotent dungeonTick a la main).
   Si une run est deja ouverte, elle est fermee d'abord : dungeonStart ne fait rien sinon. */
export function startRun(app, combo) {
  const T = app.T;
  const prev = T.dg();
  if (prev.active) {
    prev.active = false;
    if (prev.loop) { app.win.clearInterval(prev.loop); prev.loop = null; }
  }
  const s = T.state();
  T.setState({
    ...s,
    hero: s.hero || heroState().hero,
    combo: combo || s.combo || "escargot",
  });
  T.dungeonStart();
  const d = T.dg();
  if (d.loop) { app.win.clearInterval(d.loop); d.loop = null; }
  return d;
}

/* Avance salle apres salle par le vrai chemin (dungeonNextRoom) jusqu'a `n`.
   Ouvre une run d'abord si besoin : sans run active, dungeonRender et le rendu
   de l'ecran de boss ne font rien. */
export function goToRoom(app, n) {
  const T = app.T;
  if (!T.dg().active) startRun(app);
  while (T.dg().room < n) T.dungeonNextRoom();
  return T.dg();
}

/* pxm de reference : offsetWidth vaut 0 sous jsdom -> repli 676 / 26 */
export const PX = 676 / 26;

export function makeEnemy(app, x, hp = 6, extra = {}) {
  const en = { t: "slime", x, hp, maxHp: hp, dmg: 4, gold: 3, spd: 1.1, cd: 0, hurt: 0, ...extra };
  app.T.dg().entities.push(en);
  return en;
}

/* Les objets viennent du realm jsdom : on repasse par JSON pour les comparer au realm de test */
export function plain(v) {
  return JSON.parse(JSON.stringify(v));
}

export function mkTask(app, props = {}) {
  const t = {
    id: "t" + Math.random().toString(36).slice(2, 8),
    title: "Quete de test",
    diff: "facile",
    status: "todo",
    subtasks: [],
    createdAt: "",
    dueDate: null,
    labels: [],
    notes: [],
    links: [],
    attachments: [],
    archived: false,
    timeSpent: 0,
    timerStart: null,
    ...props,
  };
  app.T.state().tasks.push(t);
  return t;
}
