import type {
	IDataObject,
	IExecuteFunctions,
	INodeExecutionData,
	INodeType,
	INodeTypeDescription,
} from 'n8n-workflow';
import { NodeConnectionTypes, NodeOperationError } from 'n8n-workflow';

export const SOLAR_ESTIMATE_API_URL = 'https://solargridcheck.co.uk/api/v1/solar-estimate';
export const ESTIMATE_DISCLAIMER =
	'Indicative estimate only, not a formal quote, live grid capacity check, or financial advice.';

export class SolarGridCheck implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'SolarGridCheck UK',
		name: 'solarGridCheck',
		icon: 'file:solarGridCheck.svg',
		group: ['transform'],
		version: 1,
		subtitle: '={{$parameter["operation"] + ": " + ($parameter["lookupBy"] === "postcode" ? $parameter["postcode"] : $parameter["region"])}}',
		description:
			'Estimate UK solar PV annual generation (kWh), electricity savings (GBP), CO2 offset, and payback via SolarGridCheck.co.uk',
		defaults: {
			name: 'SolarGridCheck UK',
		},
		inputs: [NodeConnectionTypes.Main],
		outputs: [NodeConnectionTypes.Main],
		usableAsTool: true,
		properties: [
			{
				displayName: 'Resource',
				name: 'resource',
				type: 'options',
				noDataExpression: true,
				options: [
					{
						name: 'Solar Estimate',
						value: 'solarEstimate',
					},
				],
				default: 'solarEstimate',
			},
			{
				displayName: 'Operation',
				name: 'operation',
				type: 'options',
				noDataExpression: true,
				displayOptions: {
					show: {
						resource: ['solarEstimate'],
					},
				},
				options: [
					{
						name: 'Estimate Yield',
						value: 'estimateYield',
						description: 'Calculate annual kWh, GBP savings, CO2 offset, and payback for a UK location',
						action: 'Estimate UK solar yield',
					},
				],
				default: 'estimateYield',
			},
			{
				displayName: 'Lookup By',
				name: 'lookupBy',
				type: 'options',
				options: [
					{
						name: 'UK Postcode / Outward Code',
						value: 'postcode',
					},
					{
						name: 'UK Region',
						value: 'region',
					},
				],
				default: 'postcode',
				description: 'Choose whether to resolve the UK irradiance region by postcode or explicit region slug',
			},
			{
				displayName: 'UK Postcode',
				name: 'postcode',
				type: 'string',
				required: true,
				default: 'SW1A',
				placeholder: 'e.g. SW1A 1AA or EX1',
				displayOptions: {
					show: {
						lookupBy: ['postcode'],
					},
				},
				description: 'Full UK postcode or outward code (e.g. SW1A, EX1, EH1 1YZ)',
			},
			{
				displayName: 'UK Region',
				name: 'region',
				type: 'options',
				required: true,
				displayOptions: {
					show: {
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
			{
				displayName: 'System Size (kWp)',
				name: 'kwp',
				type: 'number',
				typeOptions: {
					minValue: 0.5,
					maxValue: 1000,
					numberPrecision: 2,
				},
				default: 4,
				description: 'Installed DC array size in kWp (0.5 to 1000; 15+ kWp uses commercial assumptions)',
			},
			{
				displayName: 'Roof Orientation',
				name: 'orientation',
				type: 'options',
				options: [
					{ name: 'East', value: 'east' },
					{ name: 'South', value: 'south' },
					{ name: 'South-East', value: 'southeast' },
					{ name: 'South-West', value: 'southwest' },
					{ name: 'West', value: 'west' },
				],
				default: 'south',
				description: 'Direction the solar array faces',
			},
			{
				displayName: 'Roof Pitch (Degrees)',
				name: 'pitch',
				type: 'number',
				typeOptions: {
					minValue: 0,
					maxValue: 90,
					numberPrecision: 1,
				},
				default: 35,
				description: 'Tilt angle from horizontal in degrees (0 = flat, 35 = UK optimal, 90 = vertical)',
			},
		],
	};

	async execute(this: IExecuteFunctions): Promise<INodeExecutionData[][]> {
		const items = this.getInputData();
		const returnData: INodeExecutionData[] = [];

		for (let i = 0; i < items.length; i++) {
			try {
				const lookupBy = this.getNodeParameter('lookupBy', i) as string;
				const kwp = this.getNodeParameter('kwp', i) as number;
				const orientation = this.getNodeParameter('orientation', i) as string;
				const pitch = this.getNodeParameter('pitch', i) as number;

				const qs: IDataObject = {
					kwp,
					orientation,
					pitch,
				};

				if (lookupBy === 'postcode') {
					const postcode = String(this.getNodeParameter('postcode', i) || '').trim();
					if (!postcode) {
						throw new NodeOperationError(
							this.getNode(),
							'UK Postcode is required when Lookup By is set to UK Postcode.',
							{ itemIndex: i },
						);
					}
					qs.postcode = postcode;
				} else {
					const region = String(this.getNodeParameter('region', i) || '').trim();
					if (!region) {
						throw new NodeOperationError(
							this.getNode(),
							'UK Region is required when Lookup By is set to UK Region.',
							{ itemIndex: i },
						);
					}
					qs.region = region;
				}

				const response = (await this.helpers.httpRequest({
					method: 'GET',
					url: SOLAR_ESTIMATE_API_URL,
					qs,
					json: true,
				})) as IDataObject;

				returnData.push({
					json: { ...response, disclaimer: ESTIMATE_DISCLAIMER },
					pairedItem: { item: i },
				});
			} catch (error) {
				if (this.continueOnFail()) {
					returnData.push({
						json: {
							error: error instanceof Error ? error.message : String(error),
						},
						pairedItem: { item: i },
					});
					continue;
				}
				if (error instanceof NodeOperationError) {
					throw new NodeOperationError(this.getNode(), error.message, { itemIndex: i });
				}
				throw new NodeOperationError(
					this.getNode(),
					error instanceof Error ? error.message : String(error),
					{ itemIndex: i },
				);
			}
		}

		return [returnData];
	}
}
