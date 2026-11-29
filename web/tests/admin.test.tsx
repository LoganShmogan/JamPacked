// The owner dashboard: sign-in, who gets in, and what it shows.
import { act, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { ConvexError } from "convex/values";
import { beforeEach, describe, expect, test, vi } from "vitest";
import type { Overview } from "@/lib/convex";

const convex = vi.hoisted(() => ({ query: vi.fn(), mutation: vi.fn(), setAuth: vi.fn(), clearAuth: vi.fn() }));
vi.mock("@/lib/convex", () => ({
  convex,
  fns: { signIn: "auth:signIn", overview: "platform:overview" },
}));
// A stand-in for Clerk JS: `user` is set when signed in.
const clerk = vi.hoisted(() => ({
  key: "pk_test_x" as string | undefined,
  js: { user: null as object | null, redirectToSignIn: vi.fn(), signOut: vi.fn() },
  load: vi.fn(),
}));
vi.mock("@/lib/clerk", () => ({
  get clerkKey() { return clerk.key; },
  loadClerk: clerk.load,
  convexToken: async () => "jwt",
}));
import AdminPage from "@/app/admin/page";

const DAY = 86_400_000;
const NOW = Date.UTC(2026, 9, 27, 0, 0);

function overview(over: Partial<Overview["businesses"]> = {}, list?: Overview["businessList"]): Overview {
  const weeks = (counts: number[]) => counts.map((count, i) => ({ weekStart: NOW - (counts.length - i) * 7 * DAY, count }));
  return {
    generatedAt: NOW,
    users: { total: 5, active: 4 },
    businesses: {
      total: 4,
      archived: 1,
      active7d: 2,
      active30d: 3,
      byProgramme: { NP2: 2, NP1: 1 },
      byCountry: [
        { country: "NZ", count: 2, regions: [{ region: "Otago", count: 1 }, { region: "Not set", count: 1 }] },
        { country: "XX", count: 1, regions: [{ region: "Somewhere", count: 1 }] },
      ],
      ...over,
    },
    signupsByWeek: { users: weeks([0, 1, 0, 3]), businesses: weeks([2, 0, 0, 1]) },
    taskDays: 30,
    taskTimes: [
      { task: "goodsIn", count: 40, medianMs: 272_000, quickMs: 150_000, slowMs: 600_000, previousMedianMs: 340_000, businesses: 3, people: 7 },
      { task: "temperature", count: 0, medianMs: null, quickMs: null, slowMs: null, previousMedianMs: 20_000, businesses: 0, people: 0 },
      { task: "production", count: 2, medianMs: 66_000, quickMs: 60_000, slowMs: 72_000, previousMedianMs: 60_000, businesses: 1, people: 1 },
      { task: "record", count: 3, medianMs: 30_000, quickMs: 30_000, slowMs: 30_000, previousMedianMs: 30_100, businesses: 1, people: 2 },
      { task: "somethingNew", count: 1, medianMs: 5_000, quickMs: 5_000, slowMs: 5_000, previousMedianMs: null, businesses: 1, people: 1 },
    ],
    businessList: list ?? [
      { _id: "b1", name: "Kai Cafe", programme: "NP2", jurisdiction: "NZ", region: "Otago", archived: false, createdAt: NOW - 2 * DAY, members: 3, lastActivityAt: Date.now() },
      { _id: "b2", name: "Old Co", programme: "NP1", jurisdiction: "AU", region: null, archived: true, createdAt: NOW - 40 * DAY, members: 1, lastActivityAt: Date.now() - DAY },
      { _id: "b3", name: "Quiet Co", programme: "NP2", jurisdiction: "XX", region: "Somewhere", archived: false, createdAt: NOW - DAY, members: 0, lastActivityAt: Date.now() - 5 * DAY },
      { _id: "b4", name: "New Co", programme: "NP2", jurisdiction: "NZ", region: null, archived: false, createdAt: NOW, members: 1, lastActivityAt: null },
    ],
  };
}

beforeEach(() => {
  for (const f of [convex.query, convex.mutation, convex.setAuth, convex.clearAuth, clerk.js.redirectToSignIn, clerk.js.signOut, clerk.load]) f.mockReset();
  clerk.key = "pk_test_x";
  clerk.js.user = null;
  clerk.load.mockResolvedValue(clerk.js);
  clerk.js.signOut.mockImplementation(async () => { clerk.js.user = null; });
  convex.mutation.mockResolvedValue({ _id: "u1" });
});

describe("signing in", () => {
  test("signed out: Sign in goes to Clerk's page once Clerk has loaded", async () => {
    render(<AdminPage />);
    const button = screen.getByRole("button", { name: "Sign in" });
    expect(button).toBeDisabled(); // until Clerk loads
    await waitFor(() => expect(button).toBeEnabled());
    expect(clerk.load).toHaveBeenCalledWith("pk_test_x");
    await userEvent.setup().click(button);
    expect(clerk.js.redirectToSignIn).toHaveBeenCalled();
    expect(convex.query).not.toHaveBeenCalled();
  });

  test("back from Clerk as a platform admin: links the account once and shows the dashboard", async () => {
    clerk.js.user = {};
    convex.query.mockResolvedValue(overview());
    render(<AdminPage />);
    expect(await screen.findByText("Businesses by programme")).toBeInTheDocument();
    expect(convex.setAuth).toHaveBeenCalledWith("jwt");
    expect(convex.mutation).toHaveBeenCalledExactlyOnceWith("auth:signIn", {});
    expect(convex.query).toHaveBeenCalledWith("platform:overview", { taskDays: 30 });
  });

  test("shows 'Loading…' while waiting", async () => {
    clerk.js.user = {};
    let finish!: (v: Overview) => void;
    convex.query.mockReturnValue(new Promise((r) => (finish = r)));
    render(<AdminPage />);
    expect(await screen.findByRole("button", { name: "Loading…" })).toBeDisabled();
    await act(async () => finish(overview()));
    expect(await screen.findByText("Businesses by programme")).toBeInTheDocument();
  });

  test("a customer is refused the numbers and can sign out", async () => {
    clerk.js.user = {};
    convex.query.mockRejectedValue(new ConvexError("Only JamPacked staff can see this"));
    render(<AdminPage />);
    expect(await screen.findByRole("alert")).toHaveTextContent("Only JamPacked staff can see this");
    await userEvent.setup().click(screen.getByRole("button", { name: "Sign out" }));
    expect(clerk.js.signOut).toHaveBeenCalled();
    expect(convex.clearAuth).toHaveBeenCalled();
    expect(await screen.findByRole("button", { name: "Sign in" })).toBeEnabled();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  test("network failures and odd errors still say something", async () => {
    clerk.js.user = {};
    convex.mutation.mockRejectedValueOnce("??");
    render(<AdminPage />);
    expect(await screen.findByRole("alert")).toHaveTextContent("Something went wrong");
  });

  test("Clerk failing to load says so", async () => {
    clerk.load.mockRejectedValue(new Error("Couldn't load the sign in page. Check your connection."));
    render(<AdminPage />);
    expect(await screen.findByRole("alert")).toHaveTextContent("Couldn't load the sign in page");
    expect(screen.getByRole("button", { name: "Sign in" })).toBeDisabled();
  });

  test("a build without the Clerk key says what's missing", async () => {
    clerk.key = undefined;
    render(<AdminPage />);
    expect(screen.getByRole("alert")).toHaveTextContent("NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY is missing");
    expect(clerk.load).not.toHaveBeenCalled();
  });
});

describe("the dashboard", () => {
  async function shown(data = overview()) {
    clerk.js.user = {};
    convex.query.mockResolvedValue(data);
    render(<AdminPage />);
    await screen.findByText("Businesses by programme");
    return userEvent.setup();
  }

  // The KPI tiles are the only places a label is a <p> on its own.
  const tile = (label: string) => screen.getByText(label, { selector: "p" }).parentElement!;

  test("headline numbers", async () => {
    await shown();
    expect(tile("Businesses")).toHaveTextContent("3+ 1 archived");
    expect(tile("Active, last 7 days")).toHaveTextContent("23 in the last 30 days");
    expect(tile("Users")).toHaveTextContent("54 active");
    expect(tile("Paying")).toHaveTextContent("–Shows once Stripe billing is live");
  });

  test("how long tasks take, across every business", async () => {
    await shown();
    const table = within(screen.getByRole("heading", { name: "How long tasks take, last 30 days" }).closest("section")!);
    const rows = table.getAllByRole("row").slice(1).map((r) => [...r.querySelectorAll("td")].map((td) => td.textContent));
    expect(rows).toEqual([
      ["Receiving goods", "4 min 32 s", "2 min 30 s to 10 min", "20% quicker", "40", "3", "7"],
      ["Temperature check", "–", "–", "–", "0", "0", "0"],
      ["Making a batch", "1 min 6 s", "1 min to 1 min 12 s", "10% slower", "2", "1", "1"],
      ["Programme record", "30 s", "30 s to 30 s", "Same", "3", "1", "2"],
      ["somethingNew", "5 s", "5 s to 5 s", "–", "1", "1", "1"], // a task the dashboard doesn't know yet shows its key
    ]);
  });

  test("task times for 7 or 90 days, and Refresh keeps the period", async () => {
    const user = await shown();
    expect(screen.getByRole("button", { name: "30 days" })).toHaveAttribute("aria-pressed", "true");
    convex.query.mockResolvedValue({ ...overview(), taskDays: 90 });
    await user.click(screen.getByRole("button", { name: "90 days" }));
    expect(await screen.findByRole("heading", { name: "How long tasks take, last 90 days" })).toBeInTheDocument();
    expect(convex.query).toHaveBeenLastCalledWith("platform:overview", { taskDays: 90 });
    expect(screen.getByRole("columnheader", { name: "Against the 90 days before" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Refresh" }));
    await waitFor(() => expect(convex.query).toHaveBeenCalledTimes(3));
    expect(convex.query).toHaveBeenLastCalledWith("platform:overview", { taskDays: 90 });
  });

  test("no archived note when nothing is archived", async () => {
    await shown(overview({ archived: 0 }));
    expect(tile("Businesses")).toHaveTextContent(/^Businesses4$/);
  });

  test("sign-ups per week as bars with tooltips and a table", async () => {
    await shown();
    const chart = screen.getByRole("heading", { name: "New users per week" }).closest("section")!;
    expect(chart).toHaveTextContent("4 in 4 weeks");
    // Bars scale to the busiest week (80% of the height); empty weeks have no bar.
    const bars = chart.querySelectorAll<HTMLElement>(".group > div:first-child");
    expect([...bars].map((b) => b.style.height)).toEqual(["0px", `${(1 / 3) * 80}%`, "0px", "80%"]);
    // Tooltips sit inside the chart: left-aligned on the first half, right-aligned on the second.
    const tips = chart.querySelectorAll(".group > div:last-child");
    expect(tips[0]).toHaveClass("left-0");
    expect(tips[3]).toHaveClass("right-0");
    expect(tips[3]).toHaveTextContent("Week of 20 Oct 2026: 3");
    const rows = within(chart).getAllByRole("row");
    expect(rows.map((r) => r.textContent)).toEqual([
      "Week of 29 Sept 2026" + "0", "Week of 6 Oct 2026" + "1", "Week of 13 Oct 2026" + "0", "Week of 20 Oct 2026" + "3",
    ]);
  });

  test("businesses by programme and by country, then region", async () => {
    await shown();
    const programmes = screen.getByRole("heading", { name: "Businesses by programme" }).closest("section")!;
    expect(within(programmes).getAllByRole("listitem").map((li) => li.textContent)).toEqual(["NP22", "NP11"]);

    const where = screen.getByRole("heading", { name: "Businesses by country and region" }).closest("section")!;
    expect(within(where).getAllByRole("heading", { level: 3 }).map((h) => h.textContent)).toEqual(["New Zealand2", "XX1"]);
    expect(within(where).getAllByRole("listitem").map((li) => li.textContent)).toEqual(["Otago1", "Not set1", "Somewhere1"]);
    expect(within(where).getByText("Not set")).toHaveClass("text-muted");
    expect(within(where).getByText("Otago")).not.toHaveClass("text-muted");
  });

  test("empty breakdowns say so", async () => {
    await shown(overview({ byProgramme: {}, byCountry: [] }, []));
    expect(screen.getAllByText("No businesses yet.")).toHaveLength(2);
  });

  test("the business list: where, members, sign-up date and last activity", async () => {
    await shown();
    const rows = screen.getAllByRole("row").filter((r) => r.closest("section")?.textContent?.startsWith("Businesses"));
    expect(rows.map((r) => [...r.querySelectorAll("td")].map((c) => c.textContent))).toEqual([
      [],
      ["Kai Cafe", "NP2", "Otago, New Zealand", "3", "25 Oct 2026", "Today"],
      ["Old Co(archived)", "NP1", "–, Australia", "1", "17 Sept 2026", "Yesterday"],
      ["Quiet Co", "NP2", "Somewhere, XX", "0", "26 Oct 2026", "5 days ago"],
      ["New Co", "NP2", "–, New Zealand", "1", "27 Oct 2026", "Never"],
    ]);
  });

  test("Refresh fetches again; a failed refresh goes back to signing in", async () => {
    const user = await shown();
    convex.query.mockResolvedValueOnce(overview({ active7d: 9 }));
    await user.click(screen.getByRole("button", { name: "Refresh" }));
    await waitFor(() => expect(tile("Active, last 7 days")).toHaveTextContent("9"));

    convex.query.mockRejectedValueOnce(new ConvexError("Not signed in or session expired"));
    await user.click(screen.getByRole("button", { name: "Refresh" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Not signed in or session expired");
    expect(convex.mutation).toHaveBeenCalledTimes(1); // the account is linked once, not on every refresh
  });

  test("Sign out signs out of Clerk and back to the sign-in button", async () => {
    const user = await shown();
    await user.click(screen.getByRole("button", { name: "Sign out" }));
    expect(clerk.js.signOut).toHaveBeenCalled();
    expect(convex.clearAuth).toHaveBeenCalled();
    expect(await screen.findByRole("button", { name: "Sign in" })).toBeInTheDocument();
  });
});
