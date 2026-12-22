import crypto from "crypto";
import { NextResponse } from "next/server";
import { getSessionUser } from "@/backend/lib/auth";
import { getGmailAuthUrl, getGmailRedirectUri, isGmailConfigured } from "@/backend/lib/gmail";

export const GMAIL_STATE_COOKIE = "orbyte_gmail_state";

export async function GET(request: Request) {
  const user = await getSessionUser();
  if (!user) {
    return NextResponse.redirect(new URL("/login", request.url));
  }

  if (!isGmailConfigured()) {
    console.error("[ORBYTE Gmail OAuth] Missing GOOGLE_CLIENT_ID or GOOGLE_CLIENT_SECRET in server environment.");
    return NextResponse.redirect(new URL("/calendar?gmail_error=not_configured", request.url));
  }

  const { searchParams } = new URL(request.url);
  const rawNext = searchParams.get("next") || "/calendar";
  const nextPath = rawNext.startsWith("/") && !rawNext.startsWith("//") ? rawNext : "/calendar";

  const state = crypto.randomBytes(16).toString("hex");
  const redirectUri = getGmailRedirectUri(request.url);
  const authUrl = getGmailAuthUrl({ state, redirectUri });

  const response = NextResponse.redirect(authUrl);
  response.cookies.set(GMAIL_STATE_COOKIE, `${user.id}:${state}:${nextPath}`, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 10,
  });

  return response;
}
