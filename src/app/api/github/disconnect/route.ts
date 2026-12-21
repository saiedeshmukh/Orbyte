import { getSessionUser, noStoreJson } from "@/lib/auth";
import { getDb } from "@/lib/mongodb";

export async function POST() {
  try {
    const user = await getSessionUser();
    if (!user) return noStoreJson({ error: "Unauthorized" }, { status: 401 });

    const db = await getDb();
    await db.collection("github_connections").deleteOne({ user_id: user.id });

    return noStoreJson({ ok: true });
  } catch (err) {
    return noStoreJson(
      { error: err instanceof Error ? err.message : "Failed to disconnect GitHub" },
      { status: 500 }
    );
  }
}
