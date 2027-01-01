import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PKG_ROOT = path.resolve(__dirname, '..');
const require = createRequire(import.meta.url);

const pkg = JSON.parse(readFileSync(path.join(PKG_ROOT, 'package.json'), 'utf8'));
const { SolarGridCheck, MCP_ENDPOINT } = require(
	path.join(PKG_ROOT, 'dist', 'nodes', 'SolarGridCheck', 'SolarGridCheck.node.js'),
);

function createMockContext({
	items = [{ json: {} }],
	params = {},
	continueOnFail = false,
	httpImpl,
}) {
	const requests = [];
	const ctx = {
		getInputData: () => items,
		getNodeParameter: (name, itemIndex) => {
			const perItem = Array.isArray(params) ? params[itemIndex] : params;
			if (!(name in perItem)) {
				throw new Error(`Missing mock parameter: ${name}`);
			}
			return perItem[name];
		},
		continueOnFail: () => continueOnFail,
		getNode: () => ({
			id: 'test-node-id',
			name: 'SolarGridCheck',
			type: 'n8n-nodes-solar-grid-check.solarGridCheck',
			typeVersion: 1,
			position: [0, 0],
			parameters: {},
		}),
		helpers: {
			httpRequest: async (options) => {
				requests.push(options);
				return httpImpl(options);
			},
		},
	};
	return { ctx, requests };
}

test('package.json, dual icons, sorted options, and compliance pass all n8n manual-review rules', () => {
	assert.equal(pkg.name, 'n8n-nodes-solar-grid-check');
	assert.equal(pkg.version, '1.2.0');
	assert.equal(pkg.license, 'MIT');
	assert.equal(pkg.homepage, 'https://solargridcheck.co.uk/developers');
	assert.deepEqual(pkg.dependencies, {});
	assert.ok(pkg.keywords.includes('n8n-community-node-package'));
	assert.equal(pkg.n8n.n8nNodesApiVersion, 1);
	assert.deepEqual(pkg.n8n.nodes, ['dist/nodes/SolarGridCheck/SolarGridCheck.node.js']);
	assert.equal(MCP_ENDPOINT, 'https://solargridcheck.co.uk/api/mcp');

	for (const rel of [
		'dist/nodes/SolarGridCheck/SolarGridCheck.node.js',
		'dist/nodes/SolarGridCheck/solarGridCheck.svg',
		'dist/nodes/SolarGridCheck/solarGridCheck.dark.svg',
		'dist/nodes/SolarGridCheck/SolarGridCheck.node.json',
	]) {
		assert.ok(existsSync(path.join(PKG_ROOT, rel)), `Missing dist asset: ${rel}`);
	}

	const node = new SolarGridCheck();
	assert.deepEqual(node.description.icon, {
		light: 'file:solarGridCheck.svg',
		dark: 'file:solarGridCheck.dark.svg',
	});
	assert.equal(node.description.usableAsTool, true);

	// Every property must have required: true and sorted option labels
	for (const prop of node.description.properties) {
		assert.equal(prop.required, true, `Property ${prop.name} must have required: true`);
		if (Array.isArray(prop.options)) {
			const names = prop.options.map((o) => o.name);
			const sorted = [...names].sort((a, b) => a.localeCompare(b));
			assert.deepEqual(names, sorted, `Options for ${prop.name} must be alphabetically sorted`);
		}
	}

	const combinedText = [
		readFileSync(path.join(PKG_ROOT, 'package.json'), 'utf8'),
		readFileSync(path.join(PKG_ROOT, 'README.md'), 'utf8'),
		readFileSync(
			path.join(PKG_ROOT, 'nodes', 'SolarGridCheck', 'SolarGridCheck.node.ts'),
			'utf8',
		),
	].join('\n');

	assert.equal(/\bofficial\b/i.test(combinedText), false, 'Must not contain "Official" wording');
	assert.equal(/creators\.n8n\.io|npm publish|NPM_TOKEN/i.test(readFileSync(path.join(PKG_ROOT, 'README.md'), 'utf8')), false, 'README must not include maintainer publish steps');
	for (const forbidden of ['ecoflow', 'givenergy', 'mcs mis 3002', 'verified mcs/pvgis']) {
		assert.equal(combinedText.toLowerCase().includes(forbidden), false, `Forbidden string: ${forbidden}`);
	}
});

