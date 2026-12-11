// The passkey window's markup, and the first-run page that no longer asks on its own.
import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, test, vi } from "vitest";

vi.mock("../app/you/actions.ts", () => ({ addPasskey: vi.fn(), closePasskeyOffer: vi.fn(), passkeyOptions: vi.fn() }));

const { PasskeyOffer } = await import("../components/PasskeyOffer.tsx");

describe("the passkey window", () => {
  const html = renderToStaticMarkup(<PasskeyOffer />);

  test("is a dialog that stays shut until the browser finds a built-in reader", () => {
    expect(html).toMatch(/^<dialog/);
    expect(html).not.toMatch(/<dialog[^>]*\sopen/);
  });

  test("asks in plain words, with a button to set it up and one to decline", () => {
    expect(html).toContain("Sign in with your fingerprint next time?");
    expect(html).toMatch(/<button[^>]*>Set up fingerprint sign-in<\/button>/);
    expect(html).toMatch(/<button[^>]*>Not now<\/button>/);
  });

  test("has a labelled box to stop asking, unticked", () => {
    const box = html.match(/<input[^>]*type="checkbox"[^>]*>/)?.[0];
    expect(box).toBeDefined();
    expect(box).not.toMatch(/checked/);
    const id = box!.match(/id="([^"]+)"/)![1];
    expect(html).toContain(`<label for="${id}">Don&#x27;t ask again on this device</label>`);
  });

  test("says the fingerprint stays on the device, and to set it up only on a device that's yours", () => {
    expect(html).toContain("never leaves the device");
    expect(html).toContain("only on a device that&#x27;s yours");
  });
});

describe("the first-run page", () => {
  test("no longer carries its own passkey card, since the window asks", () => {
    expect(readFileSync("app/start/page.tsx", "utf8")).not.toMatch(/AddPasskey/);
  });
});
