export type Role =
	| "captain"
	| "frontend"
	| "backend"
	| "connector"
	| "integration"
	| "guardian";
export const stations = [
	{
		role: "captain",
		name: "Captain",
		job: "Mission planning",
		place: "Command Hall",
		tone: "#f0bd60",
		x: 245,
		y: 66,
	},
	{
		role: "frontend",
		name: "Pixel",
		job: "Frontend engineer",
		place: "Design Studio",
		tone: "#c69be9",
		x: 126,
		y: 104,
	},
	{
		role: "backend",
		name: "Forge",
		job: "Backend engineer",
		place: "Engineering Lab",
		tone: "#efa579",
		x: 368,
		y: 101,
	},
	{
		role: "integration",
		name: "Link",
		job: "Integration engineer",
		place: "Integration Hub",
		tone: "#7dc6e8",
		x: 136,
		y: 183,
	},
	{
		role: "guardian",
		name: "Guardian",
		job: "Quality review",
		place: "QA Lab",
		tone: "#92d4ac",
		x: 347,
		y: 183,
	},
] as const;
export type Task = {
	id: string;
	file?: string;
	role: Role;
	goal: string;
	criterion: string;
	status: string;
	reason: string;
	needs: string[];
	sha: string | null;
	run: string | null;
};
export type TownEvent = {
	key: string;
	kind: string;
	role: Role;
	utc: string;
	task: string;
};
export type Action =
	| "approve"
	| "reject-plan"
	| "contract"
	| "start"
	| "integrate"
	| "verify"
	| "guardian"
	| "delivery";
export type Town = {
	idea?: {
		buildError?: string;
		retained?: ReturnType<typeof import("./form-build.ts").readRetainedForm>;
		history?: {
			round: number;
			sha: string;
			apiPassed: number;
			browserPassed: number;
			required: number;
		}[];
		testProfile?: string | null;
		build?: ReturnType<typeof import("./journal-verify.ts").reviewedBuild>;
		previewUrl?: string | null;
		baseline?: ReturnType<typeof import("./idea-baseline.ts").baselineView>;
		plan: import("./idea-plan.ts").IdeaPlan;
		decision: import("./idea-plan.ts").IdeaDecision;
	};
	release?: {
		artifact: string | null;
		decision: string;
		preview: string | null;
		restored: { from: string; sha: string; pipeline: number } | null;
	};
	change?: {
		from: number;
		task: string;
		instruction: string;
		impact: {
			affected: string[];
			retain: string[];
			tests: { task: string; test: string; cases: string }[];
			pipeline: string[];
		};
		previousTasks: { id: string; status: string; run: string | null }[];
	} | null;
	id: string;
	name: string;
	brief: string;
	revision: number;
	digest: string;
	contract: string | null;
	interface?: unknown;
	mode: "MOCK" | "LOCAL_QWEN";
	archive: boolean;
	approved: boolean;
	actions: Action[];
	busy: string;
	error: string;
	tasks: Task[];
	events: TownEvent[];
	sha: string | null;
};
export type Frame = { epoch: string; cursor: number; town: Town };
export function accepts(
	previous: Frame | null,
	next: Frame,
	newConnection: boolean,
) {
	return (
		Number.isSafeInteger(next.cursor) &&
		next.cursor > 0 &&
		(!previous ||
			(next.epoch === previous.epoch
				? next.cursor > previous.cursor
				: newConnection))
	);
}
export function activity(
	t: Town,
	role: Role,
	connected: boolean,
	paused: boolean,
) {
	if (!connected) return "Disconnected";
	if (paused) return "Paused";
	if (role === "captain" && t.idea)
		return t.idea.decision === "pending" ? "Approval needed" : "Idle";
	if (role === "captain") return t.approved ? "Idle" : "Approval needed";
	if (role === "guardian")
		return ["guardian", "verify", "delivery"].includes(t.busy)
			? "Checking"
			: "Idle";
	const members = t.tasks.filter(
		(k) =>
			k.role === role || (role === "integration" && k.role === "connector"),
	);
	const task =
		members.find((x) =>
			["RUNNING", "GENERATING", "CHECKING", "BASELINE", "INTEGRATING"].includes(
				x.status,
			),
		) ?? members[0];
	if (!task) return "Idle";
	const names: Record<string, string> = {
		ENROLLED: "Assigned",
		RUNNING: "Assigned",
		GENERATING: "Coding",
		CHECKING: "Testing",
		BASELINE: "Testing",
		INTEGRATING: "Merging",
		BLOCKED: "Blocked",
		FAILED: "Failed",
		CANCELLED: "Cancelled",
		CANCELLING: "Stopping",
		NEEDS_ATTENTION: "Unknown",
		REVIEW: "Handoff",
		RETRY: "Repairing",
		STALE: "Stale",
	};
	return (
		names[task.status] ??
		(task.status === "PENDING" && task.reason ? "Waiting" : "Idle")
	);
}
