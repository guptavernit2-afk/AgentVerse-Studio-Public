export type MockEvent =
	| { mode: "MOCK"; type: "attempt.started" }
	| { mode: "MOCK"; type: "tool.started"; tool: "fixture.patch" }
	| { mode: "MOCK"; type: "tool.finished"; tool: "fixture.patch" }
	| { mode: "MOCK"; type: "attempt.completed" };

export function parseMockEvent(value: unknown): MockEvent {
	if (
		!value ||
		typeof value !== "object" ||
		!("mode" in value) ||
		value.mode !== "MOCK" ||
		!("type" in value)
	) {
		throw new Error("Invalid MOCK event envelope");
	}
	const keys = Object.keys(value).length;
	switch (value.type) {
		case "attempt.started":
		case "attempt.completed":
			if (keys === 2) return { mode: "MOCK", type: value.type };
			break;
		case "tool.started":
		case "tool.finished":
			if (keys === 3 && "tool" in value && value.tool === "fixture.patch") {
				return { mode: "MOCK", type: value.type, tool: value.tool };
			}
			break;
	}
	throw new Error("Unsupported MOCK observation");
}
