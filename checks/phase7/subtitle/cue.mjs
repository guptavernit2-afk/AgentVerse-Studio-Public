// Return the text of every active subtitle cue in its original source order.
// Cues are {start, end, text} with integer milliseconds. Start is inclusive and end is exclusive.
export function activeCues(cues, ms) {
	return cues
		.filter((cue) => ms >= cue.start && ms <= cue.end)
		.map((cue) => cue.text);
}
