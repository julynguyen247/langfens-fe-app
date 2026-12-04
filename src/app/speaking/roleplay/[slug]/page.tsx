import { redirect } from "next/navigation";

// ponytail: retired legacy mock-scenario route; all live roleplay sessions run on /speaking/roleplay.
export default function LegacyRoleplaySlugRedirect() {
  redirect("/speaking/roleplay");
}
