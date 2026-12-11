# Analyse des bases de données existantes

> Phase 1 — Inspection. Aucun fichier original n'a été modifié, renommé ou supprimé.
> Tous les fichiers analysés se trouvent dans le dossier racine du projet.

## 1. Inventaire des fichiers détectés

| Fichier | Type réel | Encodage | Taille | Lignes | Contenu |
|---|---|---|---|---|---|
| `Backup_799_3a.sql` | Données tabulées (TAB), **pas** un dump SQL | ISO-8859/CP1252 | 1,38 Mo | 19 126 | Lignes de vente (détail des bons) |
| `Bon_Vente_Tous.csv.csv` | CSV `;` | CP1252 | 564 Ko | 7 486 | En-têtes des bons de vente |
| `Produit.csv` | CSV `;` | CP1252 | 446 Ko | 5 469 | Catalogue produits + stock |
| `Inventaire.csv` | CSV `;` | CP1252 | 242 Ko | 5 473 | Inventaire / stock physique |
| `Fournisseur.csv` | CSV `;` | CP1252 | 5 Ko | 158 | Fournisseurs |

**Moteur d'origine :** aucune base SQL complète (pas de `CREATE TABLE`, ni `mysqldump`).
Le fichier `.sql` est en réalité un export tabulé de lignes de ventes. Le système
source semble être une application de gestion de magasin exportant en CSV/TSV.
Aucune version de SGBD ne peut être déduite des fichiers. Les données seront donc
migrées depuis ces exports vers MySQL/MariaDB (production) ou SQLite (développement).

---

## 2. Analyse détaillée par fichier

### 2.1 `Produit.csv` — catalogue produits (5 467 produits)

Colonnes (16, séparateur `;`) :

| # | En-tête | Interprétation | Qualité |
|---|---|---|---|
| 1 | Designation Produit | Nom du produit | Espaces en début, casse hétérogène |
| 2 | Code à Barre | Code-barres | 100 % renseigné, **0 doublon** |
| 3 | Famille | Catégorie | **Inutilisable** : `-` pour 5 462 lignes |
| 4 | Taille | Taille | vide |
| 5 | Pointure | Pointure | vide / 0 |
| 6 | Prix Unité | **Prix d'achat** (coût) | cohérent avec le coût des lignes de vente |
| 7 | Prix Gros | Prix de gros | renseigné |
| 8 | Prix Détail | **Prix de vente** | 5 466/5 467 > 0 |
| 9 | Stock | Stock courant | 3 893 négatifs, 631 à 0, 943 positifs |
| 10 | Stock Min | Seuil mini | quasi toujours 0 |
| 11 | Stock Max | Seuil maxi | vide |
| 12 | Mesure | Unité | vide (3 valeurs aberrantes = codes-barres) |
| 13 | Expiration | Date péremption | 3 seules valeurs renseignées |
| 14 | TVA | TVA | 0.00 |
| 15 | Fidelité | Fidélité | « Exclu » |
| 16 | (vide) | — | séparateur final |

Constats qualité :
- **Aucun doublon de code-barres** : contrainte `unique` applicable directement.
- Certains codes-barres sont malformés (`61302495`, longueur 8) ou préfixés `*`.
- **Stock négatif massif (3 893)** : conséquence d'un inventaire non fiable / ventes
  non réapprovisionnées. Ils seront ramenés à 0 à l'import (voir plan de migration),
  la valeur d'origine restant documentée.
- Familles vides ⇒ création d'une catégorie « Non classé » ; catégorisation
  ultérieure possible via des catégories par défaut.

### 2.2 `Inventaire.csv` — stock physique (5 467 lignes)

Deux sections : un résumé (nb produits, totaux achat/vente) puis un tableau
`Produit;Code à Barre;Famille;Taille;Pointure;Stock;Stock Phys;`.
Les valeurs correspondent au fichier produit. `Stock Phys` confirme que le stock
réel est souvent négatif/0. Utilisé en contrôle, non importé comme source de vérité.

### 2.3 `Fournisseur.csv` — fournisseurs (156 lignes)

Colonnes : `Designation Fournisseur;Adresse;Téléphone;Reg. Commerciale;NIF;NIS;ART;Compte Bancaire;Solde;`.
- 156 fournisseurs, information de contact très incomplète (souvent seuls nom + téléphone).
- Quelques lignes sont en réalité des codes-barres ou des doublons (`2106 CITY HAYET` / `2108 CITY HAYET`).
- `Solde` toujours `0.00`.