test('all 3 operations send JSON-RPC 2.0 POST to hardcoded MCP endpoint', async () => {
	const node = new SolarGridCheck();
	const sampleOut = { ok: true, dataAsOf: {}, disclaimer: 'Indicative estimate only.' };

	const { ctx, requests } = createMockContext({
		items: [{ json: { idx: 0 } }, { json: { idx: 1 } }, { json: { idx: 2 } }, { json: { idx: 3 } }],
		params: [
			{
				operation: 'estimateYield',
				lookupBy: 'postcode',
				postcodePrefix: 'SW1A',
				systemKwp: 4,
				roofOrientation: 'south',
				roofPitchDeg: 35,
				batteryKwh: 0,
			},
			{
				operation: 'compareRegions',
				systemKwp: 4,
				roofOrientation: 'south',
				roofPitchDeg: 35,
			},
			{
				operation: 'estimateBatterySizing',
				annualBillGbp: 1400,
				hasSolar: true,
				solarSizeKwp: 4,
				batterySizingMode: 'manual',
				sizingBatteryKwh: 10.37,
				tariffType: 'day_night',
				peakRateGbpPerKwh: 0.3,
				offPeakRateGbpPerKwh: 0.08,
			},
			{
				operation: 'estimateBatterySizing',
				annualBillGbp: 1400,
				hasSolar: true,
				solarSizeKwp: 4,
				batterySizingMode: 'auto',
				tariffType: 'no_direct_debit',
			},
		],
		httpImpl: async () => ({
			jsonrpc: '2.0',
			id: 1,
			result: { structuredContent: sampleOut },
		}),
	});

	const [output] = await node.execute.call(ctx);
	assert.equal(requests.length, 4);
	for (const req of requests) {
		assert.equal(req.method, 'POST');
		assert.equal(req.url, 'https://solargridcheck.co.uk/api/mcp');
		assert.equal(req.timeout, 15000);
	}
	assert.equal(requests[0].body.params.name, 'estimate_uk_solar_yield');
	assert.deepEqual(requests[0].body.params.arguments, {
		postcodePrefix: 'SW1A',
		systemKwp: 4,
		roofOrientation: 'south',
		roofPitchDeg: 35,
		batteryKwh: 0,
	});
	assert.equal(requests[1].body.params.name, 'compare_uk_solar_regions');
	assert.equal(requests[2].body.params.name, 'estimate_home_battery_sizing');
	assert.deepEqual(requests[2].body.params.arguments, {
		annualBillGbp: 1400,
		hasSolar: true,
		solarSizeKwp: 4,
		peakRateGbpPerKwh: 0.3,
		offPeakRateGbpPerKwh: 0.08,
		batteryKwh: 10.37,
	});
	assert.deepEqual(requests[3].body.params.arguments, {
		annualBillGbp: 1400,
		hasSolar: true,
		solarSizeKwp: 4,
		tariffType: 'no_direct_debit',
	});
	assert.equal(output.length, 4);
});

