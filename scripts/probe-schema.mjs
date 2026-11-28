import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
	mkdirSync,
	mkdtempDisposableSync,
	readdirSync,
	readFileSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

// This probe invokes only version and local schema generation. It never initializes a provider transport.
const binary = resolve(process.argv[2]);
const scratch = mkdtempDisposableSync(join(tmpdir(), "studio-schema-"));
try {
	const out = join(scratch.path, "schema");
	const home = join(scratch.path, "home");
	mkdirSync(out);
	mkdirSync(home);
	const env = {
		PATH: process.env.PATH,
		SystemRoot: process.env.SystemRoot,
		TEMP: scratch.path,
		TMP: scratch.path,
		HOME: home,
		USERPROFILE: home,
		CODEX_HOME: home,
	};
	const run = (args) =>
		execFileSync(binary, args, {
			cwd: scratch.path,
			env,
			encoding: "utf8",
			timeout: 60000,
			windowsHide: true,
		});
	const version = run(["--version"]).trim();
	if (version !== "codex-cli 0.172.0")
		throw new Error(`Expected pinned CLI; observed ${version}`);
	run(["app-server", "generate-json-schema", "--out", out]);
	const methods = [
		"thread/start",
		"thread/resume",
		"turn/start",
		"turn/steer",
		"turn/interrupt",
		"item/commandExecution/requestApproval",
		"turn/completed",
		"thread/tokenUsage/updated",
	];
	const observed = new Set();
	const hash = createHash("sha256");
	const files = readdirSync(out, { recursive: true, encoding: "utf8" })
		.filter((path) => path.endsWith(".json"))
		.sort();
	function inspect(node) {
		if (!node || typeof node !== "object") return;
		if (node.properties?.method) {
			const spec = node.properties.method;
			for (const method of spec.enum ?? [spec.const])
				if (methods.includes(method)) observed.add(method);
		}
		for (const child of Object.values(node)) inspect(child);
	}
	for (const file of files) {
		const data = readFileSync(join(out, file));
		hash.update(`${file.replaceAll("\\", "/")}\0`).update(data);
		inspect(JSON.parse(data));
	}
	for (const method of methods)
		if (!observed.has(method)) throw new Error(`Schema lacks ${method}`);
	const report = {
		version,
		commands: [
			["--version"],
			["app-server", "generate-json-schema", "--out", "<temp>"],
		],
		exit: 0,
		schemaFiles: files.length,
		schemaSha256: hash.digest("hex"),
		methods: [...observed].sort(),
		providerSessions: 0,
		liveGate: "NOT RUN",
	};
	if (process.argv[3])
		writeFileSync(process.argv[3], `${JSON.stringify(report, null, 2)}\n`);
	console.log(JSON.stringify(report));
} finally {
	scratch.remove();
}
