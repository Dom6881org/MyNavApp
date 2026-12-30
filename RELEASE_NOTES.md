# MyNavApp v1.7.0 : approche finale bloquée signalée

## Nouveautés
- **Routage #255 (livrable 1/2)** : épinglage du moteur `v0.6.1` et exposition du champ `arrivalBlocked` dans le payload serveur et le contrat TypeScript. Il permet de distinguer une approche finale refusée par la terre ou la bathymétrie d'un horizon dépassé.

## Technique
- `server/routing.py` : transmission additive de `arrival_blocked` / `arrivalBlocked`, avec `false` par défaut pour la compatibilité.
- Tests de contrat : route trouvée, horizon dépassé, transmission du signal et mock legacy.
- `docs/archi.md` : pin moteur et nouveau champ documentés.

## Limite
- Le retry des arrivées snappées, l'arrivée partielle et leur avertissement front restent à faire ; #255 reste ouverte.

# MyNavApp v1.6.0 : AIS Internet, cartes OVERVIEW/ROUTING et instruments flottants

## Nouveautés
- **AIS Internet** (#247, PR #248) : migration du flux AIS Internet vers Open Waters AIS `/v1/stream`, avec snapshot/réabonnement et métadonnées source, licence et attribution.
- **Fenêtres flottantes** (#249, PR #250 ; #251, PR #252) : instruments HELM compacts dans des fenêtres déplaçables au-dessus de la carte, sélection multiple depuis le bandeau, partage OVERVIEW/ROUTING et restauration de la dernière position avec bornage.
- **Carte OVERVIEW/ROUTING** (#245, PR #246) : suppression des cartouches POSITION/HEURE dupliqués, vue legacy inchangée.

## Technique
- `VERSION`, `package.json`, `package-lock.json` : 1.5.0 → 1.6.0 ; pin moteur inchangé `mynav-routing @ v0.6.0`.
- `docs/archi.md` : en-tête v1.6.0.
- Captures visuelles validées en dark/light/night et 1100×600 pour les fenêtres flottantes.

## Issues fermées (principales)
#245, #247, #249, #251

# MyNavApp v1.5.0 : instruments enrichis et UX OVERVIEW

## Nouveautés
- **Compas** (#205, #216, #232) : marque HDG ambre sur le pourtour du cadran complet et du 1/2 cadran, demi-cadran COURSE-UP corrigé, labels COG/HDG recentrés au centre de la rosace.
- **Vitesse** (#217) : cadran façon moto avec SOG/STW, vitesse max et RESET ; parsing NMEA VHW pour alimenter STW.
- **Vent** (#218, #220, #230, #241) : TWS/TWA directement sur le cadran, flèches réel ambre et apparent bleu simultanées, bandeau COASTAL/OVERVIEW partagé avec switch MÉTÉO/RÉEL/APPARENT, suppression des labels redondants.
- **Profondeur** (#219, #229) : vue HELM alignée sur COASTAL et échelle adaptative jusqu'à 1000 m.
- **OVERVIEW et navigation** (#227, #228, #233) : trace conservée entre les vues, onglet CONFIG dans la barre des vues, fenêtre flottante unique d'instrument au-dessus de la carte, déplaçable et minimisable.
- **Finitions** (#231) : retrait du label « mode partagé : MÉTÉO » du bandeau.

## Technique
- `VERSION`, `package.json`, `package-lock.json` : 1.4.0 → 1.5.0 ; pin moteur inchangé `mynav-routing @ v0.6.0`.
- `docs/archi.md` : en-tête v1.5.0.
- Mises à jour de dépendances frontend et serveur : ecCodes, cfgrib, netCDF4, websockets, Vitest, ESLint, plugin React et types Node (PR #190-#195, #197, #198).
- Captures visuelles validées en dark/light/night, notamment en 1440×900 et 1100×600.

## Issues fermées (principales)
#205, #216, #217, #218, #219, #220, #227, #228, #229, #230, #231, #232, #233, #241

# MyNavApp v1.4.0 — Refonte des instruments, routage enrichi et tuiles offline

## Nouveautés
- **Refonte des instruments** (#156-#166) : fondations `InstrumentCard` + primitives SVG, panneau **HELM** (compas COURSE-UP, switch cadran ⇄ numérique du central), modes **COASTAL/OVERVIEW** persistés, onglet **PREP ROUTING**, alarme **SHALLOW** + auto-switch, HELM par défaut avec rangée basse.
- **WindDial façon Raymarine** (#168) : arcs rouge bâbord / vert tribord, et cadran vent **relatif au bateau** (#188) avec switch apparent/vrai.
- **Mise en page v3** (#170-#174) : barre de modes pleine largeur, carte en OVERVIEW/ROUTING uniquement, cartouche de routage, **carte plein cadre** avec thèmes light/dark/night.
- **Routage** : echo du vent réellement utilisé + moyenne vectorielle le long de la route (#135), fiche route avec **colonne MOTOR dédiée** (#139) et bloc élargi (#137), **curseur temporel** (A2 phase a, #154), avertissement **départ hors zone GRIB** (#141, moteur v0.6.0).
- **Panneau WIND GRIB-first** (#140), repli Open-Météo avec badge source.
- **Capteurs tablette** (#152) : gîte, tangage, période de roulis (DeviceMotion).
- **Tuiles offline** (#148) : zones configurables + rafraîchissement quotidien, conformité politique OSM (#150) ; **bathyométrie GEBCO** (#145).

## Technique
- `VERSION`, `package.json`, `package-lock.json` : 1.3.0 → 1.4.0 ; pin moteur inchangé `mynav-routing @ v0.6.0`.
- `docs/archi.md` : en-tête v1.4.0, schéma d'ensemble simplifié §1.1 (#199), pin v0.6.0 aligné (§1/§2/schéma, #201).
- `SQUAD.md` : délégation de merge des PRs front pur (#144) ; CI visuelle Playwright (#179).

## Issues fermées (principales)
#135, #137, #139, #140, #141, #145, #148, #150, #152, #154, #156, #158, #160, #162, #164, #166, #168, #170, #172, #174, #176, #182, #184, #186, #188, #199, #201

# MyNavApp v1.3.0 — Voile/moteur : le relais moteur sous seuil de vitesse voile

## Nouveautés
- **Relais moteur B1** (#133) : quand la vitesse voile prédite (SOG polaire) d'un tronçon passe sous le seuil — **2 kt par défaut, paramétrable** via le champ « Motor below (kt) » du panneau de routage (0 < x ≤ 10, vide = pur voile) — le tronçon passe en **moteur à 4,0 kt**, cap inchangé. La route au vent par pétoire, introuvable en pur voile (zone morte de la polaire), devient **trouvable et directe**.
- **Affichage moteur** : tronçons moteur tracés en **trait orange pointillé** distinct de la trace violette ; jambes concernées marquées **MOTOR** dans la fiche route détaillée ; note « engine legs under X kt sail speed » dans le panneau.
- **Moteur [mynav-routing v0.5.0](https://github.com/Dom6881org/mynav-routing/releases/tag/v0.5.0)** — `route(engine_below_kts=...)`, `RouteResult.motor_flags` par point (convention #123), `properties.motor` en GeoJSON (PR moteur #34).

## Technique
- `server/routing.py` : paramètre `engineBelowKts` du plan (validation 0 < x ≤ 10, absent/null = pur voile back-compat), `motorFlags` + echo `engineBelowKts` dans la réponse.
- `shared/navigation.ts` : `RoutingPlan.engineBelowKts`, `RoutingRouteResult.motorFlags`/`engineBelowKts`.
- `src/utils/routeLegs.ts` : jambes marquées `motor` (convention par point ou par tronçon déduite de la longueur, dégradation gracieuse) ; `src/components/MapViewSimple.tsx` (runs voile/moteur), `RoutingPanel.tsx` (champ + note), `RouteDetails.tsx` (badge MOTOR).
- `requirements-routing.txt` : pin `mynav-routing @ v0.5.0` (politique tags #56) ; `docs/archi.md` §5/§6/§10 à jour.

## Issues fermées
#133

# MyNavApp v1.2.0 — Routage rapide, asynchrone et fiable en côte

## Nouveautés
- **Moteur [mynav-routing v0.4.0](https://github.com/Dom6881org/mynav-routing/releases/tag/v0.4.0)** — épinglage désormais sur le tag (politique #56). Sampling GRIB numpy (17,1×), corridor d'élagage (~2×), pré-filtre crosses_land (≥3×) et **fallback sans corridor** : les routes contournant un cap (Cap Béar, Cap de Creus) ne sont plus refusées à tort (#84/#89/#93/#116, diagnostic #118 résolu).
- **Jobs routage asynchrones** (#95/#97, ADR-0003) : progression temps réel, bouton Annuler, paramètres effectifs (pas de temps, maille, durée de calcul) affichés dans le panneau (#100) ; garde-fou de 2 jobs simultanés côté serveur — 429 au-delà (#114).
- **Heure d'arrivée + SOG** (#18) : heure d'arrivée locale et sparkline SOG le long de la route.
- **Autorité vent serveur** (#102/#103, ADR-0004) : le front n'envoie plus de vent ; repli en vent constant dérivé du NMEA du serveur.
- **Barbes de vent robustes** : paliers de zoom anti-churn et plafonds de cache (#62), complément Open-Météo hors zone GRIB avec badge d'état (#82), couleurs par force.
- **Carte anti-clignotement** (#50) et chip « From » épurée (#52).
- **Qualité & docs** : campagne d'acceptation moteur « zéro terre » à chaque push CI (mynav-routing #30) ; ADR-0003/0004 + archi.md complet (#106/#108) ; README Installation complet, venv + HTTPS LAN mkcert (#112).

## Technique
- `server/routing.py`, `server/routing_jobs.py`, `requirements-routing.txt` (pin `mynav-routing @ v0.4.0`)
- CI : `frontend` (Node 22) + `server` ; ecCodes pip `>= 2.43`

## Issues fermées (principales)
#18, #50, #52, #62, #82, #95, #96, #100, #102, #103, #106, #108, #112, #114, #116, #118
