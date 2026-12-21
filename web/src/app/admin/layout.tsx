import type { Metadata } from "next";

export const metadata: Metadata = { title: "Owner dashboard", robots: { index: false, follow: false } };

export default function AdminLayout({ children }: LayoutProps<"/admin">) {
  // The dashboard is all interface, so it stays in Inter (see .editorial in globals.css).
  return <div data-ui>{children}</div>;
}
