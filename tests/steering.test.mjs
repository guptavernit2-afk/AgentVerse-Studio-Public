import test from "node:test";
import assert from "node:assert/strict";
import { gateFixture } from "./phase3-fixture.ts";
import { changePlan } from "../src/steering.ts";
import { Preview } from "../src/preview.ts";

function fixture() {
	const f = gateFixture();
	const { id, digest } = f.plan;
	const contract = f.store.integration.register(
		id,
		digest,
		JSON.stringify(f.spec),
		null,
	);
	f.store.integration.approve(id, digest, contract.digest);
	return { ...f, id, digest, contract };
}
const edit = {
	task: "next",
	role: "backend",
	instruction: "Return nine on the new eight-unit input.",
	args: [4],
	expected: [8, 9],
};

test("An owner amendment leaves committed tests intact and identifies downstream impact", () => {
	const f = fixture();
	try {
		const propose = (data) => changePlan(f.store, f.id, f.digest, data);
		const { plan, change, signature } = propose(edit);
		assert.deepEqual(change.impact.affected, ["next", "combine"]);
		assert.deepEqual(change.impact.retain, ["twice"]);
		assert.deepEqual(
			change.impact.tests.map((t) => t.test),
			["twice.test.mjs", "next.test.mjs"],
		);
		assert.equal(
			plan.draft.tasks.find((t) => t.check === "next").role,
			"backend",
		);
		assert.equal(signature, propose(edit).signature);
		assert.notEqual(
			signature,
			propose({
				...edit,
				instruction: "Use the revised acceptance example in this turn.",
			}).signature,
		);
		assert.throws(() => propose({ ...edit, expected: [9] }), /per stage/);
		assert.throws(
			() => propose({ ...edit, args: [2], expected: [4, 0] }),
			/protected/,
		);
		assert.throws(
			() => changePlan(f.store, f.id, "obsolete", edit),
			/Current approved/,
		);
		assert.deepEqual(
			propose({ ...edit, task: "twice" }).change.impact.retain,
			[],
		);
		assert.equal(f.store.view(f.id).revision, 1);
	} finally {
		f.close();
	}
});

test("Changing a running assignment fences its lease, invalidates approvals and refuses its result", () => {
	const f = fixture();
	try {
		const { store, id, digest, contract } = f;
		const lease = store.claim(id, digest, "next", contract.digest);
		assert.ok(lease);
		const { plan, change } = changePlan(store, id, digest, edit);
		const revised = store.save(
			plan.brief,
			plan.draft,
			plan.mode,
			JSON.stringify(change),
			8,
			{ id, digest },
		);
		assert.equal(store.status(lease), "CANCELLING");
		store.settle(lease, "REVIEW", "old output");
		assert.equal(store.status(lease), "STALE");
		assert.equal(store.integration.handoffs(contract.digest).length, 0);
		assert.ok(
			store
				.view(id, 1)
				.history.some((e) => e.kind === "WORK_FENCED" && e.task === "next"),
		);
		assert.throws(
			() => store.claim(id, digest, "next", contract.digest),
			/approval/,
		);
		assert.throws(() => store.claim(id, revised.digest, "next"), /approval/);
		store.rejectPlan(id, revised.digest);
		assert.throws(
			() => store.approve(id, revised.digest, "gate-operator"),
			/rejected/,
		);
		assert.equal(store.view(id).approved, false);
	} finally {
		f.close();
	}
});

test("Cancellation and retry reserve a fresh contract-bound lease and retain the attempt count", () => {
	const f = fixture();
	try {
		const { store, id, digest, contract } = f;
		const old = store.claim(id, digest, "next", contract.digest);
		assert.throws(() => store.retry(id, digest, "next"), /failed or cancelled/);
		store.cancel(id, 1, "next");
		store.settle(old, "CANCELLED", "Owner stopped this worker");
		store.retry(id, digest, "next");
		const fresh = store.claim(id, digest, "next", contract.digest);
		assert.ok(fresh);
		assert.notEqual(fresh.lease, old.lease);
		assert.equal(store.view(id).used, 2);
		assert.throws(() => store.settle(old, "REVIEW", "obsolete"));
		store.settle(fresh, "FAILED", "test-controlled failure");
		assert.equal(
			store.view(id).tasks.find((t) => t.check === "next").status,
			"FAILED",
		);
	} finally {
		f.close();
	}
});

test("A preview startup failure and cancellation both release the session", async () => {
	const preview = new Preview(),
		valid = () => true;
	await assert.rejects(
		preview.start(
			"abc",
			[],
			async () => {
				throw Error("failed fixture");
			},
			valid,
		),
		/failed fixture/,
	);
	assert.equal(preview.url, null);
	let cleaned = false;
	const starting = preview.start(
		"abc",
		[],
		(_args, s) =>
			new Promise((_resolve, reject) =>
				s.addEventListener(
					"abort",
					() =>
						setTimeout(() => {
							cleaned = true;
							reject(Error("cancelled fixture"));
						}, 10),
					{ once: true },
				),
			),
		valid,
	);
	const failure = assert.rejects(starting, /cancelled fixture/);
	await preview.stop();
	assert.equal(cleaned, true);
	await failure;
	assert.equal(preview.url, null);
});

test("Preview enforces its own origin and path, escapes output and refuses stale results", async () => {
	const preview = new Preview();
	let current = true,
		calls = 0;
	try {
		const url = await preview.start(
			"abc",
			[],
			async (args) => {
				calls++;
				return args.length ? args : ["<hello>"];
			},
			() => current,
		);
		const get = await fetch(url);
		assert.equal(get.status, 200);
		assert.match(await get.text(), /&lt;hello&gt;/);
		assert.equal(get.headers.get("set-cookie"), null);
		assert.match(
			get.headers.get("content-security-policy"),
			/default-src 'none'/,
		);
		assert.equal((await fetch(new URL("/wrong", url))).status, 403);
		const post = (origin) =>
			fetch(url, {
				method: "POST",
				headers: {
					Origin: origin,
					"content-type": "application/x-www-form-urlencoded",
				},
				body: "args=%5B7%5D",
			});
		assert.equal((await post("http://127.0.0.1")).status, 403);
		assert.equal(calls, 1);
		assert.equal((await post(new URL(url).origin)).status, 200);
		assert.equal(calls, 2);
		current = false;
		assert.equal((await fetch(url)).status, 403);
		await preview.stop();
		await assert.rejects(fetch(url));
	} finally {
		await preview.stop();
	}
});
