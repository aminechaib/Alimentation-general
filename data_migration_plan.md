# Plan de migration des données

## 1. Principes

1. **Les fichiers originaux restent intacts.** L'import lit les fichiers en lecture
   seule ; aucune écriture, renommage ou suppression.
2. La migration est **idempotente** : chaque import est identifiable et peut être
   relancé sans créer de doublons (clés naturelles : code-barres, nom fournisseur,
   référence de vente).
3. Les imports sont exécutés via une **commande Artisan dédiée**
   (`php artisan legacy:import`), elle-même transactionnelle par lots.
4. Aucune donnée historique n'est inventée. Les valeurs manquantes reçoivent des
   défauts explicites et documentés.

## 2. Correspondance des champs

### 2.1 `Produit.csv` → `products`
| Source | Cible | Transformation |
|---|---|---|
| Designation Produit | name | `trim`, espaces multiples réduits |
| Code à Barre | barcode | `trim`, `*` retiré ; doublons fusionnés |
| (famille `-`) | category_id | → catégorie « Non classé » |
| Prix Unité | purchase_price | décimal |
| Prix Gros | wholesale_price | décimal |
| Prix Détail | selling_price | décimal ; si 0 → purchase_price |
| Stock | stock_quantity | `max(0, valeur)` (3 893 négatifs → 0) |
| Stock Min | min_stock | décimal |
| Stock Max | max_stock | décimal nullable |
| Expiration | expiration_date | date si parsable |
| — | unit_id | « Pièce » par défaut |

**Mouvement de stock initial :** pour chaque produit importé avec
`stock_quantity > 0`, création d'un `stock_movements` de type `initial`
(`previous = 0`, `new = stock`) pour tracer l'origine. Les produits à stock
négatif importés à 0 sont aussi journalisés avec `reason = "stock négatif source
ramené à 0"`.

### 2.2 `Fournisseur.csv` → `suppliers`
| Source | Cible |
|---|---|
| Designation Fournisseur | name (trim, dédoublonnage casse/espaces) |
| Adresse | address |
| Téléphone | phone (nettoyage des `/`) |
| Reg. Commerciale / NIF / NIS / ART | notes (concaténés) |
| Solde | balance |

Les lignes dont le nom est un code-barres ou un doublon de nom sont importées une
seule fois ; les doublons stricts sont ignorés.

### 2.3 `Bon_Vente_Tous.csv.csv` → `sales`
| Source | Cible |
|---|---|
| Bon N° | (conservé dans `notes` pour traçabilité) + référence reconstruite |
| Date et Heure | sold_at (parse `d/m/Y H:i:s`) |
| Client « Anonyme » | customer_id = NULL (vente comptoir) |
| Montant | **recalculé** depuis les lignes |
| Remise | discount |
| Versement | paid_amount (→ payment) |
| Etat F | status `completed` ; `O` → `cancelled` |
| Utilisateur | mappé vers comptes créés (`legacy_admin`, `legacy_cashier`) |
| Caisse 1 | cash_register « Caisse 1 » (session historique non ouverte) |

### 2.4 `Backup_799_3a.sql` → `sale_items`
| Source | Cible |
|---|---|
| col2 (id bon) | jointure vers la vente correspondante |
| col3 | product_name (instantané) |
| col4 | barcode |
| col5 | unit_price |
| col6 | quantity |
| col7 | total |
| col9 | purchase_price (coût) |
| — | product_id résolu par code-barres |

Règles :
- Les **44 bons orphelins** (détail sans en-tête) sont ignorés et journalisés.
- Les lignes dont le code-barres est absent du catalogue sont rattachées à un
  produit de secours créé à la volée (`Divers` pour `0000000000000`,
  `Produit inconnu <code>` sinon).
- Les totaux d'en-tête sont remplacés par la somme réelle des lignes ; l'écart
  éventuel est conservé dans `notes`.

### 2.5 `Inventaire.csv` → contrôle uniquement
Non importé comme source de vérité. Utilisé pour vérifier la cohérence
`Stock` vs `Stock Phys` ; les écarts sont consignés dans le rapport d'import.

## 3. Import des ventes historiques et stock

**Point critique :** le stock de `Produit.csv` représente l'état **courant** du
magasin, déjà net des ventes passées. Les ventes historiques sont donc importées :

- avec leurs `sale_items` (prix/coûts figés),
- **sans générer de mouvement de stock ni décrémenter `stock_quantity`**,
- marquées `imported_legacy = true` (via `notes`/propriété) pour les distinguer
  des ventes créées dans la nouvelle application.

Cela évite une double déduction et conserve un stock de départ correct.

## 4. Ordre d'exécution

1. Migrations de schéma.
2. Seeders : rôles, permissions, administrateur, unités, catégories par défaut,
   catégories de dépenses, caisse « Caisse 1 », paramètres.
3. `php artisan legacy:import --path=./` :
   a. fournisseurs,
   b. produits + catégorie « Non classé » + unité « Pièce » + mouvements initiaux,
   c. ventes (en-têtes) et lignes (sale_items),
   d. rapport de synthèse dans `storage/logs/legacy-import.log`.
4. Vérifications post-import (ci-dessous).

## 5. Vérifications post-import

| Contrôle | Attendu |
|---|---|
| Nombre de produits | 5 467 (moins fusions doublons éventuels) |
| Codes-barres uniques | oui |
| Nombre de fournisseurs | ≤ 156 |
| Nombre de ventes importées | 7 484 |
| Somme lignes par vente | = total recalculé |
| Bons orphelins ignorés | 44 |
| Produits à stock négatif après import | 0 |
| Ventes historiques ayant modifié le stock | 0 |
| Total stock valorisé | cohérent avec l'inventaire (à 0 près pour les négatifs) |

## 6. Retour arrière (rollback)

- Les fichiers sources étant intacts, un `php artisan migrate:fresh --seed`
  suivi de `legacy:import` reconstruit entièrement la base.
- Les imports utilisent des lots ; en cas d'échec, la transaction du lot est
  annulée et la commande s'arrête avec un code d'erreur non nul.

## 7. Ce qui n'est pas migré

- **Catégories** : source inutilisable (`-`), remplacées par « Non classé ».
- **Unités** : absentes, remplacées par « Pièce ».
- **Clients** : anonymes, pas de fiche créée.
- **Dépenses / caisse / paiements détaillés** : inexistants à la source.
- **Expiration** : seulement 3 dates disponibles, migrées telles quelles.
