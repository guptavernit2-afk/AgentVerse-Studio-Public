import { mkdtempDisposableSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { git } from "./fixture.ts";

export function deliveryZip(
	repo: string,
	sha: string,
	manifest: object,
	instructions: string,
	files?: string[],
) {
	const temp = mkdtempDisposableSync(join(tmpdir(), "studio-export-"));
	try {
		const delivery = join(temp.path, "AGENTVERSE-DELIVERY.json");
		const guide = join(temp.path, "AGENTVERSE-README.txt");
		const zip = join(temp.path, "candidate.zip");
		writeFileSync(delivery, JSON.stringify(manifest, null, 2) + "\n");
		writeFileSync(guide, instructions);
		git(
			repo,
			"archive",
			"--format=zip",
			"-o",
			zip,
			"--add-file=" + delivery,
			"--add-file=" + guide,
			sha,
			...(files ? ["--", ...files] : []),
		);
		return readFileSync(zip);
	} finally {
		temp.remove();
	}
}
