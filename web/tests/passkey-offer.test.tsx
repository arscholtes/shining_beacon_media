// The passkey window's markup, and the first-run page that no longer asks on its own.
import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, test, vi } from "vitest";

const actions = vi.hoisted(() => ({ addPasskey: vi.fn(), closePasskeyOffer: vi.fn(), passkeyOptions: vi.fn() }));
const browser = vi.hoisted(() => ({ browserSupportsWebAuthn: vi.fn(), platformAuthenticatorIsAvailable: vi.fn(), startRegistration: vi.fn() }));
vi.mock("../app/you/actions.ts", () => actions);
vi.mock("@simplewebauthn/browser", () => browser);

const { PasskeyOffer } = await import("../components/PasskeyOffer.tsx");
const { makePasskey } = await import("../components/AddPasskey.tsx");

/** An error the way the browser, or SimpleWebAuthn on its behalf, names it. */
const named = (name: string) => Object.assign(new Error(name), { name });

describe("the passkey window", () => {
  const html = renderToStaticMarkup(<PasskeyOffer email="reader@example.org" />);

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

  test("names the account the passkey would sign in to", () => {
    expect(html).toContain("reader@example.org");
  });

  test("says the fingerprint stays on the device but the passkey may sync, so to set it up only on a device that's yours", () => {
    expect(html).toContain("never leaves the device");
    expect(html).toContain("may sync to its other devices");
    expect(html).not.toContain("works only here");
    expect(html).toContain("only on a device that&#x27;s yours");
  });
});

describe("adding a passkey", () => {
  test("says nothing went wrong when the device made one and the site kept it", async () => {
    actions.passkeyOptions.mockResolvedValue({});
    browser.startRegistration.mockResolvedValue({});
    actions.addPasskey.mockResolvedValue({ added: true });
    expect(await makePasskey(true)).toBeNull();
  });

  test("tells the reader when they cancelled", async () => {
    browser.startRegistration.mockRejectedValue(named("NotAllowedError"));
    expect(await makePasskey()).toBe("No passkey was added.");
  });

  test("tells the reader when the device cannot check who is holding it", async () => {
    browser.startRegistration.mockRejectedValue(named("ConstraintError"));
    expect(await makePasskey()).toMatch(/can.t check who is holding it/);
  });

  test("lets Next's redirect through, so a reader whose session ended is sent to sign in", async () => {
    const { redirect } = await import("next/navigation");
    let sent: unknown;
    try {
      redirect("/sign-in");
    } catch (error) {
      sent = error;
    }
    expect(sent).toBeInstanceOf(Error);
    actions.passkeyOptions.mockRejectedValue(sent);
    await expect(makePasskey()).rejects.toBe(sent);
  });

  test("tells the reader, and logs, when anything else goes wrong", async () => {
    const logged = vi.spyOn(console, "error").mockImplementation(() => {});
    actions.passkeyOptions.mockRejectedValue(new TypeError("fetch failed"));
    expect(await makePasskey()).toBe("Something went wrong and no passkey was added. Try again later.");
    expect(logged).toHaveBeenCalled();
    logged.mockRestore();
  });
});

describe("the first-run page", () => {
  test("no longer carries its own passkey card, since the window asks", () => {
    expect(readFileSync("app/start/page.tsx", "utf8")).not.toMatch(/AddPasskey/);
  });
});
