import assert from "node:assert/strict";
import test from "node:test";
import { WebSocket } from "ws";
import { archive } from "../src/town-source.ts";
import { serveTown } from "../src/town-server.ts";
import { accepts, activity, type Frame } from "../src/town-types.ts";
test("cursor ignores old and duplicate snapshots and accepts a new epoch only at reconnect", () => {
	const town = archive().snapshot(),
		f: Frame = { epoch: "a", cursor: 8, town };
	for (let n = 0; n <= 8; n++)
		assert.equal(accepts(f, { ...f, cursor: n }, false), false);
	assert.ok(accepts(f, { ...f, cursor: 11 }, false));
	assert.equal(accepts(f, { ...f, epoch: "b" }, false), false);
	assert.ok(accepts(f, { ...f, epoch: "b", cursor: 1 }, true));
});
test("activity follows observed role state and stops on pause, unknown owner or disconnect", () => {
	const t = archive().snapshot(),
		k = t.tasks.find((s) => s.role === "frontend");
	assert.ok(k);
	assert.equal(activity(t, k.role, true, false), "Idle");
	for (const [s, expected] of [
		["RUNNING", "Assigned"],
		["GENERATING", "Coding"],
		["CHECKING", "Testing"],
		["BLOCKED", "Blocked"],
		["FAILED", "Failed"],
		["NEEDS_ATTENTION", "Unknown"],
	] as const) {
		k.status = s;
		assert.equal(activity(t, k.role, true, false), expected);
		assert.equal(activity(t, k.role, false, false), "Disconnected");
		assert.equal(activity(t, k.role, true, true), "Paused");
	}
});
test("only a loopback same-origin session can read private APIs or subscribe, mutations reject stale references", async () => {
	const s = await serveTown(archive(), 0);
	try {
		const u = s.origin;
		assert.equal((await fetch(u + "/api/proof")).status, 403);
		const post = (
			origin: string,
			body: string,
			path = "/session",
			cookie = "",
		) =>
			fetch(u + path, {
				method: "POST",
				headers: {
					origin,
					"x-town": "1",
					"content-type": "application/json",
					cookie,
				},
				body,
			});
		assert.equal((await post("https://other.invalid", "{}")).status, 403);
		const cookie = (await post(u, "{}")).headers
			.get("set-cookie")
			?.split(";")[0];
		assert.ok(cookie);
		assert.equal(
			(await fetch(u + "/api/proof", { headers: { cookie } })).status,
			200,
		);
		assert.equal(
			(await post(u, '{"action":"approve"}', "/api/command", cookie)).status,
			409,
		);
		await new Promise<void>((ok, fail) => {
			const w = new WebSocket(u.replace("http", "ws") + "/events", {
				origin: "https://other.invalid",
				headers: { cookie },
			});
			w.on("open", () => fail(Error("Cross-origin websocket accepted")));
			w.on("error", () => ok());
		});
		assert.equal((await fetch(u + "/package.json")).status, 404);
	} finally {
		await s.close();
	}
});
