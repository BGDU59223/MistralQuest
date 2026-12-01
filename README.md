# ⚔️ Task Quest

*(anciennement Mistral Quest)*

Un gestionnaire de tâches gamifié façon Microsoft Planner, dans une vibe rétro pixel art : chaque tâche accomplie fait gagner de l'XP et de l'or à ton héros, qui monte de niveau, s'achète du stuff… et part combattre dans **le Château**, un roguelite en 2D.

## Lancer l'app

### En ligne (GitHub Pages)

L'app est déployée automatiquement à chaque push sur `main` : **https://bgdu59223.github.io/MistralQuest/** — ouvre le lien, actualise après chaque push, c'est à jour.

- Château en plein écran : `https://bgdu59223.github.io/MistralQuest/?castle=1` (onglet dédié qui se referme à la fin de la partie).

### Version un seul fichier (aucune installation)

Ouvrir simplement `mistral-quest.html` dans un navigateur (double-clic). Tout est embarqué : styles, sprites, logique de jeu, sauvegarde localStorage. **Zéro build, zéro dépendance** — c'est la version de référence, celle qui est déployée.

> ⚠️ Le dossier `src/` (Vite + React + TypeScript) est du **code mort** historique, plus maintenu : il sera supprimé (session 3 du découpage, voir `SESSIONS.md`). N'en tenez pas compte.

## Architecture

- **`mistral-quest.html`** (≈ 4 570 lignes, ~268 Ko) : fichier unique autonome — HTML + CSS + vanilla JS, sprites pixel art générés en pur CSS, sons générés en WebAudio (aucun fichier média).
- **Sauvegarde** : `localStorage` (clé `mistral-quest-save-v1`) + export/import JSON via les boutons 💾 Sauvegarde / ♻️ Restaurer ; les pièces jointes sont stockées à part sur l'appareil en IndexedDB (base `task-quest-files`).
- **Déploiement** : workflow `.github/workflows/pages.yml` — à chaque push sur `main` (ou `vibe/**`), le fichier `mistral-quest.html` est copié en `site/index.html` et publié sur GitHub Pages. En cas d'incident API artefacts, relancer manuellement le workflow.
- **Découpage du travail** : voir `SESSIONS.md` (14 sessions, de l'audit au portage Godot).

## Fonctionnalités

### Le suivi de tâches

- **Board Kanban** (À faire / En cours / Terminé) avec glisser-déposer, fiche héros compacte à droite
- **Filtres en menus déroulants** : 🏷️ Libellé et 📅 Échéance (☠️ En retard / 📆 Cette semaine / 🗓️ Semaine prochaine / 🔭 À venir / Sans échéance), multi-sélection, filtre en direct, « ✨ Tout afficher »
- **Quêtes renommables**, **niveau automatique** d'après les points à cocher (Libre → Boss : 0 → +120 XP), **barre de progression verte**, **barre de PV rouge pour les Boss** (8 étapes +, jamais terminées automatiquement)
- **Modale double écran** : checklist (étapes renommables, libellés, échéance) + 📓 journal de combat (commentaires datés, 🔗 liens, 📎 pièces jointes 15 Mo max)
- **Quêtes secondaires récurrentes** : tableau-liège dédié (quotidiennes, hebdo, mensuelles…), création/duplication, bascule quête ↔ quête secondaire
- **Chrono** avec fenêtre épinglée (📌 Épingler : vraie fenêtre toujours au-dessus des autres onglets)
- **Échec d'échéance** : tuile rouge texte blanc ; **retour en arrière** (↩️) et annulation d'une quête terminée (XP rendue)

### La progression

- **Héros personnalisable** : nom, genre, classe (magicien, guerrier, chasseur, assassin), couleur de peau, modification à tout moment (double-clic sur le héros)
- **XP / niveaux / titres** (Novice → Légende du Mistral), **streak quotidien** (bonus croissant), **loot boxes** (1 offerte tous les 3 niveaux, ou 60 or)
- **Boutique** : 22 objets — armes, armures, casques, accessoires, bottes, familiers, thèmes de couleurs — avec raretés commun / rare / épique / légendaire ; 5 slots d'équipement
- **13 exploits** à débloquer, **stats hebdo** (graphique des 7 derniers jours), **archive** des quêtes terminées, **apparence** (thèmes)
- **Sons d'interface** générés (WebAudio, aucun fichier)

### 🏰 Le Château (roguelite)

- **8 combos animaux façon champion select** : écran « Choisis ton combo » au lancement — Escargot, Aigle, Girafe, Araignée, Rhinocéros, Mante religieuse, Chien de l'ombre, Pingouin ; chaque combo = 1 **actif sur Z** + 1 **passif sur E** + roulade sur **Espace/A**
- **Lame en couche séparée** + miroir exact (dédoublement), **hitboxes généreuses** (le bout de lame qui effleure touche)
- **Boss** : flash d'annonce, boule de feu renvoyable (esquive en roulade, renvoi = -20 % PV max du boss)
- **Onglet plein écran** `?castle=1` : arène plafonnée à 676 px en grand écran pour garder les distances de combat validées
- Nouveaux combos à gagner en jouant : à venir (sessions 4-5 de `SESSIONS.md`)

## Tests

Actuellement les 5 suites jsdom (~259 assertions) vivent **hors dépôt** (dans `/tmp`) : elles seront rapatriées dans `tests/` avec une CI (session 2). En attendant, aucune validation automatique au push.
