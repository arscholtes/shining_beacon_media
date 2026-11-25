import { redirect } from "next/navigation";
import { viewer } from "../lib/viewer.ts";

export default async function Home() {
  redirect((await viewer()) ? "/you" : "/sign-in");
}
