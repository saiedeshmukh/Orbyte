import crypto from "crypto";
import { NextResponse } from "next/server";
import { getSessionUser, requireWorkspaceMembership } from "@/backend/lib/auth";
import { getDb } from "@/backend/lib/mongodb";
import { getGitHubAuthUrl, getGitHubRedirectUri, isGitHubConfigured } from "@/backend/lib/github";

export const GH_STATE_COOKIE = "orbyte_gh_state";

export async function GET(request: Request) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.redirect(new URL("/login", request.url));
  }

  if (!isGitHubConfigured()) {
    console.error(
      "[ORBYTE GitHub OAuth] Missing GITHUB_CLIENT_ID or GITHUB_CLIENT_SECRET in server environment. Restart dev server after editing .env.local."
    );
    return NextResponse.redirect(new URL("/profile?github_error=not_configured", request.url));
  }

  const { searchParams } = new URL(request.url);
  const includePrivate = searchParams.get("includePrivate") === "1";
  const workspaceId = searchParams.get("workspaceId");

  if (workspaceId) {
    const membership = await requireWorkspaceMembership(workspaceId, user.id);
    if (!membership) {
      return NextResponse.redirect(new URL("/profile?github_error=forbidden", request.url));
    }
    const db = await getDb();
    const ws = await db.collection("workspaces").findOne({ id: workspaceId });
    const workspaceEnabled =
      ws?.type === "personal" ? ws.github_enabled !== false : ws?.github_enabled === true;
    if (!workspaceEnabled) {
      return NextResponse.redirect(new URL("/profile?github_error=workspace_disabled", request.url));
    }
  }

  const state = crypto.randomBytes(16).toString("hex");
  const redirectUri = getGitHubRedirectUri(request.url);
  const authUrl = getGitHubAuthUrl({ state, includePrivate, redirectUri });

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
