# ADR-0005 : Cartes hors ligne vectorielles auto-hébergées

- **Statut** : Proposé, 28/12/2026, complété le 31/12/2026
- **Décideurs** : Dom, Agent Architecte (#58)
- **Liens** : issues #207, #209 et #257, PR #208 et #210 (draft), docs/archi.md §12

## Contexte

Le dispositif actuel précharge des tuiles raster OSM et OpenSeaMap puis les sert par un proxy Python. La politique des tuiles OSM interdit le préchargement et l'usage hors ligne de tile.openstreetmap.org. Les blocages 403/429, les réponses x-blocked et les arrêts de téléchargement peuvent laisser des trous. Les zooms raster élevés produisent en outre des volumes de plusieurs millions de tuiles sur les zones de navigation.

Dom a arbitré le 28/12 : carte vectorielle auto-hébergée, zoom natif 14 puis surzoom, bbox dessinée dans l'interface et rafraîchissement par un bouton explicite lorsque la connexion est disponible. La cible est le Raspberry Pi pour le backend et le navigateur de la tablette pour le rendu.

Le 31/12/2026, un POC externe a validé l'affichage en ligne de MapLibre GL JS avec le style Seamap hébergé, après contournement du sprite VersaTiles `basics` en 404 (openwatersio/seamap#84). Dom a validé le rendu Seamap. La migration complète #260 reprend les overlays et le pan ; ce résultat ne valide pas le hors-ligne et ne lève pas le blocage #211.

## Décision

### 1. Rendu vectoriel et migration MapLibre

Le spike en ligne #257 a validé le rendu Seamap. La migration complète #260 fait de MapLibre GL JS 5.24.0, épinglé via npm, le rendu unique en ligne avec la préservation des overlays, sans archive locale ni téléchargement de zones. Elle ne modifie pas la cible hors ligne.

Le fond de carte hors ligne utilise des tuiles vectorielles PMTiles et MapLibre GL JS. Le navigateur stocke l'archive extraite dans OPFS via un plugin PMTiles, le plugin @makina-corpus/maplibre-offline-pmtiles étant un candidat à valider par un spike.

La migration de Leaflet vers MapLibre en ligne est traitée par #257 et #260. Le rendu hors ligne reste conditionné au spike PMTiles/OPFS #214 et au blocage de licence #211. Les themes sombre/nuit sont suivis séparément dans #259.

### 2. Archives et zooms

- Les archives sont des PMTiles vectoriels avec zoom natif 0 à 14.
- Au-delà du zoom 14, le renderer surzoome les données ; aucun téléchargement raster z16 à z18 n'est prévu pour une grande bbox.
- L'extraction d'une archive existante utilise pmtiles extract avec la bbox et --maxzoom=14.
- L'extraction est exécutée par le backend pour les volumes sous le plafond configurable. Au-delà, l'application refuse ou propose un build externe à Dom.
- La génération de tuiles OpenMapTiles ou Seamap n'est jamais exécutée sur le Raspberry Pi.

### 3. Source nautique et licences

Dom a choisi Open Waters Seamap le 28/12, sous réserve de validation des licences et attributions. La [page de licences Open Waters](https://openwaters.io/license) indique que les tuiles sont ODbL et que le service hébergé est gratuit pour un usage non commercial, avec attribution et avertissement « not for navigational use ». Le [dépôt Seamap](https://github.com/openwatersio/seamap) conserve une formulation CC-BY 4.0 et propose une archive PMTiles mondiale pour le hors-ligne.

Le 31/12/2026, Open Waters a confirmé que l'affichage pour son propre bateau est un usage non commercial et que les tuiles hébergées sont gratuites dans ce cas, tout en demandant de ne pas télécharger de zones entières à l'avance pour l'instant. La phase en ligne #257 reste donc possible dans ces limites, tandis que #211 bloque toujours PMTiles, l'extraction et le réhébergement hors ligne.

Avant l'implémentation, #211 doit documenter :
- les droits de téléchargement groupé, d'extraction et de réhébergement hors ligne des tuiles et de l'archive PMTiles ;
- les termes des sources bathymétriques, dont certaines interdisent la revente ;
- la permission de réhébergement de la feuille de sprites et des symboles nautiques, exclus du package style MIT ;
- les attributions et l'avertissement à afficher.

Si ces conditions ne sont pas validées, la cible de repli est une base OpenMapTiles ou Protomaps avec une source nautique séparée, elle aussi validée. Aucune ambiguïté de licence n'est masquée dans le code.

### 4. Stockage et cycle de vie

Chaque archive complète est accompagnée d'un manifest : identifiant, bbox, source et date, zoom minimal et maximal, taille, empreinte SHA-256, statut et dates. L'archive est écrite dans un fichier temporaire puis renommée atomiquement. Une archive complète précédente reste active pendant un rafraîchissement ; une extraction partielle n'est jamais servie.

### 5. Rafraîchissement explicite

Le bouton de l'application déclenche un job backend uniquement en ligne. Les endpoints exposent la liste des archives, une estimation avant téléchargement, la création et le suivi d'un job, l'annulation et le téléchargement de l'archive extraite.

La progression est honnête : octets ou tuiles effectivement traités, sans pourcentage inventé. Hors ligne, l'application utilise l'archive existante et ne fait aucune requête au provider. Une interruption ou un échec conserve l'archive active précédente.

### 6. Interface

L'utilisateur dessine une bbox sur la carte, vérifie ses coordonnées et demande une estimation. Le téléchargement ne démarre qu'après confirmation. Le panneau liste les archives, leur date, leur taille et leur statut, avec actions de rafraîchissement et d'annulation.

### 7. Usage nautique

La carte reste un aide à la navigation parmi d'autres, pas une carte marine officielle. L'avertissement « not for navigational use » et les attributions Open Waters, OpenStreetMap et des autres sources sont conservés. Les cartes officielles restent nécessaires pour la navigation.

## Justifications

- Les PMTiles vectoriels évitent le préchargement raster interdit par OSM et limitent le volume aux zooms utiles.
- Le surzoom après le zoom 14 évite des millions de tuiles tout en conservant un zoom élevé lisible.
- Le stockage OPFS dans le navigateur et l'archive locale suppriment les requêtes réseau pendant la navigation hors ligne.
- L'extraction d'une archive existante est différente de la génération de tuiles : elle peut être faite sur le backend avec des garde-fous de volume.

## Conséquences

- Nouvelle dépendance MapLibre GL JS et éventuellement d'un plugin PMTiles/OPFS.
- Nouvelle dépendance outillage au binaire pmtiles et gestion de l'espace disque.
- Rotation, pan et overlays à valider sur tablette pendant #260 ; la dépendance et le plugin de rotation Leaflet sont supprimés.
- Le contournement du sprite `basics` utilisé par le POC doit être documenté et supprimé si Open Waters corrige le style hébergé.
- Les styles, glyphs et sprites doivent être locaux ou mis en cache pour que le rendu hors ligne soit complet.
- Les performances CPU, mémoire et stockage du Raspberry Pi et de la tablette doivent être mesurées.

## Conditions de validation

- [ ] Licence, attributions et avertissement nautique validés par Dom.
- [x] Spike MapLibre + Seamap en ligne validé (#257).
- [ ] Migration MapLibre complète en ligne validée (#260).
- [ ] Spike MapLibre + PMTiles + overlays validé (#214).
- [ ] Estimation de volume et plafond disque validés.
- [ ] Test hors ligne sans requête externe validé sur la cible.
- [ ] Mesures de performance sur Raspberry Pi et tablette validées.

## Sources

- [Politique des tuiles OSM](https://operations.osmfoundation.org/policies/tiles/)
- [Open Waters Seamap, dépôt](https://github.com/openwatersio/seamap)
- [Open Waters Seamap, licences](https://openwaters.io/charts/seamap/)
- [Page des licences Open Waters](https://openwaters.io/license)
- [CLI PMTiles](https://docs.protomaps.com/pmtiles/cli)
- [PMTiles pour MapLibre](https://docs.protomaps.com/pmtiles/maplibre)
- [Plugin MapLibre Offline PMTiles](https://github.com/makinacorpus/maplibre-offline-pmtiles/blob/main/README.md)
- [Style Seamap hébergé](https://tiles.openwaters.io/seamap/style.json)
- [Bug du sprite VersaTiles basics](https://github.com/openwatersio/seamap/issues/84)
