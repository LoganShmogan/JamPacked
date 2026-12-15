import { describe, expect, test } from "vitest";
import { api } from "../convex/_generated/api";
import { auditLog, getDoc, setup, signIn, T } from "./helpers";

// What Clerk's `convex` JWT template puts in the token, as Convex sees it.
const alice = { tokenIdentifier: "clerk|alice", email: " Alice@Example.com ", emailVerified: true, name: " Alice " };
const signInAs = (t: T, identity: Partial<typeof alice>) => t.withIdentity(identity).mutation(api.auth.signIn, {});

describe("auth:signIn", () => {
  test("needs a Clerk sign-in with a verified email", async () => {
    const t = setup();
    await expect(t.mutation(api.auth.signIn, {})).rejects.toThrow("Not signed in");
    await expect(signInAs(t, { ...alice, emailVerified: false })).rejects.toThrow("Verify your email address first");
    await expect(signInAs(t, { ...alice, email: undefined })).rejects.toThrow("Verify your email address first");
    expect(await t.run((ctx) => ctx.db.query("users").collect())).toHaveLength(0);
  });

  test("creates the account on first sign-in with a normalised email; later sign-ins find it", async () => {
    const t = setup();
    const me = await signInAs(t, alice);
    expect(me).toEqual({ _id: me._id, email: "alice@example.com", name: "Alice" });
    expect(await getDoc(t, me._id)).toMatchObject({ tokenIdentifier: "clerk|alice", active: true });
    expect(await signInAs(t, alice)).toEqual(me);
    expect(await t.run((ctx) => ctx.db.query("users").collect())).toHaveLength(1);
    expect(await t.query(api.businesses.mine, { sessionToken: "clerk|alice" })).toEqual([]);
    expect((await auditLog(t)).map((l) => l.summary)).toEqual([
      "Account created for alice@example.com",
      "Alice signed in",
      "Alice signed in",
    ]);
  });

  test("falls back to the email when Clerk has no name, and picks the name up once added", async () => {
    const t = setup();
    const me = await signInAs(t, { ...alice, name: undefined });
    expect(me.name).toBe("alice@example.com");
    expect((await signInAs(t, { ...alice, name: "Alice Smith" })).name).toBe("Alice Smith");
    expect((await getDoc(t, me._id))!.name).toBe("Alice Smith");
    expect((await signInAs(t, { ...alice, name: " " })).name).toBe("Alice Smith"); // a blank name changes nothing
  });

  test("links an existing account by verified email, keeping its businesses", async () => {
    const t = setup();
    const { userId, businessId } = await signIn(t, "admin", { email: "alice@example.com", tokenIdentifier: undefined });
    const me = await signInAs(t, alice);
    expect(me._id).toBe(userId);
    expect((await getDoc(t, userId))!.tokenIdentifier).toBe("clerk|alice");
    expect((await t.query(api.businesses.mine, { sessionToken: "clerk|alice" })).map((b) => b._id)).toEqual([businessId]);
  });

  test("an invited person joins the inviting business with the invited role, once", async () => {
    const t = setup();
    const { businessId } = await signIn(t, "admin");
    await t.run(async (ctx) => {
      await ctx.db.insert("invites", { businessId, email: "alice@example.com", role: "manager", invitedByName: "Admin 0", createdAt: 0 });
      await ctx.db.insert("invites", { businessId, email: "alice@example.com", role: "staff", invitedByName: "A", createdAt: 0, acceptedAt: 1 });
    });
    const me = await signInAs(t, alice);
    await signInAs(t, alice);
    const mine = await t.run((ctx) => ctx.db.query("memberships").withIndex("by_user", (q) => q.eq("userId", me._id)).collect());
    expect(mine).toMatchObject([{ businessId, role: "manager", active: true }]);
    expect((await auditLog(t)).map((l) => l.summary)).toContain("Alice joined as manager (invited by Admin 0)");
  });

  test("a deactivated account can't sign in", async () => {
    const t = setup();
    const me = await signInAs(t, alice);
    await t.run((ctx) => ctx.db.patch(me._id, { active: false }));
    await expect(signInAs(t, alice)).rejects.toThrow("This account has been turned off");
  });
});

describe("auth:me", () => {
  test("returns the signed-in user without internal fields, or null", async () => {
    const t = setup();
    expect(await t.query(api.auth.me, {})).toBeNull();
    const { token } = await signIn(t);
    const me = await t.query(api.auth.me, { sessionToken: token });
    expect(Object.keys(me!).sort()).toEqual(["_id", "email", "name"]);
  });
});

describe("auth:deleteAccount", () => {
  test("wipes the person and ends their memberships, keeping the business's records", async () => {
    const t = setup();
    const admin = await signIn(t, "admin");
    const staff = await signIn(t, "staff", { platformAdmin: true });
    await t.mutation(api.auth.deleteAccount, { sessionToken: staff.token });
    const gone = (await getDoc(t, staff.userId))!;
    expect(gone).toMatchObject({ name: "Deleted user", email: `deleted-${staff.userId}`, active: false });
    expect(gone).not.toHaveProperty("tokenIdentifier");
    expect(gone).not.toHaveProperty("platformAdmin");
    const m = await t.run((ctx) => ctx.db.query("memberships").withIndex("by_user", (q) => q.eq("userId", staff.userId)).collect());
    expect(m).toMatchObject([{ active: false }]);
    expect((await auditLog(t)).map((l) => l.summary)).toContain("Staff 1 deleted their account");
    await expect(t.query(api.businesses.mine, { sessionToken: staff.token })).rejects.toThrow("Not signed in");
    // Signing in again with the same email makes a new, empty account.
    const again = await signInAs(t, { tokenIdentifier: "clerk|new", email: "staff1@example.com", emailVerified: true });
    expect(again._id).not.toBe(staff.userId);
    expect(await t.query(api.businesses.mine, { sessionToken: admin.token })).toHaveLength(1);
  });

  test("a business's last admin must hand it on or archive it first", async () => {
    const t = setup();
    const admin = await signIn(t, "admin");
    await expect(t.mutation(api.auth.deleteAccount, { sessionToken: admin.token })).rejects.toThrow("Make someone else an admin of Kai Cafe first");
    await t.run((ctx) => ctx.db.patch(admin.businessId, { archived: true }));
    await t.mutation(api.auth.deleteAccount, { sessionToken: admin.token });
    expect((await getDoc(t, admin.userId))!.active).toBe(false);
  });

  test("another active admin is enough", async () => {
    const t = setup();
    const admin = await signIn(t, "admin");
    const other = await signIn(t, "admin");
    await t.run((ctx) => ctx.db.insert("memberships", { userId: other.userId, businessId: admin.businessId, role: "admin", active: false, createdAt: 0 }));
    await t.mutation(api.auth.deleteAccount, { sessionToken: admin.token });
    expect((await getDoc(t, admin.userId))!.name).toBe("Deleted user");
  });

  test("needs a sign-in", async () => {
    await expect(setup().mutation(api.auth.deleteAccount, {})).rejects.toThrow("Not signed in");
  });
});
