import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const pkgRoot = path.resolve(import.meta.dirname, '..');
const { SolarGridCheck, SOLAR_ESTIMATE_API_URL } = require(
	path.join(pkgRoot, 'dist/nodes/SolarGridCheck/SolarGridCheck.node.js'),
);

function createMockExecuteContext(paramsByIndex, httpImpl, continueOnFail = false) {
	return {
		getInputData() {
			return paramsByIndex.map((_, idx) => ({ json: { index: idx } }));
		},
		getNodeParameter(name, itemIndex) {
			return paramsByIndex[itemIndex][name];
		},
		getNode() {
			return { name: 'SolarGridCheck UK', type: 'n8n-nodes-solar-grid-check.solarGridCheck' };
		},
		continueOnFail() {
			return continueOnFail;
		},
		helpers: {
			httpRequest: httpImpl,
		},
	};
}

test('package.json satisfies n8n Verified Community Node requirements', () => {
	const pkg = JSON.parse(fs.readFileSync(path.join(pkgRoot, 'package.json'), 'utf8'));
	assert.equal(pkg.name, 'n8n-nodes-solar-grid-check');
	assert.equal(pkg.license, 'MIT');
	assert.equal(pkg.homepage, 'https://solargridcheck.co.uk/developers');
	assert.deepEqual(pkg.dependencies, {});
	assert.ok(pkg.keywords.includes('n8n-community-node-package'));
	assert.equal(pkg.n8n.n8nNodesApiVersion, 1);
	assert.ok(
		fs.existsSync(path.join(pkgRoot, 'dist/nodes/SolarGridCheck/solarGridCheck.svg')),
		'SVG icon must be copied to dist/',
	);
});

test('calls SolarGridCheck API with UK postcode parameters', async () => {
	const node = new SolarGridCheck();
	const calls = [];

	const fakeResponse = {
		region: 'London',
		outwardCode: 'SW1A',
		kwp: 4,
		estimatedAnnualKwh: 3800,
		estimatedAnnualSavingsGbp: 646,
		estimatedCo2SavedKg: 486,
		paybackRangeYears: { min: 7.7, max: 10.2 },
		calculatorUrl: 'https://solargridcheck.co.uk/',
	};

	const ctx = createMockExecuteContext(
		[
			{
				lookupBy: 'postcode',
				postcode: ' SW1A 1AA ',
				kwp: 4,
				orientation: 'south',
				pitch: 35,
			},
		],
		async (opts) => {
			calls.push(opts);
			return fakeResponse;
		},
	);

	const result = await node.execute.call(ctx);
	assert.equal(calls.length, 1);
	assert.equal(calls[0].method, 'GET');
	assert.equal(calls[0].url, SOLAR_ESTIMATE_API_URL);
	assert.equal(calls[0].url, 'https://solargridcheck.co.uk/api/v1/solar-estimate');
	assert.deepEqual(calls[0].qs, {
		postcode: 'SW1A 1AA',
		kwp: 4,
		orientation: 'south',
		pitch: 35,
	});
	assert.equal(result[0][0].json.estimatedAnnualKwh, 3800);
	assert.deepEqual(result[0][0].pairedItem, { item: 0 });
});

test('calls SolarGridCheck API with UK region parameters', async () => {
	const node = new SolarGridCheck();
	const calls = [];

	const ctx = createMockExecuteContext(
		[
			{
				lookupBy: 'region',
				region: 'south-west',
				kwp: 50,
				orientation: 'southwest',
				pitch: 30,
			},
		],
		async (opts) => {
			calls.push(opts);
			return { region: 'South West', outwardCode: null, kwp: 50, estimatedAnnualKwh: 46788 };
		},
	);

	const result = await node.execute.call(ctx);
	assert.equal(calls.length, 1);
	assert.deepEqual(calls[0].qs, {
		region: 'south-west',
		kwp: 50,
		orientation: 'southwest',
		pitch: 30,
	});
	assert.equal(result[0][0].json.region, 'South West');
});

test('rejects blank postcode and supports continueOnFail', async () => {
	const node = new SolarGridCheck();

	const strictCtx = createMockExecuteContext(
		[{ lookupBy: 'postcode', postcode: '   ', kwp: 4, orientation: 'south', pitch: 35 }],
		async () => {
			throw new Error('should not call API');
		},
		false,
	);
	await assert.rejects(() => node.execute.call(strictCtx), /UK Postcode is required/);

	const softCtx = createMockExecuteContext(
		[{ lookupBy: 'postcode', postcode: 'INVALID', kwp: 4, orientation: 'south', pitch: 35 }],
		async () => {
			throw new Error('400 invalid_postcode_or_region');
		},
		true,
	);
	const out = await node.execute.call(softCtx);
	assert.match(out[0][0].json.error, /invalid_postcode_or_region/);
});
