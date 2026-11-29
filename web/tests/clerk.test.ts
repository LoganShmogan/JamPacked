// Loading Clerk JS for the owner dashboard.
import { afterEach, describe, expect, test, vi } from "vitest";
import { type Clerk, convexToken, loadClerk } from "@/lib/clerk";

// A publishable key encodes the Frontend API host, base64 with a trailing "$".
const key = `pk_test_${btoa("cool-cat-1.clerk.accounts.dev$")}`;
const script = () => document.head.querySelector("script")!;

afterEach(() => {
  document.head.innerHTML = "";
  delete (window as { Clerk?: unknown }).Clerk;
});

describe("loadClerk", () => {
  test("adds Clerk's script from the instance's own host and resolves once Clerk has loaded", async () => {
    const clerk = { load: vi.fn().mockResolvedValue(undefined) };
    const loaded = loadClerk(key);
    expect(script().src).toBe("https://cool-cat-1.clerk.accounts.dev/npm/@clerk/clerk-js@5/dist/clerk.browser.js");
    expect(script().crossOrigin).toBe("anonymous");
    expect(script().dataset.clerkPublishableKey).toBe(key);
    (window as { Clerk?: unknown }).Clerk = clerk;
    script().onload!(new Event("load"));
    expect(await loaded).toBe(clerk);
    expect(clerk.load).toHaveBeenCalled();
  });

  test("fails when the script can't be fetched or Clerk can't start", async () => {
    const offline = loadClerk(key);
    script().onerror!(new Event("error"));
    await expect(offline).rejects.toThrow("Couldn't load the sign in page");

    document.head.innerHTML = "";
    (window as { Clerk?: unknown }).Clerk = { load: () => Promise.reject(new Error("bad key")) };
    const broken = loadClerk(key);
    script().onload!(new Event("load"));
    await expect(broken).rejects.toThrow("bad key");
  });
});

describe("convexToken", () => {
  test("asks for the convex template; empty when signed out", async () => {
    const getToken = vi.fn().mockResolvedValueOnce("jwt").mockResolvedValueOnce(null);
    const clerk = { session: { getToken } } as unknown as Clerk;
    expect(await convexToken(clerk)).toBe("jwt");
    expect(getToken).toHaveBeenCalledWith({ template: "convex" });
    expect(await convexToken(clerk)).toBe("");
    expect(await convexToken({ session: null } as unknown as Clerk)).toBe("");
  });
});
