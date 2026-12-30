/**
 * Captures d'écran de la CI visuelle (#178).
 *
 * Ouvre l'app servie par le serveur Python (dist/ + flux NMEA UDP) et prend
 * une capture par vue (helm/helm-wind/helm-wind-small/coastal/overview/prep/legacy) x thème
 * (dark/light/night) — 1440x900, ~8 s d'attente pour laisser arriver les données
 * NMEA et Leaflet s'initialiser.
 *
 * Usage (CI uniquement, playwright installé via npm i --no-save) :
 *   node tools/visual_shots.mjs
 * Variables : BASE_URL (défaut http://127.0.0.1:3001), WAIT_MS (défaut 8000).
 */

import { mkdirSync, writeFileSync } from 'node:fs';
import { chromium } from 'playwright';

const BASE = process.env.BASE_URL ?? 'http://127.0.0.1:3001';
const WAIT_MS = Number(process.env.WAIT_MS ?? 8000);
const OUT = 'shots';

const VIEWS = ['helm', 'helm-half', 'helm-numeric', 'helm-wind', 'helm-wind-small', 'helm-speed', 'helm-speed-small', 'helm-speed-numeric', 'helm-time', 'helm-depth', 'helm-depth-small', 'helm-position', 'coastal', 'coastal-numeric', 'coastal-anchor', 'coastal-quit', 'coastal-muted', 'coastal-small', 'overview', 'overview-small', 'overview-floating', 'overview-floating-small', 'overview-floating-speed', 'overview-floating-compass', 'overview-floating-depth', 'overview-floating-multiple', 'overview-floating-multiple-small', 'routing-floating', 'routing-floating-small', 'routing-floating-multiple', 'routing-floating-multiple-small', 'prep', 'legacy'];
const THEMES = ['dark', 'light', 'night'];

// Vues dérivées : capture d'un état interactif de la vue HELM.
// 'helm-wind' = onglet VENT du central (reprise HELM #180, retour n°6 :
// Dom valide la vue VENT sur captures, pas seulement le compas).
// #251 : ouvre les fenêtres flottantes depuis les icônes du bandeau,
// pour que les captures vérifient le rendu réellement positionné sur la carte.
const openFloatingInstrument = async (page, view, type) => {
  await page.getByTestId(`${view}-float-${type}`).click();
  await page.waitForSelector(`[data-testid="floating-instrument"][data-instrument="${type}"]`);
  await page.waitForTimeout(500);
};

const openFloatingWind = (page, view = 'overview') => openFloatingInstrument(page, view, 'wind');

const openAllFloatingInstruments = async (page, view = 'overview') => {
  for (const type of ['speed', 'wind', 'compass', 'depth']) {
    await openFloatingInstrument(page, view, type);
  }
};

