# 📋 Audit d'inventaire — checklist live

> Session 1 de `SESSIONS.md`. États : ✅ implémenté & vérifié dans le code · 🔜 demandé, pas encore implémenté · 🗄️ rangé (à re-valider) · ⚠️ écart constaté entre doc et code.
> Dernière mise à jour : session 1 (audit statique du code + README).
> ✅ **Validé utilisateur** : sections § 1-3 conformes ; checks live OK (sons, fenêtre épinglée/PIP, export-import JSON, quêtes secondaires récurrentes).

## 1. Suivi de tâches (app principale) — ✅ implémenté

| # | Fonctionnalité | Preuve dans le code | Statut |
|---|---|---|---|
| 1.1 | Board Kanban 3 colonnes + glisser-déposer | `tabsHTML`, vues board, `data-action="switch-tab"` | ✅ |
| 1.2 | Filtres libellé + échéance multi-sélection | menus 🏷️ / 📅, « ✨ Tout afficher » | ✅ |
| 1.3 | Niveau de quête automatique (Libre → Boss) | `DIFFS` (l. 570) | ✅ |
| 1.4 | Barre progression verte / barre PV boss | `questProgressBarHTML`, `bossHPHTML` | ✅ |
| 1.5 | Modale double écran : checklist + journal | `CHECKLIST DE QUÊTE` (l. 2245) | ✅ |
| 1.6 | Journal : commentaires datés, liens, pièces jointes (IndexedDB 15 Mo) | base `task-quest-files` (l. 2054) | ✅ |
| 1.7 | Échéances dépassées : tuile rouge | CSS + rendu tuile | ✅ |
| 1.8 | Libellés personnalisés colorés | `LIBELLÉS` (l. 2037) | ✅ |
| 1.9 | Quêtes renommables (double-clic) | éditeur inline tuile | ✅ |
| 1.10 | Retour en arrière + annulation quête terminée (XP rendue) | flèche ↩️, actions undo | ✅ |
| 1.11 | Quêtes secondaires **récurrentes** (quotidien/hebdo/mensuel) | `rec-form`, `rec-board`, bascule (l. 2411) | ✅ |
| 1.12 | Chrono avec fenêtre épinglée au-dessus des onglets | `pip-toggle`, `pipWin` (l. 1044) | ✅ |

## 2. Progression & méta — ✅ implémenté

| # | Fonctionnalité | Preuve | Statut |
|---|---|---|---|
| 2.1 | Création/édition héros (nom, genre, 4 classes, peau) | `hero-form` (l. 2650) | ✅ |
| 2.2 | XP / niveaux / titres (Novice → Légende du Mistral) | HUD `hud-level` | ✅ |
| 2.3 | Streak quotidien | `state.streak`, exploits `streak3`/`streak7` | ✅ |
| 2.4 | Boutique **22 objets**, raretés 4 niveaux | `SHOP_ITEMS` (l. 598) — README disait 21 → corrigé | ✅ ⚠️ |
| 2.5 | 5 slots d'équipement | `EQUIP_SLOTS` (arme, armure, tête, accessoire, pieds) | ✅ |
| 2.6 | Loot boxes (1 / 3 niveaux, ou 60 or) | `lootbox-row` | ✅ |
| 2.7 | **13 exploits** | `ACHIEVEMENTS` (l. 622) — README disait 10 → corrigé | ✅ ⚠️ |
| 2.8 | Stats hebdo (graphique 7 jours) | `statsView`, `.chart` | ✅ |
| 2.9 | Archive des quêtes terminées | `archiveView` | ✅ |
| 2.10 | Thèmes d'apparence | `themeView` | ✅ |
| 2.11 | Export/import JSON de la sauvegarde | `save-export` / `save-import` (l. 3998) | ✅ |
| 2.12 | Sons d'interface générés (WebAudio, 0 fichier) | `playTone`, `soundQuestCreate`… (l. 919) | ✅ |

## 3. 🏰 Le Château (roguelite) — ✅ implémenté

