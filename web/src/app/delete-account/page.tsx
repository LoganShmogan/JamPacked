import Link from "next/link";
import { pageMetadata } from "@/lib/seo";
import { site } from "@/lib/site";

export const metadata = pageMetadata(
  "/delete-account/",
  "Delete your account",
  "How to delete your JamPacked account, what is deleted and what your business must keep.",
);

// Google Play's account deletion link points here. Keep it in step with auth:deleteAccount (backend/convex/auth.ts).
export default function DeleteAccount() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-12">
      <h1 className="text-3xl font-bold sm:text-4xl">Delete your JamPacked account</h1>
      <p className="mt-4 text-lg text-muted">JamPacked is made by {site.company}. You can delete your account at any time.</p>

      <h2 className="mt-10 text-xl font-bold">In the app</h2>
      <ol className="mt-2 list-decimal space-y-1 pl-5 text-muted">
        <li>Sign in to the JamPacked app, or at <a href={site.appUrl} className="underline">{site.appUrl.replace("https://", "")}</a>.</li>
        <li>Open <strong>More</strong>.</li>
        <li>Tap <strong>Delete my account</strong> at the bottom, then <strong>Delete account</strong>.</li>
      </ol>
      <p className="mt-3 text-muted">
        If you are the only admin of a business, make someone else an admin first (More, Members), or archive the business.
      </p>

      <h2 className="mt-10 text-xl font-bold">By email</h2>
      <p className="mt-2 text-muted">
        Can&apos;t sign in? Email{" "}
        <a href={`mailto:${site.supportEmail}?subject=${encodeURIComponent("Delete my JamPacked account")}`} className="font-semibold text-jam">
          {site.supportEmail}
        </a>{" "}
        from the address you signed up with, and we&apos;ll delete it within 30 days.
      </p>

      <h2 className="mt-10 text-xl font-bold">What is deleted</h2>
      <p className="mt-2 text-muted">
        Your name, email address and sign-in, straight away. You are removed from every business you belonged to.
      </p>

      <h2 className="mt-10 text-xl font-bold">What is kept</h2>
      <p className="mt-2 text-muted">
        Food safety records you made belong to your business, which must keep them for seven years. They stay with the business,
        shown as made by &quot;Deleted user&quot;. Its change history may still show the name you used when you made them. See our{" "}
        <Link href="/legal/privacy/" className="underline">Privacy Policy</Link>.
      </p>
    </div>
  );
}
