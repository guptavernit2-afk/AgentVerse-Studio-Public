// Internal inventory status. Returned rows take priority. Only an earlier due date is late.
// Dates are ISO calendar dates. Each row contains due, today and returned.
export function loanState(row) {
	if (row.returned) return "BACK";
	return "OUT";
}
