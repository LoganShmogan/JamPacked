// Fills a store reviewers' demo business (an NP2 bakery) with a week of realistic records, backdated from
// now. Run once from the Convex dashboard on a new, empty business: demo:fill { businessId }.
// Inserts directly, so nothing is written to the audit log and no task timings are recorded.
import { ConvexError, v } from "convex/values";
import { internalMutation } from "./_generated/server";
import type { Id } from "./_generated/dataModel";

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const NZ_OFFSET = 13 * HOUR; // NZDT; ponytail: off by an hour in winter, which only moves times by an hour

export const fill = internalMutation({
  args: { businessId: v.id("businesses") },
  handler: async (ctx, { businessId }) => {
    const business = await ctx.db.get(businessId);
    if (!business) throw new ConvexError("No such business");
    const taken = await ctx.db.query("suppliers").withIndex("by_business_name", (q) => q.eq("businessId", businessId)).first();
    if (taken) throw new ConvexError("This business already has data: fill only runs on an empty one");
    const owner = (await ctx.db.get(business.ownerId))!;
    const by = { id: owner._id, name: owner.name };

    const now = Date.now();
    const today = now - ((now + NZ_OFFSET) % DAY); // midnight today, NZ time
    /** `daysAgo` days back at hh:mm NZ time. */
    const at = (daysAgo: number, hh: number, mm = 0) => today - daysAgo * DAY + hh * HOUR + mm * 60_000;

    // ---- Suppliers, products, locations ----
    const supplier = async (name: string, contactName: string, phone: string) =>
      ctx.db.insert("suppliers", {
        businessId, name, contactName, phone, approved: true, active: true, createdAt: at(14, 9),
      });
    const flourCo = await supplier("Manawatū Flour Co", "Hemi Walker", "06 355 0101");
    const dairy = await supplier("Riverside Dairy", "Sarah Chen", "06 357 2020");
    const eggs = await supplier("Hilltop Free Range Eggs", "Tom Baker", "027 555 0303");

    type Storage = "chilled" | "ambient";
    const product = async (name: string, storageType: Storage, unit: string, allergens: string[], extra = {}) =>
      ctx.db.insert("products", {
        businessId, name, storageType, unit, allergens, active: true, createdAt: at(14, 9), ...extra,
      });
    const flour = await product("Strong bread flour", "ambient", "kg", ["gluten", "wheat"], { defaultSupplierId: flourCo, parLevel: 20, reorderQty: 50 });
    const sugar = await product("Caster sugar", "ambient", "kg", [], { defaultSupplierId: flourCo, parLevel: 5, reorderQty: 20 });
    const butter = await product("Unsalted butter", "chilled", "kg", ["milk"], { defaultSupplierId: dairy, parLevel: 10, reorderQty: 20 });
    const cream = await product("Cream", "chilled", "L", ["milk"], { defaultSupplierId: dairy, parLevel: 4, reorderQty: 10 });
    const egg = await product("Free range eggs", "chilled", "dozen", ["egg"], { defaultSupplierId: eggs, parLevel: 6, reorderQty: 15 });
    const sourdough = await product("Sourdough loaf", "ambient", "each", ["gluten", "wheat"], { kind: "made" });
    const croissant = await product("Butter croissant", "ambient", "each", ["gluten", "wheat", "milk", "egg"], { kind: "made" });

    const chiller = await ctx.db.insert("locations", { businessId, name: "Walk-in chiller", kind: "chiller", active: true, createdAt: at(14, 9) });
    const dry = await ctx.db.insert("locations", { businessId, name: "Dry store", kind: "dry", active: true, createdAt: at(14, 9) });

    // ---- Deliveries: each accepted line becomes a stock lot ----
    type Line = {
      productId: Id<"products">; name: string; qty: number; unit: string; storageType: Storage; allergens: string[];
      tempC?: number; useByDays?: number; bestBeforeDays?: number; rejected?: string;
    };
    const lots = new Map<Id<"products">, Id<"stockLots">>();
    const deliver = async (
      supplierId: Id<"suppliers">, supplierName: string, receivedAt: number, invoiceNumber: string, lines: Line[], vehicleTempC?: number,
    ) => {
      const anyRejected = lines.some((l) => l.rejected);
      const deliveryId = await ctx.db.insert("deliveries", {
        businessId, receivedAt, supplierId, supplierName, supplierApproved: true, invoiceNumber, vehicleClean: true,
        vehicleTempC, status: anyRejected ? "partial" : "accepted", receivedById: by.id, receivedByName: by.name, voided: false,
      });
      for (const l of lines) {
        const useBy = l.useByDays === undefined ? undefined : receivedAt + l.useByDays * DAY;
        const bestBefore = l.bestBeforeDays === undefined ? undefined : receivedAt + l.bestBeforeDays * DAY;
        const batchCode = `${invoiceNumber}-${l.name.slice(0, 3).toUpperCase()}`;
        const itemId = await ctx.db.insert("deliveryItems", {
          businessId, deliveryId, receivedAt, supplierId, productId: l.productId, productName: l.name, batchCode,
          quantity: l.qty, unit: l.unit, useBy, bestBefore, storageType: l.storageType, temperatureC: l.tempC,
          temperatureCompliant: l.storageType === "chilled" ? l.tempC! <= business.chilledMaxC : null,
          packagingOk: true, labelOk: true, allergens: l.allergens, accepted: !l.rejected, rejectionReason: l.rejected, voided: false,
        });
        if (l.rejected) continue;
        const lotId = await ctx.db.insert("stockLots", {
          businessId, productId: l.productId, productName: l.name, deliveryId, deliveryItemId: itemId, supplierName, batchCode,
          useBy, bestBefore, locationId: l.storageType === "chilled" ? chiller : dry, storageType: l.storageType,
          unit: l.unit, qtyReceived: l.qty, qtyOnHand: l.qty, status: "available", receivedAt,
        });
        await ctx.db.insert("stockMovements", {
          businessId, lotId, productName: l.name, type: "receive", qty: l.qty, qtyAfter: l.qty, at: receivedAt, byId: by.id, byName: by.name,
        });
        lots.set(l.productId, lotId); // the newest lot of each product feeds production below
      }
      return deliveryId;
    };

    await deliver(flourCo, "Manawatū Flour Co", at(6, 7, 40), "MFC-4471", [
      { productId: flour, name: "Strong bread flour", qty: 50, unit: "kg", storageType: "ambient", allergens: ["gluten", "wheat"], bestBeforeDays: 180 },
      { productId: sugar, name: "Caster sugar", qty: 20, unit: "kg", storageType: "ambient", allergens: [], bestBeforeDays: 365 },
    ]);
    await deliver(eggs, "Hilltop Free Range Eggs", at(5, 7, 15), "HFE-0912", [
      { productId: egg, name: "Free range eggs", qty: 15, unit: "dozen", storageType: "chilled", allergens: ["egg"], tempC: 4.1, bestBeforeDays: 28 },
    ], 4.0);
    const lateCream = await deliver(dairy, "Riverside Dairy", at(1, 6, 50), "RD-22817", [
      { productId: butter, name: "Unsalted butter", qty: 20, unit: "kg", storageType: "chilled", allergens: ["milk"], tempC: 3.2, useByDays: 60 },
      { productId: cream, name: "Cream", qty: 10, unit: "L", storageType: "chilled", allergens: ["milk"], tempC: 8.6, useByDays: 10, rejected: "Arrived at 8.6°C, over the 5°C limit" },
    ], 4.8);
    await deliver(dairy, "Riverside Dairy", at(0, 7, 5), "RD-22840", [
      { productId: cream, name: "Cream", qty: 10, unit: "L", storageType: "chilled", allergens: ["milk"], tempC: 3.4, useByDays: 2 },
    ], 3.6);

    // ---- Production: inputs come out of their lots, the batch becomes a new lot ----
    const make = async (
      productId: Id<"products">, productName: string, qty: number, madeAt: number, allergens: string[],
      inputs: { productId: Id<"products">; qty: number }[], bestBeforeDays: number,
    ) => {
      const batchCode = `${productName.slice(0, 2).toUpperCase()}-${new Date(madeAt + NZ_OFFSET).toISOString().slice(2, 10).replaceAll("-", "")}`;
      const used = [];
      for (const i of inputs) {
        const lotId = lots.get(i.productId)!;
        const lot = (await ctx.db.get(lotId))!;
        used.push({ lotId, productName: lot.productName, batchCode: lot.batchCode, supplierName: lot.supplierName, qty: i.qty, unit: lot.unit });
      }
      const bestBefore = madeAt + bestBeforeDays * DAY;
      const runId = await ctx.db.insert("productionRuns", {
        businessId, productId, productName, batchCode, qty, unit: "each", fromRecipe: false, kind: "make", inputs: used,
        allergens, bestBefore, madeAt, madeById: by.id, madeByName: by.name,
      });
      for (const u of used) {
        const lot = (await ctx.db.get(u.lotId))!;
        const qtyAfter = lot.qtyOnHand - u.qty;
        await ctx.db.patch(u.lotId, { qtyOnHand: qtyAfter });
        await ctx.db.insert("stockMovements", {
          businessId, lotId: u.lotId, productName: u.productName, type: "use", qty: -u.qty, qtyAfter, productionRunId: runId,
          at: madeAt, byId: by.id, byName: by.name,
        });
      }
      const lotId = await ctx.db.insert("stockLots", {
        businessId, productId, productName, productionRunId: runId, batchCode, bestBefore, locationId: dry, storageType: "ambient",
        unit: "each", qtyReceived: qty, qtyOnHand: qty, status: "available", receivedAt: madeAt,
      });
      await ctx.db.insert("stockMovements", {
        businessId, lotId, productName, type: "receive", qty, qtyAfter: qty, productionRunId: runId, at: madeAt, byId: by.id, byName: by.name,
      });
      await ctx.db.patch(runId, { lotId });
      return lotId;
    };
    const loaves = await make(sourdough, "Sourdough loaf", 40, at(1, 5, 30), ["gluten", "wheat"], [{ productId: flour, qty: 20 }], 3);
    await make(croissant, "Butter croissant", 60, at(0, 5, 0), ["gluten", "wheat", "milk", "egg"], [
      { productId: flour, qty: 6 }, { productId: butter, qty: 4 }, { productId: egg, qty: 2 }, { productId: sugar, qty: 1 },
    ], 2);
    // Yesterday's loaves went to a cafe: one step forward for tracing
    await ctx.db.patch(loaves, { qtyOnHand: 15 });
    await ctx.db.insert("stockMovements", {
      businessId, lotId: loaves, productName: "Sourdough loaf", type: "dispatch", qty: -25, qtyAfter: 15, customer: "The Corner Cafe",
      at: at(1, 8, 0), byId: by.id, byName: by.name,
    });

    // ---- Temperatures: chiller and freezer, morning and afternoon, for the last week ----
    let overTempId: Id<"temperatureLogs"> | undefined;
    for (let d = 6; d >= 0; d--) {
      for (const [hh, mm] of [[7, 30], [15, 0]]) {
        const checkedAt = at(d, hh, mm);
        if (checkedAt > now) continue;
        const warm = d === 4 && hh === 15;
        const chilledC = warm ? 6.8 : 2 + ((d * 7 + hh) % 20) / 10;
        const id = await ctx.db.insert("temperatureLogs", {
          businessId, checkedAt, unitName: "Walk-in chiller", unitType: "chiller", temperatureC: chilledC, compliant: !warm,
          correctiveAction: warm ? "Door had been left ajar. Closed it, moved cream and butter to the reach-in fridge, rechecked at 3.1°C after 30 minutes." : undefined,
          checkedById: by.id, checkedByName: by.name,
        });
        if (warm) overTempId = id;
        await ctx.db.insert("temperatureLogs", {
          businessId, checkedAt: checkedAt + 2 * 60_000, unitName: "Chest freezer", unitType: "freezer",
          temperatureC: -18.5 - ((d + hh) % 4) / 2, compliant: true, checkedById: by.id, checkedByName: by.name,
        });
      }
    }

    // ---- Programme records ----
    await ctx.db.insert("records", {
      businessId, programme: "NP2", recordType: "pest_check", recordName: "Pest check",
      values: { area: "Bakehouse, dry store, bin area", found: false, type: "", action: "Bait stations checked, none taken" },
      issues: [], at: at(3, 16, 0), byId: by.id, byName: by.name, voided: false,
    });
    await ctx.db.insert("records", {
      businessId, programme: "NP2", recordType: "calibration", recordName: "Thermometer check",
      values: { thermometer: "Probe thermometer #1", iceReading: 0.2, action: "Within limits, no action" },
      issues: [], at: at(9, 14, 0), byId: by.id, byName: by.name, voided: false,
    });

    // ---- Corrective actions: two dealt with, one still open ----
    const ca = { businessId, raisedById: by.id, raisedByName: by.name };
    await ctx.db.insert("correctiveActions", {
      ...ca, title: "Walk-in chiller at 6.8°C", source: "temperature", sourceId: overTempId, severity: "medium", status: "closed",
      raisedAt: at(4, 15, 0), closedAt: at(4, 15, 35), closedByName: by.name, resolution: "Door closed, stock moved, rechecked at 3.1°C.",
    });
    await ctx.db.insert("correctiveActions", {
      ...ca, title: "Cream delivered too warm", source: "goods_inward", sourceId: lateCream, severity: "medium", status: "closed",
      raisedAt: at(1, 6, 55), closedAt: at(1, 11, 0), closedByName: by.name,
      resolution: "Rejected at the door. Called Riverside Dairy; replacement delivered this morning at 3.4°C.",
    });
    await ctx.db.insert("correctiveActions", {
      ...ca, title: "Replace worn door seal on walk-in chiller", description: "Seal is cracked at the bottom corner, likely why the door didn't close.",
      source: "manual", severity: "low", status: "open", raisedAt: at(4, 16, 0),
    });
  },
});
