// Extracts visible Unstop My Applications entries from the active DOM.
// Runs only on explicit user action from the ORBYTE extension popup.
// Never reads cookies, localStorage tokens, or passwords.

(function () {
  function cleanText(el) {
    return el ? el.textContent.replace(/\s+/g, " ").trim() : "";
  }

  function extractEmail(text) {
    const m = text.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/);
    return m ? m[0] : null;
  }

  function extractDate(text) {
    if (!text) return null;
    const iso = text.match(/\b(20\d{2}-\d{2}-\d{2})\b/);
    if (iso) return iso[1];
    const dmy = text.match(/\b(\d{1,2}\s+(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\s*,?\s*20\d{2})\b/i);
    if (dmy) {
      const parsed = new Date(dmy[1]);
      if (!Number.isNaN(parsed.getTime())) return parsed.toISOString().slice(0, 10);
    }
    const mdy = text.match(/\b((?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\s+\d{1,2},?\s+20\d{2})\b/i);
    if (mdy) {
      const parsed = new Date(mdy[1]);
      if (!Number.isNaN(parsed.getTime())) return parsed.toISOString().slice(0, 10);
    }
    return null;
  }

  function extractField(text, regex) {
    const m = text.match(regex);
    return m && m[1] ? m[1].split(/[\r\n|•]/)[0].trim() : null;
  }

  function detectCategory(text, href) {
    const combined = `${text} ${href}`.toLowerCase();
    if (/hackathon/.test(combined)) return "Hackathon";
    if (/workshop/.test(combined)) return "Workshop";
    if (/quiz/.test(combined)) return "Quiz";
    if (/case\s*study/.test(combined)) return "Case Study";
    if (/hiring|internship|job/.test(combined)) return "Hiring Challenge";
    return "Competition";
  }

  function parseContainer(container) {
    const text = cleanText(container);
    if (!text || text.length < 6) return null;

    const eventLink =
      container.querySelector('a[href*="/hackathons/"]') ||
      container.querySelector('a[href*="/competitions/"]') ||
      container.querySelector('a[href*="/challenges/"]') ||
      container.querySelector('a[href*="/events/"]') ||
      container.querySelector('a[href*="/workshops/"]') ||
      container.querySelector('a[href*="/quizzes/"]');

    const rawHref = eventLink ? eventLink.getAttribute("href") : null;
    const officialUrl = rawHref
      ? rawHref.startsWith("http")
        ? rawHref.split("?")[0]
        : `https://unstop.com${rawHref.startsWith("/") ? "" : "/"}${rawHref.split("?")[0]}`
      : null;

    const idMatch = officialUrl ? officialUrl.match(/-(\d{4,})$/) : null;
    const unstopId = idMatch ? Number(idMatch[1]) : null;

    const headingEl =
      container.querySelector("h1, h2, h3, h4, [class*='title'], [class*='name']") || eventLink;
    const title = cleanText(headingEl) || "";
    if (!title || title.length < 2) return null;

    const orgEl = container.querySelector("[class*='org'], [class*='company'], [class*='college'], [class*='institute'], [class*='subtitle']");
    const organizer =
      cleanText(orgEl) ||
      extractField(text, /(?:Organised by|Organizer|Institution)\s*[:\-]\s*([^\n]+)/i) ||
      "Unstop";

    const teamName =
      extractField(text, /(?:Team\s*Name|Team)\s*[:\-]\s*([A-Za-z0-9][A-Za-z0-9\s_\-&'.]{1,48})/i) ||
      null;

    const formStatus =
      extractField(text, /(?:Registration\s*Form|Form\s*Status)\s*[:\-]?\s*(Complete[d]?|Incomplete|Pending|Submitted)/i) ||
      (/(?:form\s*complete|registration\s*complete)/i.test(text) ? "Complete" : /incomplete/i.test(text) ? "Incomplete" : null);

    const teamStatus =
      extractField(text, /(?:Team\s*Status)\s*[:\-]?\s*(Complete[d]?|Incomplete|Pending|Solo|Verified)/i) ||
      null;

    const appStatus =
      extractField(text, /(?:Application\s*Status|Status)\s*[:\-]?\s*(Registered|Shortlisted|Selected|Submitted|Rejected|Completed|Pending)/i) ||
      (/shortlisted/i.test(text) ? "Shortlisted" : /selected|winner|finalist/i.test(text) ? "Selected" : "Registered");

    const regDateMatch = text.match(/(?:Registered\s*(?:on|date)?|Applied\s*on)\s*[:\-]?\s*([^\n|]+)/i);
    const registrationDate = extractDate(regDateMatch ? regDateMatch[1] : text);

    const dlMatch = text.match(/(?:Deadline|Closes\s*on|Last\s*Date)\s*[:\-]?\s*([^\n|]+)/i);
    const deadline = extractDate(dlMatch ? dlMatch[1] : "");

    const appId =
      container.getAttribute("data-application-id") ||
      container.getAttribute("data-id") ||
      extractField(text, /(?:Application\s*ID|Reg\.?\s*ID)\s*[:#\-]\s*([A-Za-z0-9\-_]{4,32})/i) ||
      null;

    return {
      application_id: appId,
      unstop_id: unstopId,
      title,
      official_url: officialUrl,
      organizer,
      category: detectCategory(text, officialUrl || ""),
      registration_date: registrationDate,
      registered_by_email: extractEmail(text),
      team_name: teamName,
      form_status: formStatus,
      team_status: teamStatus,
      deadline,
      application_status: appStatus,
    };
  }

  function extractApplicationsFromDom() {
    const candidates = new Set();

    // 1. Table rows (Unstop My Applications table view)
    document.querySelectorAll("table tbody tr").forEach((tr) => candidates.add(tr));

    // 2. Application cards / list items
    document
      .querySelectorAll("[class*='application'], [class*='opp_card'], [class*='card'], [class*='listing']")
      .forEach((el) => {
        if (el.querySelector("a[href*='/hackathons/'], a[href*='/competitions/'], a[href*='/challenges/'], a[href*='/events/']")) {
          candidates.add(el);
        }
      });

    // 3. Fallback: walk up from Unstop event links inside main content
    if (candidates.size === 0) {
      document
        .querySelectorAll("main a[href*='/hackathons/'], main a[href*='/competitions/'], main a[href*='/challenges/'], main a[href*='/events/']")
        .forEach((a) => {
          const card = a.closest("tr, li, article, section, div");
          if (card) candidates.add(card);
        });
    }

    const dedup = new Map();
    for (const el of candidates) {
      const parsed = parseContainer(el);
      if (!parsed) continue;
      const key = parsed.application_id || parsed.official_url || parsed.title.toLowerCase();
      if (!dedup.has(key)) dedup.set(key, parsed);
    }

    return Array.from(dedup.values());
  }

  window.__orbyteExtractUnstopApplications = extractApplicationsFromDom;
  return extractApplicationsFromDom();
})();
