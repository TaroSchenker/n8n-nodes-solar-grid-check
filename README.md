# n8n-nodes-solar-grid-check

An n8n community node for [SolarGridCheck](https://solargridcheck.co.uk/) providing UK solar PV yield estimates across all 121 UK postcode areas and 12 UK regions, 12-region benchmark comparisons, DESNZ 2026 CO2 offset calculations (`0.131 kgCO2e/kWh`), and UK home battery sizing (`1–15 kWh`).

- **Zero runtime dependencies** (`dependencies: {}` — uses n8n's built-in `this.helpers.httpRequest` only)
- **No API key required** — connects directly to SolarGridCheck's public, stateless Streamable HTTP MCP v1.0.1 endpoint (`https://solargridcheck.co.uk/api/mcp`)
- **AI Agent ready** (`usableAsTool: true`)
- **Timestamped outputs** — every response includes `dataAsOf` (Ofgem Oct–Dec 2026 `26.32p/kWh` cap and DESNZ 2026 `0.131 kgCO2e/kWh` carbon factor) and an indicative-estimate disclaimer

## Installation

### Via n8n GUI (Recommended)

Follow the [installation guide](https://docs.n8n.io/integrations/community-nodes/installation/) in the n8n community nodes documentation:

1. Go to **Settings > Community Nodes** in your n8n instance.
2. Select **Install**.
3. Enter `n8n-nodes-solar-grid-check` in **Enter npm package name**.
4. Confirm that you understand the risks of using community nodes and select **Install**.

### Via CLI (Self-Hosted)

```bash
npm install n8n-nodes-solar-grid-check
```

No credentials or API keys are required after installation.

## Operations

### 1. Estimate UK Solar Yield

Calls `estimate_uk_solar_yield` on `POST https://solargridcheck.co.uk/api/mcp`.

- **Lookup By** *(required)*: `UK Postcode / Outward Code` or `UK Region`
- **UK Postcode / Outward Code** *(required when Lookup By = Postcode)*: Full UK postcode or outward code (e.g. `SW1A`, `EX1`, `EH1 1YZ`) mapped locally across all 121 UK postcode areas
- **UK Region** *(required when Lookup By = Region)*: Any of the 12 UK regions (`East Midlands` through `Yorkshire`)
- **System Size (kWp)** *(required)*: `0.5` to `1000` (default `4`; `15+ kWp` applies commercial rooftop assumptions)
- **Roof Orientation** *(required)*: `East`, `South`, `South-East`, `South-West`, or `West` (default `South`)
- **Roof Pitch (Degrees)** *(required)*: `0` to `90` (default `35`)
- **Battery Capacity (kWh)** *(required)*: `0` for solar only, or `1` to `100` kWh
- **Returns:** Resolved UK region, specific yield (`kWh/kWp/yr`), annual generation (`kWh/yr`), bill savings (`£/yr`), SEG export income (`£/yr`), total annual benefit (`£/yr`), DESNZ 2026 CO2 offset (`kg/yr`), indicative payback range, `dataAsOf`, and `disclaimer`.

### 2. Compare UK Solar Regions

Calls `compare_uk_solar_regions` on `POST https://solargridcheck.co.uk/api/mcp`.

- **System Size (kWp)** *(required)*: `0.5` to `1000` (default `4`)
- **Roof Orientation** *(required)*: `East`, `South`, `South-East`, `South-West`, or `West` (default `South`)
- **Roof Pitch (Degrees)** *(required)*: `0` to `90` (default `35`)
- **Returns:** SolarGridCheck conservative UK regional benchmark yields (approx. 6–10% below PVGIS 5.3 city values) across all 12 UK regions (`South West` 985 kWh/kWp/yr to `Scotland` 790 kWh/kWp/yr), with annual kWh, GBP savings, CO2 offset, payback ranges, `dataAsOf`, and `disclaimer`.

### 3. Estimate UK Home Battery Sizing

Calls `estimate_home_battery_sizing` on `POST https://solargridcheck.co.uk/api/mcp`.

- **Annual Electricity Bill (GBP)** *(required)*: `100` to `25,000` (default `1400`)
- **Has Rooftop Solar PV** *(required)*: Boolean (default `true`)
- **Solar PV Size (kWp)** *(required)*: `0` to `50` (default `4`)
- **Battery Sizing Mode** *(required)*: `Auto-Size From Annual Usage` or `Specify Target Battery Capacity (1-15 kWh)`
- **Target Battery Capacity (kWh)** *(required when Manual mode)*: `1` to `15` kWh for a single installed home battery
- **UK Electricity Tariff** *(required)*: `Smart EV Tariff (28p day / 8p night)`, `Standard Variable — Ofgem Oct–Dec 2026 Cap (26.32p/kWh)`, `Fixed Tariff (24p/kWh flat)`, or `Standard Variable — No Direct Debit (27.6p/kWh)`
- **Returns:** Selected battery capacity, matched UK installed battery hardware, indicative annual and monthly savings, payback years, 10-year net savings, self-consumption percentage, sizing comparison table, `dataAsOf`, and `disclaimer`.

## Worked JSON Input/Output Examples

### Example 1: Estimate UK Solar Yield for `SW1A` (4 kWp South, 35° Pitch, Solar Only)

**Node configuration:**
- **Operation:** `Estimate UK Solar Yield`
- **Lookup By:** `UK Postcode / Outward Code`
- **UK Postcode / Outward Code:** `SW1A`
- **System Size (kWp):** `4`
- **Roof Orientation:** `South`
- **Roof Pitch (Degrees):** `35`
- **Battery Capacity (kWh):** `0`

**Sample output:**
```json
{
  "region": "London",
  "regionSlug": "london",
  "outwardCode": "SW1A",
  "kwp": 4,
  "orientation": "south",
  "pitch": 35,
  "specificYieldKwhPerKwp": 950,
  "estimatedAnnualKwh": 3800,
  "estimatedAnnualSavingsGbp": 646,
  "estimatedCo2SavedKg": 498,
  "paybackRangeYears": {
    "min": 7.7,
    "max": 10.2
  },
  "annualBillSavingsGbp": 350,
  "annualSegExportGbp": 296,
  "totalAnnualBenefitGbp": 646,
  "selfConsumptionPercent": 35,
  "batteryKwh": 0,
  "assumptions": {
    "profile": "domestic",
    "importRateGbpPerKwh": 0.2632,
    "exportRateGbpPerKwh": 0.12,
    "co2FactorKgPerKwh": 0.131,
    "installedCostRangeGbp": { "low": 5000, "high": 6600 }
  },
  "dataAsOf": {
    "importTariff": "Ofgem price cap Oct-Dec 2026: 26.32p/kWh, 0% VAT (valid to 31 Dec 2026)",
    "smartTariff": "Smart EV tariff 28p day / 8p night: June 2026",
    "segExport": "SEG export 12p/kWh typical: March 2026",
    "batteryPricesChecked": "23 September 2026",
    "carbonFactor": "DESNZ GHG conversion factors 2026 (published June 2026)",
    "regionalYields": "SolarGridCheck regional benchmark yields, compared with PVGIS 5.3 on 11 December 2026"
  },
  "disclaimer": "Indicative estimate only, not a formal quote, live grid capacity check, or financial advice. Battery savings are indicative and do not model seasonal summer surplus curtailment (in summer a battery fills early and the rest is still exported)."
}
```

### Example 2: Compare All 12 UK Solar Regions (4 kWp South, 35° Pitch)

**Node configuration:**
- **Operation:** `Compare UK Solar Regions`
- **System Size (kWp):** `4`
- **Roof Orientation:** `South`
- **Roof Pitch (Degrees):** `35`

**Sample output (abbreviated):**
```json
{
  "systemKwp": 4,
  "roofOrientation": "south",
  "roofPitchDeg": 35,
  "yieldSource": "SolarGridCheck conservative UK regional benchmark yields (approx. 6–10% below PVGIS 5.3 city values)",
  "regionCount": 12,
  "regions": [
    {
      "region": "South West",
      "regionSlug": "south-west",
      "specificYieldKwhPerKwp": 985,
      "estimatedAnnualKwh": 3940,
      "totalAnnualBenefitGbp": 670,
      "estimatedCo2SavedKg": 516,
      "paybackRangeYears": { "min": 7.5, "max": 9.9 }
    },
    {
      "region": "Scotland",
      "regionSlug": "scotland",
      "specificYieldKwhPerKwp": 790,
      "estimatedAnnualKwh": 3160,
      "totalAnnualBenefitGbp": 538,
      "estimatedCo2SavedKg": 414,
      "paybackRangeYears": { "min": 9.3, "max": 12.3 }
    }
  ],
  "source": "https://solargridcheck.co.uk/developers"
}
```

### Example 3: Estimate UK Home Battery Sizing (£1,400/yr Bill, 4 kWp Solar, Smart EV Tariff)

**Node configuration:**
- **Operation:** `Estimate UK Home Battery Sizing`
- **Annual Electricity Bill (GBP):** `1400`
- **Has Rooftop Solar PV:** `true`
- **Solar PV Size (kWp):** `4`
- **Battery Sizing Mode:** `Auto-Size From Annual Usage`
- **UK Electricity Tariff:** `Smart EV Tariff (28p day / 8p night)`

**Sample output (abbreviated):**
```json
{
  "inputs": {
    "annualBillGbp": 1400,
    "hasSolar": true,
    "solarSizeKwp": 4,
    "batteryKwh": 10.37,
    "tariffType": "smart_ev"
  },
  "selected": {
    "annualSavingsGbp": 495,
    "monthlySavingsGbp": 41,
    "paybackYears": 10.3,
    "tenYearNetSavingsGbp": -620,
    "selfConsumptionPercent": 94,
    "recommendedBattery": {
      "name": "Fox ESS EP12 11.52 kWh",
      "brand": "Fox ESS",
      "usableCapacity": "10.37 kWh",
      "costRangeGbp": { "low": 4400, "high": 5750 }
    }
  },
  "dataAsOf": {
    "importTariff": "Ofgem price cap Oct-Dec 2026: 26.32p/kWh, 0% VAT (valid to 31 Dec 2026)",
    "carbonFactor": "DESNZ GHG conversion factors 2026 (published June 2026)"
  }
}
```

## Compatibility

Tested with n8n v1.x+ (`n8nNodesApiVersion: 1`, Node.js >= 20.15.0).

## Disclaimer

Indicative estimate only, not a formal quote, live grid capacity check, valuation, connection offer, or financial advice. SolarGridCheck (operated by Known by One, LLC) is not a solar developer, installer, land agent, or financial, tax, or legal adviser.

## Resources

- [SolarGridCheck Developer Docs](https://solargridcheck.co.uk/developers)
- [UK Home Battery Calculator](https://solargridcheck.co.uk/home-battery-calculator)
- [Terms & Disclaimers](https://solargridcheck.co.uk/terms)
- [Privacy Policy](https://solargridcheck.co.uk/privacy)

## License

MIT
