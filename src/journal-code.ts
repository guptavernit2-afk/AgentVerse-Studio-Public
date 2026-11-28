import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { sha256, git } from "./fixture.ts";
import { localCompletion, weightsHash } from "./local-process.ts";

export const files = [
	"server/rainjournal.js",
	"server.mjs",
	"client/rainjournal.html",
	"client/rainjournal.js",
	"client/rainjournal.css",
] as const;
export type AppFile = (typeof files)[number];
export const profile = {
	profile: "node-http-sqlite-v1" as const,
	files: [...files],
	connector: "server.mjs",
	checks: [],
};
const contract =
	"Rain Journal is a local dated rainfall notebook. Node 26, built-in SQLite only. Common interface: GET /api/entries?asOf=YYYY-MM-DD responds 200 with JSON {entries:[{date,rainfallMm}],total:number}. Entries contains ALL dates. Total includes the selected UTC calendar date and the preceding six dates, excludes earlier and future dates. POST /api/entries accepts JSON {date,rainfallMm}; 201 on valid data and 400 with {error:string} on validation failure. Do not clear earlier readings. Serve / and /client/rainjournal.html, /client/rainjournal.js, /client/rainjournal.css. All assets local. No external dependencies.";
const prompts: Record<AppFile, string> = {
	"server/rainjournal.js":
		"Write this ES module, which is ONLY the database layer. Import DatabaseSync from node:sqlite and path.join. Open one DatabaseSync at join(process.env.STUDIO_DATA || '.', 'rainfall.sqlite'); create RainfallEntry with integer primary key, date TEXT NOT NULL and rainfallMm REAL NOT NULL CHECK(rainfallMm >= 0). Export exactly two functions: addEntry(date,rainfallMm) validates date and nonnegative finite number (zero allowed) before prepared INSERT, throwing Error on invalid. readJournal(asOf) validates asOf, returns {entries,total} using prepared SQL queries. Validate ISO dates strictly via regex plus Date UTC round-trip, guard invalid dates. List all entries newest first and preserve multiple same-day measurements. For total use COALESCE(SUM(rainfallMm),0) and SQL date(?, '-6 days') through ? inclusive. User strings are SQL bindings. No HTTP, examples or test code.",
	"server.mjs":
		"Write the HTTP entry module. Import {addEntry,readJournal} from './server/rainjournal.js', and node:http, node:fs. Listen on 127.0.0.1, process.env.PORT || 3000. In a single async request handler match exact paths. Serve GET / (needed for health) and the three exact client assets; map explicitly to fixed relative files with correct MIME types. Do not serve any other filesystem paths. GET /api/entries uses asOf or today's ISO date. POST /api/entries requires application/json; collect at most 8192 UTF8 bytes, parse, call addEntry(date,rainfallMm), return 201 JSON. For invalid input return 400 JSON {error:message}, including negative values. Unknown routes 404. Never eval or execute commands. Use small readable helper for JSON responses. Output only complete file.",
	"client/rainjournal.html":
		"Create an accessible, elegant rainfall field notebook, HTML only. Use external /client/rainjournal.css and a deferred external /client/rainjournal.js, no inline script/style or assets. Name Rain Journal. A header and two main regions: entry form and recorded observations. Have form id=reading-form novalidate; label calendar date input type=date id=date data-testid=date, label rainfall input type=number step=any id=measurement data-testid=measurement; submit button data-testid=record. Error message data-testid=error id=error hidden role=alert. Separate date input type=date id=as-of data-testid=as-of labelled 'Total through'; visible prominent numeric output id=total data-testid=total initially 0, label its millimeters outside the output. An always-visible region id=entries data-testid=entries (even when empty), initially with an empty state. Semantic accessible headings, no dummy data. Keep the layout clear with a restrained weather-station style.",
	"client/rainjournal.js":
		"Browser vanilla JS. DOM contract IDs date, measurement, reading-form, error, as-of, total, entries. Initialize both date inputs to local today's YYYY-MM-DD. List ALL entries from GET endpoint, write every row using createElement and textContent only. Each row has data-testid='entry', visible exact ISO date and an inner span data-testid='amount' with its number plus ' mm'. Show an empty message when no rows. Total element displays number only in mm. On submit prevent default; validate nonempty date and finite nonnegative rainfall (blank invalid, zero valid). For negative show visible #error with wording 'Rainfall must be nonnegative.' and no POST. Send JSON POST and await it, refresh list and total promptly. Show server errors. As-of input change refreshes total and list; keep entries from all dates, use the selected asOf in GET. Handle overlapping refreshes so stale responses do not replace newer ones. Use absolute API paths. Do not insert HTML; no fake values. Output complete code.",
	"client/rainjournal.css":
		"Write restrained, polished responsive CSS for Rain Journal weather field notebook. Style actual semantic HTML and IDs provided. Light warm paper, deep navy ink, teal rain marks, a readable large tabular total, a subtle ruled observation list. Use system fonts only, section layouts at wide widths, stack on mobile. Keep inputs >=44px tall, labels readable and visible focus. [hidden] always display none. Date and amount in observation rows aligned. Region #entries visible even empty. Keep CSS compact; no external imports.",
};
export function generatedSource(raw: string) {
	const trimmed = raw.trim();
	const fenced = [
		...trimmed.matchAll(/^```[^\r\n]*\r?\n([\s\S]*?)^```[ \t]*$/gm),
	];
	if (fenced.length > 1 || (!fenced.length && trimmed.includes("```")))
		throw Error("Incomplete or ambiguous source");
	const source = (fenced[0]?.[1] ?? trimmed).trimEnd() + "\n";
	if (!source.trim() || Buffer.byteLength(source) > 60000)
		throw Error("Invalid source length");
	return source;
}
export async function writeJournalFile(
	candidate: string,
	dir: string,
	file: AppFile,
	brief: string,
	signal: AbortSignal,
	feedback = "",
) {
	const role = file.startsWith("client/") ? "frontend" : "backend";
	const system =
		"You are the " +
		role +
		" coding agent. Produce only one complete working source file. No explanation, ellipses or example usage.";
	let context =
		"Approved requirements: " +
		brief +
		"\nInterface: " +
		contract +
		"\nYour file: " +
		file +
		"\n" +
		prompts[file];
	if (file === "client/rainjournal.css" || file === "client/rainjournal.js")
		context +=
			"\nThe actual HTML:\n" +
			readFileSync(join(candidate, "client/rainjournal.html"), "utf8");
	if (feedback)
		context = "Project: Rain Journal. File: " + file + "\n" + feedback;
	mkdirSync(dir, { recursive: true });
	writeFileSync(join(dir, "prompt.txt"), system + "\n" + context, {
		flag: "wx",
	});
	const answer = await localCompletion(
		system,
		context,
		dir,
		signal,
		undefined,
		true,
	);
	writeFileSync(join(dir, "response.txt"), answer.raw, { flag: "wx" });
	const source = generatedSource(answer.raw);
	mkdirSync(dirname(join(candidate, file)), { recursive: true });
	writeFileSync(join(candidate, file), source);
	const receipt = {
		role,
		file,
		runtime: answer.runtime,
		model: weightsHash,
		promptHash: sha256(system + "\n" + context),
		responseHash: sha256(answer.raw),
		sourceHash: sha256(source),
		durationMs: answer.durationMs,
	};
	writeFileSync(join(dir, "receipt.json"), JSON.stringify(receipt, null, 2));
	git(candidate, "add", "--", file);
	if (git(candidate, "diff", "--cached", "--name-only").trim())
		git(
			candidate,
			"commit",
			"-qm",
			role + " agent: " + (feedback ? "repair " : "implement ") + file,
		);
	return { ...receipt, commit: git(candidate, "rev-parse", "HEAD").trim() };
}
