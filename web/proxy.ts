// Keeps the admin and the public site on their own addresses before any page runs.
import { NextResponse, type NextRequest } from "next/server";
import { adminSettings, hostRule } from "./lib/admin.ts";

export function proxy(request: NextRequest) {
  const settings = adminSettings();
  const rule = hostRule(settings, request.headers.get("host"), request.nextUrl.pathname);
  if (rule === "to-admin") return NextResponse.redirect(`${settings.admin}/admin`);
  if (rule === "not-found") return new NextResponse("Not found", { status: 404 });
  return NextResponse.next();
}

// Next's own files and the images in public/ are the same on both addresses.
export const config = { matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:jpg|png|svg|ico)$).*)"] };
