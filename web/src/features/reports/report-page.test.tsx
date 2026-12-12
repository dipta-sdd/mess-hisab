import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { http, HttpResponse } from "msw";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Mess, Month } from "@/lib/api/contract";
import { API_BASE_URL } from "@/lib/api-client/client";
import { expectBanglaOnly } from "@/test/bangla";
import { server } from "@/test/msw/server";
import { renderWithProviders } from "@/test/render";
import { ReportsPage } from "./report-page";
import type { MonthlyReport } from "./types";

const BASE = `${API_BASE_URL}/api/messes/7`;
const mess = { id: 7, name: "Green House", rounding_mode: "two_decimals" } as Mess;
const month = (id: number, starts_on: string, ends_on: string, status: "open" | "closed"): Month =>
  ({ id, starts_on, ends_on, status, fixed_deadline: null, deposit_deadline: null, deposit_paisa: 0, zero_meal_resolution: null, closed_at: status === "closed" ? "2026-11-01T06:00:00Z" : null }) as Month;

const oct = month(1, "2026-10-01", "2026-10-31", "closed");
const nov = month(2, "2026-11-01", "2026-11-30", "open");
const months = [nov, oct];

const report: MonthlyReport = {
  month: oct,
  mess,
  summary: {
    member_count: 2, expense_count: 2, expenses_paisa: 500000, fixed_expenses_paisa: 300000, meals_expenses_paisa: 200000,
    fixed_bills_paisa: 300000, fixed_charged_paisa: 300000, meals_charged_paisa: 200000, charged_paisa: 500000, paid_paisa: 400000, spent_paisa: 50000, cash_spent_paisa: 300000, shared_extra_paisa: 0,
    total_due_paisa: 80000, total_credit_paisa: 30000, rounding_extra_paisa: 0,
  },
  members: [
    { member_id: 1, display_name: "Rahim", carry_in_paisa: 0, fixed_bill_paisa: 150000, meals_bill_paisa: 100000, share_paisa: 250000, paid_paisa: 120000, spent_paisa: 50000, shared_extra_paisa: 0, balance_paisa: -80000 },
    { member_id: 2, display_name: "Karim", carry_in_paisa: 0, fixed_bill_paisa: 150000, meals_bill_paisa: 100000, share_paisa: 250000, paid_paisa: 280000, spent_paisa: 0, shared_extra_paisa: 0, balance_paisa: 30000 },
  ],
  breakdown: {
    lines: [
      { category_id: 1, name: "Rent", group: "fixed", shares: { 1: 100000, 2: 100000 }, total_paisa: 200000 },
      { category_id: 3, name: "Gas", group: "fixed", shares: { 1: 50000, 2: 50000 }, total_paisa: 100000 },
      { category_id: null, name: "Food (by meals)", group: "meals", shares: { 1: 100000, 2: 100000 }, total_paisa: 200000 },
    ],
    rounding: { 1: 0, 2: 0 },
  },
  payments: [
    { id: 1, member_id: 1, display_name: "Rahim", paid_on: "2026-10-03", group: "fixed", amount_paisa: 120000, note: null },
    { id: 2, member_id: 2, display_name: "Karim", paid_on: "2026-10-04", group: "meals", amount_paisa: 280000, note: null },
  ],
  cash: { in_hand_paisa: 50000, in_hand_fixed_paisa: 30000, in_hand_meals_paisa: 20000, owed_to_members_paisa: 30000, owed_by_members_paisa: 80000, unpaid_fixed_bills_paisa: 100000, other_paisa: 0, extra_paisa: 0 },
  expenses: [
    { id: 11, spent_on: "2026-10-03", category_id: 1, category: "Rent", group: "fixed", amount_paisa: 300000, paid_by: "cash", paid_by_member_id: null, payer_name: null, note: "November rent" },
    { id: 12, spent_on: "2026-10-05", category_id: 2, category: "Fish", group: "meals", amount_paisa: 200000, paid_by: "member", paid_by_member_id: 2, payer_name: "Karim", note: "Rohu fish" },
  ],
  meals: {
    total_meals_centi: 6000, meal_rate_paisa: 3333, food_cost_paisa: 200000,
    members: [
      { member_id: 1, display_name: "Rahim", meals_centi: 3000, effective_meals_centi: 3000, meals_bill_paisa: 100000 },
      { member_id: 2, display_name: "Karim", meals_centi: 3000, effective_meals_centi: 3000, meals_bill_paisa: 100000 },
    ],
  },
  next_month: {
    month: nov,
    fixed_deadline: "2026-11-05",
    rows: [
      { member_id: 1, display_name: "Rahim", by_category: [
        { category_id: 1, name: "Rent", split_type: "fixed_per_person", amount_paisa: 100000 },
        { category_id: 3, name: "Gas", split_type: "equal", amount_paisa: 20000 },
      ], last_month_due_paisa: 80000, last_month_credit_paisa: 0, total_paisa: 200000 },
      { member_id: 2, display_name: "Karim", by_category: [
        { category_id: 1, name: "Rent", split_type: "fixed_per_person", amount_paisa: 120000 },
        { category_id: 3, name: "Gas", split_type: "equal", amount_paisa: 20000 },
      ], last_month_due_paisa: 0, last_month_credit_paisa: 30000, total_paisa: 110000 },
    ],
  },
};

