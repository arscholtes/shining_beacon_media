// The reader schema: everything the site knows about a person who signed up. SCHEMA.md describes each table.
import { bigint, boolean, customType, integer, pgSchema, primaryKey, text, timestamp, uuid } from "drizzle-orm/pg-core";

export const reader = pgSchema("reader");

export const appUser = reader.table("app_user", {
  id: uuid("id").primaryKey().defaultRandom(),
  email: text("email").notNull().unique(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  passwordHash: text("password_hash"),
  failedSignIns: integer("failed_sign_ins").notNull().default(0),
  signInPausedUntil: timestamp("sign_in_paused_until", { withTimezone: true }),
});

export const loginLink = reader.table("login_link", {
  tokenHash: text("token_hash").primaryKey(),
  email: text("email").notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  usedAt: timestamp("used_at", { withTimezone: true }),
});

export const session = reader.table("session", {
  tokenHash: text("token_hash").primaryKey(),
  userId: uuid("user_id").notNull().references(() => appUser.id, { onDelete: "cascade" }),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
});

export const knownBrowser = reader.table("known_browser", {
  tokenHash: text("token_hash").notNull(),
  userId: uuid("user_id").notNull().references(() => appUser.id, { onDelete: "cascade" }),
  failedSignIns: integer("failed_sign_ins").notNull().default(0),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
}, (t) => [primaryKey({ columns: [t.tokenHash, t.userId] })]);

export const userLocation = reader.table("user_location", {
  userId: uuid("user_id").notNull().references(() => appUser.id, { onDelete: "cascade" }),
  divisionId: text("division_id").notNull(),
}, (t) => [primaryKey({ columns: [t.userId, t.divisionId] })]);

export const follow = reader.table("follow", {
  userId: uuid("user_id").notNull().references(() => appUser.id, { onDelete: "cascade" }),
  entityType: text("entity_type").notNull(),
  entityId: text("entity_id").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [primaryKey({ columns: [t.userId, t.entityType, t.entityId] })]);

export const alertPref = reader.table("alert_pref", {
  userId: uuid("user_id").notNull().references(() => appUser.id, { onDelete: "cascade" }),
  eventType: text("event_type").notNull(),
  email: boolean("email").notNull(),
}, (t) => [primaryKey({ columns: [t.userId, t.eventType] })]);

const bytea = customType<{ data: Uint8Array }>({ dataType: () => "bytea" });

export const passkey = reader.table("passkey", {
  id: text("id").primaryKey(),
  userId: uuid("user_id").notNull().references(() => appUser.id, { onDelete: "cascade" }),
  publicKey: bytea("public_key").notNull(),
  webauthnUserId: text("webauthn_user_id").notNull(),
  counter: bigint("counter", { mode: "number" }).notNull(),
  deviceType: text("device_type").notNull(),
  backedUp: boolean("backed_up").notNull(),
  transports: text("transports"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  lastUsedAt: timestamp("last_used_at", { withTimezone: true }),
});

export const passkeyChallenge = reader.table("passkey_challenge", {
  challenge: text("challenge").primaryKey(),
  userId: uuid("user_id").references(() => appUser.id, { onDelete: "cascade" }),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
});
