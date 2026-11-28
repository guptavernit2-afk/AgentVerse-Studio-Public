import { useEffect, useRef, useState, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import {
	Map as MapIcon,
	Layers3,
	Activity,
	Inbox,
	Settings2,
	ArrowUpRight,
	ChevronRight,
	Radio,
	Play,
	Pause,
	RotateCcw,
	Users,
	Flag,
	GitBranch,
	ShieldCheck,
	X,
	Eye,
	Anchor,
	SquareTerminal,
	PanelRightOpen,
	FolderPlus,
} from "lucide-react";
import { WorkPanel } from "./work.tsx";
import { IdeaReview } from "./idea.tsx";
import { downloadZip } from "./download.ts";
import { ProjectForm } from "./project.tsx";
import { TownMap, Portrait } from "./map.tsx";
import {
	activity,
	accepts,
	stations,
	type Frame,
	type Town,
} from "../src/town-types.ts";
const names: Record<string, string> = {
	approve: "Approve plan",
	contract: "Review interface",
	start: "Dispatch workers",
	integrate: "Integrate candidates",
	verify: "Run proof checks",
	guardian: "Request Guardian review",
	delivery: "Check delivery",
	practice: "New practice mission",
	local: "New local coding mission",
};
const title = (s: string) =>
	s
		.toLowerCase()
		.replaceAll("_", " ")
		.replace(/^./, (c) => c.toUpperCase());
const time = (utc: string) =>
	new Date(utc).toLocaleTimeString(undefined, {
		hour: "2-digit",
		minute: "2-digit",
		second: "2-digit",
		hour12: false,
	});
async function api(path: string, body?: unknown) {
	const r = await fetch(
			path,
			body === undefined
				? {}
				: {
						method: "POST",
						headers: { "X-Town": "1", "Content-Type": "application/json" },
						body: JSON.stringify(body),
					},
		),
		v = await r.json();
	if (!r.ok) throw Error(typeof v === "string" ? v : "Request failed");
	return v;
}
type ProofView = {
	covered: number;
	required: number;
	sha: string;
	artifact: string | null;
	guardian: { verdict: string; finding: string } | null;
	criteria: {
		id: string;
		criterion: string;
		status: string;
		commit: string;
		check: unknown;
	}[];
};
type Detail = { sha?: string; diff?: string; tests?: unknown };
function App() {
	const [frame, setFrame] = useState<Frame | null>(null),
		[online, connect] = useState(false),
		[tab, setTab] = useState("Town"),
		[drawer, open] = useState(""),
		[msg, error] = useState(""),
		[paused, pause] = useState(false),
		[frozen, freeze] = useState<Frame | null>(null),
		[reduced, motion] = useState(
			() =>
				localStorage.getItem("motion") === "reduce" ||
				matchMedia("(prefers-reduced-motion: reduce)").matches,
		),
		[detail, inspect] = useState<Detail | null>(null),
		[proof, showProof] = useState<ProofView | null>(null),
		[pending, submitting] = useState(false),
		[replay, setReplay] = useState<number | null>(null);
	const dialog = useRef<HTMLDialogElement>(null),
		request = useRef(0),
		latest = useRef<Frame | null>(null),
		focus = useRef<HTMLElement | null>(null);
	useEffect(() => {
		let dead = false,
			socket: WebSocket | undefined,
			timer: ReturnType<typeof setTimeout>;
		async function attach() {
			try {
				await api("/session", {});
				if (dead) return;
				socket = new WebSocket("ws://" + location.host + "/events");
				let first = true;
				socket.onmessage = (e) => {
					if (dead) return;
					const f: Frame = JSON.parse(e.data);
					connect(true);
					if (accepts(latest.current, f, first)) {
						if (latest.current?.epoch !== f.epoch) {
							pause(false);
							setReplay(null);
							open(
								(f.town.idea && (latest.current || !f.town.idea.build)) ||
									(latest.current &&
										!f.town.approved &&
										f.town.mode === "LOCAL_QWEN")
									? "captain"
									: "",
							);
							setTab("Town");
						}
						latest.current = f;
						setFrame(f);
					}
					first = false;
				};
				socket.onclose = () => {
					if (dead) return;
					connect(false);
					timer = setTimeout(attach, 650);
				};
			} catch {
				if (!dead) {
					connect(false);
					timer = setTimeout(attach, 1100);
				}
			}
		}
		void attach();
		return () => {
			dead = true;
			clearTimeout(timer);
			socket?.close();
		};
	}, []);
	const curr = paused && frozen ? frozen : frame,
		base = curr?.town;
	useEffect(() => {
		if (replay === null || !base || paused || !online) return;
		const timer = setTimeout(
			() => setReplay(replay >= base.events.length ? null : replay + 1),
			1400,
		);
		return () => clearTimeout(timer);
	}, [replay, base, paused, online]);
	const town: Town | undefined =
		base?.archive && replay !== null
			? {
					...base,
					events: base.events.slice(0, replay),
					tasks: base.tasks.map((t) => ({
						...t,
						status:
							base.events
								.slice(0, replay)
								.filter((e) => e.task === t.id)
								.at(-1)?.kind === "LEASE_RESERVED"
								? "RUNNING"
								: base.events.slice(0, replay).some((e) => e.task === t.id)
									? "REVIEW"
									: "PENDING",
					})),
				}
			: base;
	function togglePause() {
		if (!paused) freeze(frame);
		pause(!paused);
	}
	function view(which: string) {
		error("");
		inspect(null);
		showProof(null);
		open(which);
		setTab(
			which === "proof"
				? "Evidence"
				: which === "missions"
					? "Missions"
					: which === "inbox"
						? "Inbox"
						: "Town",
		);
	}
	function close() {
		request.current++;
		open("");
		setTab("Town");
		error("");
	}
	useEffect(() => {
		if (drawer) {
			if (!dialog.current?.open) {
				focus.current = document.activeElement as HTMLElement;
				dialog.current?.showModal();
			}
		} else {
			dialog.current?.close();
			focus.current?.focus();
		}
	}, [drawer]);
	useEffect(() => {
		const serial = ++request.current;
		if (!drawer || !base) return;
		const task = base.tasks.find(
			(t) => t.role === drawer || "task:" + t.id === drawer,
		);
		const path =
			drawer === "proof" || drawer === "guardian"
				? "/api/proof"
				: task
					? "/api/task/" + encodeURIComponent(task.id)
					: null;
		if (!path) return;
		void api(path)
			.then((v) => {
				if (request.current === serial) {
					error("");
					if (path === "/api/proof") showProof(v);
					else inspect(v);
				}
			})
			.catch((e) => {
				if (request.current === serial) error(e.message);
			});
	}, [drawer, base]);
	async function command(action: string) {
		if (!frame || !online || paused || pending) return;
		submitting(true);
		error("");
		try {
			await api("/api/command", {
				action,
				digest: frame.town.digest,
				contract: frame.town.contract,
				epoch: frame.epoch,
			});
		} catch (e) {
			error(String(e));
		} finally {
			submitting(false);
		}
	}
	const station = stations.find((s) => s.role === drawer),
		tasks =
			base?.tasks.filter(
				(t) => t.role === drawer || drawer === "task:" + t.id,
			) ?? [],
		sel = tasks[0];
	const motionLabel = reduced ? "Reduced motion" : "Full motion";
	const button = (a: string) => (
		<button
			type="button"
			className="action"
			key={a}
			disabled={!online || pending || paused}
			onClick={() => void command(a)}
		>
			{a === "contract"
				? town?.contract
					? "Approve interface"
					: "Prepare interface"
				: (names[a] ?? a)}
			<ChevronRight size={14} />
		</button>
	);
	const selected =
		drawer === "steer"
			? "Steer workers"
			: drawer === "release"
				? "Preview and export"
				: drawer === "project"
					? "New project"
					: drawer === "settings"
						? "Preferences"
						: drawer === "proof"
							? "Proof ledger"
							: drawer === "missions"
								? "Mission board"
								: drawer === "inbox"
									? "Approval inbox"
									: drawer === "timeline"
										? "Event log"
										: (station?.name ?? sel?.id ?? "Mission");
	let body: ReactNode = null;
	if (town) {
		if ((drawer === "steer" || drawer === "release") && frame)
			body = (
				<WorkPanel
					key={
						frame.town.digest +
						drawer +
						(drawer === "release"
							? (town.sha ?? "") + (town.release?.artifact ?? "")
							: "")
					}
					frame={frame}
					online={online && !paused}
					release={drawer === "release"}
					onReviewPlan={() => view("inbox")}
				/>
			);
		else if (drawer === "project" && frame)
			body = <ProjectForm frame={frame} online={online && !paused} api={api} />;
		else if (drawer === "settings")
			body = (
				<>
					<h3>Map preferences</h3>
					<button
						type="button"
						className="setting"
						onClick={() => {
							motion(!reduced);
							localStorage.setItem("motion", reduced ? "full" : "reduce");
						}}
					>
						<Eye /> {motionLabel}
						<span>Change</span>
					</button>
					<button type="button" className="setting" onClick={togglePause}>
						<Pause /> {paused ? "Resume observation" : "Pause observation"}
					</button>
					<h3>Runtime</h3>
					<p>Local CPU · $0 paid API budget</p>
					{town.archive && (
						<div className="actions">
							{button("local")}
							{button("practice")}
						</div>
					)}
				</>
			);
		else if (
			town.idea &&
			["inbox", "captain", "missions", "proof", "guardian"].includes(drawer)
		)
			body = (
				<IdeaReview
					key={town.digest}
					download={async () => {
						const sha = town.idea?.build?.sha;
						if (!frame || !sha) throw Error("Reconnect to the tested build");
						await downloadZip(
							"/api/work/form-export",
							{ epoch: frame.epoch, digest: town.digest, sha },
							sha,
						);
					}}
					build={async () => {
						if (frame)
							await api("/api/work/build", {
								epoch: frame.epoch,
								digest: town.digest,
							});
					}}
					reviseBrief={async (task) => {
						if (frame)
							await api("/api/project/revise", {
								epoch: frame.epoch,
								digest: town.digest,
								task,
							});
					}}
					activity={town.busy}
					preview={async () => {
						if (!frame) throw Error("Reconnect to the current plan");
						await api(
							town.idea?.plan.form
								? "/api/work/form-preview"
								: "/api/work/journal-preview",
							{
								epoch: frame.epoch,
								digest: town.digest,
							},
						);
					}}
					baseline={async () => {
						if (!frame) throw Error("Reconnect to the current plan");
						await api("/api/work/baseline", {
							epoch: frame.epoch,
							digest: town.digest,
						});
					}}
					revise={async (records, file, goal) => {
						if (!frame) throw Error("Reconnect to the current plan");
						await api("/api/project/revise", {
							epoch: frame.epoch,
							digest: town.digest,
							records,
							file,
							goal,
						});
					}}
					idea={town.idea}
					brief={town.brief}
					disabled={!online || paused || pending || !!town.busy}
					decide={(a) => void command(a)}
				/>
			);
		else if (drawer === "inbox" || drawer === "captain")
			body = (
				<>
					<h3>{town.approved ? "Plan approved" : "Plan awaiting approval"}</h3>
					<p>{town.brief}</p>
					{!town.archive && town.mode === "LOCAL_QWEN" && (
						<div className="actions">
							<button
								type="button"
								className="action"
								onClick={() => view("steer")}
							>
								Steer workers
							</button>
							<button
								type="button"
								className="action"
								onClick={() => view("release")}
							>
								Preview and export
							</button>
						</div>
					)}
					{town.change && (
						<p>
							Revision {town.revision}: {town.change.instruction}
						</p>
					)}
					<details open={!town.approved}>
						<summary>Plan and acceptance criteria</summary>
						{town.tasks.map((t) => (
							<p key={t.id}>
								<b>
									{t.role} · {t.file ?? t.id}
								</b>
								<br />
								{t.goal}
								<br />
								{t.criterion}
								<br />
								<small>
									{t.needs.length
										? "After " + t.needs.join(", ")
										: "Independent task"}
								</small>
							</p>
						))}
					</details>
					{town.interface != null && (
						<details>
							<summary>Proposed interface</summary>
							<pre>{JSON.stringify(town.interface, null, 2)}</pre>
						</details>
					)}
					<code>
						Revision {town.revision} · {town.digest.slice(0, 12)}
					</code>
					<p>
						{town.archive
							? "This is a recorded mission."
							: town.busy
								? title(town.busy) + " in progress"
								: town.actions.length
									? "Available actions"
									: "No pending approvals."}
					</p>
					<div className="actions">
						{town.actions.map(button)}
						{drawer === "inbox" &&
							!town.approved &&
							town.actions.includes("approve") &&
							frame && (
								<button
									type="button"
									className="action"
									disabled={!online || paused}
									onClick={() =>
										void api("/api/work/reject-plan", {
											epoch: frame.epoch,
											digest: town.digest,
											contract: town.contract,
											sha: town.sha,
											artifact: null,
										}).catch((e) => error(e.message))
									}
								>
									Reject plan
								</button>
							)}
						{town.sha && !town.archive && (
							<button
								type="button"
								className="action"
								onClick={() => view("integration")}
							>
								Review combined diff
							</button>
						)}
					</div>
					{town.archive && (
						<div className="actions">
							{button("local")}
							{button("practice")}
						</div>
					)}
				</>
			);
		else if (drawer === "missions")
			body = (
				<>
					<h3>{town.name}</h3>
					<p>{town.brief}</p>
					{town.tasks.map((t) => (
						<button
							type="button"
							className="taskcard"
							key={t.id}
							onClick={() => view("task:" + t.id)}
						>
							<span>
								{t.id} <small>{title(t.status)}</small>
							</span>
							<p>{t.criterion}</p>
							<code>
								{t.needs.length
									? "Depends on " + t.needs.join(" + ")
									: "Independent task"}
							</code>
						</button>
					))}
					<div className="actions">{town.actions.map(button)}</div>
				</>
			);
		else if (drawer === "timeline")
			body = (
				<div className="eventlist">
					{[...town.events].reverse().map((e) => (
						<p key={e.key}>
							<time>{time(e.utc)}</time> {title(e.kind)} <small>{e.task}</small>
						</p>
					))}
				</div>
			);
		else if (drawer === "proof" || drawer === "guardian")
			body = proof ? (
				<>
					<div className="proofstat">
						<ShieldCheck /> {proof.covered} / {proof.required} criteria covered
					</div>
					<code className="wrap">{proof.sha}</code>
					{proof.criteria.map((c) => (
						<article className="criterion" key={c.id}>
							<small>
								{c.id} · {c.status}
							</small>
							<p>{c.criterion}</p>
							<details>
								<summary>Check result</summary>
								<pre>{JSON.stringify(c.check, null, 2)}</pre>
							</details>
						</article>
					))}
					<h3>Guardian review</h3>
					<p>{proof.guardian?.finding ?? "Awaiting independent review."}</p>
				</>
			) : (
				<p>Evidence appears after integration and verification.</p>
			);
		else
			body = (
				<>
					{station && (
						<div className="agenthead">
							<span
								className="portrait"
								style={{ background: station.tone + "29" }}
							>
								<Portrait index={stations.indexOf(station)} />
							</span>
							<div>
								<b>{station.job}</b>
								<p>{station.place}</p>
							</div>
						</div>
					)}
					{tasks.map((t) => (
						<article key={t.id}>
							<small>
								{t.id} · {title(t.status)}
							</small>
							<h3>{t.goal}</h3>
							<p>{t.criterion}</p>
							{t.reason && <p>{t.reason}</p>}
							{tasks.length > 1 && (
								<button type="button" onClick={() => view("task:" + t.id)}>
									Inspect task
								</button>
							)}
						</article>
					))}
					{detail?.diff ? (
						<>
							<h3>Tested diff</h3>
							<code className="wrap">{detail.sha}</code>
							<pre className="diff">
								{detail.diff.split("\n").map((l, i) => (
									<span
										// biome-ignore lint/suspicious/noArrayIndexKey: line positions are stable for this immutable Git diff.
										key={i}
										className={
											l.startsWith("+")
												? "plus"
												: l.startsWith("-")
													? "minus"
													: ""
										}
									>
										{l}
										{"\n"}
									</span>
								))}
							</pre>
							<details>
								<summary>Test results</summary>
								<pre>{JSON.stringify(detail.tests, null, 2)}</pre>
							</details>
						</>
					) : (
						<p>No tested diff available for this task yet.</p>
					)}
				</>
			);
	}
	return (
		<>
			<header className="topbar">
				<a className="brand" href="/" aria-label="AgentVerse Studio home">
					<img src="/mark.svg" alt="" />
					<b>
						AgentVerse<span> Studio</span>
					</b>
				</a>
				<nav aria-label="Workspace">
					{[
						[MapIcon, "Town"],
						[Layers3, "Missions"],
						[ShieldCheck, "Evidence"],
						[Inbox, "Inbox"],
					].map(([Icon, label]) => {
						const I = Icon as typeof MapIcon;
						const l = String(label);
						return (
							<button
								type="button"
								key={l}
								className={tab === l ? "chosen" : ""}
								aria-current={tab === l ? "page" : undefined}
								onClick={() =>
									l === "Town"
										? close()
										: view(
												l === "Missions"
													? "missions"
													: l === "Inbox"
														? "inbox"
														: "proof",
											)
								}
							>
								<I size={16} />
								{l}
							</button>
						);
					})}
				</nav>
				<button
					type="button"
					className="iconbtn"
					aria-label="Preferences"
					onClick={() => view("settings")}
				>
					<Settings2 size={17} />
					<span>Preferences</span>
				</button>
			</header>
			<main>
				{town ? (
					<>
						<div className="breadcrumb">
							<span>Workspace</span> <ChevronRight size={13} /> Town
							<span className="runtime">
								<i className={online ? "dot mint" : "dot"} />
								{online ? "Local workspace" : "Reconnecting"}
							</span>
						</div>
						<div className="titlebar">
							<div>
								<h1>Harbor District</h1>
								<p>
									{town.idea?.plan.title ?? town.name}{" "}
									<span aria-hidden="true">/</span>{" "}
									{town.archive
										? "Recorded mission"
										: town.mode === "MOCK"
											? "Practice mission"
											: "Local mission"}{" "}
									· Revision {town.revision}
								</p>
							</div>
							<div className="titleactions">
								<button
									type="button"
									className={town.idea?.build ? "secondary" : "primary"}
									disabled={!online || paused || !!town.busy}
									onClick={() => view("project")}
								>
									<FolderPlus size={16} /> New project
								</button>
								{town.archive ? (
									<button
										type="button"
										className="secondary"
										onClick={() => {
											setReplay(replay === null ? 0 : null);
											pause(false);
										}}
										disabled={!online}
									>
										{replay === null ? (
											<Play size={14} />
										) : (
											<RotateCcw size={15} />
										)}{" "}
										{replay === null ? "Replay mission" : "End replay"}
									</button>
								) : (
									<button
										type="button"
										className={town.idea?.build ? "primary" : "secondary"}
										onClick={() => view("inbox")}
									>
										<PanelRightOpen size={15} />
										{town.idea?.build ? "Review build" : "Mission control"}
									</button>
								)}
							</div>
						</div>
						{town.idea && (
							<dl className="project-strip">
								<div>
									<dt>Plan</dt>
									<dd>{title(town.idea.decision)}</dd>
								</div>
								<div>
									<dt>Acceptance checks</dt>
									<dd>
										{town.idea.build
											? `${town.idea.build.passed} / ${town.idea.build.tests} passed`
											: town.idea.retained
												? "Incomplete"
												: town.busy || "Not run"}
									</dd>
								</div>
								<div>
									<dt>Candidate</dt>
									<dd>
										<code>
											{(town.idea.build?.sha ?? town.idea.retained?.sha)?.slice(
												0,
												10,
											) ?? "—"}
										</code>
									</dd>
								</div>
							</dl>
						)}
						<div className="layout">
							<TownMap
								town={town}
								select={view}
								connected={online}
								paused={paused}
								reduced={reduced}
							/>
							<section className="panel roster">
								<header className="panel-head">
									<span>
										<Users size={17} />
										Town roster
									</span>
									<small>{stations.length} agents</small>
								</header>
								<div className="crew">
									{stations.map((s, i) => (
										<button
											type="button"
											key={s.role}
											className="crewrow"
											onClick={() => view(s.role)}
										>
											<span
												className="portrait"
												style={{
													background: s.tone + "20",
													borderColor: s.tone + "44",
												}}
											>
												<Portrait index={i} />
											</span>
											<span className="agenttext">
												<b>{s.name}</b>
												<small>{s.job}</small>
											</span>
											<span className="state">
												<i
													className="dot"
													style={{
														background:
															activity(town, s.role, online, paused) === "Idle"
																? "#8b988e"
																: s.tone,
													}}
												/>
												{activity(town, s.role, online, paused)}
											</span>
										</button>
									))}
								</div>
								<footer>
									<Radio size={14} />
									{!online
										? "Disconnected"
										: paused
											? "Observation paused"
											: town.archive
												? replay !== null
													? "Replaying recorded events"
													: "Recorded local run"
												: town.mode === "MOCK"
													? "MOCK fixture connected"
													: "Local runtime connected"}
								</footer>
							</section>
						</div>
						<div className="lower">
							<section className="panel mission">
								<header className="panel-head">
									<span>
										<Flag size={16} />
										Current mission
									</span>
									<button
										type="button"
										aria-label="Open mission board"
										onClick={() => view("missions")}
									>
										<ArrowUpRight size={16} />
									</button>
								</header>
								<div className="missioninfo">
									<div className="terminal">
										<SquareTerminal />
									</div>
									<div>
										<h2>{town.idea?.plan.title ?? town.name}</h2>
										<span className="mono sub">
											Revision {town.revision} <em />{" "}
											{town.mode === "MOCK" ? "MOCK fixture" : "Local Qwen"}
										</span>
									</div>
								</div>
								<p>{town.brief}</p>
								<button
									type="button"
									className="textbutton"
									onClick={() => view(town.idea ? "captain" : "proof")}
								>
									<GitBranch size={13} />
									{town.idea
										? "Captain plan · " + town.idea.decision
										: (town.sha?.slice(0, 8) ?? "Awaiting integration")}
									<ChevronRight size={12} />
								</button>
							</section>
							<section className="panel log">
								<header className="panel-head">
									<span>
										<Activity size={17} />
										Event stream
									</span>
									<button
										type="button"
										className="textbutton"
										onClick={() => view("timeline")}
									>
										View log <ArrowUpRight size={13} />
									</button>
								</header>
								{town.events
									.slice(-3)
									.reverse()
									.map((e) => (
										<div className="logrow" key={e.key}>
											<i
												className="dot"
												style={{
													background: stations.find((s) => s.role === e.role)
														?.tone,
												}}
											/>
											<time>{time(e.utc)}</time>
											<b>{title(e.kind)}</b>
											<span>{e.task || "Mission"}</span>
										</div>
									))}
							</section>
						</div>
						<footer className="foot">
							<span>
								<Anchor size={13} />
								Harbor District
							</span>
							<span>
								<i className="dot mint" />
								{town.archive
									? "Recorded"
									: online
										? "Connected"
										: "Disconnected"}{" "}
								· $0 paid API
							</span>
						</footer>
					</>
				) : (
					<h1>{online ? "Opening town…" : "Connecting to the town…"}</h1>
				)}
			</main>
			{town?.error && (
				<aside role="alert" className="alert">
					{town.error}
				</aside>
			)}
			<dialog ref={dialog} aria-labelledby="panel-title" onCancel={close}>
				<div className="drawer">
					<header className="drawer-title">
						<h2 id="panel-title">
							{town?.idea &&
							["inbox", "captain", "missions", "proof", "guardian"].includes(
								drawer,
							)
								? "Project review"
								: selected}
						</h2>
						<button type="button" aria-label="Close panel" onClick={close}>
							<X />
						</button>
					</header>
					{body}
					{msg && <p role="alert">{msg}</p>}
				</div>
			</dialog>
		</>
	);
}
const root = document.getElementById("root");
if (root) createRoot(root).render(<App />);
