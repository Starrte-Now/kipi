import type { Signature } from "@kipi/base";

import type { Db } from "./registry.ts";

export const DELETE_ACCOUNT = "delete-account";
/** How long they've had the passkey that approves it. `approvalOf` holds to it; the check below says why in words. */
export const PASSKEY_HELD_MS = 24 * 60 * 60_000;
/** Typed by the person, so a stray press can't do it. */
const CONFIRM = "delete my account";

export interface ErasableRecord {
  erase(): Promise<void>;
  /** Why this record can't go yet, such as a plan still being paid for. */
  heldOpen(): Promise<string | undefined>;
}

export interface Deletion {
  readonly db: Db;
  readonly record: ErasableRecord;
  /** Takes away the sign-in itself: email, Google and sessions. Saying it's already gone isn't a failure. */
  readonly removeSignIn: (userId: string) => Promise<void>;
}

export interface Leaving {
  readonly userId: string;
  readonly baseId: string;
}

const MINE = [
  `delete from "search_samples" where "baseId" = $1`,
  `delete from "usage_events" where "baseId" = $1`,
  `delete from "github_links" where "baseId" = $1`,
] as const;
const THEIRS = [
  `delete from "approval_passkeys" where "userId" = $1`,
  `delete from "passkey_checks" where "userId" = $1`,
  `delete from "passkey_approvals" where "userId" = $1`,
  `delete from "invite_emails" where "userId" = $1`,
] as const;

/** Erases everything. Safe to run again: each step takes what is still there, so one cut short is finished later. */
async function erase({ db, record, removeSignIn }: Deletion, { userId, baseId }: Leaving) {
  await record.erase();
  for (const text of MINE) await db.query(text, [baseId]);
  for (const text of THEIRS) await db.query(text, [userId]);
  await removeSignIn(userId);
}

export type Asked =
  | { readonly status: 200; readonly body: { readonly deleted: true } }
  | {
      readonly status: 400 | 409;
      readonly body: { readonly error: string } | { readonly needsApproval: true };
    };

/**
 * Deletes the person's account when they've typed the words and used their passkey. The registry marks the record
 * deleted before anything goes, and from then on no tab, laptop or agent reaches it.
 */
export async function deleteAccount(
  deletion: Deletion,
  leaving: Leaving,
  confirm: unknown,
  signed: () => Promise<Signature | undefined>,
): Promise<Asked> {
  const { db, record } = deletion;
  if (confirm !== CONFIRM) return { status: 400, body: { error: `Type “${CONFIRM}” to delete it.` } };
  const { rows: companies } = await db.query<{ name: string }>(
    `select c."name" from "company_members" m join "companies" c on c."id" = m."companyId" where m."userId" = $1`,
    [leaving.userId],
  );
  if (companies.length > 0)
    return {
      status: 409,
      body: { error: `Leave or hand over your companies first: ${companies.map((c) => c.name).join(", ")}.` },
    };
  const held = await record.heldOpen();
  if (held !== undefined) return { status: 409, body: { error: held } };
  // Someone in another person's session could add a passkey of their own and approve with it. Kipi emails the person
  // when one is added, and this gives them a day to act on it. An account that's newer than that has nobody to warn.
  const { rows: added } = await db.query(
    `select 1 from "approval_passkeys" p join "bases" b on b."ownerId" = p."userId"
     where p."userId" = $1 and p."createdAt" > now() - interval '1 day' and b."createdAt" < now() - interval '1 day'
     limit 1`,
    [leaving.userId],
  );
  if (added.length > 0)
    return {
      status: 409,
      body: {
        error: "A passkey was added in the last day. To keep you safe, deleting waits a day after that.",
      },
    };
  if (!(await signed())) return { status: 409, body: { needsApproval: true } };
  await db.query(`update "bases" set "deletedAt" = now() where "id" = $1 and "ownerId" = $2`, [
    leaving.baseId,
    leaving.userId,
  ]);
  await erase(deletion, leaving);
  return { status: 200, body: { deleted: true } };
}

/** Longer than any token an app was given keeps working, so none brings the account back as an empty one. */
const FORGOTTEN_AFTER = "30 days";

/** Finishes deletions that were cut short, then forgets whose they were. */
export async function finishDeletions(
  db: Db,
  recordOf: (baseId: string) => ErasableRecord,
  removeSignIn: Deletion["removeSignIn"],
) {
  const { rows } = await db.query<{ id: string; ownerId: string; forget: boolean }>(
    `select "id", "ownerId", "deletedAt" < now() - interval '${FORGOTTEN_AFTER}' as "forget" from "bases"
     where "deletedAt" is not null and "ownerId" not like 'deleted:%' and "ownerId" not like 'company:%'
     order by "deletedAt"`,
    [],
  );
  for (const { id, ownerId, forget } of rows)
    try {
      await erase({ db, record: recordOf(id), removeSignIn }, { userId: ownerId, baseId: id });
      if (forget) await db.query(`update "bases" set "ownerId" = 'deleted:' || "id" where "id" = $1`, [id]);
    } catch (error) {
      console.error("account deletion will be tried again", { base: id, error: String(error) });
    }
}
