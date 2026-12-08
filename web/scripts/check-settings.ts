// Run before the site starts in the production image: a setting the site cannot run without stops it here, by name,
// instead of failing on a reader's first request.
import { accessSettings, frontSettings } from "../lib/access.ts";
import { adminSettings } from "../lib/admin.ts";

for (const name of ["DATABASE_URL", "MAIL_DELIVERY"]) {
  if (!process.env[name]) throw new Error(`${name} is not set; see .env.example`);
}
accessSettings();
frontSettings();
adminSettings();
