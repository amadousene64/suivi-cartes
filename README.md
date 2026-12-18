# Suivi des cartes SEN-CSU – application React

Écrans du suivi des cartes, des réclamations et des enrôlements. Installable sur téléphone et
ordinateur ; les agents peuvent enrôler hors connexion.

## Démarrer

Node 22.12 ou plus récent, et le backend lancé (passerelle sur 8080, voir `../ARCHITECTURE.md`).

```bash
npm install
npm run dev        # http://localhost:5173
npm run build      # vérifie les types puis produit dist/
```

Les appels `/api` partent vers la passerelle. Autre adresse : variable `PASSERELLE_URL`.

Première connexion : le compte administrateur de la plateforme. Il crée ensuite les autres
comptes dans « Utilisateurs » (mot de passe provisoire `passer`, à changer à la connexion).

## Organisation

```
src/lib/          appels au serveur, session, types, file hors ligne, décharges PDF
src/composants/   briques d'interface communes, listes et fiches de cartes, photos
src/pages/        un fichier par écran
```

## Enrôlements hors connexion

Toute saisie est d'abord écrite sur l'appareil (IndexedDB), puis envoyée. Les identifiants du
dossier et des photos sont choisis par l'appareil : un envoi coupé se rejoue sans doublon. Un
refus du serveur (NIN déjà connu…) reste dans « Mes enrôlements » pour être corrigé.

## Lecture automatique des CNI (OCR)

Repris de la v27 (`ocr-cni.js`, `cadrage.js`), mêmes algorithmes, dans `src/lib/ocr/` :

- **Cadrage** : chaque photo de pièce est détectée et redressée automatiquement (pastille « Cadrée » / « Non cadrée ») ;
  « Ajuster » permet de déplacer les 4 coins ou de garder la photo entière.
- **PDF** : une pièce peut être un PDF ; un PDF de 2 pages remplit le recto puis le verso.
- **Lecture** : Tesseract.js lit la zone codée (MRZ, chiffres de contrôle) et le texte de la carte, dans le navigateur
  (les photos ne partent pas pour l'OCR). Les champs remplis sont surlignés en jaune ; une saisie de l'agent n'est jamais écrasée.
  - Réclamation : prénom, nom, sexe, date et lieu de naissance, NIN (puis contrôle des doublons) ;
  - Enrôlement : « Lire sa CNI (facultatif) » par personne (photos de la CNI non gardées) ;
  - Recherche, Distribution, Mes cartes : **Scanner une CNI** cherche la carte par NIN, puis par nom.
- **Précision** : la zone codée est lue avec un modèle dédié à sa police (OCR-B, `public/ocr/`), deux ou trois fois
  sous des préparations d'image différentes, puis départagée par vote et confrontée au recto. Contrôles croisés :
  chiffres de contrôle (date, sexe), année et sexe contenus dans le NIN, lieu de naissance rapproché des localités
  du Sénégal. Un champ douteux est surligné en **orange** (« À vérifier en priorité »), les autres en jaune.
- Tesseract.js (≈ 5 Mo) est téléchargé à la première lecture depuis jsDelivr (`VITE_OCR_CDN` pour un miroir),
  puis gardé en cache par l'application installée : la lecture marche ensuite **hors connexion**. Il est préchargé
  pour les agents, TSI et distributeurs dès qu'ils sont en ligne.

## Mise en ligne sur Vercel

1. Importer ce dossier comme projet Vercel (Vite est reconnu, `vercel.json` règle le reste).
2. Variable d'environnement `VITE_API_URL` = adresse **HTTPS** de la passerelle, sans `/api`
   (ex. `https://api.exemple.sn`). Elle est inscrite à la construction : la changer demande un
   nouveau déploiement.
3. Côté backend, ajouter l'adresse du front à `CORS_ALLOWED_ORIGINS`, sur la passerelle **et**
   sur tous les services, sans retirer les adresses existantes.

## Mise en ligne avec Docker

`Dockerfile` et `nginx.conf` servent `dist/` et relaient `/api` vers la passerelle
(`PASSERELLE`, par défaut `http://api-gateway:8080`). HTTPS est obligatoire : sans lui, ni
l'installation ni le mode hors connexion ne fonctionnent.