function mock(monthly: () => Response | Promise<Response> = () => HttpResponse.json({ data: report })) {
  server.use(
    http.get(`${BASE}/months`, () => HttpResponse.json({ data: months })),
    http.get(`${BASE}/reports/monthly/:month`, monthly),
  );
}

afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

describe("ReportsPage", () => {
  it("shows step 1, step 2 and step 3, then the expense list", async () => {
    mock();
    renderWithProviders(<ReportsPage />, { messId: 7 });

    const summary = await screen.findByTestId("section-summary");
    expect(summary).toHaveTextContent("Green House");
    expect(summary).toHaveTextContent("October 2026");

    // Step 1: each person's share, line by line, adding up to the charge
    const share = screen.getByTestId("section-share");
    expect(share).toHaveTextContent("Step 1");
    expect(screen.getByTestId("share-line-0")).toHaveTextContent("Rent");
    expect(screen.getByTestId("share-line-2")).toHaveTextContent("Food (by meals)");
    expect(screen.getByTestId("share-1")).toHaveTextContent("৳2,500.00");
    expect(screen.getByTestId("share-spent")).toHaveTextContent("৳5,000.00");
    expect(screen.queryByTestId("share-rounding")).toBeNull();

    // Step 2: result per person
    expect(screen.getByTestId("people-row-1")).toHaveTextContent("Due ৳800.00");
    expect(screen.getByTestId("people-row-2")).toHaveTextContent("Credit ৳300.00");
    expect(screen.getByTestId("account-check")).toHaveTextContent("৳500.00");

    // Step 3: next month
    const next = screen.getByTestId("section-next");
    expect(next).toHaveTextContent("Step 3");
    expect(next).toHaveTextContent("November 2026 starts");
    expect(screen.getByTestId("next-row-1")).toHaveTextContent("৳2,000.00");
    expect(screen.getByTestId("next-row-2")).toHaveTextContent("৳1,100.00");

    // Bottom: every expense with its date and where the money came from
    expect(screen.getByTestId("expense-11")).toHaveTextContent("Mess cash");
    expect(screen.getByTestId("expense-12")).toHaveTextContent("Karim (own pocket)");
    expect(screen.getByTestId("expenses-total")).toHaveTextContent("৳5,000.00");
    expect(screen.getByTestId("pay-total-paid")).toHaveTextContent("৳4,000.00");
  });

  it("shows a rounding line only when rounding moved some paisa", async () => {
    mock(() => HttpResponse.json({ data: { ...report, breakdown: { ...report.breakdown, rounding: { 1: -1, 2: 0 } } } }));
    renderWithProviders(<ReportsPage />, { messId: 7 });
    expect(await screen.findByTestId("share-rounding")).toHaveTextContent("Rounding to whole taka");
  });

  it("only offers closed months and requests the newest one", async () => {
    const asked: string[] = [];
    mock(() => { return HttpResponse.json({ data: report }); });
    server.use(http.get(`${BASE}/reports/monthly/:month`, ({ params }) => { asked.push(String(params.month)); return HttpResponse.json({ data: report }); }));
    renderWithProviders(<ReportsPage />, { messId: 7 });
    await screen.findByTestId("section-summary");
    const stepper = screen.getByTestId("month-stepper");
    expect(within(stepper).getByText("October 2026")).toBeInTheDocument();
    expect(within(stepper).getByRole("button", { name: "Previous month" })).toBeDisabled();
    expect(within(stepper).getByRole("button", { name: "Next month" })).toBeDisabled();
    expect(screen.queryByText("November 2026", { selector: "[data-testid=month-stepper] *" })).toBeNull();
    expect(asked).toEqual(["1"]);
  });

  it("says so when no month is closed", async () => {
    server.use(http.get(`${BASE}/months`, () => HttpResponse.json({ data: [nov] })));
    renderWithProviders(<ReportsPage />, { messId: 7 });
    expect(await screen.findByTestId("report-none")).toHaveTextContent("no closed month");
  });

  it("explains month_not_closed with a link to Fixed", async () => {
    mock(() => HttpResponse.json({ message: "x", code: "month_not_closed" }, { status: 409 }));
    renderWithProviders(<ReportsPage />, { messId: 7 });
    const box = await screen.findByTestId("blocked-month_not_closed");
    expect(box).toHaveTextContent("not closed yet");
    expect(within(box).getByRole("link")).toHaveAttribute("href", "/7/admin/fixed?month=1");
  });

  it("explains next_month_bills_missing with a link to the next month's Fixed page", async () => {
    mock(() => HttpResponse.json({ message: "x", code: "next_month_bills_missing", next_month_id: 2 }, { status: 409 }));
    renderWithProviders(<ReportsPage />, { messId: 7 });
    const box = await screen.findByTestId("blocked-next_month_bills_missing");
    expect(box).toHaveTextContent("November 2026 has no Fixed bills yet");
    expect(within(box).getByRole("link")).toHaveAttribute("href", "/7/admin/fixed?month=2");
  });

  it("shows a generic message for other failures", async () => {
    mock(() => HttpResponse.json({ message: "boom" }, { status: 500 }));
    renderWithProviders(<ReportsPage />, { messId: 7 });
    expect(await screen.findByRole("alert")).toHaveTextContent("Could not load the report");
  });

  it("Download PDF fetches the server-made PDF of the picked month and saves it", async () => {
    mock();
    let hit = "";
    server.use(
      http.get(/\/api\/messes\/7\/reports\/monthly\/\d+\/pdf$/, ({ request }) => {
        hit = new URL(request.url).pathname;
        return new HttpResponse("%PDF-1.4", { headers: { "Content-Type": "application/pdf", "Content-Disposition": 'attachment; filename="r.pdf"' } });
      }),
    );
    const create = vi.fn(() => "blob:x");
    vi.stubGlobal("URL", Object.assign(URL, { createObjectURL: create, revokeObjectURL: vi.fn() }));
    renderWithProviders(<ReportsPage />, { messId: 7 });
    await screen.findByTestId("section-summary");
    await userEvent.setup().click(await screen.findByRole("button", { name: "Download PDF" }));
    await vi.waitFor(() => expect(create).toHaveBeenCalledTimes(1));
    expect(hit).toMatch(/\/api\/messes\/7\/reports\/monthly\/\d+\/pdf$/);
  });

  it("does not use landmarks that the print CSS hides", async () => {
    mock();
    renderWithProviders(<ReportsPage />, { messId: 7 });
    await screen.findByTestId("section-summary");
    const root = screen.getByTestId("report-root");
    expect(root.querySelector("header, nav, aside")).toBeNull();
  });

  it("renders fully in Bangla", async () => {
    mock();
    renderWithProviders(<ReportsPage />, { messId: 7, locale: "bn" });
    await screen.findByTestId("section-summary");
    expect(screen.getByTestId("section-next")).toHaveTextContent("নভেম্বর");
    expect(screen.getByTestId("expenses-total")).toHaveTextContent("৫,০০০.০০");
    expect(screen.getByRole("button", { name: "পিডিএফ ডাউনলোড" })).toBeInTheDocument();
    expectBanglaOnly(["Green House"]);
  });
});
