# ORBYTE — Setup & Deployment Guide

ORBYTE is a competition management platform built with Next.js 16, TypeScript, Tailwind CSS, MongoDB / MongoDB Atlas, JWT cookie authentication, Recharts, and GitHub OAuth.

## 1. Prerequisites

- Node.js 20.9+
- A [MongoDB Atlas](https://www.mongodb.com/atlas) cluster (or local MongoDB instance)
- Optional: A GitHub OAuth App for repository discovery & development activity tracking

## 2. Environment Variables

Copy `.env.example` to `.env.local` and fill in your credentials:

```bash
cp .env.example .env.local
```

Required variables:
- `MONGODB_URI`: Your MongoDB Atlas SRV connection string
- `MONGODB_DB`: Database name (defaults to `orbyte`)
- `JWT_SECRET`: Random 32+ character secret for signing HTTP-only session cookies
- `NEXT_PUBLIC_APP_URL`: `http://localhost:3000` locally, or your production URL

Optional GitHub OAuth variables (server-side only):
- `GITHUB_CLIENT_ID`: From GitHub Developer Settings → OAuth Apps
- `GITHUB_CLIENT_SECRET`: From GitHub Developer Settings → OAuth Apps
- `GITHUB_REDIRECT_URI`: `http://localhost:3000/api/github/callback`

## 3. Local Development

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).
- Sign up with a **Personal Account** or **Team Account**.
- Connect GitHub optionally from **Profile / Settings → GitHub Integration**.
