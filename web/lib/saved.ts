// Our saved copy of a document, sent from our own site to OBS's Desk scenes (app/broadcast/saved/[fetchId]). Only a PDF
// goes on air for now: a saved web page loses its styling once it is served from here.
import { readFile } from "node:fs/promises";

const PDF = "%PDF-";

/** @return [Promise<Response>] the saved copy as a PDF; 404 when the document has no copy on air; 415 for a copy that is not a PDF */
export async function savedCopyResponse(archivePath: string | null): Promise<Response> {
  if (archivePath === null) return new Response("No saved copy of this document is on air.", { status: 404 });
  const body = await readFile(archivePath);
  if (body.subarray(0, PDF.length).toString("latin1") !== PDF) {
    return new Response("Only a saved PDF goes on air, and this saved copy is not one.", { status: 415 });
  }
  return new Response(new Uint8Array(body), { headers: { "content-type": "application/pdf", "cache-control": "no-store" } });
}