test('strict validation rejects adversarial inputs (including batteryKwh=100) without raw echo', async () => {
	const node = new SolarGridCheck();

	const badCases = [
		{
			operation: 'estimateYield',
			lookupBy: 'postcode',
			postcodePrefix: 'SENTINEL_BAD;rm -rf /',
			systemKwp: 4,
			roofOrientation: 'south',
			roofPitchDeg: 35,
			batteryKwh: 0,
		},
		{
			operation: 'estimateYield',
			lookupBy: 'postcode',
			postcodePrefix: 'SW1A',
			systemKwp: 4,
			roofOrientation: 'south',
			roofPitchDeg: 35,
			batteryKwh: 0.5,
		},
		{
			operation: 'estimateYield',
			lookupBy: 'region',
			region: 'SENTINEL_REGION',
			systemKwp: 4,
			roofOrientation: 'south',
			roofPitchDeg: 35,
			batteryKwh: 0,
		},
		{
			operation: 'estimateBatterySizing',
			annualBillGbp: 1400,
			hasSolar: true,
			solarSizeKwp: 4,
			batterySizingMode: 'manual',
			sizingBatteryKwh: 100,
			tariffType: 'standard_variable',
		},
		{
			operation: 'estimateBatterySizing',
			annualBillGbp: 1400,
			hasSolar: true,
			solarSizeKwp: 4,
			batterySizingMode: 'auto',
			tariffType: 'SENTINEL_TARIFF',
		},
		...[
			[0.1, 0.1],
			[30, 8],
			[0, 0],
			[0.3, 'SENTINEL_RATE'],
		].map(([peakRateGbpPerKwh, offPeakRateGbpPerKwh]) => ({
			operation: 'estimateBatterySizing',
			annualBillGbp: 1400,
			hasSolar: true,
			solarSizeKwp: 4,
			batterySizingMode: 'auto',
			tariffType: 'day_night',
			peakRateGbpPerKwh,
			offPeakRateGbpPerKwh,
		})),
	];

	for (const params of badCases) {
		let called = false;
		const { ctx } = createMockContext({
			params,
			httpImpl: async () => {
				called = true;
				return {};
			},
		});
		await assert.rejects(
			() => node.execute.call(ctx),
			(err) => {
				assert.equal(err.name, 'NodeOperationError');
				assert.equal(err.message.includes('SENTINEL'), false);
				return true;
			},
		);
		assert.equal(called, false, 'Invalid input must never trigger outbound HTTP request');
	}

	// Upstream isError echoing raw input is sanitized
	const { ctx: errCtx } = createMockContext({
		params: {
			operation: 'estimateYield',
			lookupBy: 'postcode',
			postcodePrefix: 'ZZ99SENTINEL',
			systemKwp: 4,
			roofOrientation: 'south',
			roofPitchDeg: 35,
			batteryKwh: 0,
		},
		continueOnFail: true,
		httpImpl: async () => ({
			jsonrpc: '2.0',
			id: 1,
			result: {
				isError: true,
				content: [{ type: 'text', text: 'Unknown postcode "ZZ99SENTINEL"' }],
			},
		}),
	});
	const [softOut] = await node.execute.call(errCtx);
	assert.equal(typeof softOut[0].json.error, 'string');
	assert.equal(softOut[0].json.error.includes('ZZ99SENTINEL'), false);
});