const DERIVED = {
  // #182 : plus d'onglets sous le central — la vue VENT s'obtient en
  // cliquant la tuile digitale TWS de la colonne droite.
  'helm-wind': async (page) => {
    await page.getByTestId('helm-compact-wind').click();
    await page.waitForTimeout(500);
  },
  // #184 retour n°21-quater : segment 1/2 CADRAN du switch compas ->
  // demi-cadran legacy en grand au central.
  'helm-half': async (page) => {
    await page
      .getByTestId('helm-mode-switch')
      .getByRole('button', { name: '1/2 CADRAN' })
      .click();
    await page.waitForTimeout(500);
  },
  // #184 retour n°21-quater : segment NUMÉRIQUE du switch compas ->
  // vue cadrée COG/HDG (lignes label/valeur).
  'helm-numeric': async (page) => {
    await page
      .getByTestId('helm-mode-switch')
      .getByRole('button', { name: 'NUMÉRIQUE' })
      .click();
    await page.waitForTimeout(500);
  },
  // #217 : vitesse au central en cadran moto validé
  // (SOG cyan + digital, STW ambre, MAX rouge + RESET).
  'helm-speed': async (page) => {
    await page.getByTestId('helm-compact-sog').click();
    await page.waitForTimeout(500);
  },
  // #184 retour n°21-quater : vitesse au central en vue cadrée
  // STW/SOG/MAX + RESET.
  'helm-speed-numeric': async (page) => {
    await page.getByTestId('helm-compact-sog').click();
    await page.waitForTimeout(300);
    await page
      .getByTestId('helm-mode-switch')
      .getByRole('button', { name: 'NUMÉRIQUE' })
      .click();
    await page.waitForTimeout(500);
  },
  // #184 retour n°21-quater : heure au central — lignes cadrées
  // LOCAL / TU (pas de switch).
  'helm-time': async (page) => {
    await page.getByTestId('helm-compact-time').click();
    await page.waitForTimeout(500);
  },
  // #184 retour n°21-quater : profondeur au central — lignes cadrées
  // DEPTH / TEMP (pas de switch).
  'helm-depth': async (page) => {
    await page.getByTestId('helm-compact-depth').click();
    await page.waitForTimeout(500);
  },
  // #219 : colonne de profondeur HELM en fenêtre réduite (1100×600).
  'helm-depth-small': { viewport: { width: 1100, height: 600 }, click: 'helm-compact-depth' },
  // #184 retour n°21-quater : position au central — lignes cadrées
  // LAT / LON / GPS (qualité du signal, pas de switch).
  'helm-position': async (page) => {
    await page.getByTestId('helm-compact-position').click();
    await page.waitForTimeout(500);
  },
  // #180 retour n°11 : fenêtre réduite (écran du bord) — le cadran doit
  // se réduire pour rester ENTIER (pas de rognage, pas d'onglets perdus).
  'helm-wind-small': { viewport: { width: 1100, height: 600 }, click: 'helm-compact-wind' },
  // #217 : cadran vitesse en fenêtre réduite, switch et readouts entiers.
  'helm-speed-small': { viewport: { width: 1100, height: 600 }, click: 'helm-compact-sog' },
  // #220 : bandeau OVERVIEW en fenêtre réduite (1100×600).
  'overview-small': { ui: 'overview', viewport: { width: 1100, height: 600 } },
  // #251 : instruments HELM compacts dans les fenêtres flottantes, en OVERVIEW
  // et ROUTING, en grand et en 1100×600.
  'overview-floating': { ui: 'overview', run: openFloatingWind },
  'overview-floating-small': { ui: 'overview', viewport: { width: 1100, height: 600 }, run: openFloatingWind },
  'overview-floating-speed': { ui: 'overview', run: (page) => openFloatingInstrument(page, 'overview', 'speed') },
  'overview-floating-compass': { ui: 'overview', run: (page) => openFloatingInstrument(page, 'overview', 'compass') },
  'overview-floating-depth': { ui: 'overview', run: (page) => openFloatingInstrument(page, 'overview', 'depth') },
  // #251 : quatre fenêtres simultanées, en grand et en 1100×600.
  'overview-floating-multiple': { ui: 'overview', run: openAllFloatingInstruments },
  'overview-floating-multiple-small': { ui: 'overview', viewport: { width: 1100, height: 600 }, run: openAllFloatingInstruments },
  'routing-floating': { ui: 'prep', run: (page) => openFloatingInstrument(page, 'routing', 'wind') },
  'routing-floating-small': { ui: 'prep', viewport: { width: 1100, height: 600 }, run: (page) => openFloatingInstrument(page, 'routing', 'wind') },
  'routing-floating-multiple': { ui: 'prep', run: (page) => openAllFloatingInstruments(page, 'routing') },
  'routing-floating-multiple-small': { ui: 'prep', viewport: { width: 1100, height: 600 }, run: (page) => openAllFloatingInstruments(page, 'routing') },

  // ===== Reset COASTAL (#186) : vues dérivées de la vue arrrivée au
  // mouillage — 3 colonnes VENT/PROFONDEUR/CARTE, 0 m en bas. =====
  // Segment NUMÉRIQUE du switch vent : TWS énorme + AWS/TWA/AWA.
  'coastal-numeric': {
    ui: 'coastal',
    run: async (page) => {
      await page
        .getByTestId('coastal-wind-switch')
        .getByRole('button', { name: 'NUMÉRIQUE' })
        .click();
      await page.waitForTimeout(500);
    }
  },
  // Bouton « ⚓ MOUILLAGE FAIT » : marqueur ⚓ sur la carte + barre
  // date/heure/position + NOUVEAU MOUILLAGE (localStorage).
  'coastal-anchor': {
    ui: 'coastal',
    run: async (page) => {
      await page.getByTestId('coastal-anchor-btn').click();
      await page.waitForTimeout(500);
    }
  },
  // Retour #186 : QUITTER LE MOUILLAGE — la pastille ⚓ et le pointillé
  // doivent disparaître de la carte, retour au bouton pleine largeur.
  'coastal-quit': {
    ui: 'coastal',
    run: async (page) => {
      await page.getByTestId('coastal-anchor-btn').click();
      await page.waitForTimeout(300);
      await page.getByTestId('coastal-anchor-quit-btn').click();
      await page.waitForTimeout(500);
    }
  },
  // Retour #186 : chart background — la vue COASTAL suit la préférence
  // OVERVIEW (clé localStorage mapBaseStyle) ; capture en 'muted' après
  // rechargement pour vérifier les filtres tuiles.
  'coastal-muted': {
    ui: 'coastal',
    run: async (page) => {
      await page.evaluate(() => {
        try { window.localStorage.setItem('mapBaseStyle', 'muted'); } catch { /* noop */ }
      });
      await page.reload({ waitUntil: 'load' });
      await page
        .waitForSelector('[data-testid="wind-arrow"]', { timeout: 10000 })
        .catch(() => {});
      await page.waitForTimeout(500);
    }
  },
  // Fenêtre réduite (écran du bord) : les 3 colonnes restent entières.
  'coastal-small': { ui: 'coastal', viewport: { width: 1100, height: 600 } },
};

// Derivées simples : { viewport, click } — capture d'une vue HELM dans un
// viewport donné après clic sur un onglet du central.
const SIMPLE_DERIVED = Object.fromEntries(
  Object.entries(DERIVED)
    .filter(([, v]) => typeof v === 'object')
    .map(([k, v]) => [k, v])
);

