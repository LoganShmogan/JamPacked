// demo:fill: the store reviewers' demo bakery, read back through the same queries the app uses.
import { expect, test } from "vitest";
import { api, internal } from "../convex/_generated/api";
import { addBusiness, setup, signIn } from "./helpers";

test("fills an empty business once, and the app's queries read it", async () => {
  const t = setup();
  const { token, businessId } = await signIn(t, "admin");
  await t.mutation(internal.demo.fill, { businessId });

  const s = await t.query(api.dashboard.summary, { sessionToken: token, businessId });
  expect(s).toMatchObject({ openCorrectiveActions: 1 });
  const lots = await t.query(api.stock.onHand, { sessionToken: token, businessId });
  expect(lots.length).toBeGreaterThan(0);
  const counts = await t.run(async (ctx) => ({
    deliveries: (await ctx.db.query("deliveries").collect()).length,
    runs: (await ctx.db.query("productionRuns").collect()).length,
    temps: (await ctx.db.query("temperatureLogs").collect()).filter((l) => !l.compliant).length,
  }));
  expect(counts).toMatchObject({ deliveries: 4, runs: 2, temps: 1 });

  await expect(t.mutation(internal.demo.fill, { businessId })).rejects.toThrow("already has data");
});

test("refuses a business that doesn't exist", async () => {
  const t = setup();
  const { userId, businessId } = await signIn(t, "admin");
  const other = await addBusiness(t, userId);
  await t.run((ctx) => ctx.db.delete(other));
  await expect(t.mutation(internal.demo.fill, { businessId: other })).rejects.toThrow("No such business");
  expect(businessId).toBeDefined();
});
