const form = document.querySelector("form");
const result = document.getElementById("result");
let busy = false;
form.addEventListener("submit", async (event) => {
	event.preventDefault();
	if (busy) return;
	busy = true;
	const button = event.submitter ?? form.querySelector("button");
	try {
		const values = Array.from(
			form.querySelectorAll("input"),
			(field) => field.value,
		);
		const response = await fetch("/api/run", {
			method: "POST",
			headers: { "content-type": "application/json" },
			body: JSON.stringify({ action: button.textContent.trim(), values }),
		});
		if (!response.ok) throw Error("Action failed");
		result.textContent = (await response.json()).result;
	} catch {
		result.textContent = "Unable to run this action.";
	} finally {
		busy = false;
	}
});
