import { getDb } from "@/backend/lib/mongodb";
import { runAssistantCommand, type AssistantContextState, type AssistantResponsePayload } from "@/backend/lib/assistant-engine";

export interface ChatTurn {
  role: "user" | "assistant";
  content: string;
}

const SYSTEM_PROMPT = `You are ORBYTE AI, a dual-mode intelligent assistant:
1. A capable general-purpose AI assistant (like ChatGPT) for programming, debugging, math, science, academics, writing, interview prep, career advice, and general knowledge.
2. An authorized ORBYTE workspace operations manager with access to structured tools for the user's competitions, deadlines, tasks, team progress, calendar, and GitHub activity.

Rules:
- For general-purpose questions (coding, math, explanations, writing, etc.), answer directly, clearly, and thoroughly with formatted markdown and code blocks. Do NOT call ORBYTE tools unless the user is asking about their workspace, projects, tasks, deadlines, team, or GitHub.
- For ORBYTE workspace questions or actions, ALWAYS use the provided tools to read or mutate real database records. Never fabricate deadlines, tasks, team members, or GitHub activity.
- If live web search is needed for post-cutoff current events and no web search tool is available, state clearly that live web access is not enabled rather than guessing.`;

const WORKSPACE_ROUTING_REGEX =
  /\b(orbyte|workspace|hackathons?|competitions?|unstop|deadlines?|rounds?|tasks?|assign|team|members?|calendar|schedule|github|commits?|prs?|pull requests?|issues?|rulebook|progress|overdue|priorit|mark it|delete task|readiness|blocker|briefing|checklist|milestone|stage|submission|command center|plan|roadmap)\b/i;

function getConfiguredProvider(): {
  provider: "gemini" | "openai" | "groq" | null;
  apiKey: string | null;
  model: string;
} {
  if (process.env.GEMINI_API_KEY?.trim()) {
    return {
      provider: "gemini",
      apiKey: process.env.GEMINI_API_KEY.trim(),
      model: process.env.AI_MODEL?.trim() || "gemini-2.5-flash",
    };
  }
  if (process.env.OPENAI_API_KEY?.trim()) {
    return {
      provider: "openai",
      apiKey: process.env.OPENAI_API_KEY.trim(),
      model: process.env.AI_MODEL?.trim() || "gpt-4o-mini",
    };
  }
  if (process.env.GROQ_API_KEY?.trim()) {
    return {
      provider: "groq",
      apiKey: process.env.GROQ_API_KEY.trim(),
      model: process.env.AI_MODEL?.trim() || "llama-3.3-70b-versatile",
    };
  }
  return { provider: null, apiKey: null, model: "" };
}

async function executeWorkspaceTool(
  toolName: string,
  args: Record<string, unknown>,
  ctx: {
    workspaceId: string;
    userId: string;
    userRole: string;
    context?: AssistantContextState;
  }
): Promise<AssistantResponsePayload> {
  if (toolName === "create_or_assign_task") {
    const title = String(args.title || "").trim();
    const assignee = args.assignee ? ` to ${String(args.assignee)}` : "";
    const priority = args.priority ? ` with ${String(args.priority)} priority` : "";
    const due = args.dueDate ? ` due ${String(args.dueDate)}` : "";
    return runAssistantCommand({
      ...ctx,
      question: `Assign ${title} task${assignee}${priority}${due}`,
    });
  }
  if (toolName === "update_task") {
    const title = String(args.title || "it").trim();
    const parts: string[] = [];
    if (args.status) parts.push(`status to ${String(args.status)}`);
    if (args.priority) parts.push(`priority to ${String(args.priority)}`);
    if (args.dueDate) parts.push(`due ${String(args.dueDate)}`);
    return runAssistantCommand({
      ...ctx,
      question: `Update ${title} ${parts.join(" ")}`,
    });
  }
  if (toolName === "get_upcoming_deadlines") {
    return runAssistantCommand({ ...ctx, question: "Which deadline is closest?" });
  }
  if (toolName === "get_pending_tasks") {
    return runAssistantCommand({ ...ctx, question: "Show me all pending tasks" });
  }
  if (toolName === "get_team_progress") {
    return runAssistantCommand({ ...ctx, question: "What is everyone working on?" });
  }
  if (toolName === "get_github_activity") {
    return runAssistantCommand({ ...ctx, question: "Summarize our GitHub activity" });
  }
  return runAssistantCommand({ ...ctx, question: "Give me a workspace overview" });
}

