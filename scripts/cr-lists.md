# Listes SharePoint des contrôles réglementaires (site GestionDeSite)

À créer une seule fois (Joe, ou l'app après son go). Toutes les colonnes en **Une ligne de texte** sauf mention contraire. `Title` existe déjà dans toute liste.

## GS_CR_Rapports (1 ligne = 1 rapport)
| Colonne | Type | Contenu |
|---|---|---|
| Title | texte | clé `<Organisme>\|<NumRapport>` (unique) |
| Client | texte | site GMAO (= GS_Clients.Title) |
| NomRapport | texte | nom du site tel qu'écrit dans le rapport |
| Organisme | choix : BV, Socotec, Qualiconsult | |
| TypeControle | texte | |
| NumRapport | texte | |
| DateVisite, DateRapport, ProchaineVisite | texte | `YYYY-MM-DD` |
| AvisGeneral | choix : Satisfaisant, Non satisfaisant | |
| NbObs, PeriodiciteMois | nombre | |
| PdfUrl | texte | lien Dropbox facultatif |
| ImportePar, ImporteLe | texte | |

## GS_CR_Observations (1 ligne = 1 observation)
| Colonne | Type | Contenu |
|---|---|---|
| Title | texte | RefObs : Code Obs BV, sinon `<Org>-<NumRapport>-<NN>` |
| RapportKey | texte | Title du rapport |
| Client, Organisme, TypeControle | texte | |
| Localisation, PointVerifie | texte | |
| Constat, Preconisation, Commentaire | plusieurs lignes de texte | |
| DatePremierSignalement, DateLevee | texte | `YYYY-MM-DD` |
| Recurrente | choix : Oui, Non | |
| RefOrigine | texte | RefObs de la même réserve dans un rapport précédent |
| Statut | choix : Ouvert, En cours, Levé | |
| DevisRef | texte | n° de devis (lien GS_Devis plus tard) |

## GS_CR_Sites (correspondance nom lu → site GMAO)
| Colonne | Type |
|---|---|
| Title | texte (nom lu dans le rapport) |
| Client | texte (site GMAO) |
