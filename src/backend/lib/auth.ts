import { SignJWT, jwtVerify } from "jose";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { getDb } from "@/backend/lib/mongodb";
import type { Profile, Workspace, WorkspaceMember } from "@/types/database";

export const SESSION_COOKIE = "orbyte_session";
export const WORKSPACE_COOKIE = "orbyte_workspace";

function getSecretKey(): Uint8Array {
  const secret = process.env.JWT_SECRET || "orbyte-dev-secret-change-in-production-min-32";
  return new TextEncoder().encode(secret);
}

export function noStoreJson(data: unknown, init?: ResponseInit) {
  const res = NextResponse.json(data, init);
  res.headers.set("Cache-Control", "no-store, no-cache, must-revalidate, private");
  res.headers.set("Pragma", "no-cache");
  return res;
}

export async function signSessionToken(payload: { userId: string; email: string }): Promise<string> {
  return new SignJWT(payload)
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("30d")
    .sign(getSecretKey());
}

export async function verifySessionToken(
  token: string
): Promise<{ userId: string; email: string } | null> {
  try {
    const { payload } = await jwtVerify(token, getSecretKey());
    if (typeof payload.userId === "string" && typeof payload.email === "string") {
      return { userId: payload.userId, email: payload.email };
    }
    return null;
  } catch {
    return null;
  }
}

export async function getSessionUser(): Promise<Profile | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE)?.value;
  if (!token) return null;

  const claims = await verifySessionToken(token);
  if (!claims) return null;

  const db = await getDb();
  const userDoc = await db.collection("users").findOne(
    { id: claims.userId },
    { projection: { _id: 0, password_hash: 0 } }
  );

  return (userDoc as unknown as Profile) ?? null;
}

/**
 * Verifies that `userId` is an active member of `workspaceId`.
 * For personal workspaces, also enforces strict ownership (`created_by === userId`).
 */
export async function requireWorkspaceMembership(
  workspaceId: string,
  userId: string
): Promise<WorkspaceMember | null> {
  if (!workspaceId || !userId) return null;
  const db = await getDb();

  const [membership, workspace] = await Promise.all([
    db.collection("workspace_members").findOne(
      { workspace_id: workspaceId, user_id: userId, status: "active" },
      { projection: { _id: 0 } }
    ),
    db.collection("workspaces").findOne(
      { id: workspaceId },
      { projection: { _id: 0, id: 1, type: 1, created_by: 1 } }
    ),
  ]);

  if (!membership || !workspace) return null;

  const ws = workspace as unknown as Pick<Workspace, "id" | "type" | "created_by">;
  if (ws.type === "personal" && ws.created_by && ws.created_by !== userId) {
    return null;
  }

  return membership as unknown as WorkspaceMember;
}
