import bcrypt from "bcryptjs";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getDb } from "@/backend/lib/mongodb";
import { SESSION_COOKIE, WORKSPACE_COOKIE, signSessionToken } from "@/backend/lib/auth";

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const parsed = loginSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid email or password" }, { status: 400 });
    }

    const email = parsed.data.email.trim().toLowerCase();
    const db = await getDb();

    const user = await db.collection("users").findOne({ email });
    if (!user || typeof user.password_hash !== "string") {
      return NextResponse.json({ error: "Invalid email or password" }, { status: 401 });
    }

    const valid = await bcrypt.compare(parsed.data.password, user.password_hash);
    if (!valid) {
      return NextResponse.json({ error: "Invalid email or password" }, { status: 401 });
    }

    const userId = String(user.id);

    // Fetch existing memberships — NEVER create a workspace during login
    const memberships = await db
      .collection("workspace_members")
      .find({ user_id: userId, status: "active" }, { projection: { workspace_id: 1, _id: 0 } })
      .sort({ joined_at: 1 })
      .toArray();

    const memberWsIds = memberships.map((m) => String(m.workspace_id));
    const preferredWsId =
      typeof user.last_active_workspace_id === "string" &&
      memberWsIds.includes(user.last_active_workspace_id)
        ? user.last_active_workspace_id
        : memberWsIds[0] ?? null;

    if (preferredWsId && preferredWsId !== user.last_active_workspace_id) {
      await db.collection("users").updateOne(
        { id: userId },
        { $set: { last_active_workspace_id: preferredWsId, updated_at: new Date().toISOString() } }
      );
    }

    const token = await signSessionToken({ userId, email });
    const response = NextResponse.json({ ok: true, workspaceId: preferredWsId });
    response.cookies.set(SESSION_COOKIE, token, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 60 * 60 * 24 * 30,
    });
    if (preferredWsId) {
      response.cookies.set(WORKSPACE_COOKIE, preferredWsId, {
        httpOnly: true,
        sameSite: "lax",
        secure: process.env.NODE_ENV === "production",
        path: "/",
        maxAge: 60 * 60 * 24 * 30,
      });
    }
    return response;
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Failed to sign in" },
      { status: 500 }
    );
  }
}
