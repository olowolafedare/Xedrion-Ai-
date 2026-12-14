import { sql } from "drizzle-orm";
import {
  bigint,
  check,
  customType,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  unique,
  uuid,
} from "drizzle-orm/pg-core";

/**
 * Single source of truth for the Xedrion AI database (Neon Postgres).
 * Generate migrations with `npm run db:generate`, apply them with `npm run db:migrate`.
 * The search_web_pages() SQL function lives in db/search_web_pages.sql and is added as a custom migration.
 */

const tsvector = customType<{ data: string }>({
  dataType() {
    return "tsvector";
  },
});

const timestamptz = (name: string) => timestamp(name, { withTimezone: true });

// ---------------------------------------------------------------- search & cache

export const answerCache = pgTable(
  "answer_cache",
  {
    queryKey: text("query_key").primaryKey(),
    queryText: text("query_text").notNull(),
    answer: text("answer").notNull(),
    sources: jsonb("sources").notNull().default(sql`'[]'::jsonb`),
    createdAt: timestamptz("created_at").notNull().defaultNow(),
    expiresAt: timestamptz("expires_at").notNull(),
    hits: bigint("hits", { mode: "number" }).notNull().default(0),
  },
  (t) => [
    index("answer_cache_expires_at_idx").on(t.expiresAt),
    index("answer_cache_hits_idx").on(t.hits.desc()),
    check("answer_cache_hits_check", sql`${t.hits} >= 0`),
  ],
);

export const webPages = pgTable(
  "web_pages",
  {
    url: text("url").primaryKey(),
    canonicalUrl: text("canonical_url").notNull(),
    title: text("title").notNull().default(""),
    content: text("content").notNull().default(""),
    description: text("description").notNull().default(""),
    language: text("language"),
    domain: text("domain").notNull(),
    fetchedAt: timestamptz("fetched_at").notNull().defaultNow(),
    lastStatus: integer("last_status"),
    contentHash: text("content_hash"),
    searchDocument: tsvector("search_document").generatedAlwaysAs(
      sql`setweight(to_tsvector('simple', coalesce(title, '')), 'A') || setweight(to_tsvector('simple', coalesce(description, '')), 'B') || setweight(to_tsvector('simple', coalesce(content, '')), 'C')`,
    ),
  },
  (t) => [
    index("web_pages_search_document_idx").using("gin", t.searchDocument),
    index("web_pages_domain_idx").on(t.domain),
    index("web_pages_fetched_at_idx").on(t.fetchedAt.desc()),
  ],
);

export const crawlQueue = pgTable(
  "crawl_queue",
  {
    id: bigint("id", { mode: "number" }).primaryKey().generatedByDefaultAsIdentity(),
    url: text("url").notNull().unique(),
    status: text("status").notNull().default("queued"),
    priority: integer("priority").notNull().default(100),
    attempts: integer("attempts").notNull().default(0),
    discoveredFrom: text("discovered_from"),
    nextCrawlAt: timestamptz("next_crawl_at").notNull().defaultNow(),
    lastError: text("last_error"),
    createdAt: timestamptz("created_at").notNull().defaultNow(),
    updatedAt: timestamptz("updated_at").notNull().defaultNow(),
  },
  (t) => [
    check("crawl_queue_status_check", sql`${t.status} in ('queued', 'processing', 'done', 'failed')`),
    index("crawl_queue_work_idx").on(t.status, t.priority, t.nextCrawlAt, t.id),
    index("crawl_queue_refresh_idx").on(t.nextCrawlAt),
  ],
);

// ---------------------------------------------------------------- feedback

export const xedrionAiFeedback = pgTable(
  "xedrion_ai_feedback",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    queryText: text("query_text").notNull(),
    answerText: text("answer_text").notNull(),
    rating: text("rating").notNull(),
    feedbackNote: text("feedback_note"),
    modelName: text("model_name").notNull().default("unknown"),
    taskType: text("task_type").notNull().default("general"),
    reviewStatus: text("review_status").notNull().default("pending"),
    createdAt: timestamptz("created_at").notNull().defaultNow(),
    evaluatedAt: timestamptz("evaluated_at"),
  },
  (t) => [
    check("xedrion_ai_feedback_rating_check", sql`${t.rating} in ('helpful', 'needs_work')`),
    check(
      "xedrion_ai_feedback_task_type_check",
      sql`${t.taskType} in ('general', 'sports', 'file_analysis', 'coding', 'business', 'other')`,
    ),
    check("xedrion_ai_feedback_review_status_check", sql`${t.reviewStatus} in ('pending', 'approved', 'rejected')`),
    index("xedrion_ai_feedback_review_idx").on(t.reviewStatus, t.evaluatedAt, t.createdAt),
  ],
);

