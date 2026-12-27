import crypto from "crypto";

export interface GitHubRepoSummary {
  id: number;
  full_name: string;
  name: string;
  description: string | null;
  html_url: string;
  private: boolean;
  language: string | null;
  stargazers_count: number;
  forks_count?: number;
  open_issues_count?: number;
  default_branch?: string;
  owner?: {
    login: string;
    avatar_url?: string;
  };
  updated_at?: string | null;
  pushed_at: string | null;
  topics?: string[];
}

export interface GitHubCommitSummary {
  sha: string;
  message: string;
  author: string;
  avatar_url?: string | null;
  date: string;
  html_url: string;
}

export interface GitHubIssueSummary {
  number: number;
  title: string;
  state: string;
  is_pr: boolean;
  user?: string;
  html_url: string;
  updated_at: string;
}

export interface GitHubBranchSummary {
  name: string;
  protected: boolean;
  sha: string;
}

export interface GitHubContributorSummary {
  login: string;
  avatar_url: string;
  html_url: string;
  contributions: number;
}

export interface GitHubRepoDetail {
  repo: GitHubRepoSummary;
  commits: GitHubCommitSummary[];
  issues: GitHubIssueSummary[];
  pullRequests: GitHubIssueSummary[];
  branches: GitHubBranchSummary[];
  contributors: GitHubContributorSummary[];
}

// --- Token Encryption at Rest (AES-256-GCM) ---

function getEncryptionKey(): Buffer {
  const secret =
    process.env.GITHUB_TOKEN_ENCRYPTION_KEY ||
    process.env.AUTH_SECRET ||
    process.env.JWT_SECRET ||
    "orbyte-dev-fallback-secret-change-in-prod";
  return crypto.createHash("sha256").update(secret).digest();
}

