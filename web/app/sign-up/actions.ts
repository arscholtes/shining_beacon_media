"use server";

import { redirect } from "next/navigation";
import { adminSettings, mayUsePassword } from "../../lib/admin.ts";
import { createAccount } from "../../lib/db/accounts.ts";
import { signUpProblem } from "../../lib/password.ts";
import { onAdminAddress } from "../../lib/site.ts";
import { keepSession, offerPasskey } from "../../lib/viewer.ts";

/** Makes an account from the email and password in the form and signs this browser in. */
export async function signUp(form: FormData): Promise<void> {
  if (await onAdminAddress()) redirect("/sign-in");
  const [email, password] = [String(form.get("email")), String(form.get("password"))];
  const problem = signUpProblem(email, password);
  if (problem) redirect(`/sign-up?problem=${problem}`);
  // A staff address gets the answer a taken one gets, so the form never says who is staff.
  const session = mayUsePassword(adminSettings(), email) ? await createAccount(email, password) : null;
  if (!session) redirect("/sign-up?problem=taken");
  await keepSession(session);
  await offerPasskey();
  redirect("/start");
}
