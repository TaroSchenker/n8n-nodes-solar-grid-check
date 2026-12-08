# n8n-nodes-solar-grid-check

Verified-ready n8n community node for the [SolarGridCheck UK Solar Yield API](https://solargridcheck.co.uk/developers).

Estimate annual solar PV generation (`kWh/yr`), electricity bill savings (`£/yr`), CO2 offset (`kg/yr`), and indicative payback range for any UK postcode or region inside n8n workflows — with **zero runtime dependencies** and no API key required.

- Website: [https://solargridcheck.co.uk/](https://solargridcheck.co.uk/)
- API & Integration Docs: [https://solargridcheck.co.uk/developers](https://solargridcheck.co.uk/developers)

## Features

- **Zero runtime dependencies:** `"dependencies": {}` — uses n8n's built-in `this.helpers.httpRequest` for full compatibility with n8n Cloud & Verified Community Nodes.
- **All 121 UK Postcode Areas & 12 UK Regions:** Look up by full UK postcode, outward code (`SW1A`, `EX1`, `EH1`), or explicit region slug (`south-west`, `london`, `scotland`, etc.).
- **Domestic & Commercial Sizing:** Supports `0.5` to `1000` kWp (automatically applying domestic Ofgem Q4 2026 assumptions under 15 kWp and commercial rooftop assumptions at 15+ kWp), plus orientation (`south`, `southeast`, `southwest`, `east`, `west`) and roof pitch (`0°–90°`).
- **AI Agent Tool Ready:** Declares `usableAsTool: true` so the node can be called directly by n8n AI Agent workflows.

## Installation in n8n

1. In n8n, open **Settings -> Community Nodes**.
2. Select **Install** and enter `n8n-nodes-solar-grid-check`.
3. Add the **SolarGridCheck UK** node to any workflow.

## Operations

- **Solar Estimate -> Estimate Yield** (`GET https://solargridcheck.co.uk/api/v1/solar-estimate`)
  - **Lookup By:** `UK Postcode / Outward Code` or `UK Region`
  - **System Size (kWp):** `0.5` – `1000` (default `4`)
  - **Roof Orientation:** `south`, `southeast`, `southwest`, `east`, `west` (default `south`)
  - **Roof Pitch (Degrees):** `0` – `90` (default `35`)

## Local Development & Tests

```bash
npm install
npm run build
npm test
```

## Publishing & n8n Verified Community Node Submission (`creators.n8n.io/nodes`)

> **Privacy note:** Never make the parent `solar-grid-check` monorepo public. Publish this folder from its own dedicated clean public GitHub repository (e.g. `https://github.com/solargridcheck/n8n-nodes-solar-grid-check`) containing only the contents of `integrations/n8n-node/n8n-nodes-solar-grid-check/`.

1. Copy `integrations/n8n-node/n8n-nodes-solar-grid-check/` into a dedicated public GitHub repository (`n8n-nodes-solar-grid-check`).
2. Add an npm Automation token as GitHub Actions secret `NPM_TOKEN` in that repository.
3. Publish a GitHub Release (`v1.0.0`) so `.github/workflows/publish.yml` runs `npm run build && npm test && npm publish --provenance --access public`.
4. Confirm the package is live on npm (`https://www.npmjs.com/package/n8n-nodes-solar-grid-check`) with the green **Provenance** badge, `"dependencies": {}`, and `"homepage": "https://solargridcheck.co.uk/developers"`.
5. Submit `n8n-nodes-solar-grid-check` for Verified Community Node listing at **https://creators.n8n.io/nodes**:
   - Package name: `n8n-nodes-solar-grid-check`
   - Documentation / Homepage URL: `https://solargridcheck.co.uk/developers`
   - Vendor Website: `https://solargridcheck.co.uk/`
   - Confirm zero external runtime dependencies, MIT license, SVG icon bundled in `dist/`, and clean `400` error handling via `NodeOperationError`.
6. Once verified, confirm listing on `https://n8n.io/integrations/` with live documentation link back to `https://solargridcheck.co.uk/developers`.