test(
	'live production MCP endpoint matches expected schemas across all 3 operations',
	{ skip: process.env.SGC_LIVE_TEST !== '1' },
	async () => {
		const node = new SolarGridCheck();
		const liveHttp = async (opts) => {
			const res = await fetch(opts.url, {
				method: opts.method,
				headers: opts.headers,
				body: JSON.stringify(opts.body),
			});
			assert.equal(res.status, 200, `Expected 200 from ${opts.url}`);
			return res.json();
		};

		// 1. estimateYield (SW1A 4 kWp south 35 deg no battery)
		const { ctx: sw1aCtx } = createMockContext({
			params: {
				operation: 'estimateYield',
				lookupBy: 'postcode',
				postcodePrefix: 'SW1A',
				systemKwp: 4,
				roofOrientation: 'south',
				roofPitchDeg: 35,
				batteryKwh: 0,
			},
			httpImpl: liveHttp,
		});
		const [sw1aOut] = await node.execute.call(sw1aCtx);
		assert.equal(sw1aOut[0].json.region, 'London');
		assert.equal(sw1aOut[0].json.estimatedAnnualKwh, 3800);
		assert.equal(sw1aOut[0].json.estimatedCo2SavedKg, 498);
		assert.equal(sw1aOut[0].json.assumptions.co2FactorKgPerKwh, 0.131);
		if (!sw1aOut[0].json.financialsUnavailable) {
			assert.equal(sw1aOut[0].json.assumptions.exportRateGbpPerKwh, 0.13);
			assert.match(sw1aOut[0].json.dataAsOf.importTariff, /^Ofgem price cap/);
			assert.equal(sw1aOut[0].json.attribution.tariffSources.length, 2);
		}
		assert.ok(typeof sw1aOut[0].json.disclaimer === 'string');

		const { ctx: bt1Ctx } = createMockContext({
			params: {
				operation: 'estimateYield',
				lookupBy: 'postcode',
				postcodePrefix: 'BT1',
				systemKwp: 4,
				roofOrientation: 'south',
				roofPitchDeg: 35,
				batteryKwh: 0,
			},
			httpImpl: liveHttp,
		});
		const [bt1Out] = await node.execute.call(bt1Ctx);
		assert.equal(bt1Out[0].json.estimatedAnnualKwh, 3320);
		assert.equal(bt1Out[0].json.totalAnnualBenefitGbp, null);
		assert.equal(bt1Out[0].json.financialsUnavailable.code, 'financials_unavailable_for_region');

		// 2. estimateYield (EX1 6 kWp southwest 30 deg + 10.37 kWh battery)
		const { ctx: ex1Ctx } = createMockContext({
			params: {
				operation: 'estimateYield',
				lookupBy: 'postcode',
				postcodePrefix: 'EX1',
				systemKwp: 6,
				roofOrientation: 'southwest',
				roofPitchDeg: 30,
				batteryKwh: 10.37,
			},
			httpImpl: liveHttp,
		});
		const [ex1Out] = await node.execute.call(ex1Ctx);
		assert.equal(ex1Out[0].json.region, 'South West');
		assert.equal(ex1Out[0].json.estimatedAnnualKwh, 5656);
		assert.equal(ex1Out[0].json.estimatedCo2SavedKg, 741);

		// 3. compareRegions (12 UK regions)
		const { ctx: cmpCtx } = createMockContext({
			params: {
				operation: 'compareRegions',
				systemKwp: 4,
				roofOrientation: 'south',
				roofPitchDeg: 35,
			},
			httpImpl: liveHttp,
		});
		const [cmpOut] = await node.execute.call(cmpCtx);
		assert.equal(cmpOut[0].json.regionCount, 12);
		assert.equal(cmpOut[0].json.regions[0].region, 'South West');
		assert.equal(cmpOut[0].json.regions[11].region, 'Scotland');
		assert.ok(cmpOut[0].json.dataAsOf);
		assert.ok(cmpOut[0].json.disclaimer);

		// 4. estimateBatterySizing (auto-sized, 30p day and 8p night)
		const { ctx: batCtx } = createMockContext({
			params: {
				operation: 'estimateBatterySizing',
				annualBillGbp: 1400,
				hasSolar: true,
				solarSizeKwp: 4,
				batterySizingMode: 'auto',
				tariffType: 'day_night',
				peakRateGbpPerKwh: 0.3,
				offPeakRateGbpPerKwh: 0.08,
			},
			httpImpl: liveHttp,
		});
		const [batOut] = await node.execute.call(batCtx);
		assert.equal(batOut[0].json.inputs.batteryKwh, 10.37);
		assert.equal(batOut[0].json.selected.recommendedBattery.name, 'Fox ESS EP12 11.52 kWh');
		assert.equal(batOut[0].json.selected.annualSavingsGbp, 533);
		assert.equal(batOut[0].json.inputs.rateSource, 'caller');
		assert.ok(batOut[0].json.dataAsOf);
		assert.ok(batOut[0].json.disclaimer);
	},
);
