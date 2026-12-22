import crypto from "crypto";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { getSessionUser } from "@/backend/lib/auth";
import { getDb } from "@/backend/lib/mongodb";
import {
  encryptToken,
  exchangeGitHubCode,
  fetchGitHubProfile,
  getGitHubRedirectUri,
} from "@/backend/lib/github";
import { GH_STATE_COOKIE } from "@/app/api/github/connect/route";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const code = searchParams.get("code");
  const state = searchParams.get("state");
  const ghError = searchParams.get("error");

  if (ghError) {
    const mapped = ghError === "access_denied" ? "cancelled" : ghError;
    return NextResponse.redirect(
      new URL(`/profile?github_error=${encodeURIComponent(mapped)}`, request.url)
    );
  }

  const user = await getSessionUser();
  if (!user) {
    return NextResponse.redirect(new URL("/login", request.url));
  }

  const cookieStore = await cookies();
  const savedState = cookieStore.get(GH_STATE_COOKIE)?.value;

  if (!code || !state || !savedState || savedState !== `${user.id}:${state}`) {
    return NextResponse.redirect(new URL("/profile?github_error=invalid_state", request.url));
  }

  try {
    const redirectUri = getGitHubRedirectUri(request.url);
    const tokenData = await exchangeGitHubCode(code, redirectUri);
    const ghProfile = await fetchGitHubProfile(tokenData.access_token);
    if (!ghProfile.ok || !ghProfile.data) {
      throw new Error(ghProfile.error || "Failed to fetch GitHub profile");
    }

    const db = await getDb();
    const now = new Date().toISOString();

    await db.collection("github_connections").updateOne(
      { user_id: user.id },
      {
        $set: {
          user_id: user.id,
          github_user_id: ghProfile.data.id,
          github_login: ghProfile.data.login,
          github_name: ghProfile.data.name,
          github_avatar_url: ghProfile.data.avatar_url,
          github_profile_url: ghProfile.data.html_url,
          scope: tokenData.scope,
          access_token: encryptToken(tokenData.access_token),
          status: "connected",
          last_sync_error: null,
          updated_at: now,
        },
        $setOnInsert: {
          id: crypto.randomUUID(),
          connected_at: now,
        },
      },
      { upsert: true }
    );

    const response = NextResponse.redirect(new URL("/profile?github=connected", request.url));
    response.cookies.set(GH_STATE_COOKIE, "", {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      maxAge: 0,
    });
    return response;
  } catch (err) {
    const msg = err instanceof Error ? err.message : "oauth_failed";
    console.error("[ORBYTE GitHub OAuth Callback Error]:", msg);
    return NextResponse.redirect(
      new URL(`/profile?github_error=${encodeURIComponent(msg)}`, request.url)
    );
  }
}
