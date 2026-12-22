import { getSessionUser, noStoreJson } from "@/backend/lib/auth";
import { getDb } from "@/backend/lib/mongodb";
import { decryptToken } from "@/backend/lib/github";
import { scanUnstopRegistrationEmails } from "@/backend/lib/gmail";

export async function GET() {
  try {
    const user = await getSessionUser();
    if (!user) return noStoreJson({ error: "Unauthorized" }, { status: 401 });

    const db = await getDb();
    const conn = await db.collection("gmail_connections").findOne({ user_id: user.id });
    if (!conn || conn.status !== "connected" || typeof conn.access_token !== "string") {
      return noStoreJson({ connected: false, items: [] });
    }

    const res = await scanUnstopRegistrationEmails(decryptToken(conn.access_token));
    if (res.status === 401) {
      await db
        .collection("gmail_connections")
        .updateOne({ user_id: user.id }, { $set: { status: "revoked", updated_at: new Date().toISOString() } });
      return noStoreJson({ connected: false, revoked: true, error: res.error, items: [] }, { status: 401 });
    }

    if (!res.ok) {
      return noStoreJson({ connected: true, error: res.error, items: [] }, { status: res.status });
    }

    return noStoreJson({ connected: true, items: res.items });
  } catch (err) {
    return noStoreJson(
      { error: err instanceof Error ? err.message : "Failed to scan Gmail for Unstop registrations" },
      { status: 500 }
    );
  }
}
