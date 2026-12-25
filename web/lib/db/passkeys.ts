// The passkeys readers have added, and the one-time challenges a device signs. Reading and writing them happens only here.
import { sql } from "./client.ts";

type Sql = typeof sql;

export const CHALLENGE_MINUTES = 5;

export type Passkey = {
  id: string; userId: string; publicKey: Uint8Array; webauthnUserId: string; counter: number;
  /** "singleDevice" for a key that stays on one device, "multiDevice" for one a provider syncs */
  deviceType: string; backedUp: boolean; transports: string[];
  createdAt: Date; lastUsedAt: Date | null;
};

// drizzle, built on this same client in client.ts, makes it return timestamps as Postgres's text, so the two times arrive as strings.
type Row = Omit<Passkey, "transports" | "counter" | "createdAt" | "lastUsedAt"> & {
  transports: string | null; counter: string; createdAt: string; lastUsedAt: string | null;
};

const COLUMNS = sql`id, user_id as "userId", public_key as "publicKey", webauthn_user_id as "webauthnUserId", counter,
                    device_type as "deviceType", backed_up as "backedUp", transports, created_at as "createdAt", last_used_at as "lastUsedAt"`;
const fromRow = (r: Row): Passkey => ({
  ...r, publicKey: new Uint8Array(r.publicKey), counter: Number(r.counter), transports: r.transports ? r.transports.split(",") : [],
  createdAt: new Date(r.createdAt), lastUsedAt: r.lastUsedAt === null ? null : new Date(r.lastUsedAt),
});

/** Remembers a challenge for five minutes. `userId` is the reader adding a passkey, or null for a sign-in. */
export async function keepChallenge(challenge: string, userId: string | null, q: Sql = sql): Promise<void> {
  await q`delete from reader.passkey_challenge where expires_at < now()`;
  await q`insert into reader.passkey_challenge (challenge, user_id, expires_at)
          values (${challenge}, ${userId}, now() + make_interval(mins => ${CHALLENGE_MINUTES}))`;
}

/** @return [Promise<{ userId: string | null } | null>] who asked for a challenge, using it up; null when it is unknown, used or expired */
export async function useChallenge(challenge: string, q: Sql = sql): Promise<{ userId: string | null } | null> {
  const [row] = await q<{ userId: string | null; live: boolean }[]>`
    delete from reader.passkey_challenge where challenge = ${challenge} returning user_id as "userId", expires_at > now() as live`;
  return row?.live ? { userId: row.userId } : null;
}

/** Keeps a new passkey for a reader. */
export async function savePasskey(key: Omit<Passkey, "createdAt" | "lastUsedAt">, q: Sql = sql): Promise<void> {
  await q`insert into reader.passkey (id, user_id, public_key, webauthn_user_id, counter, device_type, backed_up, transports)
          values (${key.id}, ${key.userId}, ${Buffer.from(key.publicKey)}, ${key.webauthnUserId}, ${key.counter}, ${key.deviceType},
                  ${key.backedUp}, ${key.transports.length ? key.transports.join(",") : null})`;
}

/** @return [Promise<Passkey | null>] the passkey with this credential id */
export async function passkeyById(id: string, q: Sql = sql): Promise<Passkey | null> {
  const [row] = await q<Row[]>`select ${COLUMNS} from reader.passkey where id = ${id}`;
  return row ? fromRow(row) : null;
}

/** @return [Promise<Passkey[]>] a reader's passkeys, oldest first */
export async function passkeysOf(userId: string, q: Sql = sql): Promise<Passkey[]> {
  return (await q<Row[]>`select ${COLUMNS} from reader.passkey where user_id = ${userId} order by created_at, id`).map(fromRow);
}

/** Records that a passkey signed in, with the use count its device reported. */
export async function markUsed(id: string, counter: number, q: Sql = sql): Promise<void> {
  await q`update reader.passkey set counter = ${counter}, last_used_at = now() where id = ${id}`;
}

/** Removes one of a reader's own passkeys. */
export async function removePasskey(userId: string, id: string, q: Sql = sql): Promise<void> {
  await q`delete from reader.passkey where id = ${id} and user_id = ${userId}`;
}
