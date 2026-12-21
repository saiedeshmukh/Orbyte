import crypto from "crypto";
import bcrypt from "bcryptjs";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/lib/mongodb";
import { SESSION_COOKIE, WORKSPACE_COOKIE, signSessionToken } from "@/lib/auth";
import { slugify } from "@/lib/utils";

const signupSchema = z.object({
  fullName: z.string().min(1).max(100),
  email: z.string().email(),
  password: z.string().min(6).max(128),
  accountType: z.enum(["personal", "team"]).default("personal"),
  teamName: z.string().max(80).optional(),
});

export const DEFAULT_NOTIFICATION_PREFS = {
  deadline_7d: true,
  deadline_3d: true,
  deadline_1d: true,
  deadline_0d: true,
  round_updates: true,
  result_announcements: true,
  task_assignments: true,
  overdue_tasks: true,
};

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const parsed = signupSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid signup details" }, { status: 400 });
    }

    const email = parsed.data.email.trim().toLowerCase();
    const fullName = parsed.data.fullName.trim();
    const { accountType, teamName } = parsed.data;
    const db = await getDb();

    if (accountType === "team" && (!teamName || teamName.trim().length < 2)) {
      return NextResponse.json(
        { error: "Team name must be at least 2 characters." },
        { status: 400 }
      );
    }

    const now = new Date().toISOString();
    const userId = crypto.randomUUID();
    const workspaceId = crypto.randomUUID();
    const passwordHash = await bcrypt.hash(parsed.data.password, 10);

    try {
      await db.collection("users").insertOne({
        id: userId,
        email,
        password_hash: passwordHash,
        full_name: fullName,
        avatar_url: null,
        role_title: accountType === "personal" ? "Competitor" : "Team Admin",
        bio: "",
        telegram_username: "",
        account_type: accountType,
        personal_workspace_id: accountType === "personal" ? workspaceId : null,
        last_active_workspace_id: workspaceId,
        created_at: now,
        updated_at: now,
      });
    } catch (err: unknown) {
      const code = (err as { code?: number })?.code;
      if (code === 11000) {
        return NextResponse.json(
          { error: "An account with this email already exists." },
          { status: 409 }
        );
      }
      throw err;
    }

    let generatedInviteCode: string | null = null;

    if (accountType === "personal") {
      await db.collection("workspaces").insertOne({
        id: workspaceId,
        name: `${fullName.split(" ")[0]}'s Orbit`,
        slug: `${slugify(fullName)}-${Math.random().toString(36).slice(2, 6)}`,
        type: "personal",
        description: "Personal competition workspace",
        invite_code: crypto.randomBytes(8).toString("hex"),
        telegram_chat_id: "",
        telegram_enabled: false,
        notification_preferences: DEFAULT_NOTIFICATION_PREFS,
        created_by: userId,
        created_at: now,
        updated_at: now,
      });
    } else {
      const cleanTeamName = teamName!.trim();
      generatedInviteCode = crypto.randomBytes(8).toString("hex");
      await db.collection("workspaces").insertOne({
        id: workspaceId,
        name: cleanTeamName,
        slug: `${slugify(cleanTeamName)}-${Math.random().toString(36).slice(2, 6)}`,
        type: "team",
        description: "Team competition workspace",
        invite_code: generatedInviteCode,
        telegram_chat_id: "",
        telegram_enabled: false,
        notification_preferences: DEFAULT_NOTIFICATION_PREFS,
        created_by: userId,
        created_at: now,
        updated_at: now,
      });

      // Create initial 7-day active invitation code in invitations collection
      await db.collection("invitations").insertOne({
        id: crypto.randomUUID(),
        workspace_id: workspaceId,
        code: generatedInviteCode,
        created_by: userId,
        expires_at: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
        status: "active",
        used_count: 0,
        created_at: now,
      });
    }

    await db.collection("workspace_members").insertOne({
      id: crypto.randomUUID(),
      workspace_id: workspaceId,
      user_id: userId,
      role: "admin",
      status: "active",
      joined_at: now,
    });

    const token = await signSessionToken({ userId, email });
    const response = NextResponse.json({
      ok: true,
      userId,
      workspaceId,
      accountType,
      inviteCode: generatedInviteCode,
    });
    response.cookies.set(SESSION_COOKIE, token, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 60 * 60 * 24 * 30,
    });
    response.cookies.set(WORKSPACE_COOKIE, workspaceId, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 60 * 60 * 24 * 30,
    });
    return response;
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to create account" },
      { status: 500 }
    );
  }
}
