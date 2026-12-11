# Alimentation Générale — Gestion de magasin & Point de Vente

Application de gestion complète pour une alimentation générale : point de vente (POS), stock, achats, fournisseurs, dépenses, caisse, clients/crédit, retours, rapports, utilisateurs/rôles et journal d'activité. Interface en français, montants en DZD.

## Stack

- Laravel 12 (PHP 8.4) + Inertia.js 2
- React 19 + TypeScript + Vite
- Tailwind CSS 4 + shadcn/ui
- Spatie Laravel Permission (rôles & permissions)
- Recharts (graphiques)
- SQLite en développement, MySQL/MariaDB recommandé en production

## Fonctionnalités

- **POS** : recherche produit/scan code-barres, panier, remises (selon permission), paiements multiples (espèces, carte, crédit), rendu de monnaie, impression du ticket (58/80 mm), raccourcis clavier.
- **Produits & catégories** : unicité code-barres/SKU, prix d'achat/vente/gros, seuils de stock, archivage/restauration.
- **Stock** : mouvements traçables (vente, achat, retour, ajustement, inventaire), contrôle du stock négatif paramétrable.
- **Achats & fournisseurs** : commandes, réception (mise à jour du stock), paiements fournisseurs, soldes.
- **Ventes** : historique, filtres, détail, annulation (restitution du stock), ticket réimprimable.
- **Retours** : retour partiel/total par ligne, remise en stock, remboursement caisse.
- **Caisse** : ouverture/clôture, fond de caisse, entrées/sorties, écart de caisse.
- **Dépenses** : catégories, pièces jointes, impact trésorerie.
- **Clients & crédit** : ventes à crédit, plafond, solde, règlements.
- **Rapports** : ventes par jour/produit/catégorie/caissier, dépenses, marge, valeur du stock, produits à expiration, rotation lente, export CSV.
- **Administration** : utilisateurs, rôles/permissions, paramètres, unités, journal d'activité.

## Utilisation rapide du POS

Interface pensée pour le clavier et le scanner, sans défilement sur écran large :

- **Scanner + Entrée** : ajoute le produit au panier. Seuls les codes **EAN-13 (13 chiffres)** sont acceptés ; les QR codes voisins sont ignorés automatiquement.
- **Entrée sur champ vide** (ou `F9`) : encaisse immédiatement en **espèces** pour le montant exact.
- **F2** : recherche produit (EAN-8/UPC ou nom). **F4** : retour au scanner. **F8** : vider le panier.
- Paiement par défaut : **espèces**. Sélectionner un client permet de choisir **Crédit** (la dette est affichée et mise à jour).
- Champ « Reçu » optionnel : saisir le montant remis puis `Entrée` pour calculer le rendu et valider.
- **Stock 0** : un administrateur peut activer/désactiver la vente des produits en rupture via le bouton `Stock 0` du POS ou dans **Paramètres → Tickets & stock**.

## Installation

```bash
composer install
npm install

cp .env.example .env
php artisan key:generate

touch database/database.sqlite
php artisan migrate --seed
npm run build
php artisan serve
```

Variables `.env` clés :

```env
APP_NAME="Alimentation Generale"
APP_LOCALE=fr
APP_FALLBACK_LOCALE=fr
APP_TIMEZONE=Africa/Algiers
DB_CONNECTION=sqlite
```

## Comptes par défaut

Créés par les seeders (mot de passe : `password` — **à changer en production**) :

| Rôle | Email |
| --- | --- |
| Admin | `admin@alimentation.dz` |
| Gestionnaire | `manager@alimentation.dz` |
| Caissier | `caissier@alimentation.dz` |
| Responsable stock | `stock@alimentation.dz` |

Les rôles sont : `admin`, `manager`, `cashier`, `stock_manager`. Les permissions suivent la convention `module.action` (ex. `products.view`, `sales.pos`, `reports.financial`, `logs.view`).

## Import des données existantes

Les fichiers sources à la racine (`.sql`, `.csv`) ne sont **jamais modifiés**. L'import est idempotent.

```bash
php artisan legacy:import
# ou
php artisan legacy:import --path=/chemin/vers/fichiers
php artisan legacy:import --skip-sales   # produits et fournisseurs uniquement
```

L'import crée aussi des comptes `legacy.admin@alimentation.dz` et `legacy.cashier@alimentation.dz`. Les ventes historiques ne re-déduisent pas le stock et les stocks négatifs sources sont ramenés à zéro. Un résumé est écrit dans `storage/logs/legacy-import.log`.

Voir `database_analysis.md`, `database_schema.md` et `data_migration_plan.md` pour le détail.

## Sauvegarde & restauration

**SQLite**

```bash
cp database/database.sqlite storage/backups/database-$(date +%F).sqlite
cp storage/backups/database-2026-01-01.sqlite database/database.sqlite
```

**MySQL/MariaDB**

```bash
mysqldump -u USER -p BASE > backup.sql
mysql -u USER -p BASE < backup.sql
```

## Passage en production MySQL/MariaDB

1. Créer la base et l'utilisateur.
2. Mettre à jour `.env` :

```env
DB_CONNECTION=mysql
DB_HOST=127.0.0.1
DB_PORT=3306
DB_DATABASE=alimentation
DB_USERNAME=alimentation
DB_PASSWORD=secret
```

3. Exécuter `php artisan migrate --seed` puis, si besoin, `php artisan legacy:import`.
4. Passer `APP_ENV=production`, `APP_DEBUG=false`, puis `php artisan optimize`.

## Développement

```bash
npm run dev              # Vite en mode watch
php artisan serve
npm run build            # build production
npx tsc --noEmit         # vérification TypeScript
php artisan test         # suite de tests
```

## Structure des données

Schéma complet : `database/migrations/2026_12_11_172743_create_store_tables.php`.
Logique métier transactionnelle : `app/Services/` (`SaleService`, `PurchaseService`, `ReturnService`, `CashRegisterService`, `StockService`, `ExpenseService`).
Contrats JSON du POS : `app/Http/Controllers/PosController.php`.