// Layout minimal pour injecter le thème (useDashboardLayout fusionne avec
// les défauts ; instruments vide = les vues refondues n'utilisent pas ce
// layout, legacy retombe sur ses défauts).
const layoutFor = (theme) => JSON.stringify({
  instruments: [],
  theme,
  units: { speed: 'knots', depth: 'meters', temperature: 'celsius' },
});

async function main() {
  mkdirSync(OUT, { recursive: true });
  const browser = await chromium.launch();

  for (const view of VIEWS) {
    for (const theme of THEMES) {
      const simple = SIMPLE_DERIVED[view];
      const context = await browser.newContext({
        viewport: simple?.viewport ?? { width: 1440, height: 900 },
      });
      const page = await context.newPage();
      // #186 debug carte vide : console, erreurs de page et requêtes de
      // tuiles collectées pendant la session (dump JSON pour les vues
      // COASTAL, poussées avec shots/ sur visual/pr-N).
      const consoleMsgs = [];
      const pageErrors = [];
      const tileResponses = [];
      page.on('console', (msg) => {
        consoleMsgs.push({ type: msg.type(), text: msg.text().slice(0, 300) });
      });
      page.on('pageerror', (err) => pageErrors.push(String(err).slice(0, 500)));
      page.on('response', (res) => {
        if (res.url().includes('/api/tiles/')) {
          tileResponses.push({ url: res.url(), status: res.status() });
        }
      });
      page.on('requestfailed', (req) => {
        const failure = req.failure();
        if (req.url().includes('/api/tiles/')) {
          tileResponses.push({ url: req.url(), failed: failure?.errorText });
        }
      });
      await page.addInitScript((layout) => {
        try { window.localStorage.setItem('dashboardLayout', layout); } catch { /* noop */ }
      }, layoutFor(theme));
      const derived = DERIVED[view];
      // Vue cible : par défaut la vue elle-même ; les dérivées HELM
      // restent sur ?ui=helm, les dérivées COASTAL (#186) portent ui:'coastal'.
      const uiTarget = derived ? (derived.ui ?? 'helm') : view;
      await page.goto(BASE + '/?ui=' + uiTarget, { waitUntil: 'load' });
      await page.waitForTimeout(WAIT_MS);
      if (uiTarget === 'coastal') {
        // #186 : le TWD du cadran vient du vent du point interpolé (source
        // HELM #176) — il peut arriver après le WAIT_MS selon la latence
        // de la grille de vent. On attend l'aiguille (max 10 s) pour que
        // la capture montre bien le cadran complet.
        await page
          .waitForSelector('[data-testid="wind-arrow"]', { timeout: 10000 })
          .catch(() => {});
        await page.waitForTimeout(500);
      }
      if (typeof derived === 'function') {
        await derived(page);
      } else if (derived?.run) {
        await derived.run(page);
      } else if (simple?.click) {
        await page.getByTestId(simple.click).click();
        await page.waitForTimeout(500);
      }
      const file = OUT + '/' + view + '-' + theme + '.png';
      await page.screenshot({ path: file });
      console.log('capture: ' + file);
      if (uiTarget === 'coastal') {
        const diag = await page.evaluate(() => {
          const describe = (el) => {
            if (!el) return null;
            const c = getComputedStyle(el);
            return {
              className: el.className,
              childCount: el.childElementCount,
              rect: el.getBoundingClientRect().toJSON(),
              style: {
                display: c.display,
                position: c.position,
                width: c.width,
                height: c.height,
                minHeight: c.minHeight,
                backgroundColor: c.backgroundColor,
                visibility: c.visibility,
                opacity: c.opacity,
                overflow: c.overflow,
                zIndex: c.zIndex
              }
            };
          };
          let canvasRule = null;
          for (const sheet of Array.from(document.styleSheets)) {
            try {
              for (const rule of Array.from(sheet.cssRules)) {
                if (rule.selectorText && rule.selectorText.includes('coastal-map-canvas')) {
                  canvasRule = rule.cssText;
                }
              }
            } catch { /* feuille cross-origin */ }
          }
          const canvas = document.querySelector('.coastal-map-canvas');
          const card = document.querySelector('[data-testid="instrument-CARTE"]');
          return {
            stage: describe(document.querySelector('.coastal-map-stage')),
            canvas: describe(canvas),
            canvasHtml: canvas ? canvas.outerHTML.slice(0, 600) : null,
            cardHtml: card ? card.outerHTML.slice(0, 1200) : null,
            fallback: !!document.querySelector('.coastal-map-fallback'),
            windowL: typeof window.L,
            canvasRule,
            tileResourceEntries: performance
              .getEntriesByType('resource')
              .filter((e) => e.name.includes('/api/tiles/')).length
          };
        });
        writeFileSync(
          OUT + '/debug-' + view + '-' + theme + '.json',
          JSON.stringify({ diag, consoleMsgs, pageErrors, tileResponses }, null, 2)
        );
      }
      await context.close();
    }
  }

  await browser.close();
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
