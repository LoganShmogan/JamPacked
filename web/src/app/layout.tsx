import type { Metadata, Viewport } from "next";
import { Inter, Literata } from "next/font/google";
import localFont from "next/font/local";
import Image from "next/image";
import Link from "next/link";
import { Analytics } from "@/components/Analytics";
import { JsonLd } from "@/components/JsonLd";
import { legalDocs } from "@/lib/legal";
import { ogImage, organization } from "@/lib/seo";
import { site } from "@/lib/site";
import "./globals.css";

// The brand fonts: Inter (interface), Literata (reading), Satoshi (headings, self-hosted under Fontshare's licence).
const inter = Inter({ variable: "--font-inter", subsets: ["latin"] });
const literata = Literata({ variable: "--font-literata", subsets: ["latin"] });
const satoshi = localFont({ variable: "--font-satoshi", src: "./fonts/Satoshi-Variable.woff2", weight: "300 900" });

export const metadata: Metadata = {
  metadataBase: new URL(site.url),
  title: { default: "JamPacked: food safety records that fill themselves in", template: "%s · JamPacked" },
  description: site.description,
  applicationName: site.name,
  keywords: [
    "food safety app", "food safety records", "MPI National Programme", "NP1", "NP2", "NP3",
    "food control plan", "goods inwards", "temperature log", "stock traceability", "New Zealand", "Australia",
  ],
  // Each page sets its own canonical URL (pageMetadata in lib/seo.ts); one here would leak to every page.
  openGraph: {
    title: "JamPacked", description: site.description, siteName: site.name,
    images: [ogImage], locale: "en_NZ", type: "website",
  },
  twitter: { card: "summary_large_image", title: "JamPacked", description: site.description, images: [ogImage] },
};

export const viewport: Viewport = {
  themeColor: "#4f0028",
};

const nav = [
  ["Features", "/features/"],
  ["Programmes", "/programmes/"],
  ["Store", "/store/"],
  ["Help", "/help/"],
  ["FAQ", "/faq/"],
  ["Contact", "/contact/"],
  ["Legal", "/legal/"],
];

const legal = [
  ["Terms", legalDocs.terms.href],
  ["Privacy", legalDocs.privacy.href],
  ["Cookies & data", legalDocs.cookies.href],
];

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en-NZ" className={`${inter.variable} ${literata.variable} ${satoshi.variable} h-full antialiased`}>
      <body className="min-h-full flex flex-col font-sans">
        <header className="mulberry sticky top-0 z-10">
          <nav aria-label="Main" className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-4 py-3">
            <Link href="/">
              {/* Lily's full-colour logo, made for Deep Mulberry. */}
              <Image src="/logo.svg" alt="JamPacked" width={712} height={161} priority className="h-9 w-auto" />
            </Link>
            <div className="hidden items-center gap-5 text-sm lg:flex">
              {nav.map(([label, href]) => (
                <Link key={href} href={href} className="-mx-1 px-1 py-3 text-white/80 hover:text-white">{label}</Link>
              ))}
              <Link href="/store/" className="rounded-2xl bg-rose px-4 py-2 font-semibold text-jam-dark hover:bg-white">
                Get JamPacked
              </Link>
            </div>
            {/* Phones: a plain disclosure menu, so it works before (and without) any JavaScript. */}
            <details className="relative lg:hidden">
              <summary aria-label="Menu" className="list-none rounded-2xl border border-white/40 px-4 py-2 text-sm font-semibold [&::-webkit-details-marker]:hidden">
                Menu
              </summary>
              <div className="absolute right-0 mt-2 flex w-48 flex-col rounded-xl bg-surface p-2 text-ink shadow-lg">
                {nav.map(([label, href]) => (
                  <Link key={href} href={href} className="rounded-lg px-3 py-3 hover:bg-cream">{label}</Link>
                ))}
                <Link href="/store/" className="mt-1 rounded-lg bg-jam-dark px-3 py-3 text-center font-semibold text-on-jam">
                  Get JamPacked
                </Link>
              </div>
            </details>
          </nav>
        </header>
        <main className="editorial flex-1">{children}</main>
        <footer className="mulberry-pattern text-sm text-white/80">
          <div className="mx-auto flex max-w-5xl flex-col gap-4 px-4 py-8 sm:flex-row sm:justify-between">
            <div className="space-y-1">
              <Image src="/logo.svg" alt="JamPacked" width={712} height={161} className="mb-3 h-8 w-auto" />
              <p>© {new Date().getFullYear()} {site.company}, trading as JamPacked · NZBN {site.nzbn}</p>
              <a href={`mailto:${site.contactEmail}`} className="inline-block py-2 hover:text-white">{site.contactEmail}</a>
            </div>
            <nav aria-label="Legal" className="flex flex-wrap gap-x-5 gap-y-2">
              {legal.map(([label, href]) => (
                <Link key={href} href={href} className="inline-block py-2 hover:text-white">{label}</Link>
              ))}
              <a href={site.appUrl} className="inline-block py-2 hover:text-white">Sign in</a>
            </nav>
          </div>
        </footer>
        <JsonLd data={organization} />
        <Analytics />
      </body>
    </html>
  );
}