export const xedrionAiFeedbackEvaluations = pgTable(
  "xedrion_ai_feedback_evaluations",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    feedbackCount: integer("feedback_count").notNull(),
    modelName: text("model_name").notNull(),
    summary: text("summary").notNull(),
    recommendedChanges: jsonb("recommended_changes").notNull().default(sql`'[]'::jsonb`),
    createdAt: timestamptz("created_at").notNull().defaultNow(),
  },
  (t) => [
    check("xedrion_ai_feedback_evaluations_count_check", sql`${t.feedbackCount} >= 0`),
    index("xedrion_ai_feedback_evaluations_created_idx").on(t.createdAt.desc()),
  ],
);


export const xedrionChats = pgTable(
  "xedrion_chats",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    accountId: text("account_id").notNull(),
    title: text("title").notNull().default("New chat"),
    createdAt: timestamptz("created_at").notNull().defaultNow(),
    updatedAt: timestamptz("updated_at").notNull().defaultNow(),
  },
  (t) => [
    check("xedrion_chats_account_id_check", sql`length(${t.accountId}) between 1 and 200`),
    check("xedrion_chats_title_check", sql`length(${t.title}) <= 200`),
    index("xedrion_chats_account_updated_idx").on(t.accountId, t.updatedAt.desc()),
  ],
);

export const xedrionChatMessages = pgTable(
  "xedrion_chat_messages",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    chatId: uuid("chat_id")
      .notNull()
      .references(() => xedrionChats.id, { onDelete: "cascade" }),
    accountId: text("account_id").notNull(),
    role: text("role").notNull(),
    content: text("content").notNull(),
    sources: jsonb("sources").notNull().default(sql`'[]'::jsonb`),
    imageUrl: text("image_url"),
    createdAt: timestamptz("created_at").notNull().defaultNow(),
  },
  (t) => [
    check("xedrion_chat_messages_account_id_check", sql`length(${t.accountId}) between 1 and 200`),
    check("xedrion_chat_messages_role_check", sql`${t.role} in ('user', 'assistant')`),
    index("xedrion_chat_messages_chat_created_idx").on(t.chatId, t.createdAt, t.id),
    index("xedrion_chat_messages_account_idx").on(t.accountId),
  ],
);

export const xedrionPluginConnections = pgTable(
  "xedrion_plugin_connections",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    accountId: text("account_id").notNull(),
    name: text("name").notNull(),
    serverUrl: text("server_url").notNull(),
    description: text("description").notNull().default(""),
    status: text("status").notNull().default("connected"),
    serverInfo: jsonb("server_info").notNull().default(sql`'{}'::jsonb`),
    tools: jsonb("tools").notNull().default(sql`'[]'::jsonb`),
    lastCheckedAt: timestamptz("last_checked_at"),
    lastError: text("last_error"),
    createdAt: timestamptz("created_at").notNull().defaultNow(),
    updatedAt: timestamptz("updated_at").notNull().defaultNow(),
  },
  (t) => [
    check("xedrion_plugin_connections_account_id_check", sql`length(${t.accountId}) between 1 and 200`),
    check("xedrion_plugin_connections_status_check", sql`${t.status} in ('connected', 'disabled', 'error')`),
    unique("xedrion_plugin_connections_account_server_key").on(t.accountId, t.serverUrl),
    index("xedrion_plugin_connections_account_idx").on(t.accountId, t.createdAt.desc()),
  ],
);

