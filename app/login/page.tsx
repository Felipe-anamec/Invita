import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/session-user";

export const dynamic = "force-dynamic";

export default async function LoginPage() {
  const sessionUser = await getSessionUser();
  redirect(sessionUser ? "/dashboard" : "/auth/sign-in");
}