async function callGeminiWithTools(params: {
  apiKey: string;
  model: string;
  history: ChatTurn[];
  question: string;
  workspaceId: string;
  userId: string;
  userRole: string;
  context?: AssistantContextState;
}): Promise<AssistantResponsePayload> {
  const { apiKey, model, history, question, workspaceId, userId, userRole, context } = params;

  const contents = [
    ...history.slice(-10).map((t) => ({
      role: t.role === "assistant" ? "model" : "user",
      parts: [{ text: t.content }],
    })),
    { role: "user", parts: [{ text: question }] },
  ];

  const tools = [
    {
      functionDeclarations: [
        { name: "get_workspace_overview", description: "Get summary of competitions, tasks, calendar, and recent activity in the user's ORBYTE workspace." },
        { name: "get_upcoming_deadlines", description: "Get nearest competition, Unstop, round, and task deadlines." },
        { name: "get_pending_tasks", description: "List pending tasks in the workspace." },
        { name: "get_team_progress", description: "Get member-wise task counts and team workload." },
        { name: "get_github_activity", description: "Get connected GitHub repositories, recent commits, open PRs, and issues." },
        {
          name: "create_or_assign_task",
          description: "Create a new task in ORBYTE and optionally assign it to a team member.",
          parameters: {
            type: "OBJECT",
            properties: {
              title: { type: "STRING" },
              assignee: { type: "STRING" },
              priority: { type: "STRING", enum: ["critical", "high", "medium", "low"] },
              dueDate: { type: "STRING", description: "today, tomorrow, next week, or YYYY-MM-DD" },
            },
            required: ["title"],
          },
        },
        {
          name: "update_task",
          description: "Update status, priority, or due date of an existing task.",
          parameters: {
            type: "OBJECT",
            properties: {
              title: { type: "STRING" },
              status: { type: "STRING", enum: ["todo", "in_progress", "completed"] },
              priority: { type: "STRING", enum: ["critical", "high", "medium", "low"] },
              dueDate: { type: "STRING" },
            },
          },
        },
      ],
    },
  ];

  const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    model
  )}:generateContent?key=${encodeURIComponent(apiKey)}`;

  const res = await fetch(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] },
      contents,
      tools,
    }),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    throw new Error(`Gemini API error (${res.status}): ${errText.slice(0, 180)}`);
  }

  const data = (await res.json()) as {
    candidates?: {
      content?: {
        parts?: { text?: string; functionCall?: { name: string; args?: Record<string, unknown> } }[];
      };
    }[];
  };

  const parts = data.candidates?.[0]?.content?.parts ?? [];
  const fnPart = parts.find((p) => p.functionCall);
  if (fnPart?.functionCall) {
    return executeWorkspaceTool(fnPart.functionCall.name, fnPart.functionCall.args ?? {}, {
      workspaceId,
      userId,
      userRole,
      context,
    });
  }

  const text = parts.map((p) => p.text || "").join("").trim();
  return {
    answer: text || "I could not generate a response. Please try rephrasing.",
  };
}

async function callOpenAICompatible(params: {
  baseUrl: string;
  apiKey: string;
  model: string;
  history: ChatTurn[];
  question: string;
  workspaceId: string;
  userId: string;
  userRole: string;
  context?: AssistantContextState;
}): Promise<AssistantResponsePayload> {
  const { baseUrl, apiKey, model, history, question, workspaceId, userId, userRole, context } = params;

  const messages = [
    { role: "system", content: SYSTEM_PROMPT },
    ...history.slice(-10).map((t) => ({ role: t.role, content: t.content })),
    { role: "user", content: question },
  ];

  const tools = [
    {
      type: "function",
      function: {
        name: "get_workspace_overview",
        description: "Get summary of competitions, tasks, calendar, and recent activity in ORBYTE.",
        parameters: { type: "object", properties: {} },
      },
    },
    {
      type: "function",
      function: {
        name: "get_upcoming_deadlines",
        description: "Get nearest competition, Unstop, round, and task deadlines.",
        parameters: { type: "object", properties: {} },
      },
    },
    {
      type: "function",
      function: {
        name: "get_pending_tasks",
        description: "List pending tasks in the workspace.",
        parameters: { type: "object", properties: {} },
      },
    },
    {
      type: "function",
      function: {
        name: "get_team_progress",
        description: "Get member-wise task counts and team workload.",
        parameters: { type: "object", properties: {} },
      },
    },
    {
      type: "function",
      function: {
        name: "get_github_activity",
        description: "Get connected GitHub repositories, commits, PRs, and issues.",
        parameters: { type: "object", properties: {} },
      },
    },
    {
      type: "function",
      function: {
        name: "create_or_assign_task",
        description: "Create a new task in ORBYTE and optionally assign it to a team member.",
        parameters: {
          type: "object",
          properties: {
            title: { type: "string" },
            assignee: { type: "string" },
            priority: { type: "string", enum: ["critical", "high", "medium", "low"] },
            dueDate: { type: "string" },
          },
          required: ["title"],
        },
      },
    },
    {
      type: "function",
      function: {
        name: "update_task",
        description: "Update status, priority, or due date of an existing task.",
        parameters: {
          type: "object",
          properties: {
            title: { type: "string" },
            status: { type: "string", enum: ["todo", "in_progress", "completed"] },
            priority: { type: "string", enum: ["critical", "high", "medium", "low"] },
            dueDate: { type: "string" },
          },
        },
      },
    },
  ];

  const res = await fetch(`${baseUrl}/chat/completions`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({ model, messages, tools, tool_choice: "auto" }),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => "");
    throw new Error(`LLM API error (${res.status}): ${errText.slice(0, 180)}`);
  }

  const data = (await res.json()) as {
    choices?: {
      message?: {
        content?: string | null;
        tool_calls?: { function?: { name: string; arguments?: string } }[];
      };
    }[];
  };

  const msg = data.choices?.[0]?.message;
  const tc = msg?.tool_calls?.[0]?.function;
  if (tc?.name) {
    let args: Record<string, unknown> = {};
    try {
      args = tc.arguments ? JSON.parse(tc.arguments) : {};
    } catch {
      args = {};
    }
    return executeWorkspaceTool(tc.name, args, { workspaceId, userId, userRole, context });
  }

  return {
    answer: msg?.content?.trim() || "I could not generate a response.",
  };
}

export async function runHybridAssistant(params: {
  workspaceId: string;
  userId: string;
  userRole: string;
  question: string;
  rulebookText?: string;
  history?: ChatTurn[];
  context?: AssistantContextState;
  confirmedAction?: Parameters<typeof runAssistantCommand>[0]["confirmedAction"];
}): Promise<AssistantResponsePayload & { llmConfigured: boolean; provider?: string }> {
  const { workspaceId, userId, userRole, question, rulebookText, history = [], context, confirmedAction } = params;

  // Always handle confirmed actions and rulebooks directly
  if (confirmedAction || (rulebookText && rulebookText.trim().length > 20)) {
    const res = await runAssistantCommand({
      workspaceId,
      userId,
      userRole,
      question,
      rulebookText,
      context,
      confirmedAction,
    });
    return { ...res, llmConfigured: Boolean(getConfiguredProvider().provider) };
  }

  const cfg = getConfiguredProvider();

  if (cfg.provider && cfg.apiKey) {
    try {
      if (cfg.provider === "gemini") {
        const res = await callGeminiWithTools({
          apiKey: cfg.apiKey,
          model: cfg.model,
          history,
          question,
          workspaceId,
          userId,
          userRole,
          context,
        });
        return { ...res, llmConfigured: true, provider: "gemini" };
      }

      const baseUrl =
        cfg.provider === "groq" ? "https://api.groq.com/openai/v1" : "https://api.openai.com/v1";
      const res = await callOpenAICompatible({
        baseUrl,
        apiKey: cfg.apiKey,
        model: cfg.model,
        history,
        question,
        workspaceId,
        userId,
        userRole,
        context,
      });
      return { ...res, llmConfigured: true, provider: cfg.provider };
    } catch (err) {
      console.error("[ORBYTE LLM Provider Error]:", err instanceof Error ? err.message : "unknown");
      // Fall back to workspace engine if it's a workspace query
      if (WORKSPACE_ROUTING_REGEX.test(question)) {
        const wsRes = await runAssistantCommand({
          workspaceId,
          userId,
          userRole,
          question,
          context,
        });
        return { ...wsRes, llmConfigured: true, provider: cfg.provider };
      }
      return {
        answer: `The configured AI model (${cfg.provider}) returned an error. Please check your API key or quota and try again.`,
        llmConfigured: true,
        provider: cfg.provider,
      };
    }
  }

  // No LLM key configured: handle workspace queries/commands & greetings natively,
  // and honestly explain the missing LLM key for open-ended general knowledge questions.
  const isGreeting = /^(hi|hello|hey|yo|sup|good\s+(morning|afternoon|evening))[\s!.,?]*$/i.test(
    question.trim()
  );

  if (isGreeting || WORKSPACE_ROUTING_REGEX.test(question) || context?.lastTaskId) {
    // Verify db reachable & run workspace engine
    await getDb();
    const res = await runAssistantCommand({
      workspaceId,
      userId,
      userRole,
      question,
      context,
    });
    return { ...res, llmConfigured: false };
  }

  return {
    llmConfigured: false,
    answer:
      "General-purpose AI reasoning (coding, math, research, writing, and general Q&A) requires an LLM API key (`GEMINI_API_KEY`, `OPENAI_API_KEY`, or `GROQ_API_KEY`) in your server `.env.local`.\n\nORBYTE workspace commands (deadlines, pending tasks, team workload, GitHub activity, and creating/assigning tasks) are active right now.",
  };
}
