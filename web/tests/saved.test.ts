// Our saved copy of a document, as OBS's Desk scenes load it: sent only when it is a PDF, and never a file that is not on air.
import { mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, expect, test } from "vitest";
import { savedCopyResponse } from "../lib/saved.ts";

async function file(name: string, body: string): Promise<string> {
  const path = join(await mkdtemp(join(tmpdir(), "saved-")), name);
  await writeFile(path, body);
  return path;
}

describe("a saved copy's response", () => {
  test("sends a saved PDF as a PDF", async () => {
    const response = await savedCopyResponse(await file("bill.pdf", "%PDF-1.7 a test bill"));
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe("application/pdf");
    expect(await response.text()).toBe("%PDF-1.7 a test bill");
  });

  test("is not found when the document has no saved copy on air", async () => {
    expect((await savedCopyResponse(null)).status).toBe(404);
  });

  test("refuses a saved copy that is not a PDF, saying so", async () => {
    const response = await savedCopyResponse(await file("page.html", "<html><script>alert(1)</script></html>"));
    expect(response.status).toBe(415);
    expect(await response.text()).toContain("PDF");
  });
});
