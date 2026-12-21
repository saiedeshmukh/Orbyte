import crypto from "crypto";
import { NextResponse } from "next/server";
import { getSessionUser } from "@/lib/auth";
import { getGitHubAuthUrl, isGitHubConfigured } from "@/lib/github";

export const GH_STATE_COOKIE = "orbyte_gh_state";

export async function GET(request: Request) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.redirect(new URL("/login", request.url));
  }

  if (!isGitHubConfigured()) {
    return NextResponse.redirect(new URL("/profile?github_error=not_configured", request.url));
  }

  const { searchParams } = new URL(request.url);
  const includePrivate = searchParams.get("includePrivate") === "1";

  const state = crypto.randomBytes(16).toString("hex");
  const authUrl = getGitHubAuthUrl({ state, includePrivate });

  const response = NextResponse.redirect(authUrl);
  response.cookies.set(GH_STATE_COOKIE, `${user.id}:${state}`, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 10,
  });

  return response;
}
