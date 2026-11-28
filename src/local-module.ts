/** Accept one complete module, optionally inside a single fenced code block. */
export function extractModule(response: string): string | null {
	const text = response.trim();
	if (!text || text.length > 8192) return null;
	const fenceLines = text.split(/\r?\n/).filter((line) => /^\s*```/.test(line));
	let code = text;
	if (fenceLines.length) {
		if (fenceLines.length !== 2) return null;
		const match =
			/^\s*```(?:javascript|js|mjs)?[ \t]*\r?\n([\s\S]*?)\r?\n[ \t]*```[ \t]*\r?$/im.exec(
				text,
			);
		if (!match) return null;
		code = match[1]?.trim() ?? "";
	}
	if (!code) return null;
	return `${code.replaceAll("\r\n", "\n")}\n`;
}

export function extractLocalModule(response: string): string | null {
	const code = extractModule(response);
	return code &&
		/^export\s+(?:function\s+normalizeLabels|const\s+normalizeLabels)\b/.test(
			code,
		)
		? code
		: null;
}
