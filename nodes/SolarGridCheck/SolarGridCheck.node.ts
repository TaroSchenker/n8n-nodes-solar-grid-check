import type {
	IDataObject,
	IExecuteFunctions,
	IHttpRequestOptions,
	INodeExecutionData,
	INodeType,
	INodeTypeDescription,
	JsonObject,
} from 'n8n-workflow';
import { NodeApiError, NodeConnectionTypes, NodeOperationError } from 'n8n-workflow';

export const MCP_ENDPOINT = 'https://solargridcheck.co.uk/api/mcp';
const MCP_PROTOCOL_VERSION = '2025-11-25';
const REQUEST_TIMEOUT_MS = 15000;

const ALLOWED_ORIENTATIONS = new Set(['east', 'south', 'southeast', 'southwest', 'west']);
const ALLOWED_REGIONS = new Set([
	'east-midlands',
	'east-of-england',
	'london',
	'north-east',
	'north-west',
	'northern-ireland',
	'scotland',
	'south-east',
	'south-west',
	'wales',
	'west-midlands',
	'yorkshire',
]);
const ALLOWED_TARIFFS = new Set(['fixed', 'no_direct_debit', 'smart_ev', 'standard_variable']);
const SAFE_POSTCODE_RE = /^[A-Za-z0-9 ]{1,40}$/;

interface JsonRpcEnvelope {
	jsonrpc?: string;
	error?: { code?: number; message?: string };
	result?: {
		isError?: boolean;
		structuredContent?: IDataObject;
		content?: Array<{ type?: string; text?: string }>;
	};
}

function validateNumberRange(raw: unknown, label: string, min: number, max: number): number {
	if (typeof raw !== 'number' || !Number.isFinite(raw) || raw < min || raw > max) {
		throw new Error(`${label} must be a finite number between ${min} and ${max}.`);
	}
	return raw;
}

function validatePostcode(raw: unknown): string {
	if (typeof raw !== 'string') {
		throw new Error('UK Postcode must be a text string (1 to 40 safe alphanumeric characters).');
	}
	const cleaned = raw.trim();
	if (!SAFE_POSTCODE_RE.test(cleaned)) {
		throw new Error(
			'UK Postcode must be 1 to 40 safe alphanumeric characters (for example: SW1A, EX1, or EH1 1YZ).',
		);
	}
	return cleaned;
}

