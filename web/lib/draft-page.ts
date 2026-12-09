// The page a writer's draft is read and marked up on, on the editor's own machine. Nothing here is served by the site.
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { ArticleCard } from "../components/EntryCard.tsx";
import { articleLabel, type Draft, type FactSheet } from "./writers.ts";

const escape = (text: string) => text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/**
 * @param draft [Draft] the writer's draft
 * @param sheet [FactSheet] the fact sheet it was written from
 * @param problems [string[]] what the checker found; empty when it passed
 * @param css [string] the site's stylesheet, put inside the page so it loads nothing
 * @return [string] one whole HTML page: the checker's findings, the article's card as the index shows it, the full
 *   article, then the fact sheet
 */
export function draftPage(draft: Draft, sheet: FactSheet, problems: string[], css: string): string {
  const card = renderToStaticMarkup(createElement(ArticleCard, { article: { ...draft, editor: null } }));
  const paragraphs = draft.body.split(/\n\s*\n/).map((p) => `<p>${escape(p.trim())}</p>`).join("\n");
  const checked = problems.length
    ? `<h2>The checker found ${problems.length === 1 ? "a problem" : `${problems.length} problems`}</h2><ul>${problems.map((p) => `<li>${escape(p)}</li>`).join("")}</ul>`
    : "<p class=\"small\">The checker found nothing in this draft that is not on its fact sheet.</p>";
  const facts = sheet.facts.map((f) =>
    `<tr><td>${escape(f.label)}</td><td style="white-space: normal">${escape(String(f.value))} · <a href="${escape(f.source)}" rel="noreferrer">Source</a></td></tr>`).join("\n");
  const claims = draft.sources.map((s) => `<li>“${escape(s.says)}” <span class="small mono">${escape(s.fact)}</span></li>`).join("\n");
  const people = sheet.people.map((p) =>
    `<li>${escape(p.name)} <span class="small">${escape([p.party, p.place].filter(Boolean).join(", "))} · ${escape(p.answer)}</span></li>`).join("\n");
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Draft: ${escape(draft.headline)}</title>
<style>${css}</style>
</head>
<body>
<main>
<section id="checker" aria-label="Checker">${checked}</section>
<section id="card" aria-label="As the index shows it"><span class="eyebrow gold">As the index shows it</span>
${card}
</section>
<section id="article" aria-label="The full article"><span class="eyebrow gold">The full article</span>
<h1>${escape(draft.headline)}</h1>
<p class="small">${escape(articleLabel(draft.writer, null))}</p>
${paragraphs}
<h2>What the writer says each line rests on</h2>
<ul>${claims}</ul>
</section>
<section id="fact-sheet" aria-label="The fact sheet"><span class="eyebrow gold">The fact sheet it was written from · ${escape(sheet.story.id)}</span>
<div class="table-wrap"><table class="record"><tbody>
${facts}
</tbody></table></div>
<h2>Members and their answers</h2>
<ul>${people}</ul>
</section>
</main>
</body>
</html>
`;
}
