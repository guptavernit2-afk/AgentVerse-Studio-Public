import { spawn } from "node:child_process";
import { createHash } from "node:crypto";
import { createReadStream } from "node:fs";
import { join, resolve } from "node:path";
import { platform } from "./fixture.ts";
import type { Mode } from "./journal.ts";
import { extractModule } from "./local-module.ts";

export async function bounded(
	exe: string,
	args: string[],
	options: {
		cwd: string;
		signal: AbortSignal;
		timeout: number;
		input?: string;
		limit?: number;
	},
) {
	options.signal.throwIfAborted();
	const env: NodeJS.ProcessEnv = {};
	for (const key of [
		"PATH",
		"SystemRoot",
		"WINDIR",
		"TEMP",
		"TMP",
		"TMPDIR",
		"HOME",
		"USERPROFILE",
		"LOCALAPPDATA",
	])
		if (process.env[key]) env[key] = process.env[key];
	const start = performance.now();
	return await new Promise<{
		exit: number;
		stdout: string;
		stderr: string;
		durationMs: number;
	}>((done, fail) => {
		const child = spawn(exe, args, {
			cwd: options.cwd,
			env,
			windowsHide: true,
			stdio: "pipe",
		});
		const stdout: Buffer[] = [],
			stderr: Buffer[] = [];
		let size = 0,
			reason = "";
		function stop(message: string) {
			if (!reason) reason = message;
			child.kill("SIGKILL");
		}
		const abort = () => stop("Cancelled");
		const timer = setTimeout(() => stop("Process timeout"), options.timeout);
		options.signal.addEventListener("abort", abort, { once: true });
		for (const [stream, bucket] of [
			[child.stdout, stdout],
			[child.stderr, stderr],
		] as const)
			stream.on("data", (chunk: Buffer) => {
				size += chunk.length;
				if (size > (options.limit ?? 131072)) stop("Process output limit");
				else bucket.push(chunk);
			});
		child.on("error", (e) => {
			reason = e.message;
		});
		child.stdin.on("error", (e) => {
			if ((e as NodeJS.ErrnoException).code !== "EPIPE") stop(e.message);
		});
		child.stdin.end(options.input);
		child.once("close", (code) => {
			clearTimeout(timer);
			options.signal.removeEventListener("abort", abort);
			if (reason || code === null)
				fail(new Error(reason || "Process terminated"));
			else
				done({
					exit: code,
					stdout: Buffer.concat(stdout).toString(),
					stderr: Buffer.concat(stderr).toString(),
					durationMs: Math.round(performance.now() - start),
				});
		});
	});
}
export type Proposal = {
	file: string;
	source: string;
	raw: string;
	runtime: string;
	durationMs: number;
};
export interface Provider {
	mode: Mode;
	propose(
		file: string,
		instruction: string,
		cwd: string,
		signal: AbortSignal,
	): Promise<Proposal>;
}
export const weightsHash =
	"cc324af070c2ecbfd324a30884d2f951a7ff756aba85cb811a6ec436933bb046";
export async function localCompletion(
	system: string,
	instruction: string,
	cwd: string,
	signal: AbortSignal,
	schema?: string,
	wholeFile = false,
) {
	const model = resolve(
		process.env.STUDIO_LOCAL_MODEL ??
			join(
				platform,
				".tools/local-coder/qwen2.5-coder-1.5b-instruct-q4_k_m.gguf",
			),
	);
	const exe = resolve(
		process.env.STUDIO_LLAMA_BIN ??
			join(platform, ".tools/local-coder/llama-b12811/llama-completion.exe"),
	);
	const hash = createHash("sha256");
	for await (const b of createReadStream(model, { signal })) hash.update(b);
	if (hash.digest("hex") !== weightsHash)
		throw new Error("Weights digest mismatch");
	const version = await bounded(exe, ["--version"], {
		cwd,
		signal,
		timeout: 10000,
	});
	const runtime = (version.stdout + version.stderr)
		.split(/\r?\n/)
		.find((s) => /version:.*12811.*00d5c142c/i.test(s));
	if (version.exit !== 0 || !runtime)
		throw new Error(
			`Unexpected llama.cpp build: ${(version.stdout + version.stderr).slice(-400)}`,
		);
	const prompt = `<|im_start|>system\n${system}<|im_end|>\n<|im_start|>user\n${instruction}<|im_end|>\n<|im_start|>assistant\n`;
	const p = await bounded(
		exe,
		[
			"-m",
			model,
			"--offline",
			"--no-conversation",
			"--no-display-prompt",
			"--no-warmup",
			"-ngl",
			"0",
			"-t",
			"4",
			"-c",
			wholeFile ? "8192" : schema ? "4096" : "2048",
			"-n",
			wholeFile ? "2304" : schema ? "1024" : "384",
			"--seed",
			"42",
			"--temp",
			"0",
			...(schema ? ["--json-schema", schema] : []),
			"-p",
			prompt,
		],
		{ cwd, signal, timeout: 180000 },
	);
	if (p.exit !== 0)
		throw new Error(`Local inference failed: ${p.stderr.slice(-300)}`);
	const raw = p.stdout.replace(/\s*\[end of text\]\s*$/i, "");
	return { raw, runtime: runtime.trim(), durationMs: p.durationMs };
}
export const qwen: Provider = {
	mode: "LOCAL_QWEN",
	async propose(file, instruction, cwd, signal) {
		const completion = await localCompletion(
			"You are a software engineer. Return only the complete corrected JavaScript module.",
			instruction,
			cwd,
			signal,
		);
		const source = extractModule(completion.raw);
		if (!source) throw new Error("Expected one complete JavaScript module");
		return {
			file,
			source,
			...completion,
		};
	},
};
export const functionBodySchema = JSON.stringify({
	type: "object",
	properties: {
		lines: {
			type: "array",
			items: { type: "string" },
			minItems: 1,
			maxItems: 40,
		},
	},
	required: ["lines"],
	additionalProperties: false,
});
export function functionSource(signature: string, raw: string) {
	const { lines } = JSON.parse(raw);
	if (
		!Array.isArray(lines) ||
		!lines.length ||
		!lines.every((line) => typeof line === "string")
	)
		throw Error("Missing function implementation");
	return signature + " {\n" + lines.join("\n") + "\n}\n";
}
export const contractCoder: Provider = {
	mode: "LOCAL_QWEN",
	async propose(file, instruction, cwd, signal) {
		const signature = instruction.split("\n").at(-1);
		if (
			!signature ||
			!/^export function [A-Za-z_$][\w$]*\([^()]*\)$/.test(signature)
		)
			throw Error("Missing public function signature");
		const reply = await localCompletion(
			"Implement the JavaScript function in the user's specification. Write its body as an array of lines of real JavaScript, including the return statement. Do not include the function declaration or outer braces. Use the literal inputs and outputs in the specification.",
			instruction,
			cwd,
			signal,
			functionBodySchema,
		);
		return {
			...reply,
			file,
			source: functionSource(signature, reply.raw),
		};
	},
};
