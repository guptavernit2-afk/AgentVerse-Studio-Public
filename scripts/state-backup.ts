import { copyState } from "../src/backup.ts";
const [action, source, destination] = process.argv.slice(2);
if (!source || !destination || !(action === "backup" || action === "restore"))
	throw Error(
		"Use state-backup.ts backup|restore <private source> <new destination>",
	);
console.log(
	JSON.stringify(await copyState(source, destination, action === "restore")),
);
