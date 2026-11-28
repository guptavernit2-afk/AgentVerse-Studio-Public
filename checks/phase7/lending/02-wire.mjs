// Translate internal inventory states to the HTTP response consumed by the browser.
// OUT -> open, BACK -> returned, LATE -> overdue. The public property name is status.
export function wireStatus(state) {
	return { status: state };
}
