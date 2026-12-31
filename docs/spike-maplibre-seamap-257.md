# Cartes MapLibre + Seamap en ligne (#257, #260)

## Statut

Le spike #257 a validé le rendu Seamap. La migration complète #260 fait de **MapLibre GL JS 5.24.0** le moteur unique de la carte principale et de la vue COASTAL.

- Dépendance npm épinglée, sans CDN.
- Leaflet, son plugin de rotation et le paramètre `?maplibre=1` sont supprimés.
- Les variantes de fond `muted` et `faded` sont supprimées (#261, #262).
- Les thèmes sombre/nuit font l’objet de l’issue séparée #259.
- Le hors-ligne est inchangé : aucun téléchargement de zone, extraction PMTiles ou réhébergement Seamap. #211 reste bloquante.

## Choix techniques

- Style hébergé : `https://tiles.openwaters.io/seamap/style.json`, rechargé avec `cache: 'no-store'`.
- Contournement du bug [openwatersio/seamap#84](https://github.com/openwatersio/seamap/issues/84) : les requêtes vers le sprite VersaTiles `basics`, en 404, sont remplacées par une réponse sprite vide. Les tuiles, glyphes et autres sprites ne sont pas modifiés.
- Attributions Open Waters + OpenStreetMap et avertissement **Not for navigational use** visibles.
- Le rendu exige une connexion Internet ; il ne constitue pas une solution hors-ligne.

## Fonctionnalités portées

- Fond Seamap, controls MapLibre, recentrage et désactivation du suivi pendant le pan.
- Bateau GPS, cap relatif à la rotation et rotations north / heading / course.
- Cibles AIS locales ou Internet, source/visibilité, popups, credits et zoom sur les cibles.
- Trace courante, enregistrement, liste et affichage des tracks enregistrées, exports et suppression.
- Route calculée, départ/arrivée, sélection sur carte et tronçons moteur distingués.
- Barbes de vent avec grille visible/préchargée et info-bulles.
- Vecteur SOG/COG sur 15 minutes.
- Panneaux AIS, météo, GPS, track recorder, routing, réglages et à propos.
- Vue COASTAL MapLibre avec bateau, mouillage et trace du pointillé d’ancre.

## Limites et suites

- Thèmes sombre/nuit : issue #259.
- Hors-ligne vectoriel : ADR-0005, conditionné à #211 puis au spike PMTiles/OPFS #214.
- La fluidité du pan, la rotation et les mises à jour à 1 Hz doivent être validées sur la tablette cible avec le profil de performance.

## Tests automatisés

Les tests Vitest couvrent le contournement du sprite, les bearings, les conversions GeoJSON, les conventions de `motorFlags` et le vecteur SOG/COG. Les tests jsdom de COASTAL mockent MapLibre et `fetch`. jsdom ne valide ni les tuiles, ni les marqueurs réels, ni les performances.

## Protocole de validation tablette

1. Lancer `npm run dev` et ouvrir l’application sans paramètre spécial.
2. Vérifier le fond Seamap, les attributions et l’avertissement nautique.
3. Glisser sur une grande distance : le pan doit rester fluide et le suivi se désactiver sans recentrage GPS pendant le geste.
4. Vérifier recentrage, zoom, rotation north / heading / course et position du bateau.
5. Vérifier AIS si des cibles sont disponibles, les barbes de vent, la trace, les tracks enregistrées et la route via le cartouche ROUTING.
6. Vérifier la vue COASTAL, le bateau et le mouillage.
7. Mesurer avec `npm run dev:profile` : chargement, pan/zoom, updates 1 Hz, CPU et mémoire.

| Mesure tablette | Résultat |
|---|---|
| Chargement initial MapLibre + style | À remplir |
| Pan/zoom | À remplir |
| Mises à jour navigation 1 Hz | À remplir |
| CPU / mémoire | À remplir |
