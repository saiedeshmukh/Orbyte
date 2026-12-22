import { NextResponse } from "next/server";
import { getSessionUser, noStoreJson, requireWorkspaceMembership } from "@/backend/lib/auth";
import { runHybridAssistant, type ChatTurn } from "@/backend/lib/llm-assistant";

export async function POST(request: Request) {
  try {
    const user = await getSessionUser();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const body = await request.json();
    const workspaceId = String(body.workspaceId || "");
    const question = String(body.question || "").trim();

    if (!workspaceId || (!question && !body.confirmedAction)) {
      return NextResponse.json(
        { error: "workspaceId and question are required" },
        { status: 400 }
      );
    }

    const membership = await requireWorkspaceMembership(workspaceId, user.id);
    if (!membership) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

    const history: ChatTurn[] = Array.isArray(body.history)
      ? body.history
          .filter(
            (h: unknown): h is ChatTurn =>
              Boolean(h) &&
              typeof h === "object" &&
              ((h as ChatTurn).role === "user" || (h as ChatTurn).role === "assistant") &&
              typeof (h as ChatTurn).content === "string"
          )
          .slice(-12)
      : [];

    const result = await runHybridAssistant({
      workspaceId,
      userId: user.id,
      userRole: String(membership.role || "member"),
      question: question || "Confirm action",
      rulebookText: typeof body.rulebookText === "string" ? body.rulebookText : undefined,
      history,
      context: body.context,
      confirmedAction: body.confirmedAction,
    });

    return noStoreJson(result);
  } catch (err) {
    console.error("[ORBYTE AI Assistant Error]:", err instanceof Error ? err.message : "unknown");
    return NextResponse.json(
      { error: "Failed to process assistant request" },
      { status: 500 }
    );
  }
}
