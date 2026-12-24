export interface ExtractedUnstopEvent {
  title: string;
  organizer: string;
  description: string | null;
  event_date: string | null;
  registration_deadline: string | null;
  submission_deadline: string | null;
  round_dates: { name: string; date: string }[];
  source_url: string;
}

export function isValidUnstopUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return false;
    const host = parsed.hostname.toLowerCase();
    return host === "unstop.com" || host === "www.unstop.com";
  } catch {
    return false;
  }
}

function toIsoDate(input: unknown): string | null {
  if (typeof input !== "string" || !input.trim()) return null;
  const d = new Date(input.trim());
  if (Number.isNaN(d.getTime())) return null;
  return d.toISOString().slice(0, 10);
}

function extractMetaTag(html: string, attrName: string, attrValue: string): string | null {
  const regex = new RegExp(
    `<meta[^>]+${attrName}=["']${attrValue}["'][^>]+content=["']([^"']+)["']|<meta[^>]+content=["']([^"']+)["'][^>]+${attrName}=["']${attrValue}["']`,
    "i"
  );
  const match = html.match(regex);
  const raw = match?.[1] || match?.[2] || null;
  return raw ? decodeHtmlEntities(raw.trim()) : null;
}

function decodeHtmlEntities(str: string): string {
  return str
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'");
}

function deriveSlugTitle(urlStr: string): string {
  try {
    const pathname = new URL(urlStr).pathname;
    const parts = pathname.split("/").filter(Boolean);
    const last = parts[parts.length - 1] || "Unstop Event";
    return last
      .replace(/-\d+$/, "")
      .replace(/-/g, " ")
      .replace(/\b\w/g, (c) => c.toUpperCase());
  } catch {
    return "Unstop Event";
  }
}

export async function extractUnstopEvent(rawUrl: string): Promise<{
  ok: boolean;
  partial: boolean;
  warning?: string;
  extracted: ExtractedUnstopEvent;
}> {
  const url = rawUrl.trim();
  const fallback: ExtractedUnstopEvent = {
    title: deriveSlugTitle(url),
    organizer: "Unstop",
    description: null,
    event_date: null,
    registration_deadline: null,
    submission_deadline: null,
    round_dates: [],
    source_url: url,
  };

  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36",
        Accept: "text/html,application/xhtml+xml",
      },
      cache: "no-store",
    });
    clearTimeout(timer);

    if (!res.ok) {
      return {
        ok: true,
        partial: true,
        warning: `Unstop returned HTTP ${res.status}. You can still enter or edit the event dates manually below.`,
        extracted: fallback,
      };
    }

    const html = await res.text();

    // 1. Parse JSON-LD structured event metadata if present
    const ldMatches = [...html.matchAll(/<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)];
    let ldTitle: string | null = null;
    let ldDesc: string | null = null;
    let ldOrg: string | null = null;
    let ldStart: string | null = null;
    let ldEnd: string | null = null;

    for (const m of ldMatches) {
      try {
        const parsed = JSON.parse(m[1].trim());
        const items = Array.isArray(parsed) ? parsed : [parsed];
        for (const item of items) {
          if (item && (item["@type"] === "Event" || item["@type"] === "Hackathon" || item.name)) {
            ldTitle = ldTitle || (typeof item.name === "string" ? item.name : null);
            ldDesc = ldDesc || (typeof item.description === "string" ? item.description : null);
            ldOrg =
              ldOrg ||
              (typeof item.organizer?.name === "string" ? item.organizer.name : null);
            ldStart = ldStart || toIsoDate(item.startDate);
            ldEnd = ldEnd || toIsoDate(item.endDate);
          }
        }
      } catch {
        // Ignore malformed JSON-LD blocks
      }
    }

    // 2. OpenGraph fallbacks
    const ogTitle = extractMetaTag(html, "property", "og:title");
    const ogDesc =
      extractMetaTag(html, "property", "og:description") ||
      extractMetaTag(html, "name", "description");

    const title = (ldTitle || ogTitle || fallback.title)
      .replace(/\s*\|\s*Unstop.*$/i, "")
      .trim();

    const extracted: ExtractedUnstopEvent = {
      title,
      organizer: ldOrg || "Unstop",
      description: ldDesc || ogDesc || null,
      event_date: ldStart,
      registration_deadline: ldStart,
      submission_deadline: ldEnd,
      round_dates: [],
      source_url: url,
    };

    const partial = !extracted.event_date && !extracted.submission_deadline;
    return {
      ok: true,
      partial,
      warning: partial
        ? "Public metadata extracted, but exact deadlines were not embedded in static HTML. Please confirm or enter dates below."
        : undefined,
      extracted,
    };
  } catch {
    return {
      ok: true,
      partial: true,
      warning:
        "Could not fetch live page metadata (timeout or access restriction). Enter the dates manually below to save this Unstop event.",
      extracted: fallback,
    };
  }
}

export interface PublicUnstopOpportunity {
  unstop_id: number;
  title: string;
  organizer: string;
  logo_url: string | null;
  category: string;
  mode: "online" | "offline" | "hybrid";
  eligibility: string | null;
  location: string | null;
  prize_pool: string | null;
  team_size: string | null;
  description: string | null;
  registration_start: string | null;
  registration_deadline: string | null;
  event_date: string | null;
  official_url: string;
  remain_days: string | null;
  register_count: number;
  is_closed: boolean;
}

function stripHtmlTags(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const cleaned = decodeHtmlEntities(raw.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim());
  return cleaned || null;
}

