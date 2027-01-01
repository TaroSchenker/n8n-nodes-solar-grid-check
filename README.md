# n8n-nodes-solar-grid-check

An n8n community node for [SolarGridCheck](https://solargridcheck.co.uk/) providing UK solar PV yield estimates across all 121 UK postcode areas and 12 UK regions, 12-region benchmark comparisons, DESNZ 2026 CO2 offset calculations (`0.131 kgCO2e/kWh`), and UK home battery sizing (`1–15 kWh`).

- **Zero runtime dependencies** (`dependencies: {}` — uses n8n's built-in `this.helpers.httpRequest` only)
- **No API key required** — connects directly to SolarGridCheck's public, stateless Streamable HTTP MCP endpoint (`https://solargridcheck.co.uk/api/mcp`)
- **AI Agent ready** (`usableAsTool: true`)
- **Timestamped outputs** — every response includes `dataAsOf` (the Ofgem price cap for the day, Ofgem's average SEG payment and the DESNZ 2026 `0.131 kgCO2e/kWh` carbon factor), `attribution` with the Open Government Licence credits, and an indicative-estimate disclaimer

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
- **Electricity Rates** *(required)*: `Ofgem Price Cap, Paid by Direct Debit` (default), `Ofgem Price Cap, No Direct Debit`, `Own Day and Night Rates`, or `Own Flat Rate`. The price cap is the Great Britain average for the day of the call.
- **Day Rate (GBP per kWh)** *(required with own rates)*: `0.01` to `1` (30p is `0.30`)
- **Night Rate (GBP per kWh)** *(required with own day and night rates)*: `0` to `1`, lower than the day rate
- **Returns:** Selected battery capacity, matched UK installed battery hardware, indicative annual and monthly savings, payback years, 10-year net savings, self-consumption percentage, sizing comparison table, `tariffNote`, `dataAsOf`, and `disclaimer`.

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
  "estimatedAnnualSavingsGbp": 756,
  "estimatedCo2SavedKg": 498,
  "paybackRangeYears": {
    "min": 6.6,
    "max": 8.7
  },
  "annualBillSavingsGbp": 435,
  "annualSegExportGbp": 321,
  "totalAnnualBenefitGbp": 756,
  "selfConsumptionPercent": 35,
  "batteryKwh": 0,
  "assumptions": {
    "profile": "domestic",
    "importRateGbpPerKwh": 0.3269,
    "exportRateGbpPerKwh": 0.13,
    "co2FactorKgPerKwh": 0.131,
    "installedCostRangeGbp": { "low": 5000, "high": 6600 }
  },
  "dataAsOf": {
    "importTariff": "Ofgem price cap Jan-Mar 2027, Great Britain Direct Debit average: 32.69p/kWh, 0% VAT (valid to 31 Mar 2027)",
    "segExport": "SEG export 13p/kWh: average payment to solar up to 4 kW, Apr 2025-Mar 2026 (13.2p), calculated from Figure 4.3 of Ofgem's SEG annual report and rounded down",
    "batteryPricesChecked": "22 December 2026",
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
      "totalAnnualBenefitGbp": 784,
      "estimatedCo2SavedKg": 516,
      "paybackRangeYears": { "min": 6.4, "max": 8.4 }
    },
    {
      "region": "Scotland",
      "regionSlug": "scotland",
      "specificYieldKwhPerKwp": 790,
      "estimatedAnnualKwh": 3160,
      "totalAnnualBenefitGbp": 629,
      "estimatedCo2SavedKg": 414,
      "paybackRangeYears": { "min": 7.9, "max": 10.5 }
    }
  ],
  "source": "https://solargridcheck.co.uk/developers"
}
```

### Example 3: Estimate UK Home Battery Sizing (£1,400/yr Bill, 4 kWp Solar, 30p Day and 8p Night)

**Node configuration:**
- **Operation:** `Estimate UK Home Battery Sizing`
- **Annual Electricity Bill (GBP):** `1400`
- **Has Rooftop Solar PV:** `true`
- **Solar PV Size (kWp):** `4`
- **Battery Sizing Mode:** `Auto-Size From Annual Usage`
- **Electricity Rates:** `Own Day and Night Rates`
- **Day Rate (GBP per kWh):** `0.30`
- **Night Rate (GBP per kWh):** `0.08`

**Sample output (abbreviated):**
```json
{
  "inputs": {
    "annualBillGbp": 1400,
    "hasSolar": true,
    "solarSizeKwp": 4,
    "batteryKwh": 10.37,
    "tariffType": null,
    "tariffLabel": "Rates supplied by the caller",
    "rateSource": "caller",
    "peakRateGbpPerKwh": 0.3,
    "offPeakRateGbpPerKwh": 0.08
  },
  "tariffNote": null,
  "selected": {
    "annualSavingsGbp": 533,
    "monthlySavingsGbp": 44,
    "paybackYears": 9,
    "tenYearNetSavingsGbp": 22,
    "selfConsumptionPercent": 94,
    "recommendedBattery": {
      "name": "Fox ESS EP12 11.52 kWh",
      "brand": "Fox ESS",
      "usableCapacity": "10.37 kWh",
      "costRangeGbp": { "low": 4300, "high": 5250 }
    }
  },
  "dataAsOf": {
    "segExport": "SEG export 13p/kWh: average payment to solar up to 4 kW, Apr 2025-Mar 2026 (13.2p), calculated from Figure 4.3 of Ofgem's SEG annual report and rounded down",
    "carbonFactor": "DESNZ GHG conversion factors 2026 (published June 2026)"
  }
}
```

## Northern Ireland and missing rates

The Ofgem price cap and the Smart Export Guarantee cover Great Britain only. For a Northern Ireland postcode or region the money fields and `paybackRangeYears` are `null`, and `financialsUnavailable` gives the reason. They are also `null` on a day for which the service holds no price cap rate. Check for `null` before using a money field in a later node.

## Compatibility

Tested with n8n v1.x+ (`n8nNodesApiVersion: 1`, Node.js >= 20.15.0).

## Disclaimer

Results contain Ofgem and DESNZ information © Crown copyright, licensed under the [Open Government Licence v3.0](https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/).

Indicative estimate only, not a formal quote, live grid capacity check, valuation, connection offer, or financial advice. SolarGridCheck (operated by Known by One, LLC) is not a solar developer, installer, land agent, or financial, tax, or legal adviser.

## Resources

- [SolarGridCheck Developer Docs](https://solargridcheck.co.uk/developers)
- [UK Home Battery Calculator](https://solargridcheck.co.uk/home-battery-calculator)
- [Terms & Disclaimers](https://solargridcheck.co.uk/terms)
- [Privacy Policy](https://solargridcheck.co.uk/privacy)

## License

MIT
