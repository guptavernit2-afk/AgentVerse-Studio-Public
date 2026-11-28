import { useState } from "react";
import { FolderOpen, ArrowUp, ArrowDown, FileText } from "lucide-react";
import type { Frame } from "../src/town-types.ts";
import type { discover, folders } from "../src/projects.ts";
type Repo = ReturnType<typeof discover>;
export function ProjectForm({
	frame,
	api,
	online,
}: {
	frame: Frame;
	online: boolean;
	api: (path: string, body: unknown) => Promise<unknown>;
}) {
	const [path, setPath] = useState(""),
		[repo, setRepo] = useState<Repo | null>(null),
		[listing, showFolders] = useState<ReturnType<typeof folders> | null>(null),
		[order, select] = useState<string[]>([]),
		[task, write] = useState(""),
		[form, setForm] = useState(false),
		[busy, work] = useState(""),
		[error, fail] = useState("");
	async function request(op: string, fn: () => Promise<void>) {
		work(op);
		fail("");
		try {
			await fn();
		} catch (e) {
			fail(e instanceof Error ? e.message : String(e));
		} finally {
			work("");
		}
	}
	const ref = { epoch: frame.epoch, digest: frame.town.digest };
	async function browse(value: string) {
		const next = (await api("/api/project/folders", {
			...ref,
			repo: value.trim(),
		})) as ReturnType<typeof folders>;
		showFolders(next);
	}
	async function inspect(value: string) {
		setRepo(null);
		select([]);
		const found = (await api("/api/project/inspect", {
			...ref,
			repo: value.trim(),
		})) as Repo;
		showFolders(null);
		setRepo(found);
		setPath(found.repo);
		select(found.modules.length <= 7 ? found.modules.map((m) => m.file) : []);
	}
	function move(file: string, delta: number) {
		const next = [...order],
			i = next.indexOf(file);
		next.splice(i, 1);
		next.splice(i + delta, 0, file);
		select(next);
	}
	return (
		<section className="project-form">
			<div className="agenthead">
				<FolderOpen aria-hidden="true" />
				<div>
					<b>Project folder</b>
					<p>
						Choose a fresh Git repo for an idea, or a repo with a bug to repair.
					</p>
				</div>
			</div>
			<fieldset disabled={!!busy || !online}>
				<label htmlFor="project-path">Local repository path</label>
				<input
					id="project-path"
					placeholder="Path to your Git repository"
					value={path}
					onChange={(e) => {
						setPath(e.target.value);
						showFolders(null);
						setRepo(null);
						select([]);
					}}
				/>
				<div className="actions">
					<button
						type="button"
						className="secondary"
						onClick={() => void request("Opening folders", () => browse(path))}
					>
						Choose folder
					</button>
					<button
						type="button"
						className="primary"
						disabled={!path.trim()}
						onClick={() =>
							void request("Inspecting repository", () => inspect(path))
						}
					>
						Inspect repository
					</button>
				</div>
				{listing && (
					<section
						className="folder-list"
						aria-label="Choose a repository folder"
					>
						<strong>{listing.current}</strong>
						<div className="actions">
							{listing.parent && (
								<button
									type="button"
									onClick={() =>
										void request("Opening parent folder", () =>
											browse(listing.parent ?? ""),
										)
									}
								>
									Parent folder
								</button>
							)}
							{listing.git && (
								<button
									type="button"
									className="primary"
									onClick={() =>
										void request("Inspecting repository", () =>
											inspect(listing.current),
										)
									}
								>
									Use this repository
								</button>
							)}
						</div>
						{listing.entries.map((entry) => (
							<button
								key={entry.path}
								type="button"
								className="folder-row"
								onClick={() =>
									void request("Opening folder", () => browse(entry.path))
								}
							>
								<FolderOpen size={15} />
								{entry.name}
							</button>
						))}
						{listing.more && (
							<small>
								Showing 150 folders. You can enter a full path above.
							</small>
						)}
					</section>
				)}
				{repo && (
					<>
						<h3>{repo.name}</h3>
						{repo.app && (
							<details open>
								<summary>Node HTTP application · SQLite</summary>
								<p>Connector scope: {repo.app.connector}</p>
								<ul>
									{repo.app.checks.map((c) => (
										<li key={c.name}>
											{c.method} {c.path} · {c.name}
										</li>
									))}
								</ul>
							</details>
						)}
						<code>
							{repo.branch} · {repo.base?.slice(0, 12) ?? "No commits yet"}
						</code>
						{repo.kind === "repair" && (
							<p>
								Select the modules this task affects. Order them the way their
								outputs feed into the next module.
							</p>
						)}
						{repo.kind === "idea" && (
							<p>
								<label>
									App plan format
									<select
										value={form ? "form" : "general"}
										onChange={(e) => setForm(e.target.value === "form")}
									>
										<option value="general">General app plan</option>
										<option value="form">Buildable form app</option>
									</select>
								</label>
								{form
									? "Describe the fields, buttons and expected results. Include examples for Captain to turn into browser checks."
									: "Describe your app. Captain will propose its screens, data, acceptance examples and file assignments for review."}
							</p>
						)}
						{[
							...order,
							...repo.modules
								.map((m) => m.file)
								.filter((f) => !order.includes(f)),
						].map((file) => {
							const m = repo.modules.find((m) => m.file === file);
							if (!m) return null;
							const i = order.indexOf(file);
							return (
								<div className="module-choice" key={file}>
									<label>
										<input
											type="checkbox"
											checked={i >= 0}
											disabled={i < 0 && order.length >= 7}
											onChange={() =>
												select(
													i < 0
														? [...order, file]
														: order.filter((f) => f !== file),
												)
											}
										/>
										<span>
											{file}
											<small>{m.count} protected examples</small>
										</span>
									</label>
									{i >= 0 && (
										<>
											<button
												type="button"
												aria-label={"Move " + file + " earlier"}
												disabled={!i}
												onClick={() => move(file, -1)}
											>
												<ArrowUp size={14} />
											</button>
											<button
												type="button"
												aria-label={"Move " + file + " later"}
												disabled={i === order.length - 1}
												onClick={() => move(file, 1)}
											>
												<ArrowDown size={14} />
											</button>
										</>
									)}
								</div>
							);
						})}
					</>
				)}
				<h3>
					<label htmlFor="captain-task">Talk to Captain</label>
				</h3>
				<textarea
					id="captain-task"
					rows={5}
					maxLength={1200}
					placeholder={
						repo?.kind === "idea"
							? "What should someone be able to do with your app?"
							: "What happens today, and what should happen instead?"
					}
					value={task}
					onChange={(e) => write(e.target.value)}
				/>
				<label className="attach">
					<FileText size={15} /> Attach task (.txt or .md)
					<input
						aria-label="Upload task brief"
						type="file"
						accept=".txt,.md,text/plain,text/markdown"
						onChange={(e) => {
							const f = e.target.files?.[0];
							e.target.value = "";
							if (f)
								void request("Reading task", async () => {
									if (!/\.(txt|md)$/i.test(f.name) || f.size > 4800)
										throw Error(
											"Choose a .txt or .md brief of up to 1,200 characters.",
										);
									const text = (await f.text()).replace(/^\uFEFF/, "").trim();
									if (
										text.length < 10 ||
										text.length > 1200 ||
										Array.from(text).some(
											(c) => c.charCodeAt(0) < 32 && !"\t\n\r".includes(c),
										)
									)
										throw Error(
											"Use a plain-text task between 10 and 1,200 characters.",
										);
									write(text);
								});
						}}
					/>
				</label>
				<button
					type="button"
					className="primary"
					disabled={
						!repo ||
						(repo.kind === "repair" && !order.length) ||
						task.trim().length < 10
					}
					onClick={() =>
						void request("Captain is planning on your CPU", async () => {
							if (repo?.kind === "idea") {
								await api("/api/project/idea", {
									...ref,
									repo: repo.repo,
									stamp: repo.stamp,
									task: task.trim(),
									...(form ? { profile: "form" } : {}),
								});
								return;
							}
							await api("/api/project/plan", {
								...ref,
								repo: repo?.repo,
								base: repo?.base,
								files: order,
								task: task.trim(),
							});
						})
					}
				>
					Ask Captain for a plan
				</button>
			</fieldset>
			{busy && <output>{busy}…</output>}
			{error && <p role="alert">{error}</p>}
		</section>
	);
}
