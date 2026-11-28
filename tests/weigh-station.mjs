import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { git } from "../src/fixture.ts";
export const issue =
	"At the weigh station, the backend netWeight function must subtract the crate tare from gross grams and clamp negative results to zero. The frontend display function weightLabel must append a space and g to the net grams. For gross 800 and tare 150 the operator should see 650 g.";
export function weighStation(root) {
	const repo = join(root, "weigh-station");
	mkdirSync(repo);
	const modules = [
		{
			name: "net-weight",
			method: "netWeight",
			broken: "(gross, tare) => gross",
			cases: [
				{ name: "loaded crate", args: [800, 150], expected: 650 },
				{ name: "empty crate", args: [120, 120], expected: 0 },
				{ name: "tare exceeds gross", args: [60, 100], expected: 0 },
			],
		},
		{
			name: "weight-label",
			method: "weightLabel",
			broken: "grams => String(grams)",
			cases: [
				{ name: "loaded display", args: [650], expected: "650 g" },
				{ name: "zero display", args: [0], expected: "0 g" },
				{ name: "small display", args: [4], expected: "4 g" },
			],
		},
	];
	for (const m of modules) {
		writeFileSync(
			join(repo, m.name + ".mjs"),
			"export const " + m.method + " = " + m.broken + ";\n",
		);
		writeFileSync(
			join(repo, m.name + ".cases.json"),
			JSON.stringify({ export: m.method, cases: m.cases }, null, 2) + "\n",
		);
		writeFileSync(
			join(repo, m.name + ".test.mjs"),
			"import test from 'node:test';\nimport assert from 'node:assert/strict';\nimport fs from 'node:fs';\nimport {" +
				m.method +
				"} from './" +
				m.name +
				".mjs';\nconst suite=JSON.parse(fs.readFileSync(new URL('./" +
				m.name +
				".cases.json',import.meta.url),'utf8'));\nfor(const c of suite.cases)test(c.name,()=>assert.deepEqual(" +
				m.method +
				"(...c.args),c.expected));\n",
		);
	}
	git(repo, "init", "-q", "-b", "main");
	git(repo, "add", ".");
	git(repo, "commit", "-qm", "Freeze weigh station regression examples");
	return repo;
}
