# HACKHUB — Setup & Deployment Guide (MongoDB / Atlas)

HACKHUB is a production-quality hackathon & team operations platform built with Next.js 16, TypeScript, Tailwind CSS, MongoDB / MongoDB Atlas, JWT cookie authentication, Recharts, and Telegram Bot API.

## 1. Prerequisites

- Node.js 20.9+
- A [MongoDB Atlas](https://www.mongodb.com/atlas) cluster (or local MongoDB instance)
- A Telegram Bot (from `@BotFather`) and a private Telegram group for your 4-member team

## 2. Environment Variables

Copy `.env.example` to `.env.local` and fill in your credentials:

```bash
cp .env.example .env.local
```

Required variables:
- `MONGODB_URI`: Your MongoDB Atlas SRV connection string (or `mongodb://127.0.0.1:27017/hackhub` for local MongoDB)
- `MONGODB_DB`: Database name (defaults to `hackhub`)
- `JWT_SECRET`: Random 32+ character secret for signing HTTP-only session cookies
- `NEXT_PUBLIC_APP_URL`: `http://localhost:3000` locally, or your production Vercel URL
- `TELEGRAM_BOT_TOKEN`: Token from `@BotFather` (never expose with `NEXT_PUBLIC_`)
- `TELEGRAM_DEFAULT_CHAT_ID`: Fallback private group chat ID (e.g. `-1001234567890`)
- `CRON_SECRET`: Random secret string to authenticate `/api/cron/*` requests

Indexes are automatically created on first database connection in `src/lib/mongodb.ts`.

## 3. Local Development

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).
- Sign up with your name, email, and password.
- On first login, create your 4-member **Team Workspace** (or join an existing one using its Invite Code).

## 4. Telegram Bot Setup

1. Open Telegram and message `@BotFather` → `/newbot` → copy the bot token into `TELEGRAM_BOT_TOKEN`.
2. Create a private Telegram group with your 4 team members and add your bot to the group.
3. Send a message in the group, then visit `https://api.telegram.org/bot<YOUR_TOKEN>/getUpdates` to find `"chat":{"id":-100...}`.
4. In HACKHUB → **Team & Settings**, paste the Chat ID, enable notifications, and click **Send Test Notification**.

## 5. Scheduled Reminders & Daily Report (Vercel Cron)

`vercel.json` is pre-configured with two cron schedules:
- `/api/cron/daily-report` — runs daily at `03:30 UTC` (`09:00 IST`)
- `/api/cron/reminders` — runs hourly to check 7-day, 3-day, 1-day, deadline-day, and overdue task reminders with idempotency via `notification_logs`.
