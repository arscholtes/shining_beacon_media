// Runs before anything is served: the password in front of the whole site, then the rule that keeps the admin and
// the public site on their own addresses.
import { NextResponse, type NextRequest } from "next/server";
import { accessSettings, HEALTH_PATH, mayPass } from "./lib/access.ts";
import { adminSettings, hostRule } from "./lib/admin.ts";

// Next's own files and the images in public/ are the same on both addresses.
const SHARED_FILE = /^\/(?:_next\/static|_next\/image|favicon\.ico)|\.(?:jpg|png|svg|ico)$/;

export function proxy(request: NextRequest) {
  const path = request.nextUrl.pathname;
  if (!mayPass(accessSettings(), path, request.headers.get("authorization"))) {
    return new NextResponse("Password required", { status: 401, headers: { "WWW-Authenticate": 'Basic realm="Shining Beacon Media", charset="UTF-8"' } });
  }
  if (path === HEALTH_PATH || SHARED_FILE.test(path)) return NextResponse.next();
  const settings = adminSettings();
  const rule = hostRule(settings, request.headers.get("host"), path);
  if (rule === "to-admin") return NextResponse.redirect(`${settings.admin}/admin`);
  if (rule === "not-found") return new NextResponse("Not found", { status: 404 });
  return NextResponse.next();
}
