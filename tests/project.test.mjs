import assert from "node:assert/strict";
import { mkdirSync, mkdtempDisposableSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { git } from "../src/fixture.ts";
import { Projects, projectInputs, folders } from "../src/projects.ts";
import { propose } from "../src/planner.ts";
import { archive } from "../src/town-source.ts";
import { serveTown } from "../src/town-server.ts";
import { issue, weighStation } from "./weigh-station.mjs";
function fixture() {
	const t = mkdtempDisposableSync(join(tmpdir(), "project-controls-"));
	const repo = weighStation(t.path),
		state = join(t.path, "private");
	mkdirSync(state);
	const desk = new Projects(state),
		view = desk.inspect(repo),
		body = {
			repo,
			base: view.base,
			task: issue,
			files: view.modules.map((m) => m.file),
		};
	return { t, repo, state, desk, view, body };
}
test("Discovery uses selected clean Git objects and derives the pipeline from protected examples", () => {
	const f = fixture();
	try {
		const listing = folders(f.t.path);
		assert.ok(listing.entries.some((e) => e.path === f.repo));
		assert.equal(folders(f.repo).git, true);
		assert.throws(() => folders("../elsewhere"), /absolute/);
		assert.equal(f.desk.resume(), null);
		const { brief, spec, rule } = projectInputs(f.state, f.body);
		assert.equal(brief.brief, issue);
		assert.equal(brief.checks.length, 3);
		assert.deepEqual(rule.expected, [650, "650 g"]);
		assert.equal(spec.cases.length, 3);
		assert.throws(
			() =>
				projectInputs(f.state, {
					...f.body,
					files: [...f.body.files].reverse(),
				}),
			/No protected example/,
		);
		const one = projectInputs(f.state, { ...f.body, files: [f.body.files[0]] });
		assert.equal(one.spec.stages.length, 1);
		assert.deepEqual(one.rule.expected, [650]);
		assert.throws(
			() => projectInputs(f.state, { ...f.body, base: "old" }),
			/changed/,
		);
		assert.throws(
			() => projectInputs(f.state, { ...f.body, files: ["outside.mjs"] }),
			/Unknown/,
		);
		assert.throws(
			() => projectInputs(f.state, { ...f.body, task: "" }),
			/text field/,
		);
		assert.throws(() => f.desk.inspect("../relative"), /absolute/);
		writeFileSync(join(f.repo, "new.mjs"), "// uncommitted");
		assert.throws(() => f.desk.inspect(f.repo), /Dirty/);
	} finally {
		f.t.remove();
	}
});
test("Intake blocks missing evidence and never writes a plan or switch for rejected inputs", async () => {
	const f = fixture();
	const s = await serveTown(archive(), 0, undefined, f.desk);
	try {
		const origin = s.origin,
			headers = { origin, "x-town": "1", "content-type": "application/json" };
		const post = (path, body, h = headers) =>
			fetch(origin + path, {
				method: "POST",
				headers: h,
				body: JSON.stringify(body),
			});
		assert.equal((await post("/api/project/plan", f.body)).status, 403);
		const session = await post("/session", {});
		const cookie = session.headers.get("set-cookie").split(";")[0];
		const auth = { ...headers, cookie };
		assert.equal(
			(
				await post(
					"/api/project/inspect",
					{ repo: f.repo, epoch: "old", digest: "old" },
					auth,
				)
			).status,
			409,
		);
		assert.equal(
			(
				await post(
					"/api/project/plan",
					{},
					{ ...auth, origin: "https://elsewhere.invalid" },
				)
			).status,
			403,
		);
		assert.equal(
			(await post("/api/project/plan", { task: "z".repeat(13000) }, auth))
				.status,
			413,
		);
		git(f.repo, "rm", "net-weight.cases.json", "weight-label.cases.json");
		git(f.repo, "commit", "-qm", "Remove expected examples");
		assert.throws(() => f.desk.inspect(f.repo), /No protected checks/);
		assert.equal(f.desk.resume(), null);
	} finally {
		await s.close();
		f.t.remove();
	}
});
test("The Captain grammar offers only executable roles and handoffs for a single selected module", async () => {
	const f = fixture();
	try {
		const { brief } = projectInputs(f.state, {
			...f.body,
			files: [f.body.files[0]],
		});
		const [code, link] = brief.checks;
		await propose(
			brief,
			f.state,
			async (_prompt, _cwd, _signal, schema) => {
				const shapes = JSON.parse(schema).properties.tasks.properties;
				assert.deepEqual(shapes[code.id].properties.role.enum, [
					"frontend",
					"backend",
				]);
				assert.deepEqual(shapes[link.id].properties.role.enum, ["integration"]);
				assert.deepEqual(shapes[code.id].properties.needs.enum, [[]]);
				assert.deepEqual(shapes[link.id].properties.needs.enum, [[code.id]]);
				return {
					runtime: "MOCK",
					durationMs: 0,
					raw: JSON.stringify({
						tasks: {
							[code.id]: {
								role: "backend",
								goal: "Compute the observed weight",
								criterion: code.criteria[0],
								needs: [],
							},
							[link.id]: {
								role: "integration",
								goal: "Verify the protected example",
								criterion: link.criteria[0],
								needs: [code.id],
							},
						},
					}),
				};
			},
			new AbortController().signal,
			() => {},
		);
	} finally {
		f.t.remove();
	}
});
