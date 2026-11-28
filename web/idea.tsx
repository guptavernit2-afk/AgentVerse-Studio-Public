import { useState } from "react";
import {
	CheckCircle2,
	Download,
	ExternalLink,
	MonitorPlay,
} from "lucide-react";
import type { Town } from "../src/town-types.ts";
export function IdeaReview({
	idea,
	brief,
	disabled,
	decide,
	revise,
	baseline,
	preview,
	build,
	download,
	reviseBrief,
	activity,
}: {
	activity: string;
	build: () => Promise<void>;
	download: () => Promise<void>;
	reviseBrief: (idea: string) => Promise<void>;
	idea: NonNullable<Town["idea"]>;
	brief: string;
	baseline: () => Promise<void>;
	preview: () => Promise<void>;
	revise: (records: string[], file: string, goal: string) => Promise<void>;
	disabled: boolean;
	decide: (action: "approve" | "reject-plan") => void;
}) {
	const { plan, decision } = idea;
	const [editing, edit] = useState(false);
	const [file, select] = useState(
		plan.tasks.find((t) => t.role === "frontend")?.file ??
			plan.tasks[0]?.file ??
			"",
	);
	const [saving, save] = useState(false);
	const [failure, fail] = useState("");
	const name = plan.form ? plan.title : "Rain Journal";
	async function submit(work: () => Promise<void>) {
		save(true);
		fail("");
		try {
			await work();
		} catch (err) {
			fail(err instanceof Error ? err.message : "Request failed");
		} finally {
			save(false);
		}
	}
	return (
		<section className="project-form" aria-label="Captain idea plan">
			<h3 className="project-name">{plan.title}</h3>
			{plan.form && decision === "approved" && !idea.build && (
				<div>
					{idea.retained && (
						<section aria-label="Retained candidate">
							<h4>Best tested version · incomplete</h4>
							<p>
								Round {idea.retained.round} · <code>{idea.retained.sha}</code> ·{" "}
								{idea.retained.apiPassed}/{idea.retained.required} API checks
								passed · {idea.retained.browserPassed}/{idea.retained.required}{" "}
								browser checks passed
							</p>
							<details>
								<summary>Retained diff</summary>
								<pre>{idea.retained.patch}</pre>
							</details>
						</section>
					)}
					<button
						className="primary"
						type="button"
						disabled={disabled || saving}
						onClick={() => void submit(build)}
					>
						Build
					</button>
					{activity && <output>{activity}</output>}
					{(failure || idea.buildError) && (
						<p role="alert">{failure || idea.buildError}</p>
					)}
				</div>
			)}
			{!idea.build && <p>{brief}</p>}
			{idea.build && (
				<section className="build-result" aria-label={"Tested " + name}>
					<h4>
						<CheckCircle2 size={18} /> Tested build
					</h4>
					<p>
						{idea.build.passed} of {idea.build.tests} acceptance tests passed
					</p>
					<code className="revision">{idea.build.sha}</code>
					<div className="actions delivery-actions">
						{idea.previewUrl ? (
							<a
								className="primary"
								href={idea.previewUrl}
								target="_blank"
								rel="noreferrer"
							>
								<ExternalLink size={15} /> Open {name} preview
							</a>
						) : (
							<button
								className="primary"
								type="button"
								disabled={disabled || saving}
								onClick={() => void submit(preview)}
							>
								<MonitorPlay size={16} /> Start tested preview
							</button>
						)}
						{plan.form && decision === "approved" && (
							<button
								className="secondary"
								type="button"
								disabled={disabled || saving}
								onClick={() => void submit(download)}
							>
								<Download size={15} /> Download tested app (.zip)
							</button>
						)}
					</div>
					{failure && <p role="alert">{failure}</p>}
					<details>
						<summary>Tested diff</summary>
						<pre>{idea.build.patch}</pre>
					</details>
					{!!idea.history?.length && (
						<details>
							<summary>Build attempts ({idea.history.length})</summary>
							<ol>
								{idea.history.map((attempt) => (
									<li key={attempt.round}>
										<code>{attempt.sha.slice(0, 12)}</code> ·{" "}
										{attempt.apiPassed}/{attempt.required} API checks passed ·{" "}
										{attempt.browserPassed}/{attempt.required} browser checks
										passed
									</li>
								))}
							</ol>
						</details>
					)}
				</section>
			)}
			{idea.build && (
				<details>
					<summary>Original brief</summary>
					<p>{brief}</p>
				</details>
			)}
			<h4>Screens and actions</h4>
			<ul>
				{plan.screens.map((s, i) => (
					<li key={String(i) + s}>{s}</li>
				))}
			</ul>
			<h4>Stored data</h4>
			<ul>
				{plan.data.map((s, i) => (
					<li key={String(i) + s}>{s}</li>
				))}
			</ul>
			<h4>Acceptance examples</h4>
			{plan.examples.map((e) => (
				<p key={JSON.stringify([e.when, e.expect])}>
					{e.rule && (
						<small>
							{e.rule}
							<br />
						</small>
					)}
					<b>{e.when}</b>
					<br />
					{e.expect}
				</p>
			))}
			<details>
				<summary>Proposed files and assignments</summary>
				<ol>
					{plan.tasks.map((t) => (
						<li key={t.file}>
							<b>
								{t.role} · {t.file}
							</b>
							<p>{t.goal}</p>
							<small>
								{t.after.length
									? "After task " + t.after.join(", ")
									: "Independent task"}
							</small>
						</li>
					))}
				</ol>
			</details>
			<p aria-live="polite">
				{decision === "pending"
					? "Awaiting your plan decision."
					: decision === "approved"
						? "Plan approved."
						: "Plan rejected."}
			</p>
			{plan.form && (
				<p>
					The workers own the operation module and HTML page. The workbench
					supplies the HTTP server, browser script and stylesheet. Build checks
					the approved examples through the API and browser
					{plan.form.persistent
						? ", restarting the server between API steps"
						: ""}
					.
				</p>
			)}
			{decision === "approved" &&
				!plan.form &&
				!idea.testProfile &&
				!idea.baseline && (
					<p>
						Baseline test generation currently supports dated measurement
						journals.
					</p>
				)}
			{decision === "approved" &&
				(idea.testProfile || idea.baseline) &&
				(idea.baseline ? (
					<section aria-label="Acceptance test results">
						<h4>Fresh repository baseline</h4>
						<p>
							{idea.baseline.failed} of {idea.baseline.tests} tests failed. The
							planned page returned HTTP 404 before any UI assertions ran.
						</p>
						<code>{idea.baseline.entry}</code>
						<ol>
							{idea.baseline.cases.map((c) => (
								<li key={c.kind}>
									<strong>{c.name}</strong>
									<p>{c.requirement}</p>
									<small>
										{c.date}
										{c.values.length ? " · " + c.values.join(", ") + " mm" : ""}
										{c.kind === "open"
											? ""
											: " · expected total " + c.expected + " mm"}
									</small>
								</li>
							))}
						</ol>
						<details>
							<summary>Generated test source</summary>
							<pre>{idea.baseline.source}</pre>
						</details>
						<p>
							Test SHA-256 <code>{idea.baseline.suiteHash}</code>
						</p>
					</section>
				) : (
					<div>
						<button
							type="button"
							disabled={disabled || saving}
							onClick={async () => {
								save(true);
								fail("");
								try {
									await baseline();
								} catch (err) {
									fail(err instanceof Error ? err.message : "Test run failed");
								} finally {
									save(false);
								}
							}}
						>
							{saving
								? "Running acceptance tests…"
								: "Generate and run baseline tests"}
						</button>
						{failure && <p role="alert">{failure}</p>}
					</div>
				))}
			{decision === "pending" && editing && plan.form && (
				<form
					onSubmit={(e) => {
						e.preventDefault();
						const task = String(new FormData(e.currentTarget).get("task"));
						void submit(() => reviseBrief(task));
					}}
				>
					<label>
						Revised app brief
						<textarea
							required
							minLength={10}
							maxLength={1200}
							rows={7}
							name="task"
							defaultValue={brief}
						/>
					</label>
					<button disabled={disabled || saving} type="submit">
						Request revised plan
					</button>
					<button disabled={saving} type="button" onClick={() => edit(false)}>
						Cancel edit
					</button>
					{failure && <p role="alert">{failure}</p>}
				</form>
			)}
			{decision === "pending" && editing && !plan.form && (
				<form
					onSubmit={async (e) => {
						e.preventDefault();
						const data = new FormData(e.currentTarget);
						save(true);
						fail("");
						try {
							await revise(
								String(data.get("records"))
									.split(/\r?\n/)
									.map((r) => r.trim())
									.filter(Boolean),
								file,
								String(data.get("goal")),
							);
							edit(false);
						} catch (err) {
							fail(err instanceof Error ? err.message : "Revision failed");
						} finally {
							save(false);
						}
					}}
				>
					<label>
						Record types and fields
						<textarea
							required
							name="records"
							defaultValue={plan.data.join("\n")}
						/>
					</label>
					<label>
						Task to revise
						<select value={file} onChange={(e) => select(e.target.value)}>
							{plan.tasks.map((t) => (
								<option key={t.file}>{t.file}</option>
							))}
						</select>
					</label>
					<label>
						Task description
						<textarea
							key={file}
							required
							name="goal"
							maxLength={420}
							defaultValue={plan.tasks.find((t) => t.file === file)?.goal}
						/>
					</label>
					{failure && <p role="alert">{failure}</p>}
					<button type="submit" disabled={disabled || saving}>
						Save revised plan
					</button>
					<button type="button" disabled={saving} onClick={() => edit(false)}>
						Cancel edit
					</button>
				</form>
			)}
			{decision === "pending" && !editing && (
				<div className="actions">
					<button type="button" disabled={disabled} onClick={() => edit(true)}>
						Edit plan
					</button>
					<button
						type="button"
						className="primary"
						disabled={disabled}
						onClick={() => decide("approve")}
					>
						Approve idea plan
					</button>
					<button
						type="button"
						className="action"
						disabled={disabled}
						onClick={() => decide("reject-plan")}
					>
						Reject idea plan
					</button>
				</div>
			)}
		</section>
	);
}