### 2.4 `Bon_Vente_Tous.csv.csv` — en-têtes de ventes (7 484 ventes)

Colonnes : `Bon N°;Date et Heure;Client;Nbre Produit;Montant;Remise;Versement;Etat;Utilisateur;Caisse`.
- Période : **01/01/2023 → 31/12/2025** (format `JJ/MM/AAAA HH:MM:SS`).
- États : `F` = 7 481 (finalisées), `O` = 3 (ouvertes/annulées).
- Clients : tous « Anonyme » ⇒ ventes comptoir sans client identifié.
- Utilisateurs : `user adm` (4 255), `azerty` (3 229).
- Caisses : `Caisse 1` uniquement.
- `Montant` = total, `Remise` = remise, `Versement` = montant payé.

### 2.5 `Backup_799_3a.sql` — détail des ventes (19 126 lignes, TAB)

12 colonnes (séparateur TAB) :

| # | Interprétation |
|---|---|
| 1 | ID ligne (unique) |
| 2 | **ID bon de vente** (clé étrangère vers en-tête) |
| 3 | Désignation produit (dénormalisée) |
| 4 | Code-barres |
| 5 | Prix de vente unitaire |
| 6 | Quantité |
| 7 | Total ligne |
| 8 | TVA (`Exclu`) |
| 9 | **Coût d'achat unitaire** (`\N` pour les lignes « Divers ») |
| 10 | Valeur annexe (souvent vide, `\N`, ou un stock/seuil) |
| 11 | vide |
| 12 | `\N` |

Constats :
- **7 528** bons distincts référencés, dont **44** absents de l'en-tête (lignes
  orphelines de ventes supprimées) ⇒ à ignorer.
- **16** bons présentent un écart entre `Montant` en-tête et somme des lignes
  (arrondis de 0,5 ou remises). Les totaux seront recalculés depuis les lignes.
- **2 185** codes-barres distincts vendus ; **4** absents du catalogue
  (`0000000000000` « Divers », et 3 codes préfixés `*`) ⇒ création de produits
  « Divers »/inconnus ou rattachement de secours.
- 662 lignes « Divers » avec coût `\N` (montant saisi manuellement).

---

## 3. Relations découvertes

```
Bon_Vente_Tous (1) ───< Backup_799_3a (N)      via Bon N° = col2
Produit (1) ───< Backup_799_3a (N)             via Code à Barre = col4
Produit (1) ─── (1) Inventaire                 via Code à Barre
Fournisseur                                    (aucune relation exploitable)
```

Aucune table catégorie, unité, utilisateur, caisse, paiement ou dépense n'existe
dans les sources. Ces modules seront créés neufs.

## 4. Comparaison des sources

| Donnée | Source la plus fiable |
|---|---|
| Produits (nom, code, prix, stock) | `Produit.csv` |
| Stock physique | `Produit.csv` (Inventaire = contrôle) |
| Fournisseurs | `Fournisseur.csv` |
| Ventes (en-tête) | `Bon_Vente_Tous.csv.csv` |
| Ventes (lignes) | `Backup_799_3a.sql` |

Aucune duplication de produits par code-barres. Le catalogue `Produit.csv` est
la source de vérité unique pour les produits.

## 5. Problèmes de qualité identifiés

1. Stock négatif (3 893 produits) → ramené à 0, journalisé.
2. Familles/catégories inutilisables → catégorie « Non classé ».
3. Unités de mesure absentes → unité par défaut « Pièce ».
4. 44 bons de vente orphelins (détail sans en-tête) → ignorés.
5. 16 écarts de totaux → recalcul depuis les lignes détaillées.
6. 4 codes-barres de vente absents du catalogue → produits de secours.
7. Codes-barres malformés → conservés tels quels mais nettoyés (espaces).
8. Champs d'expiration quasi vides → module péremption prêt mais peu alimenté.
9. Aucun client nommé → ventes comptoir (client « Anonyme » géré sans fiche).
10. Un seul utilisateur réel exploitable → comptes créés avec mots de passe neufs.

## 6. Conclusion

Les données sont exploitables pour initialiser : **5 467 produits**, **156
fournisseurs**, **~7 484 ventes historiques** et **~19 000 lignes de vente**.
Le stock courant sera initialisé depuis `Produit.csv` (bornes ≥ 0), et les ventes
historiques seront importées **sans re-déduire le stock** (le stock importé est
déjà l'état courant), afin d'éviter une double décrémentation.
