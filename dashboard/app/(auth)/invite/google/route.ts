import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { GOOGLE_INVITE_COOKIE, INVITE_COOKIE, googleStateCookieOptions } from "@/lib/auth-cookies";

/**
 * "Continue with Google" on the invite page. The invite cookie is scoped to `/invite`, so the
 * Google callback cannot read it: this copies it into a cookie scoped to `/auth/google`, then
 * starts the Google sign-in. The callback sends it to the API, and only a Google sign-in that
 * carries a live invite link joins the organization (pentest M-M2).
 */
export const dynamic = "force-dynamic";

export async function GET() {
  const jar = await cookies();
  const token = jar.get(INVITE_COOKIE)?.value;
  if (token) jar.set(GOOGLE_INVITE_COOKIE, token, googleStateCookieOptions());
  redirect("/auth/google/start");
}
