# Schéma de la base de données cible

Base relationnelle normalisée. SGBD : **MySQL/MariaDB 8+ en production**, **SQLite
en développement/test**. Toutes les valeurs monétaires sont en `DECIMAL(14,2)` ;
les quantités en `DECIMAL(14,3)` pour autoriser les produits fractionnaires (kg, L).

## 1. Authentification & autorisation

### `users`
| Colonne | Type | Notes |
|---|---|---|
| id | bigint PK | |
| name | string | |
| email | string unique | |
| phone | string nullable | |
| password | string | hash bcrypt |
| is_active | boolean défaut true | désactivation sans suppression |
| locale | string défaut `fr` | prêt pour ar/en |
| email_verified_at | timestamp nullable | |
| remember_token / timestamps | | |

### Tables Spatie Permission
`roles`, `permissions`, `model_has_roles`, `model_has_permissions`, `role_has_permissions`.

## 2. Référentiels produits

### `categories`
`id`, `name`, `slug unique`, `parent_id` (self FK nullable), `description`,
`is_active`, `timestamps`, `deleted_at` (soft delete).

### `units`
`id`, `name` (Pièce, Kilogramme, Gramme, Litre, Millilitre, Boîte, Carton, Pack),
`symbol`, `allows_fraction` (bool), `timestamps`.

### `products`
| Colonne | Type | Notes |
|---|---|---|
| id | bigint PK | |
| name | string | indexé |
| barcode | string unique nullable | **unique** |
| sku | string unique nullable | référence interne |
| category_id | FK categories nullable | |
| unit_id | FK units nullable | |
| brand | string nullable | |
| purchase_price | decimal(14,2) | coût |
| selling_price | decimal(14,2) | prix détail |
| wholesale_price | decimal(14,2) nullable | prix gros |
| stock_quantity | decimal(14,3) défaut 0 | stock courant |
| min_stock | decimal(14,3) défaut 0 | seuil alerte |
| max_stock | decimal(14,3) nullable | |
| expiration_date | date nullable | |
| image_path | string nullable | |
| description | text nullable | |
| is_active | bool | archivable |
| timestamps / softDeletes | | |

Index : `barcode`, `name`, `category_id`, `is_active`, `stock_quantity`.

## 3. Stock

### `stock_movements` (journal immuable)
`id`, `product_id` FK, `type` enum(`initial`,`purchase_receive`,`sale`,
`customer_return`,`supplier_return`,`adjustment`,`damage`,`expiry`,`inventory`),
`quantity` decimal(14,3) (**signé** : + entrée / − sortie), `previous_quantity`,
`new_quantity`, `unit_cost` decimal(14,2) nullable, `reference_type` nullable,
`reference_id` nullable (polymorphe), `reason` text nullable, `user_id` FK,
`created_at`.

> Règle : aucune modification de `products.stock_quantity` sans insertion d'un
> `stock_movement`, le tout dans une transaction.

### `stock_adjustments`
`id`, `product_id`, `type` (`increase`,`decrease`,`damage`,`expiry`,`count`),
`quantity`, `reason`, `user_id`, `created_at`.

## 4. Achats & fournisseurs

### `suppliers`
`id`, `name`, `contact_person`, `phone`, `email`, `address`, `notes`,
`balance` decimal(14,2) défaut 0, `is_active`, `timestamps`, `deleted_at`.

### `purchases`
`id`, `reference` unique (`ACH-YYYYMMDD-00001`), `supplier_id` FK,
`user_id` FK, `status` enum(`draft`,`ordered`,`partially_received`,`received`,`cancelled`),
`order_date` date, `received_at` timestamp nullable, `subtotal`, `discount`,
`total`, `paid_amount`, `due_amount`, `notes`, `timestamps`, `deleted_at`.

### `purchase_items`
`id`, `purchase_id`, `product_id`, `quantity`, `received_quantity` défaut 0,
`unit_cost`, `discount`, `total`.

## 5. Ventes

### `sales`
`id`, `reference` unique (`VTE-YYYYMMDD-00001`), `user_id`, `customer_id` nullable,
`cash_register_session_id` nullable, `subtotal`, `discount`, `total`,
`paid_amount`, `change_amount`, `payment_method` (`cash`,`card`,`credit`,`mixed`),
`status` enum(`completed`,`cancelled`,`refunded`,`partially_refunded`),
`total_cost` (coût des marchandises vendues), `profit`, `notes`,
`sold_at` timestamp, `timestamps`, `deleted_at`.

