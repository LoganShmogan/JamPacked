import { ConvexError } from "convex/values";
import { Doc } from "./_generated/dataModel";
import { MutationCtx, mutation, query } from "./_generated/server";
import { logAudit } from "./lib/audit";
import { getUser, requireUser } from "./lib/session";

// Clerk does passwords, resets and rate limiting; Convex keeps the `users` row and everything else.

const publicUser = (u: Doc<"users">) => ({ _id: u._id, email: u.email, name: u.name });

/** Turns pending email invites into memberships. */
async function claimInvites(ctx: MutationCtx, user: Doc<"users">) {
  const invites = await ctx.db.query("invites").withIndex("by_email", (q) => q.eq("email", user.email)).collect();
  for (const inv of invites.filter((i) => i.acceptedAt === undefined)) {
    await ctx.db.insert("memberships", {
      userId: user._id,
      businessId: inv.businessId,
      role: inv.role,
      active: true,
      createdAt: Date.now(),
    });
    await ctx.db.patch(inv._id, { acceptedAt: Date.now() });
    await logAudit(ctx, user, {
      businessId: inv.businessId,
      action: "join",
      entityType: "membership",
      entityId: user._id,
      summary: `${user.name} joined as ${inv.role} (invited by ${inv.invitedByName})`,
    });
  }
}

/**
 * Called by the apps right after Clerk signs someone in. Finds their `users` row by Clerk identity, or links
 * an existing account by verified email, or creates one and joins the businesses that invited them.
 * Someone with no business yet (or JamPacked staff) sets one up next with businesses.create.
 * The name follows Clerk.
 */
export const signIn = mutation({
  args: {},
  handler: async (ctx) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) throw new ConvexError("Not signed in");
    let user = await ctx.db
      .query("users")
      .withIndex("by_tokenIdentifier", (q) => q.eq("tokenIdentifier", identity.tokenIdentifier))
      .unique();
    if (!user) {
      // Invites and old accounts are matched by email, so it must be one Clerk has verified.
      if (!identity.email || !identity.emailVerified) throw new ConvexError("Verify your email address first");
      const email = identity.email.trim().toLowerCase();
      const existing = await ctx.db.query("users").withIndex("by_email", (q) => q.eq("email", email)).unique();
      if (existing) {
        await ctx.db.patch(existing._id, { tokenIdentifier: identity.tokenIdentifier });
        user = (await ctx.db.get(existing._id))!;
      } else {
        const userId = await ctx.db.insert("users", {
          email,
          name: identity.name?.trim() || email,
          tokenIdentifier: identity.tokenIdentifier,
          active: true,
          createdAt: Date.now(),
        });
        user = (await ctx.db.get(userId))!;
        await logAudit(ctx, user, {
          action: "register",
          entityType: "user",
          entityId: userId,
          summary: `Account created for ${email}`,
        });
        await claimInvites(ctx, user);
      }
    }
    if (!user.active) throw new ConvexError("This account has been turned off");
    // Clerk owns the name: pick up one added or changed there since last time.
    const name = identity.name?.trim();
    if (name && name !== user.name) {
      await ctx.db.patch(user._id, { name });
      user = { ...user, name };
    }
    await logAudit(ctx, user, { action: "login", entityType: "user", entityId: user._id, summary: `${user.name} signed in` });
    return publicUser(user);
  },
});

export const me = query({
  args: {},
  handler: async (ctx) => {
    const user = await getUser(ctx);
    return user ? publicUser(user) : null;
  },
});

/**
 * "Delete my account" (store rule: accounts made in the app can be deleted in it). Food safety records are
 * kept 7 years (lib/retention.ts), so this removes the person, not their work: name and email are wiped,
 * the Clerk link and every membership end, and their records show "Deleted user". The app then deletes
 * the Clerk account. A business's last admin must hand it on (or archive it) first, so it isn't orphaned.
 */
export const deleteAccount = mutation({
  args: {},
  handler: async (ctx) => {
    const user = await requireUser(ctx);
    const memberships = (
      await ctx.db.query("memberships").withIndex("by_user", (q) => q.eq("userId", user._id)).collect()
    ).filter((m) => m.active);
    for (const m of memberships.filter((m) => m.role === "admin")) {
      const business = (await ctx.db.get(m.businessId))!;
      if (business.archived) continue;
      const admins = await ctx.db.query("memberships").withIndex("by_business", (q) => q.eq("businessId", m.businessId)).collect();
      if (!admins.some((a) => a.role === "admin" && a.active && a.userId !== user._id)) {
        throw new ConvexError(`Make someone else an admin of ${business.name} first, or archive it`);
      }
    }
    for (const m of memberships) {
      await ctx.db.patch(m._id, { active: false });
      await logAudit(ctx, user, {
        businessId: m.businessId,
        action: "deleteAccount",
        entityType: "membership",
        entityId: user._id,
        summary: `${user.name} deleted their account`,
      });
    }
    await ctx.db.patch(user._id, {
      name: "Deleted user",
      email: `deleted-${user._id}`, // not an address, so no future sign-in can link to it
      tokenIdentifier: undefined,
      platformAdmin: undefined,
      active: false,
    });
  },
});
