import dns from "node:dns";
import { MongoClient, type Db } from "mongodb";

declare global {
  var _mongoClientPromise: Promise<MongoClient> | undefined;
  var _mongoIndexesReady: boolean | undefined;
}

const DB_NAME = process.env.MONGODB_DB || "orbyte";

function encodeCredential(val: string): string {
  try {
    const decoded = decodeURIComponent(val);
    if (decoded !== val) return val;
  } catch {
    // Raw literal '%' in password — encode it
  }
  return encodeURIComponent(val);
}

function sanitizeMongoUri(raw: string): string {
  const m = raw.trim().match(/^(mongodb(?:\+srv)?:\/\/)([^:]+):([^@]+)@(.+)$/);
  if (!m) return raw.trim();
  const [, scheme, user, pass, rest] = m;
  return `${scheme}${encodeCredential(user)}:${encodeCredential(pass)}@${rest}`;
}

async function resolveSrvToStandardUri(uri: string): Promise<string> {
  if (!uri.startsWith("mongodb+srv://")) return uri;
  const match = uri.match(/^mongodb\+srv:\/\/(?:([^@]+)@)?([^/?]+)(\/[^?]*)?(\?.*)?$/);
  if (!match) return uri;

  const [, authPart, host, pathPart = "/", queryPart = ""] = match;
  const resolver = new dns.promises.Resolver();
  resolver.setServers(["8.8.8.8", "1.1.1.1"]);

  const srvRecords = await resolver.resolveSrv(`_mongodb._tcp.${host}`);
  const hosts = srvRecords.map((r) => `${r.name}:${r.port}`).join(",");

  let txtParams = "";
  try {
    const txtRecords = await resolver.resolveTxt(host);
    txtParams = txtRecords.flat().join("&");
  } catch {
    // TXT record is optional
  }

  const params = new URLSearchParams(queryPart.replace(/^\?/, ""));
  if (txtParams) {
    for (const [k, v] of new URLSearchParams(txtParams).entries()) {
      if (!params.has(k)) params.set(k, v);
    }
  }
  if (!params.has("tls") && !params.has("ssl")) {
    params.set("tls", "true");
  }

  const authPrefix = authPart ? `${authPart}@` : "";
  const queryStr = params.toString() ? `?${params.toString()}` : "";
  return `mongodb://${authPrefix}${hosts}${pathPart}${queryStr}`;
}

export async function getMongoClient(): Promise<MongoClient> {
  const rawUri = process.env.MONGODB_URI;
  if (!rawUri) {
    throw new Error(
      "Missing MONGODB_URI environment variable. Add your MongoDB or Atlas connection string to .env.local."
    );
  }

  if (!global._mongoClientPromise) {
    global._mongoClientPromise = (async () => {
      const sanitized = sanitizeMongoUri(rawUri);
      const resolvedUri = await resolveSrvToStandardUri(sanitized);
      const client = new MongoClient(resolvedUri);
      return client.connect();
    })().catch((err) => {
      global._mongoClientPromise = undefined;
      throw err;
    });
  }

  return global._mongoClientPromise;
}

export async function getDb(): Promise<Db> {
  const client = await getMongoClient();
  const db = client.db(DB_NAME);

  if (!global._mongoIndexesReady) {
    global._mongoIndexesReady = true;
    void ensureIndexes(db).catch((err) => {
      console.error("[mongodb] Index creation warning:", err);
      global._mongoIndexesReady = false;
    });
  }

  return db;
}

async function ensureIndexes(db: Db) {
  await Promise.all([
    db.collection("users").createIndex({ email: 1 }, { unique: true }),
    db.collection("workspaces").createIndex({ slug: 1 }, { unique: true }),
    db.collection("invitations").createIndex({ code: 1 }, { unique: true }),
    db.collection("invitations").createIndex({ workspace_id: 1, created_at: -1 }),
    db.collection("workspace_members").createIndex({ workspace_id: 1, user_id: 1 }, { unique: true }),
    db.collection("competitions").createIndex({ workspace_id: 1, updated_at: -1 }),
    db.collection("rounds").createIndex({ competition_id: 1, round_number: 1 }, { unique: true }),
    db.collection("rounds").createIndex({ workspace_id: 1, deadline: 1 }),
    db.collection("tasks").createIndex({ workspace_id: 1, status: 1, due_date: 1 }),
    db.collection("task_comments").createIndex({ task_id: 1, created_at: 1 }),
    db.collection("notifications").createIndex({ workspace_id: 1, created_at: -1 }),
    db.collection("notification_logs").createIndex({ idempotency_key: 1 }, { unique: true }),
    db.collection("achievements").createIndex({ workspace_id: 1, year: -1 }),
    db.collection("activity_logs").createIndex({ workspace_id: 1, created_at: -1 }),
    db.collection("calendar_events").createIndex({ workspace_id: 1, start_at: 1 }),
    db.collection("github_connections").createIndex({ user_id: 1 }, { unique: true }),
    db.collection("competition_repositories").createIndex({ workspace_id: 1, competition_id: 1 }),
    db.collection("competition_repositories").createIndex(
      { competition_id: 1, repo_full_name: 1 },
      { unique: true }
    ),
  ]);
}
