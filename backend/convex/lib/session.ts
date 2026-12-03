import { ConvexError, v } from "convex/values";
import { Doc, Id } from "../_generated/dataModel";
import { MutationCtx, QueryCtx } from "../_generated/server";
import { requireLicence } from "./licence";

export type Role = Doc<"memberships">["role"];

/** Args every business-scoped function takes. Who is calling comes from the Clerk token, not args. */
export const scoped = { businessId: v.id("businesses") };

/** The signed-in user: Clerk proves who they are, the `users` row (linked by auth.signIn) holds the rest. */
export async function getUser(ctx: QueryCtx | MutationCtx): Promise<Doc<"users"> | null> {
  const identity = await ctx.auth.getUserIdentity();
  if (!identity) return null;
  const user = await ctx.db
    .query("users")
    .withIndex("by_tokenIdentifier", (q) => q.eq("tokenIdentifier", identity.tokenIdentifier))
    .unique();
  return user?.active ? user : null;
}

export async function requireUser(ctx: QueryCtx | MutationCtx) {
  const user = await getUser(ctx);
  if (!user) throw new ConvexError("Not signed in or session expired");
  return user;
}

/** The owner dashboard: only JamPacked's own staff (users with `platformAdmin`), never customers. */
export async function requirePlatformAdmin(ctx: QueryCtx | MutationCtx) {
  const user = await requireUser(ctx);
  if (!user.platformAdmin) throw new ConvexError("Only JamPacked staff can see this");
  return user;
}

export async function membership(ctx: QueryCtx | MutationCtx, userId: Id<"users">, businessId: Id<"businesses">) {
  return await ctx.db
    .query("memberships")
    .withIndex("by_user_business", (q) => q.eq("userId", userId).eq("businessId", businessId))
    .unique();
}

/**
 * Every business-scoped function starts here: the signed-in user must be an active member of
 * `businessId` (and hold one of `roles`, when given). Returns the user, business and their role in it.
 * Writes also need the business to be licensed (lib/licence.ts), except `unlicensedOk` ones: the admin
 * changes that bring a business back within its licence (remove staff, change programme, archive).
 */
export async function requireMember(
  ctx: QueryCtx | MutationCtx,
  businessId: Id<"businesses">,
  roles?: Role[],
  { unlicensedOk = false } = {},
) {
  const user = await requireUser(ctx);
  const business = await ctx.db.get(businessId);
  const m = await membership(ctx, user._id, businessId);
  if (!business || !m || !m.active) throw new ConvexError("You don't have access to this business");
  if (roles && !roles.includes(m.role)) {
    throw new ConvexError(`This action requires one of: ${roles.join(", ")}`);
  }
  // Queries get a read-only db; only mutations have insert.
  if ("insert" in ctx.db && !unlicensedOk) await requireLicence(ctx, business);
  return { user, business, role: m.role };
}

/** A record fetched by id must belong to the business being worked in; otherwise it doesn't exist. */
export function inBusiness<D extends { businessId?: Id<"businesses"> }>(
  doc: D | null,
  businessId: Id<"businesses">,
  what: string,
): D {
  if (!doc || doc.businessId !== businessId) throw new ConvexError(`${what} not found`);
  return doc;
}
