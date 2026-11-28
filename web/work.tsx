import { useState } from "react";
import { downloadZip } from "./download.ts";
import type { Frame } from "../src/town-types.ts";
import type { RevisionInfo } from "../src/steering.ts";
import type { MergedProof } from "../src/contracts.ts";
type Impact = RevisionInfo["impact"] & { signature: string; next: number };
export function WorkPanel({
	frame,
	release,
	online,
	onReviewPlan,
}: {
	frame: Frame;
	release: boolean;
	online: boolean;
	onReviewPlan: () => void;
}) {
	const t = frame.town,
		workers = t.tasks.filter((x) => x.file),
		[selected, select] = useState(workers[0]?.id ?? ""),
		worker = workers.find((x) => x.id === selected);
	const [role, setRole] = useState(worker?.role ?? "backend"),
		[instruction, write] = useState(""),
		[args, input] = useState("[]"),
		[expected, outputs] = useState("[]"),
		[impact, show] = useState<Impact | null>(null),
		[pending, setPending] = useState(""),
		[error, fail] = useState(""),
		[results, setResults] = useState<MergedProof | null>(null);
	const r = t.release;
	async function act(op: string) {
		if (!online) return;
		setPending(op);
		fail("");
		try {
			const body: Record<string, unknown> = {
				epoch: frame.epoch,
				digest: t.digest,
				contract: t.contract,
				sha: t.sha,
				artifact: r?.artifact ?? null,
				task: selected,
			};
			if (op === "impact" || op === "revise") {
				body.change = {
					task: selected,
					role,
					instruction,
					args: JSON.parse(args),
					expected: JSON.parse(expected),
				};
				if (op === "revise") body.signature = impact?.signature;
			}
			if (op === "export")
				return await downloadZip("/api/work/export", body, t.sha);
			const response = await fetch("/api/work/" + op, {
				method: "POST",
				headers: { "X-Town": "1", "Content-Type": "application/json" },
				body: JSON.stringify(body),
			});
			if (!response.ok) throw Error(String(await response.json()));
			const data = await response.json();
			if (op === "impact") show(data);
			if (op === "results") setResults(data);
		} catch (e) {
			fail(e instanceof Error ? e.message : String(e));
		} finally {
			setPending("");
		}
	}
	const button = (op: string, label: string, disabled = false) => (
		<button
			type="button"
			className="action"
			disabled={!online || disabled || (!!pending && op !== "stop-preview")}
			onClick={() => void act(op)}
		>
			{label}
		</button>
	);
	return (
		<section className="project-form">
			<fieldset disabled={!online}>
				{release ? (
					<>
						<h3>Delivery checkpoint</h3>
						<code className="wrap">{t.sha ?? "Awaiting integration"}</code>
						{!r?.artifact ? (
							<p>
								Run the proof checks, request Guardian review and check delivery
								to open this checkpoint.
							</p>
						) : (
							<>
								<p>
									Revision {t.revision} · Owner decision: {r.decision}
								</p>
								<div className="actions">
									{button("results", "Show executed tests")}
									{button(
										"preview",
										"Start isolated preview",
										!!r.preview || r.decision === "rejected" || !!t.busy,
									)}
									{(r.preview ||
										t.busy === "preview" ||
										pending === "preview") &&
										button("stop-preview", "Stop preview")}
								</div>
								{r.preview && (
									<a href={r.preview} target="_blank" rel="noopener noreferrer">
										Open candidate preview ↗
									</a>
								)}
								{results && (
									<section>
										<h3>Executed at {results.sha.slice(0, 9)}</h3>
										{results.http && (
											<details>
												<summary>
													HTTP application · {results.http.cases.length} checks
												</summary>
												<pre>{JSON.stringify(results.http.cases, null, 2)}</pre>
											</details>
										)}
										{results.components.map(({ task, proof }) => (
											<details key={task}>
												<summary>
													{task} · {proof.native.counts.pass} native tests,{" "}
													{proof.oracle.assertions.length} protected examples
												</summary>
												<pre>
													{JSON.stringify(proof.oracle.assertions, null, 2)}
												</pre>
											</details>
										))}
										<details>
											<summary>
												Integration · {results.pipeline.cases.length} executions
											</summary>
											<pre>
												{JSON.stringify(results.pipeline.cases, null, 2)}
											</pre>
										</details>
									</section>
								)}
								<div className="actions">
									{button(
										"accept",
										"Approve delivery",
										r.decision === "approved",
									)}
									{button(
										"reject",
										"Reject delivery",
										r.decision === "rejected",
									)}
								</div>
								{r.decision === "approved" && (
									<div className="actions">
										{button("export", "Download verified ZIP")}
										{button(
											"restore",
											"Restore and recheck checkpoint",
											!!t.busy,
										)}
									</div>
								)}
								{r.restored && (
									<p>
										Restored candidate{" "}
										<code className="wrap">{r.restored.sha}</code> passed its
										component tests and {r.restored.pipeline} integration
										executions.
									</p>
								)}
							</>
						)}
					</>
				) : (
					<>
						<h3>Worker assignment</h3>
						<label>
							Task
							<select
								aria-label="Task"
								value={selected}
								onChange={(e) => {
									select(e.target.value);
									write("");
									input("[]");
									outputs("[]");
									setRole(
										workers.find((x) => x.id === e.target.value)?.role ??
											"backend",
									);
									show(null);
								}}
							>
								{workers.map((w) => (
									<option key={w.id} value={w.id}>
										{w.file}
									</option>
								))}
							</select>
						</label>
						<div className="actions">
							{worker?.status === "PENDING" &&
								button(
									"start-one",
									"Start selected worker",
									!!t.busy || !t.approved,
								)}
							{worker &&
								[
									"PENDING",
									"RUNNING",
									"ENROLLED",
									"BASELINE",
									"GENERATING",
									"CHECKING",
								].includes(worker.status) &&
								button("cancel", "Cancel selected worker", !t.approved)}
							{worker &&
								["FAILED", "CANCELLED"].includes(worker.status) &&
								button("retry", "Retry selected worker", !!t.busy)}
						</div>
						{t.change && (
							<section>
								<h3>Revision {t.revision} changes</h3>
								<p>{t.change.instruction}</p>
								{!t.approved && (
									<button
										type="button"
										className="action"
										onClick={onReviewPlan}
									>
										Review revised plan
									</button>
								)}
								{t.change.previousTasks.map((x) => (
									<p key={x.id}>
										<code>{x.id}</code> · revision {t.change?.from}: {x.status}
										{x.run &&
										t.tasks.some(
											(task) => task.id === x.id && task.run === x.run,
										)
											? " · candidate reused in this revision"
											: ""}
									</p>
								))}
							</section>
						)}
						<h3>Change requirement</h3>
						<label>
							Assigned role
							<select
								aria-label="Assigned role"
								value={role}
								onChange={(e) => {
									setRole(e.target.value as typeof role);
									show(null);
								}}
							>
								<option value="frontend">Frontend</option>
								<option value="backend">Backend</option>
							</select>
						</label>
						<label>
							Instruction for the next worker turn
							<textarea
								rows={3}
								maxLength={280}
								value={instruction}
								onChange={(e) => {
									write(e.target.value);
									show(null);
								}}
							/>
						</label>
						<label>
							Pipeline input arguments (JSON)
							<input
								value={args}
								onChange={(e) => {
									input(e.target.value);
									show(null);
								}}
							/>
						</label>
						<label>
							Expected stage outputs (JSON)
							<input
								value={expected}
								onChange={(e) => {
									outputs(e.target.value);
									show(null);
								}}
							/>
						</label>
						{button(
							"impact",
							"Review impact",
							!t.approved || !t.contract || instruction.trim().length < 8,
						)}
						{impact && (
							<section>
								<h3>Proposed revision {impact.next}</h3>
								<p>
									Changed task and downstream work: {impact.affected.join(", ")}
									.
								</p>
								{impact.retain.length > 0 && (
									<p>
										Eligible for reuse after approval:{" "}
										{impact.retain.join(", ")} (completed independent
										candidates).
									</p>
								)}
								<p>
									Applying fences the old revision. The scoped instruction waits
									for a newly approved worker turn.
								</p>
								<h4>Checks to rerun on the merged commit</h4>
								{impact.tests.map((test) => (
									<p key={test.task}>
										<code>{test.test}</code> and {test.cases}
									</p>
								))}
								<p>Integration examples: {impact.pipeline.join(", ")}.</p>
								<div className="actions">
									{button("revise", "Apply revision for approval")}
									<button
										type="button"
										className="action"
										onClick={() => show(null)}
									>
										Discard proposal
									</button>
								</div>
							</section>
						)}
					</>
				)}
			</fieldset>
			{pending && (
				<output>
					{pending === "restore"
						? "Restoring a separate candidate and rerunning checks…"
						: "Working…"}
				</output>
			)}
			{error && <p role="alert">{error}</p>}
		</section>
	);
}