### `sale_items` (instantané historique figé)
`id`, `sale_id`, `product_id` nullable, `product_name`, `barcode`, `unit_label`,
`quantity`, `unit_price`, `purchase_price`, `discount`, `total`.
> Les prix sont copiés au moment de la vente : une modification tarifaire ultérieure
> du produit ne modifie jamais l'historique.

## 6. Paiements

### `payments` (polymorphe)
`id`, `payable_type`, `payable_id`, `amount`, `method` (`cash`,`card`,`credit`),
`reference` nullable, `user_id`, `paid_at`, `created_at`.
Utilisé pour ventes, achats et règlements clients. Index (`payable_type`,`payable_id`).

## 7. Clients & crédit

### `customers`
`id`, `name`, `phone`, `address`, `credit_limit` decimal, `balance` decimal,
`notes`, `is_active`, `timestamps`, `deleted_at`.

### `customer_payments`
`id`, `customer_id`, `amount`, `method`, `user_id`, `paid_at`, `notes`, `timestamps`.

## 8. Caisse

### `cash_registers`
`id`, `name`, `is_active`, `timestamps`.

### `cash_register_sessions`
`id`, `cash_register_id`, `user_id`, `opening_balance`, `expected_cash`,
`counted_cash` nullable, `difference` nullable, `status` (`open`,`closed`),
`opened_at`, `closed_at` nullable, `closing_notes` nullable, `timestamps`.

### `cash_movements`
`id`, `cash_register_session_id`, `type`
(`opening`,`sale`,`expense`,`withdrawal`,`deposit`,`refund`), `amount` (**signé**),
`reference_type` nullable, `reference_id` nullable, `description`, `user_id`,
`created_at`.

> Une session clôturée est **immuable** ; toute opération est refusée si la session
> n'est pas `open`.

## 9. Dépenses

### `expense_categories`
`id`, `name`, `is_active`, `timestamps`.

### `expenses`
`id`, `expense_category_id`, `description`, `amount`, `payment_method`,
`expense_date` date, `user_id`, `cash_register_session_id` nullable,
`attachment_path` nullable, `timestamps`, `deleted_at`.

## 10. Retours

### `returns`
`id`, `reference` unique, `sale_id` nullable, `supplier_id` nullable,
`type` (`customer`,`supplier`), `reason`, `total`, `user_id`, `timestamps`.

### `return_items`
`id`, `return_id`, `sale_item_id` nullable, `product_id`, `quantity`,
`unit_price`, `total`, `restock` boolean.

## 11. Système

### `settings`
`id`, `key` unique, `value` text, `timestamps`. Paramètres : nom magasin, adresse,
téléphone, devise (`DZD`), largeur ticket (58/80 mm), TVA, autoriser stock négatif,
message pied de ticket, etc.

### `activity_logs`
`id`, `user_id`, `action`, `subject_type` nullable, `subject_id` nullable,
`description`, `properties` json nullable, `ip_address` nullable, `created_at`.

## 12. Relations principales

```
users 1─< sales, purchases, stock_movements, expenses, sessions
categories 1─< products          (self 1─< categories)
units 1─< products
suppliers 1─< purchases          suppliers 1─< returns
purchases 1─< purchase_items >─1 products
sales 1─< sale_items >─1 products
sales 1─< returns 1─< return_items
customers 1─< sales, customer_payments
cash_registers 1─< cash_register_sessions 1─< cash_movements
cash_register_sessions 1─< sales, expenses
expense_categories 1─< expenses
payments (polymorphe) ─> sales | purchases
```

## 13. Index & contraintes clés

- `products.barcode` UNIQUE ; `products.sku` UNIQUE ; `sales.reference` UNIQUE ;
  `purchases.reference` UNIQUE ; `settings.key` UNIQUE ; `returns.reference` UNIQUE.
- FK avec `ON DELETE RESTRICT` pour les références financières (ne pas casser
  l'historique), `ON DELETE SET NULL` pour les références facultatives.
- Index sur dates (`sales.sold_at`, `expenses.expense_date`, `purchases.order_date`),
  sur statuts, sur `sale_items.sale_id`, `stock_movements.product_id`.
- SoftDeletes sur produits, catégories, fournisseurs, ventes, achats, dépenses,
  clients — l'historique financier n'est jamais supprimé physiquement.

## 14. Intégrité transactionnelle

Toutes les écritures critiques (vente, réception d'achat, retour, clôture caisse,
ajustement de stock) s'exécutent dans `DB::transaction()` avec `lockForUpdate()`
sur les lignes produits concernées pour éviter le stock négatif en concurrence.
