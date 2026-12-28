const urlInput = document.getElementById("orbyteUrl");
const tokenInput = document.getElementById("syncToken");
const syncBtn = document.getElementById("syncBtn");
const openAppsBtn = document.getElementById("openAppsBtn");
const statusEl = document.getElementById("status");

function setStatus(msg, kind) {
  statusEl.textContent = msg;
  statusEl.className = "status" + (kind ? ` ${kind}` : "");
}

chrome.storage.local.get(["orbyteUrl", "syncToken"], (res) => {
  urlInput.value = res.orbyteUrl || "http://localhost:3000";
  tokenInput.value = res.syncToken || "";
});

openAppsBtn.addEventListener("click", () => {
  chrome.tabs.create({ url: "https://unstop.com/manage/activity/applications" });
});

syncBtn.addEventListener("click", async () => {
  const orbyteUrl = urlInput.value.trim().replace(/\/+$/, "");
  const syncToken = tokenInput.value.trim();

  if (!orbyteUrl || !syncToken) {
    setStatus("Enter your ORBYTE App URL and Sync Token first.", "err");
    return;
  }

  chrome.storage.local.set({ orbyteUrl, syncToken });
  syncBtn.disabled = true;
  setStatus("Reading visible applications from Unstop page...");

  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab || !tab.id || !tab.url || !tab.url.includes("unstop.com")) {
      setStatus("Please switch to your Unstop My Applications tab first.", "err");
      return;
    }

    const execResults = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      files: ["content.js"],
    });

    const applications = execResults?.[0]?.result || [];
    if (!Array.isArray(applications) || applications.length === 0) {
      setStatus(
        "No applications detected on this page. Scroll to load your My Applications list on Unstop and try again.",
        "err"
      );
      return;
    }

    setStatus(`Extracted ${applications.length} application(s). Sending to ORBYTE...`);

    const resp = await fetch(`${orbyteUrl}/api/unstop/applications/sync`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${syncToken}`,
      },
      body: JSON.stringify({
        source: "chrome_extension",
        applications,
      }),
    });

    const data = await resp.json().catch(() => ({}));
    if (!resp.ok) {
      setStatus(data.error || `Sync failed (${resp.status})`, "err");
      return;
    }

    setStatus(
      `Synced ${data.totalProcessed} applications: ${data.createdCount} new, ${data.updatedCount} updated.` +
        (data.workspaceName
          ? ` They are in your "${data.workspaceName}" workspace — open Orbyte in that workspace to see them.`
          : ""),
      "ok"
    );
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Sync failed";
    setStatus(
      /failed to fetch|network/i.test(msg)
        ? `Could not reach Orbyte at ${orbyteUrl}. Check the URL matches where Orbyte is open in your browser (Integrations → Unstop shows the exact URL to paste here), and that Orbyte is running.`
        : msg,
      "err"
    );
  } finally {
    syncBtn.disabled = false;
  }
});
