# Spike #257 — MapLibre + Seamap en ligne

## Activation

Sur la branche `feature/front-maplibre-seamap-online-spike`, lancer `npm run dev` puis ouvrir l’application avec `?maplibre=1`.

Sans ce paramètre, MyNavApp utilise exactement le rendu Leaflet existant. Le spike ne modifie ni les archives, ni le téléchargement, ni le hors-ligne.

## Choix techniques du spike

- MapLibre GL JS **5.24.0**, chargé temporairement depuis jsDelivr pour éviter toute modification de `package.json` et `package-lock.json` pendant l’évaluation.
- Style hébergé : `https://tiles.openwaters.io/seamap/style.json`, rechargé avec `cache: 'no-store'`.
- Contournement du bug [openwatersio/seamap#84](https://github.com/openwatersio/seamap/issues/84) : les requêtes vers le sprite VersaTiles `basics`, en 404, sont remplacées par une réponse sprite vide. Les tuiles, glyphes et autres sprites ne sont pas modifiés.
- Attributions Open Waters + OpenStreetMap et avertissement **Not for navigational use** visibles.
- Aucun téléchargement de zone, extraction PMTiles ou réhébergement. #211 reste bloquante pour le hors-ligne.

## Préservé dans ce spike

- Fond Seamap en ligne et controls MapLibre.
- Bateau GPS avec cap relatif à la rotation de la carte.
- Cibles AIS visibles, positions et popups simples.
- Trace courante du bateau.
- Route calculée, avec départ et arrivée ; les tronçons moteur sont simplifiés en une ligne unique dans ce spike.
- Sélection de départ/arrivée sur la carte lors du routage.
- Recentrage sur le bateau et désactivation immédiate du suivi au glisser, sans recentrage GPS pendant le pan.
- Rotation north / heading / course, sans `jumpTo` si le cap affiché est déjà le bon.
- Variantes de fond `standard`, `muted` et `faded` par approximation CSS sur le canvas MapLibre. Elles ne sont pas équivalentes aux variantes Leaflet, qui filtrent uniquement les tuiles OSM de fond.

## Limites à arbitrer par Dom

- **Barbes de vent** : non rendues dans ce spike, et aucune requête de grille vent n’est émise pour éviter les appels Open-Météo superflus.
- **Tracks enregistrés** : le recorder et la liste des tracks ne sont pas intégrés ; seule la trace courante est dessinée.
- **Vecteurs SOG/COG et vent** : non dessinés.
- **Panneaux outils Leaflet** : ControlPanel, AIS settings, track recorder et routing panel ne sont pas reproduits dans le spike.
- **Thèmes dark/night** : la carte Seamap conserve son style clair ; seuls les contrôles reprennent les variables de thème.
- **Popups/tooltip** : versions simplifiées, sans reprise complète des contenus Leaflet.
- **Rotation** : le sens de `bearing` MapLibre doit être validé visuellement sur tablette.
- **Dépendance npm** : le CDN est un choix de spike ; la migration definitive devra épingler `maplibre-gl` dans npm.
- **COASTAL** : la vue côtière utilise encore son composant Leaflet dédié. Le spike MapLibre ne couvre pas cette vue dans cette itération.
- **Hors-ligne** : non couvert, conditionné à #211 et au spike PMTiles/OPFS #214.

## Tests manuels

1. Ouvrir `?maplibre=1` et vérifier le fond Seamap, l’avertissement et les attributions.
2. Vérifier la position du bateau, sa rotation et le recentrage.
3. Glisser la carte sur une grande distance : le pan reste fluide, le suivi se désactive immédiatement et la carte ne recentre plus au tick GPS ; le bouton Recentrer le réactive.
4. Cycler north / heading / course et vérifier le sens de rotation.
5. Vérifier les cibles AIS si des targets sont disponibles.
6. Calculer une route et vérifier la ligne, le départ, l’arrivée et la sélection sur carte.
7. Observer la trace courante pendant plusieurs mises à jour GPS.
8. Sans `?maplibre=1`, vérifier que Leaflet fonctionne comme avant.
9. Mesurer sur tablette avec `npm run dev:profile` : temps de chargement, fluidité pan/zoom, mises à jour à 1 Hz, CPU et mémoire.

| Mesure tablette | Résultat |
|---|---|
| Chargement initial MapLibre + style | À remplir |
| Pan/zoom | À remplir |
| Mises à jour navigation 1 Hz | À remplir |
| CPU / mémoire | À remplir |

## Tests automatisés

Les utilitaires purs couvrent l’activation `?maplibre=1`, le contournement du sprite, le calcul des bearings et la conversion GeoJSON. jsdom ne valide pas le rendu MapLibre, les marqueurs, les tuiles ou les performances.
