# Livraisons Eco-System — 30 décembre 2026

Branche release/eco-jalons-20261230. Base vérifiée 47daaff4ed89d629a3f760f52c8911479b7a235f, branche applicative fix/1.5.2.10-offline-conflicts-loans-20261003. Le 30 décembre la réponse publique /health concorde avec cette base. main contient d’autres documents. Les pièces commerciales et la table des 255 références V4 et des 36 pages complémentaires sont conservées hors du dépôt public dans le dossier parent. Aucun secret, aucun dossier client. Argent réel désactivé. Aucune acceptation terrain déduite des tests.

## Reprendre après une interruption

Lire la dernière entrée, puis git status -sb, git diff, git diff --cached, git log -8 --oneline. Reprendre le premier contrôle manquant. Les tests sont synthétiques. Node 24, npm ci, npm run build, node --test tests/eco-jalons*.test.mjs. Pour publier, contrôler l’origine et /health de nouveau, npm run ci, qualifications Chromium et WebKit isolées, gouvernance et sauvegarde, livraison par la procédure du dépôt, validation du SHA servi et du cache. Ne pas lancer deux serveurs sur 4173. Relire AGENTS.md et ARCHITECTURE_COMPACTE.md. Ne jamais purger les intentions locales.

## Décisions et lots à vérifier individuellement

1. Séances. État à la clôture et réouverture en lecture, solde antérieur, flux détaillés, écart de comptage, grandeurs réelles distinctes des projets. Les écritures hors séance et les corrections tardives doivent rester identifiables.
2. Tontine Rotative. Une part reçoit exactement son cumul contractuel, indépendamment du nombre de séances et du nombre de parts. Contrôler aussi l’exécuté par personne et le règlement des arriérés. Frais explicites séparés. Aucun pot approximatif. Règlement propre à chaque groupe, dates et multiples variables.
3. Coordination. Premier gestionnaire entrant dans une cellule, priorité automatique 20 secondes maximum, expiration anticipée à 12 secondes sans saisie. Pas de prolongation par frappe. Libération à validation. Un brouillon non validé n’est jamais une écriture. Protéger aussi les rejeux et les modifications concurrentes. Cinq gestionnaires peuvent travailler sur cinq rubriques du même membre.
4. Parcours et présentation. Langage du groupe, termes en toutes lettres, deux feuilles synchronisées, rappels et navigation avec validation, simulation multi-membre et récapitulatif des différences avant choix. Accueil multigroupe privé, soldes, pots, N−1/N/N+1, budgets et aides. Vérifier clavier, mobile et contraste dans les thèmes existants.
5. Continuité. Instantanés par compte et par groupe, redémarrage sans réseau, file durable, reprise, identité, tests de conflits et inventaire des capacités. Signaler explicitement les opérations qui demandent un tiers connecté.
6. Commerce exclusivement dans Eco. Le vendeur maintient son net habituel. Sur 10 000 et 20 points de remise, client 8 500, vendeur 8 000, Eco 500. Même principe 15 → 10. Promotions permanentes et datées, boutiques, audiences régionales, stocks et retours. Aucune organisation de foire physique par Eco. Aucun encaissement réel ici.
7. Administration fondateur. Pilotage distinct des associations, tontines rotatives, comptes, membres, gestionnaires, administrateurs, fondateurs, Eco IA, droits, consentements, SAV et reprise humaine. Marketing, produits, campagnes, partenaires, abonnements, ventes, qualité, facturation et prévisions. Compter seulement ce qui est effectivement observable.
8. Création rapide et progressive, photo, voix, documents, modèles, validation du mandat, import et rapprochement, vocabulaire, usages et règlement intérieur, révision semestrielle, formations abordables.
9. Hall temporaire isolé, messagerie, audio, vidéo, pièces, PDF et Word, forum, signalement avec preuves et recours. Aucune sanction collective automatique.
10. J’ai / Je veux, résultats immédiats avec filtres et alertes réciproques selon l’audience, accompagnement sur accord, bourses de projets et fonds de commerce, achats groupés, communautés et publicité.
11. Registre V4 complet, innovation et fidélité, intégrations partenaires par finalité, accompagnement, obligations de preuve et suivi du pilote. Ne pas cocher une ligne sans liaison entre son exigence, son code, son essai et son état de livraison. Les hypothèses passées cèdent aux décisions du 30 décembre.
12. Qualification et livraison. Pour chaque tranche distinguer commit, tests locaux, contrôles distants, déploiement et retour terrain. En cas d’anomalie conserver les traces et corriger par un nouveau commit.

