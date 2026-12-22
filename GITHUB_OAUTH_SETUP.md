# ORBYTE — GitHub OAuth Setup Guide

Follow these steps to enable real GitHub OAuth authentication, repository import, and live webhooks in ORBYTE.

## 1. Create a GitHub OAuth App

1. Open [GitHub Developer Settings → OAuth Apps](https://github.com/settings/developers).
2. Click **New OAuth App**.
3. Fill in the details:
   - **Application name**: `ORBYTE` (or `ORBYTE Local`)
   - **Homepage URL**: `http://localhost:3000` (or your deployed Vercel URL)
   - **Authorization callback URL**:
     - Local development (default): `http://localhost:3000/api/github/callback` (if your dev server runs on port `3001`, use `http://localhost:3001/api/github/callback` — ORBYTE automatically matches the current request origin unless `GITHUB_REDIRECT_URI` is explicitly set).
     - Production: `https://your-domain.com/api/github/callback`
4. Click **Register application**.
5. Copy the **Client ID** and generate a new **Client Secret**.

## 2. Configure Server Environment Variables

Add the credentials to `.env.local` (for local development) or your Vercel project's **Environment Variables**:

```env
GITHUB_CLIENT_ID=your_github_client_id
GITHUB_CLIENT_SECRET=your_github_client_secret

# Optional: override automatic origin-based callback URL
# GITHUB_REDIRECT_URI=http://localhost:3000/api/github/callback

# Optional: 32+ char key for AES-256-GCM token encryption at rest (defaults to JWT_SECRET)
GITHUB_TOKEN_ENCRYPTION_KEY=replace-with-a-random-encryption-secret

# Optional: verify X-Hub-Signature-256 on incoming GitHub webhooks
GITHUB_WEBHOOK_SECRET=replace-with-your-webhook-secret
```

> **Security Note:** Never prefix `GITHUB_CLIENT_SECRET`, `GITHUB_TOKEN_ENCRYPTION_KEY`, or `GITHUB_WEBHOOK_SECRET` with `NEXT_PUBLIC_`. All OAuth exchanges and GitHub API requests run strictly on the server.

## 3. Restart the Server

After saving `.env.local`, restart `npm run dev` so Next.js loads the new environment variables:

```bash
npm run dev
```

## 4. Connect in ORBYTE

1. Sign in to ORBYTE and open **Profile / Settings**.
2. Click **Connect GitHub**.
3. Authorize ORBYTE on GitHub (`read:user` and `public_repo` by default).
4. You will be redirected back to `/profile?github=connected` with your GitHub avatar, username, and Repository Explorer active.
