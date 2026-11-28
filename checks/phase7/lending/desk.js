import { loanView } from "./03-view.mjs";
const el = (id) => document.getElementById(id),
	today = el("today"),
	form = el("checkout");
today.value = new Date().toISOString().slice(0, 10);
const request = async (path, body) => {
	const r = await fetch(
		path,
		body === undefined
			? {}
			: {
					method: "POST",
					headers: { "content-type": "application/json" },
					body: JSON.stringify(body),
				},
	);
	const data = await r.json();
	if (!r.ok) throw Error(data.error);
	return data;
};
let serial = 0;
async function refresh() {
	const seq = ++serial;
	try {
		const rows = await request(
			"/api/loans?asOf=" + encodeURIComponent(today.value),
		);
		if (seq !== serial) return;
		const list = el("loans");
		list.replaceChildren();
		for (const row of rows) {
			const view = loanView({ status: row.status });
			if (el("filter").checked && !view.overdue) continue;
			const item = document.createElement("li"),
				label = document.createElement("strong"),
				sub = document.createElement("small"),
				status = document.createElement("span");
			label.textContent = row.tool;
			sub.textContent = row.borrower + " · Due " + row.due;
			label.append(sub);
			status.textContent = view.text;
			status.className = view.overdue ? "status late" : "status";
			item.append(label, status);
			if (row.status !== "returned") {
				const btn = document.createElement("button");
				btn.textContent = "Return";
				btn.setAttribute("aria-label", "Return " + row.tool);
				btn.onclick = () =>
					action(async () => {
						await request("/api/loans/" + row.id + "/return", {});
						return "Tool returned.";
					});
				item.append(btn);
			}
			list.append(item);
		}
		el("empty").hidden = !!list.children.length;
		el("empty").textContent = el("filter").checked
			? "No overdue loans."
			: "No loans recorded.";
	} catch (e) {
		el("notice").textContent = e.message;
	}
}
async function action(fn) {
	try {
		el("notice").textContent = await fn();
		await refresh();
	} catch (e) {
		el("notice").textContent = e.message;
	}
}
form.onsubmit = (e) => {
	e.preventDefault();
	action(async () => {
		await request("/api/loans", Object.fromEntries(new FormData(form)));
		form.reset();
		return "Loan recorded.";
	});
};
today.onchange = refresh;
el("filter").onchange = refresh;
refresh();