## Journal

Initialisation. Source de production identifiée et dépendances installées. Prochain fichier apps/web/src/sessions-ui.js, utiliser le journal comptable et le rapprochement existants.

J01 — État de caisse branché à la clôture, aux séances et au rapprochement. Deux tests de projection réussis. À qualifier dans le navigateur et dans la chaîne complète. J02 et J03 en attente. Le fondateur valide le principe de priorité de 20 s et retire la répétition du premier paragraphe.

J03 — arbitrage sur le serveur GroupLiveHub et sur les deux feuilles. Tests de concurrence et du cycle à poursuivre. J01 compilé avec les ressources vérifiées, 13 tests de contrôle et révision financière réussis.

J03 — build, dépendances PWA et 12 tests cumulés OK, dont les 2 scénarios du serveur de priorité. Mesures physiques sur plusieurs appareils non réalisées. Suite J02 packages/completion/src/tontine-equity.ts.

J02 — garde financière et calendrier intégrés au gestionnaire, au service Completion et au rejeu. Tests eco-jalons-equity à exécuter. Pour les cycles antérieurs sans montant déclaré, ne pas inventer une valeur. Évaluer la migration de ces cas.

J02 — 15 tests combinés réussis sur les modules compilés dont 1 225 calendriers. J06 — offre numérique, cinq points, prix d’achat et répartition sur livraisons nettes intégrés. Relancer le build entier après l’ajout du module de boutique, manquant pendant la construction précédente. Vérifier notamment les retours sur SQLite.

J07 — dix onglets de pilotage reliés aux agrégats du service fondateur. À tester sur SQLite. J06 — correction du typage des montants sans remise, reconstruire l’ensemble.

J04 et J07 — vocabulaire et pilotage implémentés sur les parcours principaux. J02, J06 et J07 passent leurs tests ciblés. Trois régressions détectées sur 146 tests, corrections en cours de vérification. Maintenir le protocole de présence historique sans stockage et les contrôles comptables en cas de panne Live.

J04 et J05 — navigation de la fiche sous contrôle de la synthèse existante, vérification de onze dossiers locaux et préparation explicite hors ligne, nouvelle présentation du compte et de la navigation. Pas de suppression de file locale. Restent les écrans secondaires et la qualification.

Build et 146 contrôles ciblés après correction terminés. Suite contrôles complets et livraison. Référence de cache eco-system-v15245-jalons-20261230. Pour la reprise voir aussi ../REPRISE-ECO.md.

Point enregistré sur GitHub, branche release/eco-jalons-20261230, f0462d92. 146/146 tests ciblés et gouvernance OK. Premier passage complet 1159/1163. Corrections des traductions, du libellé de pot, du comparatif de collecte, de la reprise d’un lot de cache interrompu. Refaire les contrôles sur le nouveau contenu.

PR 102 • Les 32 essais relancés passent, puis la suite révèle une exigence de parallélisme sur le cache. Rétablissement du lot de six avec traitement individuel des erreurs. Les six essais de reprise et d’atomicité passent conjointement. La validation Chromium sur la feuille et la reprise après F5 était positive. Contrôler la dernière tête avant livraison.

J10 • Extension des micro-annonces. Correspondances et fils classés à la publication, alertes recalculées dans Eco, diffusion au groupe par défaut, à une communauté active ou à tout Eco sur choix explicite. Six essais micro-annonces et communautés réussis. Paiements, accompagnement privé et notifications système externes hors de ce parcours.

J01 et J02 • Le compte rendu de caisse explique la variation de la séance et celle du groupe, avec téléchargement hors connexion. Comparer les appels et leurs reports sur le calendrier du groupe. La sélection remplit le formulaire sans créer de cycle. J04 et J05 • Entrée par rôle, diagnostic, réception Eco Relay avec confirmation et lecture locale sur demande, préparation du compte membre. J09 et J10 • Fil issu des communautés accessibles, Suivis par date, annonces, réponses et brouillons privés. Vérifier le code et les preuves locales dans le dossier de reprise.

J01 / J05 • 1 170 tests réussis après correction, complétés de quatre tests sur les répartitions et les mouvements de prêts. Contrôle de prise en compte des seuls décaissements prouvés et du solde de dette. Une seule ventilation des cinq enveloppes. En cas de divergence avec le journal, rapprocher avant distribution. Les versions 0de0659 et antérieures ne doivent pas être livrées, poursuivre avec la dernière tête de la PR 102.