export function encryptToken(plainToken: string): string {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", getEncryptionKey(), iv);
  const encrypted = Buffer.concat([cipher.update(plainToken, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `enc:v1:${iv.toString("hex")}:${tag.toString("hex")}:${encrypted.toString("hex")}`;
}

export function decryptToken(storedToken: string): string {
  if (!storedToken.startsWith("enc:v1:")) {
    // Backwards-compatible fallback for any legacy plaintext token
    return storedToken;
  }
  const parts = storedToken.split(":");
  if (parts.length !== 5) {
    throw new Error("Malformed encrypted GitHub token");
  }
  const iv = Buffer.from(parts[2], "hex");
  const tag = Buffer.from(parts[3], "hex");
  const data = Buffer.from(parts[4], "hex");
  const decipher = crypto.createDecipheriv("aes-256-gcm", getEncryptionKey(), iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(data), decipher.final()]).toString("utf8");
}

// --- Webhook Signature Verification ---

export function isWebhookSecretConfigured(): boolean {
  return Boolean(process.env.GITHUB_WEBHOOK_SECRET);
}

export function verifyGitHubWebhookSignature(
  rawBody: string,
  signatureHeader: string | null
): boolean {
  const secret = process.env.GITHUB_WEBHOOK_SECRET;
  if (!secret || !signatureHeader) return false;
  const expected = `sha256=${crypto
    .createHmac("sha256", secret)
    .update(rawBody, "utf8")
    .digest("hex")}`;
  const sigBuf = Buffer.from(signatureHeader, "utf8");
  const expBuf = Buffer.from(expected, "utf8");
  if (sigBuf.length !== expBuf.length) return false;
  return crypto.timingSafeEqual(sigBuf, expBuf);
}

// --- OAuth Configuration ---

export function isGitHubConfigured(): boolean {
  return Boolean(process.env.GITHUB_CLIENT_ID && process.env.GITHUB_CLIENT_SECRET);
}

export function getGitHubRedirectUri(requestUrl?: string): string {
  if (process.env.GITHUB_REDIRECT_URI) return process.env.GITHUB_REDIRECT_URI;
  if (requestUrl) {
    try {
      return `${new URL(requestUrl).origin}/api/github/callback`;
    } catch {
      // fall through
    }
  }
  const appUrl = process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";
  return `${appUrl.replace(/\/+$/, "")}/api/github/callback`;
}

export function getGitHubAuthUrl(params: {
  state: string;
  includePrivate: boolean;
  redirectUri?: string;
}): string {
  const clientId = process.env.GITHUB_CLIENT_ID!;
  const scope = params.includePrivate ? "read:user repo" : "read:user public_repo";
  const url = new URL("https://github.com/login/oauth/authorize");
  url.searchParams.set("client_id", clientId);
  url.searchParams.set("redirect_uri", params.redirectUri || getGitHubRedirectUri());
  url.searchParams.set("scope", scope);
  url.searchParams.set("state", params.state);
  return url.toString();
}

export async function exchangeGitHubCode(
  code: string,
  redirectUri?: string
): Promise<{
  access_token: string;
  scope: string;
}> {
  const res = await fetch("https://github.com/login/oauth/access_token", {
    method: "POST",
    headers: {
      Accept: "application/json",
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      client_id: process.env.GITHUB_CLIENT_ID,
      client_secret: process.env.GITHUB_CLIENT_SECRET,
      code,
      redirect_uri: redirectUri || getGitHubRedirectUri(),
    }),
  });

  const data = (await res.json()) as {
    access_token?: string;
    scope?: string;
    error?: string;
    error_description?: string;
  };

  if (!res.ok || !data.access_token) {
    throw new Error(data.error_description || data.error || "GitHub OAuth token exchange failed");
  }

  return {
    access_token: data.access_token,
    scope: data.scope || "read:user public_repo",
  };
}

// --- GitHub REST API Client ---

async function githubFetch<T>(
  path: string,
  accessToken: string,
  init?: RequestInit
): Promise<{
  ok: boolean;
  status: number;
  data?: T;
  error?: string;
}> {
  let res: Response;
  try {
    res = await fetch(`https://api.github.com${path}`, {
      ...init,
      headers: {
      Authorization: `Bearer ${accessToken}`,
      Accept: "application/vnd.github+json",
      "X-GitHub-Api-Version": "2022-11-28",
      "User-Agent": "ORBYTE-App",
      ...(init?.headers || {}),
    },
      cache: "no-store",
    });
  } catch {
    // Network failure (offline, DNS, timeout): fail soft so callers can
    // still render stored data instead of returning a 500.
    return { ok: false, status: 0, error: "Could not reach GitHub. Check your connection and try again." };
  }

  if (res.status === 401) {
    return { ok: false, status: 401, error: "GitHub token expired or revoked. Please reconnect." };
  }
  if (res.status === 403 || res.status === 429) {
    return { ok: false, status: res.status, error: "GitHub API rate limit reached or access denied." };
  }
  if (!res.ok) {
    return { ok: false, status: res.status, error: `GitHub API error (${res.status})` };
  }

  const data = (await res.json()) as T;
  return { ok: true, status: res.status, data };
}

export async function fetchGitHubProfile(accessToken: string) {
  return githubFetch<{
    id: number;
    login: string;
    name: string | null;
    avatar_url: string | null;
    html_url: string;
    bio?: string | null;
    public_repos?: number;
  }>("/user", accessToken);
}

export async function fetchGitHubRepos(accessToken: string, page = 1, perPage = 60) {
  return githubFetch<GitHubRepoSummary[]>(
    `/user/repos?sort=updated&page=${page}&per_page=${perPage}&affiliation=owner,collaborator`,
    accessToken
  );
}

export async function fetchGitHubRepoActivity(accessToken: string, fullName: string): Promise<{
  revoked?: boolean;
  rateLimited?: boolean;
  commits: GitHubCommitSummary[];
  issues: GitHubIssueSummary[];
}> {
  const [commitsRes, issuesRes] = await Promise.all([
    githubFetch<
      {
        sha: string;
        html_url: string;
        author?: { avatar_url?: string } | null;
        commit: { message: string; author: { name?: string; date?: string } };
      }[]
    >(`/repos/${fullName}/commits?per_page=5`, accessToken),
    githubFetch<
      {
        number: number;
        title: string;
        state: string;
        html_url: string;
        updated_at: string;
        user?: { login: string };
        pull_request?: unknown;
      }[]
    >(`/repos/${fullName}/issues?state=open&per_page=5`, accessToken),
  ]);

  if (commitsRes.status === 401 || issuesRes.status === 401) {
    return { revoked: true, commits: [], issues: [] };
  }
  if (
    commitsRes.status === 403 ||
    commitsRes.status === 429 ||
    issuesRes.status === 403 ||
    issuesRes.status === 429
  ) {
    return { rateLimited: true, commits: [], issues: [] };
  }

  const commits: GitHubCommitSummary[] = (commitsRes.data ?? []).map((c) => ({
    sha: c.sha.slice(0, 7),
    message: c.commit.message.split("\n")[0],
    author: c.commit.author?.name || "Unknown",
    avatar_url: c.author?.avatar_url ?? null,
    date: c.commit.author?.date || "",
    html_url: c.html_url,
  }));

  const issues: GitHubIssueSummary[] = (issuesRes.data ?? []).map((i) => ({
    number: i.number,
    title: i.title,
    state: i.state,
    is_pr: Boolean(i.pull_request),
    user: i.user?.login,
    html_url: i.html_url,
    updated_at: i.updated_at,
  }));

  return { commits, issues };
}

export async function fetchGitHubRepoDetail(
  accessToken: string,
  fullName: string
): Promise<{
  ok: boolean;
  status: number;
  detail?: GitHubRepoDetail;
  error?: string;
}> {
  const [repoRes, commitsRes, issuesRes, branchesRes, contributorsRes] = await Promise.all([
    githubFetch<GitHubRepoSummary>(`/repos/${fullName}`, accessToken),
    githubFetch<
      {
        sha: string;
        html_url: string;
        author?: { avatar_url?: string } | null;
        commit: { message: string; author: { name?: string; date?: string } };
      }[]
    >(`/repos/${fullName}/commits?per_page=15`, accessToken),
    githubFetch<
      {
        number: number;
        title: string;
        state: string;
        html_url: string;
        updated_at: string;
        user?: { login: string };
        pull_request?: unknown;
      }[]
    >(`/repos/${fullName}/issues?state=all&per_page=20`, accessToken),
    githubFetch<{ name: string; protected: boolean; commit: { sha: string } }[]>(
      `/repos/${fullName}/branches?per_page=20`,
      accessToken
    ),
    githubFetch<GitHubContributorSummary[]>(
      `/repos/${fullName}/contributors?per_page=12`,
      accessToken
    ),
  ]);

  if (!repoRes.ok || !repoRes.data) {
    return { ok: false, status: repoRes.status, error: repoRes.error };
  }

  const allIssues: GitHubIssueSummary[] = (issuesRes.data ?? []).map((i) => ({
    number: i.number,
    title: i.title,
    state: i.state,
    is_pr: Boolean(i.pull_request),
    user: i.user?.login,
    html_url: i.html_url,
    updated_at: i.updated_at,
  }));

  return {
    ok: true,
    status: 200,
    detail: {
      repo: repoRes.data,
      commits: (commitsRes.data ?? []).map((c) => ({
        sha: c.sha.slice(0, 7),
        message: c.commit.message.split("\n")[0],
        author: c.commit.author?.name || "Unknown",
        avatar_url: c.author?.avatar_url ?? null,
        date: c.commit.author?.date || "",
        html_url: c.html_url,
      })),
      issues: allIssues.filter((i) => !i.is_pr),
      pullRequests: allIssues.filter((i) => i.is_pr),
      branches: (branchesRes.data ?? []).map((b) => ({
        name: b.name,
        protected: b.protected,
        sha: b.commit.sha.slice(0, 7),
      })),
      contributors: contributorsRes.data ?? [],
    },
  };
}

export function hasWriteScope(scope: string | undefined | null, isPrivate: boolean): boolean {
  if (!scope) return false;
  const scopes = scope.split(/[\s,]+/);
  if (scopes.includes("repo")) return true;
  if (!isPrivate && scopes.includes("public_repo")) return true;
  return false;
}

export async function createGitHubIssue(
  accessToken: string,
  fullName: string,
  payload: { title: string; body?: string }
) {
  return githubFetch<{ number: number; title: string; html_url: string }>(
    `/repos/${fullName}/issues`,
    accessToken,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    }
  );
}

export async function createGitHubIssueComment(
  accessToken: string,
  fullName: string,
  issueNumber: number,
  body: string
) {
  return githubFetch<{ id: number; html_url: string }>(
    `/repos/${fullName}/issues/${issueNumber}/comments`,
    accessToken,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ body }),
    }
  );
}