| # | Fonctionnalité | Preuve | Statut |
|---|---|---|---|
| 3.1 | **8 combos** (escargot, aigle, girafe, araignée, rhino, mante, chien, pingouin) | `COMBOS` (l. 1371) | ✅ |
| 3.2 | Actif Z / passif E / roulade Espace-A | mapping touches `dungeonTick` | ✅ |
| 3.3 | Écran « Choisis ton combo » (champion select) | `CHOISIS TON COMBO` (l. 1230) | ✅ |
| 3.4 | Lame couche séparée + miroir de dédoublement | `.dg-blade` / `.dg-twinblade` | ✅ |
| 3.5 | Hitboxes généreuses (DG_STRIKE_GRACE 14 px / BACK 10 px) | constantes combat | ✅ |
| 3.6 | Boss : flash d'annonce + boule de feu renvoyable (-20 % PV) | `dg-cast`, projectiles (l. 3213) | ✅ |
| 3.7 | Onglet plein écran `?castle=1` (se referme en fin de partie) | `isCastleWin` (l. 1198) | ✅ |
| 3.8 | Arène plafonnée 676 px en grand écran | plafond pxm combat | ✅ |
| 3.9 | Galerie combos en lecture seule (onglet Paramètres) | `magicView` | ✅ |

## 4. Demandé, pas encore implémenté — 🔜

| # | Fonctionnalité | État réel | Où |
|---|---|---|---|
| 4.1 | **Gagner des combos en jouant** (seuils par profondeur) | ⚠️ `SESSIONS.md` disait « architecture prête », mais `state.combosUnlocked` **n'existe pas dans le code** — la bannière in-app dit « à venir ». Rien à brancher : session 4 part de zéro (corrigé dans SESSIONS.md) | session 4 |
| 4.2 | Boucle économie Château → compte principal (or pillé) | écran de fin à enrichir | session 5 |
| 4.3 | Château mobile & tactile | handlers touch à créer | session 6 |
| 4.4 | Tutoriel / aide 1er lancement | `state.firstRun` à créer | session 7 |
| 4.5 | Stats temps de jeu réel au Château | accumulation à créer | session 8 |
| 4.6 | Rendu optimisé (fin des re-rendus innerHTML 50 ms) | `dungeonRender` à cibler | session 9 |
| 4.7 | **Mana / pouvoirs par classe** | aucune trace de « mana » ni TTS dans le code → bien rangés, à décider | session 12 |
| 4.8 | Portage Godot | rien commencé | sessions 13-14 |

## 5. Rangé (à re-valider en jouant) — 🗄️

| # | Chantier | Critère de re-validation | Session |
|---|---|---|---|
| 5.1 | Équilibrage difficulté (PV/dégâts/or par salle) | courbes jouables jusqu'au boss 1 sans frustration | 10 |
| 5.2 | Boss spéciaux & variété (2-3 patterns) | patterns distincts, chacun annoncé par son flash | 11 |
| 5.3 | Mana vs passifs de classe | **décision utilisateur préalable** | 12 |

## 6. Technique & risque

| # | Point | État | Statut |
|---|---|---|---|
| 6.1 | Fichier unique autonome `mistral-quest.html` (4 570 lignes) | zéro build, zéro dépendance | ✅ |
| 6.2 | Déploiement continu Pages (`pages.yml`, push main + vibe/**) | copie en `site/index.html` | ✅ |
| 6.3 | ⚠️ **Tests hors dépôt** : 5 suites jsdom (~259 assertions) dans `/tmp` — risque de perte | à rapatrier | 🔜 session 2 |
| 6.4 | ⚠️ Code mort React `src/` (~84 Ko) + `tsconfig.json`, `vite.config.ts`, `index.html` racine | à supprimer | 🔜 session 3 |
| 6.5 | README obsolète (React présenté comme stack active, pas de Château, 21 objets / 10 exploits faux) | réécrit en session 1 | ✅ corrigé |