export const xedrionGithubConnections = pgTable(
  "xedrion_github_connections",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    accountId: text("account_id").notNull(),
    githubLogin: text("github_login").notNull(),
    githubUserId: text("github_user_id").notNull(),
    avatarUrl: text("avatar_url"),
    accessTokenEncrypted: text("access_token_encrypted").notNull(),
    scopes: text("scopes").notNull().default(""),
    connectedAt: timestamptz("connected_at").notNull().defaultNow(),
    updatedAt: timestamptz("updated_at").notNull().defaultNow(),
  },
  (t) => [
    check("xedrion_github_connections_account_id_check", sql`length(${t.accountId}) between 1 and 200`),
    unique("xedrion_github_connections_account_unique").on(t.accountId),
    index("xedrion_github_connections_account_idx").on(t.accountId),
  ],
);

export const xedrionProviderConnections = pgTable(
  "xedrion_provider_connections",
  {
    accountId: text("account_id").notNull(),
    provider: text("provider").notNull(),
    providerUserId: text("provider_user_id").notNull(),
    displayName: text("display_name").notNull(),
    accessTokenEncrypted: text("access_token_encrypted").notNull(),
    refreshTokenEncrypted: text("refresh_token_encrypted"),
    expiresAt: timestamptz("expires_at"),
    scopes: text("scopes").notNull().default(""),
    createdAt: timestamptz("created_at").notNull().defaultNow(),
    updatedAt: timestamptz("updated_at").notNull().defaultNow(),
  },
  (t) => [
    check("xedrion_provider_connections_account_id_check", sql`length(${t.accountId}) between 1 and 200`),
    check("xedrion_provider_connections_provider_check", sql`${t.provider} in ('google', 'figma')`),
    index("xedrion_provider_connections_provider_idx").on(t.provider, t.updatedAt),
  ],
);

export const xedrionSessions = pgTable(
  "xedrion_sessions",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    accountId: text("account_id").notNull(),
    authMode: text("auth_mode").notNull(),
    sessionTokenHash: text("session_token_hash").notNull().unique(),
    accessTokenEncrypted: text("access_token_encrypted"),
    refreshTokenEncrypted: text("refresh_token_encrypted"),
    accessTokenExpiresAt: timestamptz("access_token_expires_at"),
    expiresAt: timestamptz("expires_at").notNull(),
    revokedAt: timestamptz("revoked_at"),
    lastUsedAt: timestamptz("last_used_at"),
    userAgent: text("user_agent"),
    createdAt: timestamptz("created_at").notNull().defaultNow(),
    updatedAt: timestamptz("updated_at").notNull().defaultNow(),
  },
  (t) => [
    check("xedrion_sessions_account_id_check", sql`length(${t.accountId}) between 1 and 200`),
    check("xedrion_sessions_auth_mode_check", sql`${t.authMode} in ('central_auth', 'local_application_google')`),
    index("xedrion_sessions_account_idx").on(t.accountId),
    index("xedrion_sessions_expiry_idx").on(t.expiresAt),
  ],
);

// ---------------------------------------------------------------- Xedruo Careers plugin

/**
 * One row per Xedrion account that has added the Xedruo Careers plugin in the
 * plugin marketplace. No tokens are stored: Careers is reached server-to-server
 * with HIREUO_PARTNER_API_KEY. Chat only uses Careers data for accounts listed here.
 */
export const xedrionCareersPlugin = pgTable(
  "xedrion_careers_plugin",
  {
    accountId: text("account_id").primaryKey(),
    createdAt: timestamptz("created_at").notNull().defaultNow(),
    updatedAt: timestamptz("updated_at").notNull().defaultNow(),
  },
  (t) => [
    check("xedrion_careers_plugin_account_id_check", sql`length(${t.accountId}) between 1 and 200`),
  ],
);

// ---------------------------------------------------------------- Adom Global Commerce plugin

/**
 * One row per Xedrion account that has added the Adom Global Commerce plugin in
 * the plugin marketplace. No tokens are stored: products come from Adom's public
 * products API. Chat only searches Adom for accounts listed here.
 */
export const xedrionAdomPlugin = pgTable(
  "xedrion_adom_plugin",
  {
    accountId: text("account_id").primaryKey(),
    createdAt: timestamptz("created_at").notNull().defaultNow(),
    updatedAt: timestamptz("updated_at").notNull().defaultNow(),
  },
  (t) => [
    check("xedrion_adom_plugin_account_id_check", sql`length(${t.accountId}) between 1 and 200`),
  ],
);
