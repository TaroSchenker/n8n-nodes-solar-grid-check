import fs from 'node:fs';
import path from 'node:path';

const filesToCopy = [
	['nodes/SolarGridCheck/solarGridCheck.svg', 'dist/nodes/SolarGridCheck/solarGridCheck.svg'],
	[
		'nodes/SolarGridCheck/solarGridCheck.dark.svg',
		'dist/nodes/SolarGridCheck/solarGridCheck.dark.svg',
	],
	[
		'nodes/SolarGridCheck/SolarGridCheck.node.json',
		'dist/nodes/SolarGridCheck/SolarGridCheck.node.json',
	],
];

for (const [srcRel, destRel] of filesToCopy) {
	const src = path.resolve(process.cwd(), srcRel);
	const dest = path.resolve(process.cwd(), destRel);
	fs.mkdirSync(path.dirname(dest), { recursive: true });
	fs.copyFileSync(src, dest);
}
