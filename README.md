# Synoptic Atlas — Windy contours

Geopotential height and temperature contours follow the **forecast model selected in Windy** and its timeline. Switch models using Windy's normal selector; the plugin refreshes both layers automatically without changing the background overlay or native isolines.

Each field has independent visibility, pressure level (925, 850, 700, 500 or 300 hPa), spacing, value-based colors and labels. The controller sits on the left on desktop and below the timeline on mobile. No color legend.

The plugin reads Windy's native decoded forecast tiles for the selected model. Height is converted from metres to dam; temperature from Kelvin to Celsius. Tile values are interpolated estimates sampled on a bounded viewport grid, not original model grid values. Missing data and areas outside regional coverage remain blank. Unsupported models, levels and hours show an availability message; there is no fallback to a different forecast model. Long-range contours are available only where Windy supplies the selected model's forecast, including hour 360 when available.

Model calendars and tile paths are resolved on each load. New data is checked every five minutes while the plugin is visible; update frequency and access follow Windy's model delivery and your account.

ICON-EU uses Windy's native tile validity mask inside the extended DWD grid 0062 envelope (6 October 2026). The legacy host bounds may omit southern, western, northern and eastern edge data. Missing samples remain blank. Test the current Windy fields with `node test/icon-coverage.mjs` after installing Playwright Chromium.

Development preview: https://cdn.jsdelivr.net/gh/ramzik99/jordan-dust-fog@synoptic-preview/synoptic-atlas.js

Published installation URL (v1.3.0): https://windy-plugins.com/458307/windy-plugin-synoptic-atlas/1.3.0/plugin.min.js

Build with `npm install` and `npm run build`. Run `npm test` for contour/provider unit tests. Browser regressions compile the real plugin against a simulated Windy host and exercise desktop/mobile controls, model changes, cancellations, unsupported fields and forecast range limits. The legacy GFS ingestion scripts remain available manually; their automatic schedule is disabled, and the plugin no longer requests their data.

Package ID: `windy-plugin-synoptic-atlas`. Windy hosting publication and gallery review are separate.

Version 1.3.0 passed 17 unit tests, 42 desktop/mobile browser scenarios and live Windy integration. The live checks verified native ECMWF/GFS/ICON scalar fields, long-range ECMWF/GFS endpoints, and painted contours after switching the compiled plugin between ECMWF and GFS. Tested source: `2907c8d7b0713ca10978a4b0862c94d99dedd0f8`. Windy hosting upload succeeded via the isolated `publish-synoptic-atlas-1.3.0` branch of `ramzik99/wintry-forecast`; its main branch was not changed.
