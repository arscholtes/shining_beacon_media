// The header's account links: the server fills them in where it knows the reader, the browser where the page is cached.
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, test } from "vitest";
import { AccountLinks } from "../components/AccountLinks.tsx";
import { markedSignedIn, SIGNED_IN_COOKIE } from "../lib/signed-in.ts";

describe("the header's account links", () => {
  test("a signed-in reader gets For you and Account", () => {
    const html = renderToStaticMarkup(<AccountLinks signedIn />);
    expect(html).toContain('<a href="/">For you</a>');
    expect(html).toContain('<a class="button" href="/you">Account</a>');
    expect(html).not.toContain("Sign in");
  });

  test("anyone else gets Sign in", () => {
    const html = renderToStaticMarkup(<AccountLinks signedIn={false} />);
    expect(html).toContain('<a class="button" href="/sign-in">Sign in</a>');
    expect(html).not.toContain("Account");
  });
});

describe("the signed-in marker", () => {
  test("is read from the browser's cookies", () => {
    expect(SIGNED_IN_COOKIE).toBe("sbm_signed_in");
    expect(markedSignedIn("sbm_browser=x; sbm_signed_in=1")).toBe(true);
    expect(markedSignedIn("sbm_signed_in=1")).toBe(true);
    expect(markedSignedIn("other_sbm_signed_in=1")).toBe(false);
    expect(markedSignedIn("sbm_signed_in=0")).toBe(false);
    expect(markedSignedIn("")).toBe(false);
  });
});
