// Writes the page a draft is read on. Run from web/:
//   npx tsx scripts/draft-page.ts DRAFT.json SHEET.json PROBLEMS.txt OUT.html
// PROBLEMS.txt is what `scripts/writers.py check` printed, one problem a line; an empty file means it passed.
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { draftPage } from "../lib/draft-page.ts";

const [draft, sheet, problems, out] = process.argv.slice(2);
if (!draft || !sheet || !problems || !out) throw new Error("usage: draft-page.ts DRAFT.json SHEET.json PROBLEMS.txt OUT.html");
const css = readFileSync(fileURLToPath(new URL("../app/globals.css", import.meta.url)), "utf8");
const found = readFileSync(problems, "utf8").split("\n").filter(Boolean);
writeFileSync(out, draftPage(JSON.parse(readFileSync(draft, "utf8")), JSON.parse(readFileSync(sheet, "utf8")), found, css));
