export interface GitHubRepoSummary {
  id: number;
  full_name: string;
  name: string;
  description: string | null;
  html_url: string;
  private: boolean;
  language: string | null;
  stargazers_count: number;
  pushed_at: string | null;
  topics?: string[];
}

export interface GitHubCommitSummary {
  sha: string;
  message: string;
  author: string;
  date: string;
  html_url: string;
}

export interface GitHubIssueSummary {
  number: number;
  title: string;
  state: string;
  is_pr: boolean;
  html_url: string;
  updated_at: string;
}

export function isGitHubConfigured(): boolean {
  return Boolean(process.env.GITHUB_CLIENT_ID && process.env.GITHUB_CLIENT_SECRET);
}

export function getGitHubRedirectUri(): string {
  if (process.env.GITHUB_REDIRECT_URI) return process.env.GITHUB_REDIRECT_URI;
  const appUrl = process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000";
  return `${appUrl.replace(/\/+$/, "")}/api/github/callback`;
}

export function getGitHubAuthUrl(params: { state: string; includePrivate: boolean }): string {
  const clientId = process.env.GITHUB_CLIENT_ID!;
  const scope = params.includePrivate ? "read:user repo" : "read:user public_repo";
  const url = new URL("https://github.com/login/oauth/authorize");
  url.searchParams.set("client_id", clientId);
  url.searchParams.set("redirect_uri", getGitHubRedirectUri());
  url.searchParams.set("scope", scope);
  url.searchParams.set("state", params.state);
  return url.toString();
}

export async function exchangeGitHubCode(code: string): Promise<{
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
      redirect_uri: getGitHubRedirectUri(),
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

async function githubFetch<T>(path: string, accessToken: string): Promise<{
  ok: boolean;
  status: number;
  data?: T;
  error?: string;
}> {
  const res = await fetch(`https://api.github.com${path}`, {
    headers: {
      Authorization: `Bearer ${accessToken}`,
      Accept: "application/vnd.github+json",
      "X-GitHub-Api-Version": "2022-11-28",
      "User-Agent": "ORBYTE-App",
    },
    cache: "no-store",
  });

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
  }>("/user", accessToken);
}

export async function fetchGitHubRepos(accessToken: string) {
  return githubFetch<GitHubRepoSummary[]>(
    "/user/repos?sort=updated&per_page=50&affiliation=owner,collaborator",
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
    date: c.commit.author?.date || "",
    html_url: c.html_url,
  }));

  const issues: GitHubIssueSummary[] = (issuesRes.data ?? []).map((i) => ({
    number: i.number,
    title: i.title,
    state: i.state,
    is_pr: Boolean(i.pull_request),
    html_url: i.html_url,
    updated_at: i.updated_at,
  }));

  return { commits, issues };
}
