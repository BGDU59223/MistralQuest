# EQUILIBRAGE — Le Château

Fichier de réglage des monstres. **Modifie les valeurs ci-dessous directement dans ce fichier**, puis demande à l'agent : « j'ai modifié EQUILIBRAGE.md, mets à jour le code avec ces valeurs ». Il répercutera les changements dans les DEUX fichiers (site web `mistral-quest.html` + application `castle-quest/index.html`) et mettra à jour ce fichier (colonnes « Code ») pour qu'il reste la référence.

> L'« étage » noté **E** dans les formules = numéro de l'étage (1, 2, 3…).

---

## 1. Monstres (vagues des salles)

Les PV des monstres courants ne sont pas des points fixes : ils sont **relatifs à ton arme** (nombre de coups qu'il faut pour les tuer). Formule dans le code : `PV réels = coups × (attaque du joueur − 1) + 1` (ex. attaque 3 → slime = 7 PV).

### Slime (vert)
| Réglage | Valeur actuelle | Dans le code |
|---|---|---|
| PV | 3 coups de l'arme | `hits = 3` |
| Dégâts | 3 + E | `dmg: 3 + r` |
| Défense | 0 | — |
| Or | 2 + E | `gold: 2 + r` |

### Slime sauteur
| Réglage | Valeur actuelle | Dans le code |
|---|---|---|
| PV | 3 coups de l'arme | `hits = 3` |
| Dégâts | 3 + E | `dmg: 3 + r` |
| Défense | 0 | — |
| Or | 3 + E | `gold: 3 + r` |

### Chauve-souris (vole)
| Réglage | Valeur actuelle | Dans le code |
|---|---|---|
| PV | 2 coups de l'arme | `hits = 2` |
| Dégâts | 2 + E | `dmg: 2 + r` |
| Défense | 0 | — |
| Or | 3 + E | `gold: 3 + r` |

### Squelette (lance des os : 50 % de ses dégâts, toutes les 2,5 s — à partir de l'étage 2)
| Réglage | Valeur actuelle | Dans le code |
|---|---|---|
| PV | 4 coups de l'arme | `hits = 4` |
| Dégâts | 4 + E | `dmg: 4 + r` |
| Défense | 0 | — |
| Or | 6 + E | `gold: 6 + r` |

---

## 2. Mini-boss

### Slime géant (tout seul dans sa salle, 1 maximum par étage)
| Réglage | Valeur actuelle | Dans le code |
|---|---|---|
| PV | 8 + E coups de l'arme (étage 1 = 9 coups) | `hits = 8 + fl` |
| Dégâts | 8 + 2 × E | `dmg: 8 + r * 2` |
| Défense | 0 | — |
| Or | 10 + 2 × E | `gold: 10 + r * 2` |

Apparition : 25 % des salles de passage (ou 12 % en 5e salle) — un seul par étage.

---

## 3. Boss (chambre du boss, un par étage)

| Réglage | Valeur actuelle | Dans le code |
|---|---|---|
| PV (absolus) | 60 + 40 × E | `60 + dg.fl.floor * 40` |
| Dégâts de base | 10 + 3 × E | `10 + dg.fl.floor * 3` |
| Dégâts réels (boule de feu ET contact) | 75 % des dégâts de base (arrondi) | `bsDmg = round(en.dmg * 0.75)` |
| Défense | aucune (tes dégâts s'appliquent pleinement) | — |
| Or (salle) | 80 + 30 × E | `80 + dg.fl.floor * 30` |
| Or (victoire d'étage) | 100 + 40 × E | `100 + dg.fl.floor * 40` |

Détails : enragé à 50 % de PV (+30 % de vitesse) ; se téléporte, tire 3 boules de feu, puis traverse la salle (contact = mêmes dégâts que la boule de feu).

Exemples de PV et dégâts réels du boss :
| Étage | PV | Dégâts de base | Boule de feu / contact |
|---|---|---|---|
| 1 | 100 | 13 | 10 |
| 2 | 140 | 16 | 12 |
| 3 | 180 | 19 | 14 |
| 4 | 220 | 22 | 17 |
| 5 | 260 | 25 | 19 |

---

## 4. Allié : Chien de l'ombre (combo Serviteur de l'ombre)

Calculés au moment de l'invocation, d'après TES stats MAX (pas tes PV actuels) :
| Réglage | Valeur actuelle | Dans le code |
|---|---|---|
| PV | 40 % de tes PV MAX | `round(maxHp * 0.4)` |
| Dégâts | 70 % de ton attaque (100 % en Mode de l'ombre), au rythme de TA vitesse d'attaque | `round(atk * 0.7)` |
| Défense | 70 % de TA défense | `round(def * 0.7)` |
| Vitesse | 120 % de TA vitesse (il rattrape toujours le joueur) | `round(spd * 1.2 * 10) / 10` |
| Or | 0 | — |

---

## 5. Règles de dégâts (ne pas modifier sans savoir)

- Dégâts que TU reçois = dégâts du monstre − TA défense (minimum 1).
- Peau de pierre : dégâts reçus divisés par 2 (arrondi au-dessus).
- Les monstres n'ont PAS de défense : tes dégâts s'appliquent tels quels. La « Défense » ci-dessus sert uniquement si on décide d'en donner un jour aux monstres.
- Le Chien de l'ombre encaisse avec SA défense (70 % de la tienne).
