import crypto from "crypto";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { getSessionUser } from "@/backend/lib/auth";
import { getDb } from "@/backend/lib/mongodb";
import { encryptToken } from "@/backend/lib/github";
import { exchangeGmailCode, fetchGoogleEmail, getGmailRedirectUri } from "@/backend/lib/gmail";
import { GMAIL_STATE_COOKIE } from "@/app/api/gmail/connect/route";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const code = searchParams.get("code");
  const state = searchParams.get("state");
  const oauthError = searchParams.get("error");

  if (oauthError) {
    const mapped = oauthError === "access_denied" ? "cancelled" : oauthError;
    return NextResponse.redirect(
      new URL(`/calendar?gmail_error=${encodeURIComponent(mapped)}`, request.url)
    );
  }

  const user = await getSessionUser();
  if (!user) {
    return NextResponse.redirect(new URL("/login", request.url));
  }

  const cookieStore = await cookies();
  const savedState = cookieStore.get(GMAIL_STATE_COOKIE)?.value;
  const parts = savedState ? savedState.split(":") : [];
  const savedUserId = parts[0];
  const savedNonce = parts[1];
  const nextPath = parts.slice(2).join(":") || "/calendar";

  if (!code || !state || !savedState || savedUserId !== user.id || savedNonce !== state) {
    return NextResponse.redirect(new URL(`${nextPath}?gmail_error=invalid_state`, request.url));
  }

  try {
    const redirectUri = getGmailRedirectUri(request.url);
    const tokenData = await exchangeGmailCode(code, redirectUri);
    const email = await fetchGoogleEmail(tokenData.access_token);

    const db = await getDb();
    const now = new Date().toISOString();

    await db.collection("gmail_connections").updateOne(
      { user_id: user.id },
      {
        $set: {
          user_id: user.id,
          email,
          scope: tokenData.scope,
          access_token: encryptToken(tokenData.access_token),
          ...(tokenData.refresh_token
            ? { refresh_token: encryptToken(tokenData.refresh_token) }
            : {}),
          status: "connected",
          updated_at: now,
        },
        $setOnInsert: {
          id: crypto.randomUUID(),
          connected_at: now,
        },
      },
      { upsert: true }
    );

    const response = NextResponse.redirect(new URL(`${nextPath}?gmail=connected`, request.url));
    response.cookies.set(GMAIL_STATE_COOKIE, "", {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      maxAge: 0,
    });
    return response;
  } catch (err) {
    const msg = err instanceof Error ? err.message : "oauth_failed";
    console.error("[ORBYTE Gmail OAuth Callback Error]:", msg);
    return NextResponse.redirect(
      new URL(`/calendar?gmail_error=${encodeURIComponent(msg)}`, request.url)
    );
  }
}
