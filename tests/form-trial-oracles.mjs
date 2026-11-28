// Additional review inputs for the two owner-approved trials. These are never
// included in workbench model prompts or copied into an app checkout.
export const holdouts = new Map([
	[
		"Seed Tray Planner",
		[
			["Calculate", ["89", "16"], "6"],
			["Calculate", ["64", "16"], "4"],
			["Calculate", ["9", "1.5"], "Invalid counts"],
			["Calculate", ["-8", "4"], "Invalid counts"],
			["Calculate", ["nine", "4"], "Invalid counts"],
		],
	],
	[
		"Shelf Finder",
		[
			["Save", ["  Field guide  ", "  Top 3  "], "Saved"],
			["Save", ["Notebook", "Drawer 5"], "Saved"],
			["Find", ["FIELD GUIDE", ""], "Top 3"],
			["Save", [" field GUIDE ", "  "], "Missing details"],
			["Find", ["field guide", ""], "Top 3"],
			["Find", [" notebook ", ""], "Drawer 5"],
			["Find", ["Pocket map", ""], "Not found"],
		],
	],
]);
