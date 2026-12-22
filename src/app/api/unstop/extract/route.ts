import { getSessionUser, noStoreJson } from "@/backend/lib/auth";
import { extractUnstopEvent, isValidUnstopUrl } from "@/backend/lib/unstop";

export async function POST(request: Request) {
  try {
    const user = await getSessionUser();
    if (!user) return noStoreJson({ error: "Unauthorized" }, { status: 401 });

    const body = await request.json();
    const url = String(body.url || "").trim();

    if (!url || !isValidUnstopUrl(url)) {
      return noStoreJson(
        { error: "Please enter a valid Unstop URL (e.g., https://unstop.com/hackathons/...)." },
        { status: 400 }
      );
    }

    const result = await extractUnstopEvent(url);
    return noStoreJson(result);
  } catch (err) {
    return noStoreJson(
      { error: err instanceof Error ? err.message : "Failed to extract Unstop event" },
      { status: 500 }
    );
  }
}
