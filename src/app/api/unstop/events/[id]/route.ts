import { getSessionUser, noStoreJson, requireWorkspaceMembership } from "@/backend/lib/auth";
import { getDb } from "@/backend/lib/mongodb";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getSessionUser();
    if (!user) return noStoreJson({ error: "Unauthorized" }, { status: 401 });

    const { id } = await context.params;
    const db = await getDb();
    const event = await db.collection("unstop_events").findOne({ id }, { projection: { _id: 0 } });
    if (!event) return noStoreJson({ error: "Unstop event not found" }, { status: 404 });

    const membership = await requireWorkspaceMembership(String(event.workspace_id), user.id);
    if (!membership) return noStoreJson({ error: "Forbidden" }, { status: 403 });

    return noStoreJson({ event });
  } catch (err) {
    return noStoreJson(
      { error: err instanceof Error ? err.message : "Failed to load Unstop event" },
      { status: 500 }
    );
  }
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getSessionUser();
    if (!user) return noStoreJson({ error: "Unauthorized" }, { status: 401 });

    const { id } = await context.params;
    const db = await getDb();
    const existing = await db.collection("unstop_events").findOne({ id });
    if (!existing) return noStoreJson({ error: "Unstop event not found" }, { status: 404 });

    const membership = await requireWorkspaceMembership(String(existing.workspace_id), user.id);
    if (!membership) return noStoreJson({ error: "Forbidden" }, { status: 403 });

    const body = await request.json();
    const updates: Record<string, unknown> = { updated_at: new Date().toISOString() };
    const allowed = [
      "title",
      "organizer",
      "category",
      "mode",
      "eligibility",
      "location",
      "prize_pool",
      "description",
      "registration_deadline",
      "event_date",
      "submission_deadline",
      "official_url",
      "status",
      "shared_with_team",
      "notes",
    ];
    for (const key of allowed) {
      if (body[key] !== undefined) updates[key] = body[key];
    }

    await db.collection("unstop_events").updateOne({ id }, { $set: updates });
    const updated = await db.collection("unstop_events").findOne({ id }, { projection: { _id: 0 } });
    return noStoreJson({ event: updated });
  } catch (err) {
    return noStoreJson(
      { error: err instanceof Error ? err.message : "Failed to update Unstop event" },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const user = await getSessionUser();
    if (!user) return noStoreJson({ error: "Unauthorized" }, { status: 401 });

    const { id } = await context.params;
    const db = await getDb();
    const existing = await db.collection("unstop_events").findOne({ id });
    if (!existing) return noStoreJson({ error: "Unstop event not found" }, { status: 404 });

    const membership = await requireWorkspaceMembership(String(existing.workspace_id), user.id);
    if (!membership) return noStoreJson({ error: "Forbidden" }, { status: 403 });

    await db.collection("unstop_events").deleteOne({ id });
    return noStoreJson({ ok: true });
  } catch (err) {
    return noStoreJson(
      { error: err instanceof Error ? err.message : "Failed to delete Unstop event" },
      { status: 500 }
    );
  }
}
