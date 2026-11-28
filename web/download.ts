export async function downloadZip(
	path: string,
	body: object,
	sha: string | null,
) {
	if (!sha) throw Error("Select a tested revision");
	const response = await fetch(path, {
		method: "POST",
		headers: { "X-Town": "1", "Content-Type": "application/json" },
		body: JSON.stringify(body),
	});
	if (!response.ok) throw Error(String(await response.json()));
	const url = URL.createObjectURL(await response.blob());
	const link = document.createElement("a");
	link.href = url;
	link.download = "agentverse-" + sha + ".zip";
	link.click();
	setTimeout(() => URL.revokeObjectURL(url), 1000);
}
