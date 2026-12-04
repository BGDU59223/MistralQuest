# ⚔️ Task Quest

*(anciennement Mistral Quest)*

Un gestionnaire de tâches gamifié façon Microsoft Planner, dans une vibe rétro pixel art : chaque tâche accomplie fait gagner de l'XP et de l'or à ton héros, qui monte de niveau et s'achète du stuff.

## Lancer l'app

### En ligne (GitHub Pages)

L'app est déployée automatiquement à chaque push : **https://bgdu59223.github.io/MistralQuest/** — ouvre le lien, actualise après chaque modification poussée, c'est à jour.

### Version un seul fichier (aucune installation)

Ouvrir simplement `mistral-quest.html` dans un navigateur (double-clic). Tout est embarqué : styles, sprites, logique de jeu, sauvegarde localStorage.

## Castle Quest (application mobile)

**https://bgdu59223.github.io/MistralQuest/castle-quest/?app=1** — l'app iPhone (PWA) : s'ouvrir dans Safari puis « Partager → Sur l'écran d'accueil ». Mode app : 4 onglets (🧭 Étages / 🎒 Stuff / 🛒 Boutique / 🧠 Compétences), jeu plein écran en paysage, joystick virtuel + boutons d'action à 70 % d'opacité, écran de rotation si le téléphone est en portrait. Vivre ici : `castle-quest/index.html`, fourche indépendante de `mistral-quest.html` (icônes régénérables avec `node castle-quest/gen-icons.mjs`).

⚠️ **Règle d'isolation** : le développement de l'app se fait UNIQUEMENT dans `castle-quest/`. On ne modifie jamais `mistral-quest.html` pour l'app — les deux fichiers sont des fourches, aucun code partagé, aucune fonctionnalité reportée de l'un vers l'autre sans décision explicite. Les sauvegardes sont distinctes (clés `castle-quest-save-v1` / base IndexedDB propres). L'app web reste déployée à l'URL racine, à l'identique.

## Tests

```bash
npm install
npm test
```

234 assertions sur 6 suites (`tests/`, runner `node:test` + jsdom) : règles de quêtes, sorts, Château (mode linéaire, combos, boss, et mode Étages metroidvania). La CI relance tout à chaque push et **le déploiement Pages est refusé si les tests sont rouges**.

## Fonctionnalités

- **Board Kanban** (À faire / En cours / Terminé) avec glisser-déposer, et fiche héros compacte sur la droite : le board profite de toute la largeur pour tes quêtes
- **Filtres en menus déroulants** : un bouton 🏷️ Libellé et un bouton 📅 Échéance (☠️ En retard / 📆 Cette semaine / 🗓️ Semaine prochaine / 🔭 À venir / Sans échéance) — coche plusieurs options dans chaque liste, les tuiles se filtrent en direct et « ✨ Tout afficher » remet tout à plat
- **Quêtes renommables** : le nom d'une quête se change à tout moment dans sa fenêtre (double-clic sur la tuile)
- **Création de héros** : nom, genre (homme / femme), classes (magicien, guerrier, chasseur, assassin) et couleur de peau — modifiable à tout moment en double-cliquant sur le héros ; en sous-vêtements tant qu'il n'a rien équipé
- **Niveau de quête automatique** : calculé d'après le nombre de points à cocher — 0 point → Libre (0 XP), 1 → Facile (+10 XP · 2 🪙), 2–3 → Moyenne (+25 · 5 🪙), 4–7 → Difficile (+50 · 8 🪙), 8 et plus → Boss (+120 · 12 🪙)
- **Barre de progression verte** sur chaque quête : elle se remplit à chaque étape cochée (0 → N)
- **Boss (8 étapes et plus)** : conservent leur barre de PV rouge qui tombe à chaque étape cochée ; la quête ne bascule jamais toute seule — tu cliques sur « Terminer » et tu racontes ta victoire
- **Modale de quête en double écran** : à gauche la checklist (étapes renommables au double-clic, libellés, échéance) ; à droite le journal de combat — commentaires datés, liens nommés, pièces jointes (Excel, Word, PDF, 15 Mo max par fichier) — avec « Fermer la fenêtre » (gauche) et « Terminer » (droite)
- **Échéances** : la tuile passe entièrement rouge avec texte blanc quand la date est dépassée
- **Libellés personnalisés** : création libre, attribution aux quêtes, code couleur
- **Progression** : barre d'XP, niveaux, titres (Novice → Légende du Mistral)
- **Or & boutique** : armes, armures, casques, bottes, familiers et thèmes de couleurs, avec raretés commun / rare / épique / légendaire
- **Retour en arrière** : petite flèche ↩️ en haut de la tuile (En cours → À faire), boutons d'action compactes, et annulation d'une quête terminée (l'XP est rendue, perte de niveau possible)
- **Streak quotidien** : bonus d'XP croissant si tu complètes au moins une tâche par jour
- **Loot boxes** : 1 offerte tous les 3 niveaux, ou achetable pour 60 pièces d'or
- **10 succès** à débloquer
- **Stats hebdo** : graphique des 7 derniers jours
- **Archive** : les quêtes terminées peuvent être archivées par lot ou une à une, avec leur phrase RP
- **Sauvegarde locale** (localStorage) + export/import JSON, aucun compte requis ; les pièces jointes sont stockées à part, sur ton appareil (IndexedDB)

## Stack

Un fichier unique `mistral-quest.html`, vanilla JS, zéro build. CSS artisanal, sprites pixel art générés en pur CSS (aucune image). Sauvegarde localStorage + IndexedDB (pièces jointes). Tests : `node:test` + jsdom.
