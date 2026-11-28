// Presentation for the browser list. The text field is the label. The overdue flag drives the list filter.
export function loanView(dto) {
	return { text: dto.status, overdue: false };
}
