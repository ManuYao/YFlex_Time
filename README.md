# Flex Timer

Application mobile de chronométrage sportif, faite par un sportif pour les sportifs. Pas de pub pour l'instant, pas de revente de données, un compte facultatif.

Site : [flextimer.fit](https://flextimer.fit/)

> **Statut : bêta privée sur Android.** L'app n'est pas encore sur le Play Store ni sur l'App Store. Les retours des testeurs façonnent chaque version.

<p align="center">
  <img src="docs/screenshots/amrap.png" width="18%" alt="AMRAP" />
  <img src="docs/screenshots/basic.png" width="18%" alt="BASIC" />
  <img src="docs/screenshots/emom.png" width="18%" alt="EMOM" />
  <img src="docs/screenshots/tabata.png" width="18%" alt="TABATA" />
  <img src="docs/screenshots/mix.png" width="18%" alt="MIX" />
</p>

Flex Timer est pensée pour ton plaisir personnel : tu choisis librement comment tu t'en sers, du simple chrono de série au MIX composé sur mesure.

## Les cinq façons de s'entraîner

| Mode | Pour quoi faire |
|---|---|
| **AMRAP** | Un maximum de tours dans le temps donné |
| **BASIC** | Travail libre, repos minuté : le chrono des séries à la salle ou en street workout |
| **EMOM** | Un effort au début de chaque minute |
| **TABATA** | Alterner effort et repos (20 s / 10 s ou ce que tu règles) |
| **MIX** | Enchaîner plusieurs exercices et plusieurs modes dans une seule séance |

## Ce que l'app fait

- **Chrono fiable** : il continue écran éteint, avec une notification de séance (pause, passer, stop).
- **Coach vocal** : annonce les tours, les repos et la fin pour t'entraîner sans regarder l'écran. Style Essentiel ou Motivant, voix homme ou femme.
- **Mode pluie** : maintiens un bouton un instant pour éviter les appuis ratés avec les mains mouillées.
- **Constructeur MIX** : compose ta séance bloc par bloc, avec des notes par bloc. Partage-la par lien à un ami, sans compte, ou publie-la dans le fil public.
- **Fil public** : découvre les séances des autres, télécharge-les, notes-les et commente-les.
- **Planning de la semaine** : prépare tes exercices (charges, séries, repos) et lance-les d'un geste.
- **Historique et statistiques** : séances, temps sous tension, série de jours, répartition par mode. Un MIX compte pour chacun de ses exercices. Le profil garde aussi le suivi de ton poids.
- **68 trophées** : à paliers (bronze, argent, or), exploits et trophées secrets.
- **Niveau** : il monte avec tes séances régulières, sans compte nécessaire.
- **Bilan de saison** : un récap à chaque fin de saison de 3 mois.
- **Profil public** : choisis ton pseudo, tes trophées mis en avant et ce que tu montres. Un mode privé cache tout sauf ton pseudo. Tu peux suivre d'autres sportifs (ils acceptent la demande).
- **Jeux d'entraînement** : trois jeux (La pyramide, Combo Bi-Exo, Le chef d'orchestre), avec leurs scores dans l'historique.
- **Ambiances de saison** : des touches discrètes selon la saison, à désactiver en un geste.

## Compte et vie privée

Tout le monde peut utiliser l'app sans compte : chrono, planning, historique, trophées, jeux.

Un compte facultatif (e-mail ou Google) sert à publier, noter, commenter, suivre et apparaître sur le profil public. Tu peux supprimer ton compte depuis les Paramètres.

## Sous le capot

React Native avec Expo (expo-router), Reanimated pour les animations, react-native-svg pour l'anneau à graduations, expo-audio pour les sons. Supabase pour le compte, le fil public et le profil public (chaque table est protégée par des règles d'accès au niveau des lignes). Les mises à jour de l'interface sont livrées par EAS Update.

## Lancer le projet

```bash
npm install
npx expo start
```

Scanne le code QR avec Expo Go, ou construis un APK avec EAS (`eas build --platform android --profile preview`). Le compte et le fil public demandent un projet Supabase : les clés publiques se règlent dans `app.json`.

## Contact

Idées, bugs, retours : via le bouton Contact dans les Paramètres de l'app, ou en ouvrant une issue ici.