Publication corrective • Les scénarios de partage par fichier, refus, accord et réception locale passent avec les six tests Chromium. Mise à jour de ws vers 8.23.4 à la suite du contrôle distant. Relire les contrôles sur la nouvelle tête de la PR 102.

31 décembre • Après la PR 102, le contrôle de réouverture Canopée a décelé une couleur globale modifiée. La livraison dade627 ne doit pas être rejouée. Suite sur release/eco-jalons-20261230-r2. État et Répartir dans les deux feuilles, montant supplémentaire, habitudes ou priorités proposées, reste et aperçu avant/après. Les dettes inconnues ne valent pas zéro. Les brouillons sont révisables et nécessitent le contrôle individuel. Vérifier tests/eco-jalons-envelope.test.mjs et tests/browser/eco-jalons-envelope.spec.mjs puis les contrôles existants. La date limite reste une décision du groupe.

J05 • Deux chemins ouvrent le même accueil. Lorsque les empreintes compilées concordent, une seule requête remplit les deux clés vérifiées. Contrôler une coupure, une entrée altérée et la reconstruction sans nouveau téléchargement des ressources saines.

Installation • Distinguer les chemins à servir de la liste APP_SHELL des téléchargements, par lots de six. Les routes d’accueil sont comptées toutes les deux dans le reçu de disponibilité. Rejouer le test audit-p0-pwa-release-atomic avec les tests de coupure.

J12 • Les machines de test retéléchargeaient Chromium et WebKit alors que l’image de livraison contient la version exacte. Employer la même image pour les navigateurs des deux qualifications. Conserver toutes les suites et ajouter les deux fichiers de parcours des jalons sur bases isolées. Aucun changement de permissions.

31 décembre • Correctif de la rentrée dans l’application. La version 47132669 est publiée (1 179 contrôles, 54 scénarios WebKit, 116 Chromium). Une autre qualification a signalé trois échecs intermittents à l’affichage pendant les lectures de démarrage. Conserver une recherche entrée sans touche, l’éditeur et la sélection du devis dans leur groupe, refuser une ancienne réponse et demander un nouveau choix si le prix a changé. Le chargement initial de la version précédente dépassait une minute dans un essai public. Amorcer plus tôt les deux programmes principaux et indiquer le nombre de ressources du cache vérifiées sur l’appareil. L’état des dossiers du compte reste indépendant. Nouveau cache reprise-20261231 avec repli sur jalons-20261230.

La préparation locale utilise le gestionnaire réseau déjà en place. Les trois contrôles de reprise de la session et de la file sont réussis. Pour toute révision du cache, mettre à jour la clé annoncée à watchOfflineInstallation avec le contrat de livraison.

Ordre de démarrage du 31 décembre. La préparation est observée à partir de la promesse d’enregistrement du service worker, après la mise en route normale. Le préchargement respecte l’ordre des protections de champ, de la voix et du programme principal. Le contrôle de disponibilité ne lance pas une seconde inscription.

31 décembre • La trace WebKit de la révision 97b28ffb montre le déplacement des liens de la barre pendant l’arrivée des raccourcis de rubrique. Maintenir la position des destinations déjà visibles dans le menu défilé. Ignorer une réponse tardive du groupe précédent. Conserver le cache des deux versions précédentes et vérifier la séquence dans eco-jalons-microads.spec.mjs. Aucun changement de droits, montants ou données distantes.


## 31 décembre · Groupes et simulations
- [x] Création courte par le studio. Reprise du registre, contrôle des noms, rapprochement de compte et solde référencé sur journal vide.
- [x] Proposition de passation, accord du successeur, retrait ou refus. La responsabilité de fondateur est conservée.
- [x] Simulation privée hors réseau. Épargne, prêts, dettes, cotisations, tontines, intérêts et enveloppes. Propositions de séance vers les brouillons modifiables du gestionnaire, validation dans la feuille.
- [ ] Vérifier les rappels calendrier sur les appareils cibles, la livraison publique et les groupes pilotes. Ne pas activer les paiements.
- Reprise technique dans tests/eco-jalons-groupes.test.mjs et tests/browser/eco-jalons-groupes.spec.mjs. La liste partagée est dans le commentaire 8253825190 de la discussion 77.

## 31 décembre · Continuité sur téléphone
- [x] Accueil du groupe à 360 px. Après le blocage de la révision 5de8646 sur le seuil de 900 px, le raccourci passe dans Mon Eco. Rejeu WebKit local réussi sans changer le test.
- [x] Réglages. Espace estimé, conservation, brouillons, conflits, périmètre des copies et vérification séparée dans Eco Vault. Charger la table des capacités à son ouverture.
- [ ] Contrôler la version publique, puis les appareils des groupes pilotes. La référence antérieure en ligne est 19f8c480.

