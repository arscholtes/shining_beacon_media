import { notFound } from "next/navigation";
import { plannedPage } from "../../lib/routes.ts";

/** Stands in for every page in the site map that is designed and not built. */
export default async function NotBuilt({ params }: { params: Promise<{ rest: string[] }> }) {
  const page = plannedPage(`/${(await params).rest.join("/")}`);
  if (!page) notFound();
  return (
    <>
      <span className="eyebrow gold">Not built yet</span>
      <h1>{page.title}</h1>
      <p>This page is in the design and has not been built. Nothing is missing from your account.</p>
      <p className="small"><a href="/">Back to the front page</a></p>
    </>
  );
}
