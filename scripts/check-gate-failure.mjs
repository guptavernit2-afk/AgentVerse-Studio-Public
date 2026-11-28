import { execFileSync, spawnSync } from "node:child_process";
import {
	appendFileSync,
	mkdirSync,
	mkdtempDisposableSync,
	readFileSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const source = fileURLToPath(new URL("../", import.meta.url));
const scratch = mkdtempDisposableSync(join(tmpdir(), "studio-fault-"));
try {
	const checkout = join(scratch.path, "copy");
	const git = (cwd, argv) =>
		execFileSync(
			"git",
			[
				"-c",
				"user.name=Studio offline fixture",
				"-c",
				"user.email=fixture@example.invalid",
				"-c",
				"commit.gpgSign=false",
				"-c",
				`core.hooksPath=${process.platform === "win32" ? "NUL" : "/dev/null"}`,
				...argv,
			],
			{ cwd, encoding: "utf8", windowsHide: true, timeout: 15000 },
		);
	git(scratch.path, [
		"clone",
		"--quiet",
		"--local",
		"--no-hardlinks",
		source,
		checkout,
	]);
	const candidate = git(checkout, ["rev-parse", "HEAD"]).trim();
	git(checkout, ["remote", "remove", "origin"]);
	appendFileSync(
		join(checkout, "checks", "sum.test.mjs"),
		"\n// Synthetic unauthorized suite revision.\n",
	);
	git(checkout, [
		"commit",
		"-qam",
		"Exercise mandatory gate failure in disposable checkout",
	]);
	const injected = git(checkout, ["rev-parse", "HEAD"]).trim();
	const argv = ["scripts/verify.mjs", "0A"];
	const run = spawnSync(process.execPath, argv, {
		cwd: checkout,
		encoding: "utf8",
		windowsHide: true,
		timeout: 180000,
	});
	if (run.error) throw run.error;
	const gate = JSON.parse(
		readFileSync(join(checkout, ".phase-output", "gate-0a.json"), "utf8"),
	);
	const failed = gate.steps.find((step) => step.id === "integration");
	if (
		run.status !== 1 ||
		gate.result !== "FAIL" ||
		gate.candidate !== injected ||
		failed?.exit !== 1 ||
		!failed.diagnostic.includes("Protected acceptance suite changed") ||
		gate.steps.some((step) => step.id === "build")
	) {
		throw new Error(
			`Unexpected outcome for the intentionally changed suite: ${gate.error ?? gate.result}`,
		);
	}
	const summary = {
		candidate,
		injected,
		mode: "MOCK",
		mutation: "Appended a comment to the protected suite in a disposable clone",
		argv: ["node", ...argv],
		gateResult: gate.result,
		gateExit: run.status,
		failedStep: failed.id,
		failedExit: failed.exit,
		diagnostic: "Protected acceptance suite changed",
		subsequentBuildDispatched: false,
	};
	const output = resolve(source, ".phase-output");
	mkdirSync(output, { recursive: true });
	writeFileSync(
		join(output, "fault-control.json"),
		`${JSON.stringify(summary, null, 2)}\n`,
	);
	console.log(JSON.stringify(summary));
} finally {
	scratch.remove();
}
