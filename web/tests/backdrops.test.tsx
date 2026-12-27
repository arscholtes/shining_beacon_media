// Each tab's photo and colour behind the page, and the credit for the photo shown.
import { existsSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, test, vi } from "vitest";

const navigation = vi.hoisted(() => ({ usePathname: vi.fn(() => "/") }));
vi.mock("next/navigation", () => navigation);

const { backdropFor, BACKDROPS, HOME } = await import("../lib/backdrops.ts");
const { Backdrop, BackdropCredit } = await import("../components/Backdrop.tsx");
const { HEADER_NAV } = await import("../lib/nav.ts");

const at = (path: string) => { navigation.usePathname.mockReturnValue(path); return renderToStaticMarkup(<><Backdrop /><BackdropCredit /></>); };

describe("the photo behind a page", () => {
  beforeEach(() => navigation.usePathname.mockReset());

  test.each([
    ["/floor", "/backdrops/floor.jpg", "#1172B8", "#4FB3F2"],
    ["/white-house", "/backdrops/white-house.jpg", "#40527C", "#C9D3EA"],
    ["/courts", "/backdrops/courts.jpg", "#6B4F14", "#E2B654"],
    ["/statehouse", "/backdrops/statehouse.jpg", "#4A3A9A", "#B49CFF"],
    ["/world", "/backdrops/world.jpg", "#5A23D6", "#8B3DFF"],
    ["/world/war-monitor", "/backdrops/war-monitor.jpg", "#0E6B62", "#3FE6D0"],
    ["/shows", "/backdrops/shows.jpg", "#8A2A7C", "#E86BD3"],
    ["/wiki", "/lincoln.jpg", "#7D6E4C", "#C9B57E"],
    ["/explainers", "/backdrops/explainers.jpg", "#17704A", "#4FD08F"],
  ])("%s draws its own photo, tint and accent", (path, photo, tint, accent) => {
    const html = at(path);
    expect(html).toContain(`<img src="${photo}" alt=""/>`);
    expect(html).toContain(`background:${tint}`);
    expect(html).toContain(`--tab:${accent}`);
  });

  test("a page further into a tab keeps the tab's photo", () => {
    expect(backdropFor("/courts/federal").photo).toBe("/backdrops/courts.jpg");
    expect(backdropFor("/white-house/cabinet").photo).toBe("/backdrops/white-house.jpg");
    expect(backdropFor("/wiki/filibuster").accent).toBe("#C9B57E");
  });

  test("the War Monitor takes its own photo, not World's", () => {
    expect(backdropFor("/world/war-monitor").photo).toBe("/backdrops/war-monitor.jpg");
    expect(backdropFor("/world").photo).toBe("/backdrops/world.jpg");
  });

  test.each(["/", "/topics/war-powers", "/capitol-live", "/calendar", "/bills/hr-1520", "/floorplan", "/worlds"])("%s draws Lincoln in Home's blue", (path) => {
    expect(backdropFor(path)).toBe(HOME);
    const html = at(path);
    expect(html).toContain('<img src="/lincoln.jpg" alt=""/>');
    expect(html).toContain("background:#1B3BB5");
  });

  test.each(BACKDROPS.map((b) => b.path))("%s's photo fills the window", (path) => {
    expect(at(path)).toContain('<div class="backdrop full" aria-hidden="true">');
  });

  test.each(["/", "/calendar", "/bills/hr-1520"])("%s keeps Lincoln at the side of the page, as Home draws him", (path) => {
    const html = at(path);
    expect(html).toContain('<div class="backdrop" aria-hidden="true">');
    expect(html).not.toContain("backdrop full");
  });

  test("underlines the tab the page is in, in its accent", () => {
    expect(at("/courts/federal")).toContain('.sections>a[href="/courts"]');
    expect(at("/world/war-monitor")).toContain('.sections>a[href="/world"]');
    expect(at("/shows/yea-or-nay")).toContain(".sections .shows-menu summary");
    expect(at("/bills/hr-1520")).not.toContain(".sections>a[href");
  });

  test("every photo is on the site, and every section tab but Home has a backdrop", () => {
    for (const b of [HOME, ...BACKDROPS]) expect(existsSync(`public${b.photo}`), b.photo).toBe(true);
    const tabs = new Set(BACKDROPS.map((b) => b.tab));
    for (const n of HEADER_NAV.filter((n) => n.href !== "/")) expect(tabs.has(n.href), n.href).toBe(true);
  });
});

describe("the photo's credit", () => {
  test("names the photo, who made it and its licence, linked to its page", () => {
    const html = at("/world/war-monitor");
    expect(html).toMatch(/<a href="https:\/\/commons\.wikimedia\.org\/wiki\/File:An_aerial_view_of_the_Pentagon[^"]*"[^>]*>/);
    expect(html).toContain("Air Force Staff Sgt. John Wright");
    expect(html).toContain("public domain");
  });

  test("credits Lincoln where Lincoln is drawn", () => {
    const html = at("/");
    expect(html).toContain("Historic American Buildings Survey");
    expect(html).toContain("loc.gov");
  });

  test("the microphone says CC0, the others public domain", () => {
    expect(backdropFor("/shows").credit.license).toBe("CC0");
    for (const b of [HOME, ...BACKDROPS].filter((b) => b.tab !== "/shows")) expect(b.credit.license, b.photo).toBe("public domain");
  });
});
