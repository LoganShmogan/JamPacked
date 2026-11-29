// Clerk JS for the owner dashboard, loaded from the Clerk instance's own Frontend API (the host is encoded
// in the publishable key), the same way as the app's web build (app/lib/services/clerk/clerk_web.dart).
// No Clerk npm package: the site is a static export, so there's no server for @clerk/nextjs.

export const clerkKey = process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY;

export type Clerk = {
  load(): Promise<void>;
  user: object | null | undefined;
  session: { getToken(options: { template: string }): Promise<string | null> } | null | undefined;
  redirectToSignIn(): void;
  signOut(): Promise<void>;
};

export function loadClerk(key: string): Promise<Clerk> {
  return new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = `https://${atob(key.split("_").pop()!).replace(/\$$/, "")}/npm/@clerk/clerk-js@5/dist/clerk.browser.js`;
    script.crossOrigin = "anonymous";
    script.dataset.clerkPublishableKey = key;
    script.onload = () => {
      const clerk = (window as unknown as { Clerk: Clerk }).Clerk;
      clerk.load().then(() => resolve(clerk), reject);
    };
    script.onerror = () => reject(new Error("Couldn't load the sign in page. Check your connection."));
    document.head.append(script);
  });
}

/** A JWT from the `convex` JWT template, for ConvexHttpClient.setAuth. */
export const convexToken = async (clerk: Clerk) => (await clerk.session?.getToken({ template: "convex" })) ?? "";
