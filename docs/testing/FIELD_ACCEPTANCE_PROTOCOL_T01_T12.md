# Protocole de recette terrain physique T01–T12 (Eco-System)

> **Statut contractuel actuel : `FIELD_ACCEPTED = NOT_ACCEPTED`.**
> Ce protocole décrit les 12 vérifications à exécuter sur téléphones réels avant toute revendication d'acceptation physique. `realMoneyEnabled = false`.

| ID | Scénario terrain | Appareil / réseau cible | Critère d'acceptation mesurable |
|----|------------------|-------------------------|----------------------------------|
| **T01** | Installation PWA première visite + reprise après coupure 2G | Android entrée de gamme, 2G instable | Reprend via `/__eco_install_manifest__` sans re-télécharger les fichiers déjà hachés SHA-256 ; zéro perte IndexedDB |
| **T02** | Démarrage sur ancien Android WebView / absence ES modules | Android 7/8 ou navigateur restreint | `startup-guard.js` (ES5) et `nomodule-fallback.js` affichent un guidage clair FR/EN sans écran blanc |
| **T03** | Coupure serveur captif (`navigator.onLine = true`, portail silencieux) | Wi-Fi public / point d'accès captif | Délai borné (~3,5 s), restauration du groupe actif et matrice financière via snapshot en < 5 s |
| **T04** | Saisie financière hors ligne + F5 + confrontation au retour | Android + desktop gestionnaire 2 | Montant en attente affiché après F5 ; confrontation explicite `KEEP_SERVER` / `APPLY_LOCAL` sans écrasement silencieux |
| **T05** | Édition concurrente 2 gestionnaires (`5000 -> 4000`) | 2 téléphones en réunion physique | Détection `CLOCK_REVIEW` / `SUPERSEDED` ou révision exacte ; convergence Ledger identique sur les 2 écrans |
| **T06** | Horloge locale erronée (`CLOCK_REVIEW`) | Téléphone déréglé manuellement | Rejet ou mise en revue explicite `CLOCK_REVIEW`, jamais de validation silencieuse |
| **T07** | Lecture table Canopée 360 px (`ivory` et `night`, mode Senior) | Smartphone 360 px | Cibles tactiles >= 44 px, contraste >= 4,5:1, zéro débordement horizontal involontaire |
| **T08** | Création de groupe par collage WhatsApp (frais `5100 = 5000 + 100`) | Fondatrice tontine existante | Détection membres, séances, frais et bénéficiaires avec résolution explicite avant transfert canonique |
| **T09** | Capture cahier papier / captures / courte vidéo | Caméra téléphone en lumière de salle | Détection flou Laplacien, dédoublonnage dHash, OCR local sans envoi externe, fusion avec voix |
| **T10** | Dictée vocale Vosk hors ligne en salle bruyante (`autoGainControl`) | Réunion réelle (>= 65 dB) | Grammaire ciblée, alerte explicite sur `1..50` sans multiplication par 1000 automatique |
| **T11** | Transfert canonique + reprise après fermeture onglet à mi-parcours | Connexion instable | Clés `cell-target:onboard:...` + checkpoint local : zéro membre/séance/écriture en double |
| **T12** | Pré-remplissage SMS MTN MoMo / Orange Money (opt-in uniquement) | Android réception SMS locale | Remplit montant + référence localement sans envoi réseau ni soumission automatique |
