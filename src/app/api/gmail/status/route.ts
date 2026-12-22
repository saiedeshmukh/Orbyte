import { getSessionUser, noStoreJson } from "@/backend/lib/auth";
import { getDb } from "@/backend/lib/mongodb";
import { isGmailConfigured } from "@/backend/lib/gmail";

export async function GET() {
  try {
    const user = await getSessionUser();
    if (!user) return noStoreJson({ error: "Unauthorized" }, { status: 401 });

    const db = await getDb();
    const conn = await db.collection("gmail_connections").findOne(
      { user_id: user.id },
      { projection: { _id: 0, access_token: 0, refresh_token: 0 } }
    );

    return noStoreJson({
      configured: isGmailConfigured(),
      connected: Boolean(conn && conn.status === "connected"),
      connection: conn ?? null,
    });
  } catch (err) {
    return noStoreJson(
      { error: err instanceof Error ? err.message : "Failed to load Gmail status" },
      { status: 500 }
    );
  }
}
