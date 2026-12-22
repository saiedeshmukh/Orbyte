export interface DetectedUnstopEmail {
  messageId: string;
  subject: string;
  eventName: string;
  confirmationStatus: "confirmed" | "shortlisted" | "reminder";
  detectedDate: string | null;
  unstopUrl: string | null;
  receivedAt: string;
  snippet: string;
}

export function isGmailConfigured(): boolean {
  return Boolean(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);
}

export function getGmailRedirectUri(requestUrl?: string): string {
  if (process.env.GOOGLE_REDIRECT_URI) return process.env.GOOGLE_REDIRECT_URI;
  if (requestUrl) {
    try {
      return `${new URL(requestUrl).origin}/api/gmail/callback`;
    } catch {
      // fall through
    }
  }
  const appUrl = process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";
  return `${appUrl.replace(/\/+$/, "")}/api/gmail/callback`;
}

export function getGmailAuthUrl(params: { state: string; redirectUri?: string }): string {
  const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  url.searchParams.set("client_id", process.env.GOOGLE_CLIENT_ID!);
  url.searchParams.set("redirect_uri", params.redirectUri || getGmailRedirectUri());
  url.searchParams.set("response_type", "code");
  url.searchParams.set(
    "scope",
    "https://www.googleapis.com/auth/gmail.readonly https://www.googleapis.com/auth/userinfo.email"
  );
  url.searchParams.set("access_type", "offline");
  url.searchParams.set("prompt", "consent");
  url.searchParams.set("state", params.state);
  return url.toString();
}

export async function exchangeGmailCode(
  code: string,
  redirectUri?: string
): Promise<{
  access_token: string;
  refresh_token?: string;
  scope: string;
}> {
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: process.env.GOOGLE_CLIENT_ID!,
      client_secret: process.env.GOOGLE_CLIENT_SECRET!,
      redirect_uri: redirectUri || getGmailRedirectUri(),
      grant_type: "authorization_code",
    }),
  });

  const data = (await res.json()) as {
    access_token?: string;
    refresh_token?: string;
    scope?: string;
    error?: string;
    error_description?: string;
  };

  if (!res.ok || !data.access_token) {
    throw new Error(data.error_description || data.error || "Gmail OAuth token exchange failed");
  }

  return {
    access_token: data.access_token,
    refresh_token: data.refresh_token,
    scope: data.scope || "gmail.readonly",
  };
}

export async function fetchGoogleEmail(accessToken: string): Promise<string | null> {
  const res = await fetch("https://www.googleapis.com/oauth2/v2/userinfo", {
    headers: { Authorization: `Bearer ${accessToken}` },
    cache: "no-store",
  });
  if (!res.ok) return null;
  const data = (await res.json()) as { email?: string };
  return data.email ?? null;
}

function extractDateFromText(text: string): string | null {
  const isoMatch = text.match(/\b(20\d{2}-\d{2}-\d{2})\b/);
  if (isoMatch) return isoMatch[1];

  const monthMatch = text.match(
    /\b(\d{1,2}\s+(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\s+20\d{2})\b/i
  );
  if (monthMatch) {
    const d = new Date(monthMatch[1]);
    if (!Number.isNaN(d.getTime())) return d.toISOString().slice(0, 10);
  }
  return null;
}

function extractEventName(subject: string): string {
  return subject
    .replace(/^(re:|fwd:)\s*/i, "")
    .replace(/registration\s+(confirmed|successful|complete)\s*(for|:|-)?\s*/i, "")
    .replace(/you\s+are\s+registered\s+(for|:)\s*/i, "")
    .replace(/\s*\|\s*unstop.*$/i, "")
    .trim() || "Unstop Event";
}

export async function scanUnstopRegistrationEmails(accessToken: string): Promise<{
  ok: boolean;
  status: number;
  items: DetectedUnstopEmail[];
  error?: string;
}> {
  const query = encodeURIComponent('(from:unstop.com OR "Unstop") (registration OR registered OR shortlisted OR deadline)');
  const listRes = await fetch(
    `https://gmail.googleapis.com/gmail/v1/users/me/messages?q=${query}&maxResults=12`,
    {
      headers: { Authorization: `Bearer ${accessToken}` },
      cache: "no-store",
    }
  );

  if (listRes.status === 401) {
    return { ok: false, status: 401, items: [], error: "Gmail authorization expired. Please reconnect." };
  }
  if (!listRes.ok) {
    return { ok: false, status: listRes.status, items: [], error: `Gmail API error (${listRes.status})` };
  }

  const listData = (await listRes.json()) as { messages?: { id: string }[] };
  const messages = listData.messages ?? [];
  if (messages.length === 0) return { ok: true, status: 200, items: [] };

  const details = await Promise.all(
    messages.slice(0, 10).map(async (m) => {
      const r = await fetch(
        `https://gmail.googleapis.com/gmail/v1/users/me/messages/${m.id}?format=metadata&metadataHeaders=Subject&metadataHeaders=Date`,
        {
          headers: { Authorization: `Bearer ${accessToken}` },
          cache: "no-store",
        }
      );
      if (!r.ok) return null;
      return (await r.json()) as {
        id: string;
        snippet?: string;
        internalDate?: string;
        payload?: { headers?: { name: string; value: string }[] };
      };
    })
  );

  const items: DetectedUnstopEmail[] = [];
  for (const msg of details) {
    if (!msg) continue;
    const headers = msg.payload?.headers ?? [];
    const subject = headers.find((h) => h.name.toLowerCase() === "subject")?.value || "Unstop Registration";
    const snippet = msg.snippet || "";
    const combined = `${subject} ${snippet}`;
    const urlMatch = combined.match(/https?:\/\/(?:www\.)?unstop\.com\/[^\s"'<>)]+/i);
    const confirmationStatus: DetectedUnstopEmail["confirmationStatus"] = /shortlist/i.test(combined)
      ? "shortlisted"
      : /confirm|registered|welcome/i.test(combined)
        ? "confirmed"
        : "reminder";

    items.push({
      messageId: msg.id,
      subject,
      eventName: extractEventName(subject),
      confirmationStatus,
      detectedDate: extractDateFromText(combined),
      unstopUrl: urlMatch ? urlMatch[0] : null,
      receivedAt: msg.internalDate
        ? new Date(Number(msg.internalDate)).toISOString()
        : new Date().toISOString(),
      snippet,
    });
  }

  return { ok: true, status: 200, items };
}
