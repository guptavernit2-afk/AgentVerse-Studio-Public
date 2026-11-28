import { parseArgs } from "node:util";
import { Projects } from "../src/projects.ts";
import { Missions } from "../src/missions.ts";
import { archive, connectedMission } from "../src/town-source.ts";
import { serveTown } from "../src/town-server.ts";
import { gateFixture, workers } from "../tests/phase3-fixture.ts";
export function practice(live = false) {
	const f = gateFixture(undefined, false, live ? "LOCAL_QWEN" : "MOCK");
	const s = connectedMission({
		store: f.store,
		id: f.plan.id,
		setup() {
			f.store.integration.register(
				f.plan.id,
				f.plan.digest,
				JSON.stringify(f.spec),
				null,
			);
		},
		...(!live
			? {
					startMock: async () => {
						await workers(f);
					},
				}
			: {}),
		rule: JSON.stringify({
			criterion: f.brief.checks.at(-1)?.criteria[0],
			args: [2],
			expected: [4, 5],
		}),
	});
	return {
		...s,
		async close() {
			await s.close();
			f.temp.remove();
		},
	};
}
const { values } = parseArgs({
	options: {
		state: { type: "string" },
		id: { type: "string" },
		port: { type: "string" },
		demo: { type: "boolean" },
		"local-fixture": { type: "boolean" },
	},
});
if (Boolean(values.state) !== Boolean(values.id))
	throw Error("Supply both --state and --id");
const projects = new Projects();
const src =
	values.state && values.id
		? connectedMission({ store: new Missions(values.state), id: values.id })
		: values.demo || values["local-fixture"]
			? practice(values["local-fixture"])
			: (projects.resume() ?? archive());
const town = await serveTown(
	src,
	Number(values.port ?? 4175),
	practice,
	projects,
);
console.log(town.origin);
async function shutdown() {
	await town.close();
	if (process.connected) process.disconnect?.();
}
process.once("message", (m) => {
	if (m === "close") void shutdown();
});
for (const sig of ["SIGINT", "SIGTERM"] as const)
	process.once(sig, () => {
		void shutdown();
	});