export class SolarGridCheck implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'SolarGridCheck',
		name: 'solarGridCheck',
		icon: { light: 'file:solarGridCheck.svg', dark: 'file:solarGridCheck.dark.svg' },
		group: ['transform'],
		version: 1,
		subtitle: '={{$parameter["operation"]}}',
		description:
			'Estimate UK solar PV annual generation (kWh), GBP bill savings, SEG export income, DESNZ 2026 CO2 offset, 12-region benchmarks, and UK home battery sizing (1-15 kWh) via SolarGridCheck',
		defaults: {
			name: 'SolarGridCheck',
		},
		usableAsTool: true,
		inputs: [NodeConnectionTypes.Main],
		outputs: [NodeConnectionTypes.Main],
		properties: [
			{
				displayName: 'Operation',
				name: 'operation',
				type: 'options',
				noDataExpression: true,
				required: true,
				options: [
					{
						name: 'Compare UK Solar Regions',
						value: 'compareRegions',
						description:
							'Compare SolarGridCheck conservative UK regional benchmark yields across all 12 UK regions',
						action: 'Compare UK solar regions',
					},
					{
						name: 'Estimate UK Home Battery Sizing',
						value: 'estimateBatterySizing',
						description:
							'Estimate single-unit UK home battery sizing (1-15 kWh), self-consumption uplift, smart-tariff savings, payback, and matched UK hardware',
						action: 'Estimate UK home battery sizing',
					},
					{
						name: 'Estimate UK Solar Yield',
						value: 'estimateYield',
						description:
							'Calculate annual kWh generation, GBP bill savings, SEG export income, DESNZ 2026 CO2 offset, and payback by UK postcode or region',
						action: 'Estimate UK solar yield',
					},
				],
				default: 'estimateYield',
			},
			// --- Estimate UK Solar Yield location fields ---
			{
				displayName: 'Lookup By',
				name: 'lookupBy',
				type: 'options',
				required: true,
				displayOptions: {
					show: {
						operation: ['estimateYield'],
					},
				},
				options: [
					{ name: 'UK Postcode / Outward Code', value: 'postcode' },
					{ name: 'UK Region', value: 'region' },
				],
				default: 'postcode',
				description:
					'Choose whether to resolve the UK solar region by postcode prefix or explicit UK region slug',
			},
			{
				displayName: 'UK Postcode / Outward Code',
				name: 'postcodePrefix',
				type: 'string',
				required: true,
				displayOptions: {
					show: {
						operation: ['estimateYield'],
						lookupBy: ['postcode'],
					},
				},
				default: 'SW1A',
				placeholder: 'SW1A, EX1, or EH1 1YZ',
				description:
					'Full UK postcode or outward code mapped across all 121 UK postcode areas (1 to 40 safe characters)',
			},
			{
				displayName: 'UK Region',
				name: 'region',
				type: 'options',
				required: true,
				displayOptions: {
					show: {
						operation: ['estimateYield'],
						lookupBy: ['region'],
					},
				},
				options: [
					{ name: 'East Midlands', value: 'east-midlands' },
					{ name: 'East of England', value: 'east-of-england' },
					{ name: 'London', value: 'london' },
					{ name: 'North East', value: 'north-east' },
					{ name: 'North West', value: 'north-west' },
					{ name: 'Northern Ireland', value: 'northern-ireland' },
					{ name: 'Scotland', value: 'scotland' },
					{ name: 'South East', value: 'south-east' },
					{ name: 'South West', value: 'south-west' },
					{ name: 'Wales', value: 'wales' },
					{ name: 'West Midlands', value: 'west-midlands' },
					{ name: 'Yorkshire', value: 'yorkshire' },
				],
				default: 'london',
				description: 'UK region slug for regional solar specific yield lookup',
			},
			// --- Shared PV array parameters (estimateYield & compareRegions) ---
			{
				displayName: 'System Size (kWp)',
				name: 'systemKwp',
				type: 'number',
				required: true,
				typeOptions: {
					minValue: 0.5,
					maxValue: 1000,
					numberPrecision: 2,
				},
				displayOptions: {
					show: {
						operation: ['estimateYield', 'compareRegions'],
					},
				},
				default: 4,
				description:
					'Installed DC solar array size in kWp (0.5 to 1000; 15+ kWp uses commercial rooftop assumptions)',
			},
			{
				displayName: 'Roof Orientation',
				name: 'roofOrientation',
				type: 'options',
				required: true,
				displayOptions: {
					show: {
						operation: ['estimateYield', 'compareRegions'],
					},
				},
				options: [
					{ name: 'East', value: 'east' },
					{ name: 'South', value: 'south' },
					{ name: 'South-East', value: 'southeast' },
					{ name: 'South-West', value: 'southwest' },
					{ name: 'West', value: 'west' },
				],
				default: 'south',
				description: 'Azimuth direction the solar array faces',
			},
			{
				displayName: 'Roof Pitch (Degrees)',
				name: 'roofPitchDeg',
				type: 'number',
				required: true,
				typeOptions: {
					minValue: 0,
					maxValue: 90,
					numberPrecision: 1,
				},
				displayOptions: {
					show: {
						operation: ['estimateYield', 'compareRegions'],
					},
				},
				default: 35,
				description:
					'Tilt angle from horizontal in degrees (0 = flat, 35 = UK typical optimal, 90 = vertical)',
			},
			{
				displayName: 'Battery Capacity (kWh)',
				name: 'batteryKwh',
				type: 'number',
				required: true,
				typeOptions: {
					minValue: 0,
					maxValue: 100,
					numberPrecision: 2,
				},
				displayOptions: {
					show: {
						operation: ['estimateYield'],
					},
				},
				default: 0,
				description:
					'Usable battery capacity in kWh: 0 for solar only, or 1 to 100 kWh (for example 5, 8.76, 10.37, or 13.5)',
			},
			// --- Estimate UK Home Battery Sizing parameters ---
			{
				displayName: 'Annual Electricity Bill (GBP)',
				name: 'annualBillGbp',
				type: 'number',
				required: true,
				typeOptions: {
					minValue: 100,
					maxValue: 25000,
					numberPrecision: 0,
				},
				displayOptions: {
					show: {
						operation: ['estimateBatterySizing'],
					},
				},
				default: 1400,
				description: 'Annual UK household electricity spend in GBP (100 to 25,000)',
			},
			{
				displayName: 'Has Rooftop Solar PV',
				name: 'hasSolar',
				type: 'boolean',
				required: true,
				displayOptions: {
					show: {
						operation: ['estimateBatterySizing'],
					},
				},
				default: true,
				description: 'Whether the household already has or is installing rooftop solar PV',
			},
			{
				displayName: 'Solar PV Size (kWp)',
				name: 'solarSizeKwp',
				type: 'number',
				required: true,
				typeOptions: {
					minValue: 0,
					maxValue: 50,
					numberPrecision: 2,
				},
				displayOptions: {
					show: {
						operation: ['estimateBatterySizing'],
					},
				},
				default: 4,
				description: 'Rooftop solar PV array size in kWp when Has Rooftop Solar PV is enabled (0 to 50)',
			},
			{
				displayName: 'Battery Sizing Mode',
				name: 'batterySizingMode',
				type: 'options',
				required: true,
				displayOptions: {
					show: {
						operation: ['estimateBatterySizing'],
					},
				},
				options: [
					{ name: 'Auto-Size From Annual Usage', value: 'auto' },
					{ name: 'Specify Target Battery Capacity (1-15 kWh)', value: 'manual' },
				],
				default: 'auto',
				description:
					'Auto-size from daily electricity usage or evaluate a specific single-unit capacity (1 to 15 kWh)',
			},
			{
				displayName: 'Target Battery Capacity (kWh)',
				name: 'sizingBatteryKwh',
				type: 'number',
				required: true,
				typeOptions: {
					minValue: 1,
					maxValue: 15,
					numberPrecision: 2,
				},
				displayOptions: {
					show: {
						operation: ['estimateBatterySizing'],
						batterySizingMode: ['manual'],
					},
				},
				default: 10.37,
				description:
					'Target usable capacity for a single installed UK home battery (strictly 1 to 15 kWh)',
			},
			{
				displayName: 'UK Electricity Tariff',
				name: 'tariffType',
				type: 'options',
				required: true,
				displayOptions: {
					show: {
						operation: ['estimateBatterySizing'],
					},
				},
				options: [
					{ name: 'Fixed Tariff (24p/kWh flat)', value: 'fixed' },
					{ name: 'Smart EV Tariff (28p day / 8p night)', value: 'smart_ev' },
					{ name: 'Standard Variable — No Direct Debit (27.6p/kWh)', value: 'no_direct_debit' },
					{ name: 'Standard Variable — Ofgem Oct–Dec 2026 Cap (26.32p/kWh)', value: 'standard_variable' },
				],
				default: 'smart_ev',
				description: 'UK electricity tariff profile used for solar self-consumption and night-charging estimates',
			},
		],
	};

	async execute(this: IExecuteFunctions): Promise<INodeExecutionData[][]> {
		const items = this.getInputData();
		const returnData: INodeExecutionData[] = [];

		for (let i = 0; i < items.length; i++) {
			try {
				const operation = this.getNodeParameter('operation', i) as string;
				let toolName:
					| 'estimate_uk_solar_yield'
					| 'compare_uk_solar_regions'
					| 'estimate_home_battery_sizing';
				let toolArguments: IDataObject;

				if (operation === 'estimateYield') {
					const lookupBy = String(this.getNodeParameter('lookupBy', i) || '').trim();
					const systemKwp = validateNumberRange(
						this.getNodeParameter('systemKwp', i),
						'System Size (kWp)',
						0.5,
						1000,
					);
					const rawOrientation = String(this.getNodeParameter('roofOrientation', i) || '')
						.trim()
						.toLowerCase();
					if (!ALLOWED_ORIENTATIONS.has(rawOrientation)) {
						throw new NodeOperationError(
							this.getNode(),
							'Roof Orientation must be one of: east, south, southeast, southwest, west.',
							{ itemIndex: i },
						);
					}
					const roofPitchDeg = validateNumberRange(
						this.getNodeParameter('roofPitchDeg', i),
						'Roof Pitch (Degrees)',
						0,
						90,
					);
					const batteryKwh = validateNumberRange(
						this.getNodeParameter('batteryKwh', i),
						'Battery Capacity (kWh)',
						0,
						100,
					);
					if (batteryKwh > 0 && batteryKwh < 1) {
						throw new NodeOperationError(
							this.getNode(),
							'Battery Capacity (kWh) must be 0 (solar only) or between 1 and 100.',
							{ itemIndex: i },
						);
					}

					toolName = 'estimate_uk_solar_yield';
					toolArguments = {
						systemKwp,
						roofOrientation: rawOrientation,
						roofPitchDeg,
						batteryKwh,
					};

					if (lookupBy === 'postcode') {
						toolArguments.postcodePrefix = validatePostcode(
							this.getNodeParameter('postcodePrefix', i),
						);
					} else if (lookupBy === 'region') {
						const region = String(this.getNodeParameter('region', i) || '')
							.trim()
							.toLowerCase();
						if (!ALLOWED_REGIONS.has(region)) {
							throw new NodeOperationError(
								this.getNode(),
								'UK Region must be one of the 12 supported UK region slugs.',
								{ itemIndex: i },
							);
						}
						toolArguments.region = region;
					} else {
						throw new NodeOperationError(
							this.getNode(),
							'Lookup By must be either postcode or region.',
							{ itemIndex: i },
						);
					}
				} else if (operation === 'compareRegions') {
					const systemKwp = validateNumberRange(
						this.getNodeParameter('systemKwp', i),
						'System Size (kWp)',
						0.5,
						1000,
					);
					const rawOrientation = String(this.getNodeParameter('roofOrientation', i) || '')
						.trim()
						.toLowerCase();
					if (!ALLOWED_ORIENTATIONS.has(rawOrientation)) {
						throw new NodeOperationError(
							this.getNode(),
							'Roof Orientation must be one of: east, south, southeast, southwest, west.',
							{ itemIndex: i },
						);
					}
					const roofPitchDeg = validateNumberRange(
						this.getNodeParameter('roofPitchDeg', i),
						'Roof Pitch (Degrees)',
						0,
						90,
					);

					toolName = 'compare_uk_solar_regions';
					toolArguments = {
						systemKwp,
						roofOrientation: rawOrientation,
						roofPitchDeg,
					};
				} else if (operation === 'estimateBatterySizing') {
					const annualBillGbp = validateNumberRange(
						this.getNodeParameter('annualBillGbp', i),
						'Annual Electricity Bill (GBP)',
						100,
						25000,
					);
					const rawHasSolar = this.getNodeParameter('hasSolar', i);
					if (typeof rawHasSolar !== 'boolean') {
						throw new NodeOperationError(this.getNode(), 'Has Rooftop Solar PV must be a boolean.', {
							itemIndex: i,
						});
					}
					const solarSizeKwp = validateNumberRange(
						this.getNodeParameter('solarSizeKwp', i),
						'Solar PV Size (kWp)',
						0,
						50,
					);
					const tariffType = String(this.getNodeParameter('tariffType', i) || '')
						.trim()
						.toLowerCase();
					if (!ALLOWED_TARIFFS.has(tariffType)) {
						throw new NodeOperationError(
							this.getNode(),
							'UK Electricity Tariff must be one of: fixed, no_direct_debit, smart_ev, standard_variable.',
							{ itemIndex: i },
						);
					}
					const batterySizingMode = String(
						this.getNodeParameter('batterySizingMode', i) || '',
					).trim();

					toolName = 'estimate_home_battery_sizing';
					toolArguments = {
						annualBillGbp,
						hasSolar: rawHasSolar,
						solarSizeKwp,
						tariffType,
					};

					if (batterySizingMode === 'manual') {
						toolArguments.batteryKwh = validateNumberRange(
							this.getNodeParameter('sizingBatteryKwh', i),
							'Target Battery Capacity (kWh)',
							1,
							15,
						);
					} else if (batterySizingMode !== 'auto') {
						throw new NodeOperationError(
							this.getNode(),
							'Battery Sizing Mode must be either auto or manual.',
							{ itemIndex: i },
						);
					}
				} else {
					throw new NodeOperationError(this.getNode(), 'Unsupported operation selected.', {
						itemIndex: i,
					});
				}

				const requestOptions: IHttpRequestOptions = {
					method: 'POST',
					url: MCP_ENDPOINT,
					headers: {
						'Content-Type': 'application/json',
						Accept: 'application/json, text/event-stream',
						'MCP-Protocol-Version': MCP_PROTOCOL_VERSION,
					},
					body: {
						jsonrpc: '2.0',
						id: i + 1,
						method: 'tools/call',
						params: {
							name: toolName,
							arguments: toolArguments,
						},
					},
					timeout: REQUEST_TIMEOUT_MS,
					json: true,
				};

				const envelope = (await this.helpers.httpRequest(requestOptions)) as JsonRpcEnvelope;

				if (!envelope || typeof envelope !== 'object' || envelope.jsonrpc !== '2.0') {
					throw new NodeOperationError(
						this.getNode(),
						'Unexpected response format from SolarGridCheck MCP endpoint.',
						{ itemIndex: i },
					);
				}

				if (envelope.error) {
					throw new NodeOperationError(
						this.getNode(),
						'Request rejected by SolarGridCheck MCP endpoint. Check parameter values and try again.',
						{ itemIndex: i },
					);
				}

				const result = envelope.result;
				if (!result || typeof result !== 'object') {
					throw new NodeOperationError(
						this.getNode(),
						'Missing result payload from SolarGridCheck MCP endpoint.',
						{ itemIndex: i },
					);
				}

				if (result.isError === true) {
					const errMsg =
						toolName === 'estimate_uk_solar_yield'
							? 'Could not estimate UK solar yield for the supplied postcode or region parameters.'
							: toolName === 'estimate_home_battery_sizing'
								? 'Could not estimate UK home battery sizing. Check annual bill, solar size, battery capacity (1-15 kWh), and tariff.'
								: 'Could not compare UK solar regions for the supplied system parameters.';
					throw new NodeOperationError(this.getNode(), errMsg, { itemIndex: i });
				}

				let structured: IDataObject | undefined = result.structuredContent;
				if (!structured && Array.isArray(result.content) && result.content.length > 0) {
					const firstText = result.content[0]?.text;
					if (typeof firstText === 'string' && firstText.startsWith('{')) {
						structured = JSON.parse(firstText) as IDataObject;
					}
				}

				if (!structured || typeof structured !== 'object') {
					throw new NodeOperationError(
						this.getNode(),
						'Unexpected tool payload from SolarGridCheck MCP endpoint.',
						{ itemIndex: i },
					);
				}

				returnData.push({
					json: structured,
					pairedItem: { item: i },
				});
			} catch (error) {
				if (this.continueOnFail()) {
					const safeMessage =
						error instanceof NodeOperationError
							? error.message
							: error instanceof Error &&
								  (error.message.includes('must be') || error.message.includes('UK Postcode'))
								? error.message
								: 'Request to SolarGridCheck failed.';
					returnData.push({
						json: { error: safeMessage },
						pairedItem: { item: i },
					});
					continue;
				}
				if (error instanceof NodeOperationError) {
					throw error;
				}
				if (
					error instanceof Error &&
					(error.message.includes('must be') || error.message.includes('UK Postcode'))
				) {
					throw new NodeOperationError(this.getNode(), error.message, { itemIndex: i });
				}
				throw new NodeApiError(this.getNode(), error as JsonObject, { itemIndex: i });
			}
		}

		return [returnData];
	}
}