## 1er janvier · Règlement du groupe et navigation
- [x] Contrôle du déploiement e49952b2 pour les deux jalons précédents. Treize ressources vérifiées et redémarrage sans réseau dans un profil de test. Les essais sur téléphones des pilotes restent ouverts.
- [x] Minimum par séance ou mois avec séance, cible, priorité, cumul des avances, date d’effet, date limite, mois ou séance de règlement. Relecture, suspension et contrôle de version. Aucune déduction de caisse.
- [x] Précédent, suivant et choix par nom ou numéro, récapitulatif et validation des saisies. Parcours local de 55 membres, saisie annulée puis confirmée à 2 300 F et correction justifiée à 2 100 F après clôture. Contrôler le solde serveur après ces deux montants.
- [ ] Vérifier la nouvelle révision publiée et les appareils en conditions réelles. Reprise dans tests/eco-jalons-reglement.test.mjs et tests/browser/eco-jalons-{envelope,navigation}.spec.mjs. Conserver les contrôles antérieurs. Liste unique dans le commentaire 8253825190 de la discussion 77.

## 31 · 1er janvier 2027

- [x] Séances des Associations et Tontines Rotatives. Les gestionnaires partagent les valeurs validées. Par défaut un gestionnaire peut publier pour une personne ou pour tous, sans vote ni clôture. L’envoi immédiat est disponible dans Choisir le mode. Reprise dans tests/browser/eco-jalons-publication.spec.mjs et tests/browser/eco-jalons-direct.spec.mjs.
- [x] Ventes sur plusieurs sites, stock et bons nominatifs, prix, marge et bilan. Reprise dans tests/eco-jalons-campagnes.test.mjs et tests/browser/eco-jalons-campagnes.spec.mjs.
- [x] Réutilisation contrôlée des ressources locales et reprise de l’installation interrompue. Aucune purge des saisies hors connexion.
- [ ] Mesurer le délai sur deux téléphones et une connexion mobile réelle. La recette terrain et les engagements commerciaux sont distincts des contrôles automatiques. Suite de la liste dans la discussion 77, commentaire 8253825190.

## 32 · 2 janvier 2027

- [x] Essai complémentaire en Tontine Rotative. Passage du mode immédiat à la synthèse, publication par un gestionnaire et maintien de la réserve. Le test commercial utilise une échéance future glissante pour ses deux devis et son achat groupé.
- [x] Commandes mobiles de publication. Priorité visuelle à la personne choisie, liste des destinataires, contrôle des montants et zones tactiles de 44 pixels ou plus à 390 pixels de largeur.

## 33 · 2 janvier 2027

- [x] Comparaison par membre et rubrique, décision révisable, nouvelle vérification si une valeur du groupe change.
- [x] Le report d’une comparaison laisse passer les saisies indépendantes. Les actions de publication accompagnent le gestionnaire pendant la saisie et affichent le destinataire. Essais locaux avec comptes synthétiques, y compris depuis Séances.
- [ ] Vérifier les délais sur deux appareils physiques. Vérifier le déploiement de cette révision avant de la déclarer en ligne.

## 34 · 2 janvier 2027

- [x] Révision 806e1eee contrôlée sur le site et 22 ressources comparées au code compilé. Les mesures de délai sur appareils physiques restent ouvertes.
- [x] Depuis Séances, ouvrir la bonne fiche. Voir les passages sans versement visible, les brouillons et les vérifications en attente. Le rappel peut être masqué par gestionnaire et par séance. Contrôles synthétiques sur Chromium avec deux gestionnaires.
- [x] Le simulateur distingue le document privé des opérations individuelles et la proposition de versement destinée aux gestionnaires. Word local et aperçu imprimable pour le PDF. Le bouton de transmission aux gestionnaires reste distinct. Aucune écriture comptable ni transmission externe au téléchargement.
- [ ] Le choix d’un destinataire particulier dans la messagerie, la distribution de pièces jointes hors réseau et les essais sur téléphones physiques restent à qualifier.
- [x] En cas de fichier Eco Vault illisible, le navigateur propose la vérification locale du texte chiffré. Contrôle du format et de l’intégrité, réinitialisation au changement de contexte. Essai supplémentaire WebKit hors connexion, puis relecture du fichier et comparaison de la caisse sans restauration.