function formatPrize(prizes: unknown): string | null {
  if (!Array.isArray(prizes) || prizes.length === 0) return null;
  const first = prizes[0] as { cash?: unknown; others?: string; currency?: string };
  if (first?.cash) return `${first.currency || "₹"}${first.cash}`;
  if (first?.others) return String(first.others);
  return `${prizes.length} prize${prizes.length > 1 ? "s" : ""}`;
}

export async function fetchPublicUnstopOpportunities(opts?: {
  categories?: string[];
  perPage?: number;
}): Promise<{
  ok: boolean;
  items: PublicUnstopOpportunity[];
  error?: string;
}> {
  const categories = opts?.categories ?? ["hackathons", "competitions", "workshops"];
  const perPage = Math.min(Math.max(opts?.perPage ?? 20, 5), 30);

  const results = await Promise.all(
    categories.map(async (oppType) => {
      const url = `https://unstop.com/api/public/opportunity/search-result?opportunity=${encodeURIComponent(
        oppType
      )}&per_page=${perPage}&page=1&oppstatus=open`;

      for (let attempt = 0; attempt < 2; attempt++) {
        try {
          const controller = new AbortController();
          const timer = setTimeout(() => controller.abort(), 9000);
          const res = await fetch(url, {
            signal: controller.signal,
            headers: {
              "User-Agent":
                "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36",
              Accept: "application/json",
            },
            cache: "no-store",
          });
          clearTimeout(timer);

          if (res.status === 429) {
            await new Promise((r) => setTimeout(r, 600));
            continue;
          }
          if (!res.ok) return [];

          const json = (await res.json()) as {
            data?: { data?: Record<string, unknown>[] };
          };
          const rows = json?.data?.data ?? [];

          return rows.map((item): PublicUnstopOpportunity => {
            const regn = (item.regnRequirements as Record<string, unknown> | undefined) ?? {};
            const orgObj = item.organisation as { name?: string } | string | undefined;
            const orgName =
              typeof orgObj === "string"
                ? orgObj
                : typeof orgObj?.name === "string"
                  ? orgObj.name
                  : "Unstop";

            const regionRaw = String(item.region || "online").toLowerCase();
            const mode: PublicUnstopOpportunity["mode"] =
              regionRaw === "offline"
                ? "offline"
                : regionRaw === "hybrid"
                  ? "hybrid"
                  : "online";

            const filters = Array.isArray(item.filters)
              ? (item.filters as { name?: string; type?: string }[])
                  .filter((f) => f.type === "eligible" && f.name)
                  .map((f) => f.name!)
                  .slice(0, 3)
              : [];

            const minT = Number(regn.min_team_size) || null;
            const maxT = Number(regn.max_team_size) || null;
            const teamSize =
              minT && maxT
                ? minT === maxT
                  ? `${minT} member${minT > 1 ? "s" : ""}`
                  : `${minT}–${maxT} members`
                : null;

            const pubUrl = String(item.public_url || "");
            const officialUrl = pubUrl.startsWith("http")
              ? pubUrl
              : `https://unstop.com/${pubUrl.replace(/^\/+/, "")}`;

            const locations = Array.isArray(item.locations)
              ? (item.locations as { city?: string; country?: string }[])
                  .map((l) => [l.city, l.country].filter(Boolean).join(", "))
                  .filter(Boolean)
                  .slice(0, 2)
                  .join(" • ")
              : null;

            const regEnd = toIsoDate(regn.end_regn_dt);
            const endDt = toIsoDate(item.end_date);
            const isClosed =
              Number(item.regn_open) === 0 ||
              (regEnd ? new Date(regEnd).getTime() < Date.now() - 86400000 : false);

            const categoryLabel =
              oppType === "hackathons"
                ? "Hackathon"
                : oppType === "competitions"
                  ? "Competition"
                  : oppType === "workshops"
                    ? "Workshop"
                    : "Challenge";

            return {
              unstop_id: Number(item.id),
              title: String(item.title || "Unstop Opportunity").trim(),
              organizer: orgName,
              logo_url: typeof item.logoUrl2 === "string" ? item.logoUrl2 : null,
              category: categoryLabel,
              mode,
              eligibility: filters.length > 0 ? filters.join(", ") : null,
              location: locations || (mode === "online" ? "Online" : null),
              prize_pool: formatPrize(item.prizes),
              team_size: teamSize,
              description: stripHtmlTags(typeof item.details === "string" ? item.details : null),
              registration_start: toIsoDate(regn.start_regn_dt),
              registration_deadline: regEnd,
              event_date: endDt || regEnd,
              official_url: officialUrl,
              remain_days: typeof regn.remain_days === "string" ? regn.remain_days : null,
              register_count: Number(item.registerCount) || 0,
              is_closed: isClosed,
            };
          });
        } catch {
          // Retry once on transient network error
        }
      }
      return [];
    })
  );

  const merged = results.flat();
  const dedupedMap = new Map<number, PublicUnstopOpportunity>();
  for (const item of merged) {
    if (item.unstop_id && !dedupedMap.has(item.unstop_id)) {
      dedupedMap.set(item.unstop_id, item);
    }
  }

  const items = Array.from(dedupedMap.values());
  return {
    ok: items.length > 0,
    items,
    error: items.length === 0 ? "Could not reach Unstop public catalog right now." : undefined,
  };
}

export function canonicalizeUnstopUrl(rawUrl: string): { url: string; eventId: number | null } {
  try {
    const u = new URL(rawUrl.replace(/[),.;]+$/, ""));
    const clean = `${u.origin}${u.pathname}`.replace(/\/+$/, "");
    const idMatch = clean.match(/-(\d{4,})$/);
    return {
      url: clean,
      eventId: idMatch ? Number(idMatch[1]) : null,
    };
  } catch {
    return { url: rawUrl, eventId: null };
  }
}
