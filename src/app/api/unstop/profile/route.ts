import { getSessionUser, noStoreJson, requireWorkspaceMembership } from "@/backend/lib/auth";
import { getDb } from "@/backend/lib/mongodb";
import { isValidUnstopUrl } from "@/backend/lib/unstop";

export async function GET(request: Request) {
  try {
    const user = await getSessionUser();
    if (!user) return noStoreJson({ error: "Unauthorized" }, { status: 401 });

    const { searchParams } = new URL(request.url);
    const workspaceId = searchParams.get("workspaceId");
    if (!workspaceId) return noStoreJson({ error: "workspaceId required" }, { status: 400 });

    const membership = await requireWorkspaceMembership(workspaceId, user.id);
    if (!membership) return noStoreJson({ error: "Forbidden" }, { status: 403 });

    const db = await getDb();
    const profile = await db
      .collection("unstop_profiles")
      .findOne({ workspace_id: workspaceId, user_id: user.id }, { projection: { _id: 0 } });

    return noStoreJson({ profile: profile ?? null });
  } catch (err) {
    return noStoreJson(
      { error: err instanceof Error ? err.message : "Failed to load Unstop profile" },
      { status: 500 }
    );
  }
}

export async function PUT(request: Request) {
  try {
    const user = await getSessionUser();
    if (!user) return noStoreJson({ error: "Unauthorized" }, { status: 401 });

    const body = await request.json();
    const workspaceId = String(body.workspaceId || "");
    const profileUrl = String(body.profile_url || "").trim();
    const handle = String(body.handle || "").trim();

    if (!workspaceId) return noStoreJson({ error: "workspaceId required" }, { status: 400 });
    if (profileUrl && !isValidUnstopUrl(profileUrl)) {
      return noStoreJson(
        { error: "Please enter a valid unstop.com profile URL." },
        { status: 400 }
      );
    }

    const membership = await requireWorkspaceMembership(workspaceId, user.id);
    if (!membership) return noStoreJson({ error: "Forbidden" }, { status: 403 });

    const db = await getDb();
    const now = new Date().toISOString();

    if (!profileUrl) {
      await db
        .collection("unstop_profiles")
        .deleteOne({ workspace_id: workspaceId, user_id: user.id });
      return noStoreJson({ profile: null });
    }

    const derivedHandle =
      handle ||
      profileUrl
        .split("/")
        .filter(Boolean)
        .pop() ||
      "unstop-user";

    await db.collection("unstop_profiles").updateOne(
      { workspace_id: workspaceId, user_id: user.id },
      {
        $set: {
          workspace_id: workspaceId,
          user_id: user.id,
          profile_url: profileUrl,
          handle: derivedHandle,
          verification_mode: "manual_link",
          updated_at: now,
        },
        $setOnInsert: {
          created_at: now,
        },
      },
      { upsert: true }
    );

    const saved = await db
      .collection("unstop_profiles")
      .findOne({ workspace_id: workspaceId, user_id: user.id }, { projection: { _id: 0 } });

    return noStoreJson({ profile: saved });
  } catch (err) {
    return noStoreJson(
      { error: err instanceof Error ? err.message : "Failed to save Unstop profile" },
      { status: 500 }
    );
  }
}
