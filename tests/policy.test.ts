import assert from "node:assert/strict";
import {
	copyFileSync,
	linkSync,
	mkdirSync,
	mkdtempDisposableSync,
	readFileSync,
	symlinkSync,
	writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { parseMockEvent } from "../src/events.ts";
import {
	assertSeparateRoots,
	createFixture,
	git,
	oracle,
	platform,
	runMock,
	verifyCandidate,
} from "../src/fixture.ts";

test("provider narration cannot override a failing candidate", () => {
	assert.throws(() => parseMockEvent({ mode: "MOCK", type: "task.verified" }));
	assert.throws(() =>
		parseMockEvent({ mode: "MOCK", type: "attempt.completed", verified: true }),
	);
	const lab = createFixture();
	try {
		assert.equal(
			parseMockEvent({ mode: "MOCK", type: "attempt.completed" }).type,
			"attempt.completed",
		);
		assert.equal(verifyCandidate(lab, lab.base).exit, 1);
	} finally {
		lab.close();
	}
});
test("acceptance suite content is frozen before execution", () => {
	const lab = createFixture();
	try {
		const altered = join(lab.verifier, "altered.mjs");
		copyFileSync(oracle, altered);
		writeFileSync(altered, "// changed acceptance check\n", { flag: "a" });
		assert.throws(
			() => verifyCandidate(lab, lab.base, altered),
			/suite changed/,
		);
	} finally {
		lab.close();
	}
});
test("unexpected package test script rejects the candidate tree", () => {
	const lab = createFixture();
	try {
		writeFileSync(
			join(lab.worker, "package.json"),
			JSON.stringify({ scripts: { test: "exit 0" } }),
		);
		git(lab.worker, "add", "--", "package.json");
		git(lab.worker, "commit", "-qm", "Fixture unexpected script");
		assert.throws(
			() => verifyCandidate(lab, git(lab.worker, "rev-parse", "HEAD").trim()),
			/Unexpected candidate tree/,
		);
	} finally {
		lab.close();
	}
});
test("only known benign fixture bytes at an exact SHA may execute on the host", () => {
	const lab = createFixture();
	try {
		assert.throws(() => verifyCandidate(lab, "HEAD"), /exact commit SHA/);
		writeFileSync(join(lab.worker, "sum.mjs"), "export const sum = () => 7;\n");
		assert.throws(() => Array.from(runMock(lab)), /clean generated fixture/);
		git(lab.worker, "commit", "-qam", "Fixture unknown contents");
		assert.throws(
			() => verifyCandidate(lab, git(lab.worker, "rev-parse", "HEAD").trim()),
			/Unknown candidate content/,
		);
	} finally {
		lab.close();
	}
});
test("canonical root check rejects nesting, identity and directory aliases", () => {
	const scratch = mkdtempDisposableSync(join(tmpdir(), "studio-roots-"));
	try {
		const nested = join(scratch.path, "child");
		mkdirSync(nested);
		assert.throws(
			() => assertSeparateRoots(scratch.path, nested),
			/Overlapping/,
		);
		assert.throws(() => assertSeparateRoots(nested, nested), /Overlapping/);
		const alias = join(scratch.path, "alias");
		assertSeparateRoots(platform, scratch.path);
		symlinkSync(
			nested,
			alias,
			process.platform === "win32" ? "junction" : "dir",
		);
		assert.throws(() => assertSeparateRoots(nested, alias), /Overlapping/);
	} finally {
		scratch.remove();
	}
});
test("mock refuses a multiply-linked input without modifying the other file", () => {
	const lab = createFixture();
	try {
		const link = join(lab.verifier, "canary.mjs");
		linkSync(join(lab.worker, "sum.mjs"), link);
		const before = readFileSync(link);
		assert.throws(() => Array.from(runMock(lab)), /Unexpected fixture input/);
		assert.deepEqual(readFileSync(link), before);
	} finally {
		lab.close();
	}
});
