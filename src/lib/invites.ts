import "server-only";
import { and, eq, gt, isNull, lt, or, sql } from "drizzle-orm";
import { site } from "./config";
import { db, schema } from "./db";
import type { Invite } from "./db/schema";

/** "abcd efgh jk" → "ABCDEFGHJK". Codes use the unambiguous alphabet in crypto.ts. */
export function normaliseInviteCode(raw: unknown) {
  return typeof raw === "string" ? raw.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 32) : "";
}

export function inviteLink(code: string) {
  return `${site.url}/register?invite=${code}`;
}

export type InviteCheck = { ok: true; invite: Invite } | { ok: false; reason: string };

const INVALID = "This free registration link is not valid. Check the link, or register at the normal fee.";

/** Can this code be used right now? For display only; registration claims the use atomically (claimInvite). */
export async function checkInvite(rawCode: unknown, now: number): Promise<InviteCheck> {
  const code = normaliseInviteCode(rawCode);
  if (!code) return { ok: false, reason: INVALID };
  const invite = await db.query.invites.findFirst({ where: eq(schema.invites.code, code) });
  if (!invite) return { ok: false, reason: INVALID };
  if (invite.disabled) return { ok: false, reason: "This free registration link has been switched off. You can still register at the normal fee." };
  if (invite.expiresAt && invite.expiresAt.getTime() <= now)
    return { ok: false, reason: "This free registration link has expired. You can still register at the normal fee." };
  if (invite.used >= invite.maxUses)
    return { ok: false, reason: "This free registration link has been fully used. You can still register at the normal fee." };
  return { ok: true, invite };
}

/**
 * Takes one use of the invite if it is still usable at `now`. A single conditional UPDATE, so concurrent sign-ups
 * can never push `used` past `max_uses`. Returns the invite on success.
 */
export async function claimInvite(rawCode: unknown, now: number): Promise<InviteCheck> {
  const check = await checkInvite(rawCode, now);
  if (!check.ok) return check;
  const res = await db
    .update(schema.invites)
    .set({ used: sql`${schema.invites.used} + 1` })
    .where(
      and(
        eq(schema.invites.id, check.invite.id),
        eq(schema.invites.disabled, false),
        lt(schema.invites.used, schema.invites.maxUses),
        or(isNull(schema.invites.expiresAt), gt(schema.invites.expiresAt, new Date(now))),
      ),
    );
  if (!res.rowsAffected)
    return { ok: false, reason: "This free registration link has just been fully used. You can still register at the normal fee." };
  return check;
}

/** Gives a use back when the registration could not be saved after the claim. */
export async function releaseInvite(id: string) {
  await db
    .update(schema.invites)
    .set({ used: sql`max(${schema.invites.used} - 1, 0)` })
    .where(eq(schema.invites.id, id));
}
