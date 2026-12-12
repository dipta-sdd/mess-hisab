"use client";

import { Link } from "@/lib/nav";
import { Button } from "@heroui/react";
import { useState } from "react";
import { MonthStepper } from "@/components/ui/month-stepper";
import { useLocale, useTranslations } from "next-intl";
import type { AppLocale } from "@/i18n/config";
import type { Month, RoundingMode } from "@/lib/api/contract";
import { ApiError } from "@/lib/api-client/errors";
import { formatDate, formatMonthLabel, formatMoney } from "@/lib/format";
import { useMess } from "@/lib/mess/mess-context";
import { downloadMonthlyPdf, useMonthlyReport, useReportMonths } from "./api";
import { ReportPrintStyles } from "./print-styles";
import type { MonthlyReport } from "./types";

export function ReportsPage({ embedded = false, monthId, onMonthChange }: { embedded?: boolean; monthId?: number | null; onMonthChange?: (id: number) => void } = {}) {
  const { messId } = useMess();
  const t = useTranslations("reports");
  const locale = useLocale() as AppLocale;
  const monthsQ = useReportMonths(messId);
  const closed: Month[] = (monthsQ.data ?? []).filter((m) => m.status === "closed").sort((a, b) => (a.starts_on < b.starts_on ? 1 : -1));
  const [localPicked, setLocalPicked] = useState<number | null>(null);
  const picked = monthId !== undefined ? monthId : localPicked;
  const setPicked = (id: number) => {
    setLocalPicked(id);
    onMonthChange?.(id);
  };
  const selected = picked !== null && closed.some((m) => m.id === picked) ? picked : (closed[0]?.id ?? null);
  const reportQ = useMonthlyReport(messId, selected);
  const err = reportQ.error instanceof ApiError ? reportQ.error : null;
  const [pdfBusy, setPdfBusy] = useState(false);
  const [pdfFailed, setPdfFailed] = useState(false);
  const savePdf = async () => {
    if (selected === null) return;
    setPdfBusy(true);
    setPdfFailed(false);
    try {
      await downloadMonthlyPdf(messId, selected);
    } catch {
      setPdfFailed(true);
    } finally {
      setPdfBusy(false);
    }
  };

  return (
    <div className="report-root flex w-full flex-col gap-6" data-testid="report-root">
      <ReportPrintStyles />
      <div className="flex flex-wrap items-center justify-between gap-3" data-testid="report-toolbar">
        <h1 className={embedded ? "sr-only" : "text-2xl font-semibold"}>{t("title")}</h1>
        <div className="flex flex-wrap items-center gap-3" data-print="hide">
          {closed.length > 0 ? (
            <MonthStepper
              months={closed}
              selectedId={selected}
              onChange={setPicked}
              labels={{ prev: t("stepper.prev"), next: t("stepper.next"), open: t("stepper.open"), closed: t("stepper.closed") }}
            />
          ) : null}
          {reportQ.data && selected !== null ? (
            <Button variant="primary" className="min-h-11" isDisabled={pdfBusy} onPress={() => void savePdf()}>
              {t("download")}
            </Button>
          ) : (
            <Button variant="primary" isDisabled className="min-h-11">{t("download")}</Button>
          )}
        </div>
      </div>

      {pdfFailed ? <p role="alert" className="text-danger">{t("pdfFailed")}</p> : null}

      {monthsQ.isError ? (
        <p role="alert" className="text-danger">{err?.isForbidden ? t("forbidden") : t("loadFailed")}</p>
      ) : monthsQ.isPending ? (
        <p role="status" className="text-muted">{t("loading")}</p>
      ) : closed.length === 0 ? (
        <p className="text-muted" data-testid="report-none">{t("monthPicker.none")}</p>
      ) : reportQ.isError ? (
        <Blocked err={err} messId={messId} monthId={selected} locale={locale} nextMonthLabel={nextMonthLabel(closed, selected, locale)} />
      ) : reportQ.isPending || !reportQ.data ? (
        <p role="status" className="text-muted">{t("loading")}</p>
      ) : (
        <ReportBody report={reportQ.data} locale={locale} />
      )}
    </div>
  );
}

/** Best guess of the next month's name for the blocked message: the month right after the picked one. */
function nextMonthLabel(closed: Month[], selected: number | null, locale: AppLocale): string {
  const m = closed.find((x) => x.id === selected);
  if (!m) return "";
  const [y, mo] = m.starts_on.split("-").map(Number);
  const next = mo === 12 ? `${y + 1}-01-01` : `${y}-${String(mo + 1).padStart(2, "0")}-01`;
  return formatMonthLabel(next, locale);
}

function Blocked({ err, messId, monthId, locale, nextMonthLabel: nextLabel }: { err: ApiError | null; messId: number; monthId: number | null; locale: AppLocale; nextMonthLabel: string }) {
  const t = useTranslations("reports");
  void locale;
  if (err?.code === "month_not_closed" || err?.code === "next_month_bills_missing") {
    const body = (err.body ?? {}) as { next_month_id?: number | null };
    const target = err.code === "next_month_bills_missing" ? (body.next_month_id ?? monthId) : monthId;
    const label = err.code === "next_month_bills_missing" ? nextLabel : "";
    return (
      <div role="alert" className="flex flex-col gap-3 rounded-2xl border border-border bg-surface p-4" data-testid={`blocked-${err.code}`}>
        <p>{err.code === "month_not_closed" ? t("blocked.month_not_closed") : t("blocked.next_month_bills_missing", { month: label })}</p>
        <Link
          href={`/${messId}/admin/fixed${target ? `?month=${target}` : ""}`}
          className="font-medium text-accent underline"
          data-print="hide"
        >
          {t("blocked.openFixed", { month: label || t("title") })}
        </Link>
      </div>
    );
  }
  return <p role="alert" className="text-danger">{err?.isForbidden ? t("forbidden") : t("loadFailed")}</p>;
}

const tableWrap = "overflow-x-auto rounded-2xl border border-border bg-surface";
const th = "p-3 text-end font-medium text-muted";
const td = "p-3 text-end";

function StepHead({ n, title, hint, id }: { n: string; title: string; hint?: string; id: string }) {
  return (
    <div className="flex flex-col gap-1">
      <h2 id={id} className="flex flex-wrap items-center gap-2 text-lg font-semibold">
        <span className="rounded-lg bg-accent/10 px-2 py-0.5 text-sm font-medium text-accent">{n}</span>
        <span>{title}</span>
      </h2>
      {hint ? <p className="text-sm text-muted">{hint}</p> : null}
    </div>
  );
}

export function ReportBody({ report, locale }: { report: MonthlyReport; locale: AppLocale }) {
  const t = useTranslations("reports");
  const mode: RoundingMode = report.mess.rounding_mode;
  const money = (p: number) => formatMoney(p, locale, mode);
  const { summary: s, month, members, expenses, next_month: next, payments, cash, breakdown } = report;
  const thisName = formatMonthLabel(month.starts_on, locale);
  const nextName = next ? formatMonthLabel(next.month.starts_on, locale) : "";
  const creditTotal = members.reduce((a, m) => a + Math.max(0, m.balance_paisa), 0);
  const dueTotal = members.reduce((a, m) => a + Math.max(0, -m.balance_paisa), 0);
  const roundingTotal = Object.values(breakdown.rounding).reduce((a, v) => a + v, 0);
  const hasRounding = Object.values(breakdown.rounding).some((v) => v !== 0);
  const nextCols = next
    ? next.rows.flatMap((r) => r.by_category).filter((c, i, all) => all.findIndex((x) => x.category_id === c.category_id) === i)
    : [];
  const nextBillTotal = (r: { by_category: { amount_paisa: number }[] }) => r.by_category.reduce((a, c) => a + c.amount_paisa, 0);
  const balanceCell = (b: number) =>
    b < 0 ? <span className="font-semibold text-danger">{t("steps.due")} {money(-b)}</span>
      : b > 0 ? <span className="font-semibold text-success">{t("steps.credit")} {money(b)}</span>
        : <span>{t("steps.settled")}</span>;

  return (
    <>
      <section aria-labelledby="rep-head" className="flex flex-col gap-1" data-testid="section-summary">
        <h2 id="rep-head" className="text-xl font-semibold">
          {report.mess.name} · {thisName}
        </h2>
        <p className="text-sm text-muted">
          {t("header.period", { from: formatDate(month.starts_on, locale), to: formatDate(month.ends_on, locale) })}
          {month.closed_at ? ` · ${t("header.closedOn", { date: formatDate(month.closed_at.slice(0, 10), locale) })}` : ""}
          {` · ${t("header.members", { count: s.member_count })}`}
        </p>
      </section>

      {/* Step 1: the month's expense and each person's share */}
      <section aria-labelledby="rep-step1" className="flex flex-col gap-3" data-testid="section-share">
        <StepHead id="rep-step1" n={t("steps.one")} title={t("steps.expenseTitle", { month: thisName })} />
        <div className={tableWrap}>
          <table className="w-full text-sm tabular-nums">
            <thead>
              <tr className="border-b border-border">
                <th scope="col" className="p-3 text-start font-medium text-muted">{t("balances.tableMember")}</th>
                {members.map((m) => <th key={m.member_id} scope="col" className={th}>{m.display_name}</th>)}
                <th scope="col" className={th}>{t("steps.total")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {breakdown.lines.map((l, i) => (
                <tr key={`${l.category_id ?? "meals"}-${i}`} data-testid={`share-line-${i}`}>
                  <th scope="row" className="p-3 text-start font-normal">{l.category_id === null ? t("steps.food") : l.name}</th>
                  {members.map((m) => <td key={m.member_id} className={td}>{money(l.shares[m.member_id] ?? 0)}</td>)}
                  <td className={td}>{money(l.total_paisa)}</td>
                </tr>
              ))}
              {hasRounding ? (
                <tr className="text-muted" data-testid="share-rounding">
                  <th scope="row" className="p-3 text-start font-normal">{t("steps.rounding")}</th>
                  {members.map((m) => <td key={m.member_id} className={td}>{money(breakdown.rounding[m.member_id] ?? 0)}</td>)}
                  <td className={td}>{money(roundingTotal)}</td>
                </tr>
              ) : null}
            </tbody>
            <tfoot>
              <tr className="border-t border-border bg-default/40 font-semibold" data-testid="share-total">
                <th scope="row" className="p-3 text-start">= {t("steps.ownShareTotal")}</th>
                {members.map((m) => <td key={m.member_id} className={td} data-testid={`share-${m.member_id}`}>{money(m.share_paisa)}</td>)}
                <td className={td}>{money(s.charged_paisa)}</td>
              </tr>
            </tfoot>
          </table>
        </div>
        <p className="text-sm text-muted" data-testid="share-spent">{t("steps.spentTotal", { amount: money(s.expenses_paisa) })}</p>
      </section>

      {/* Step 2: what each person paid, then the result */}
      <section aria-labelledby="rep-step2" className="flex flex-col gap-3" data-testid="section-people-table">
        <StepHead id="rep-step2" n={t("steps.two")} title={t("steps.paidTitle", { month: thisName })} />
        <div className={tableWrap}>
          <table className="w-full text-sm tabular-nums">
            <thead>
              <tr className="border-b border-border">
                <th scope="col" className="p-3 text-start font-medium text-muted">{t("balances.tableMember")}</th>
                {members.map((m) => <th key={m.member_id} scope="col" className={th}>{m.display_name}</th>)}
                <th scope="col" className={th}>{t("steps.total")}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              <tr>
                <th scope="row" className="p-3 text-start font-normal">{t("account.carried")}</th>
                {members.map((m) => <td key={m.member_id} className={td}>{money(m.carry_in_paisa)}</td>)}
                <td className={td}>{money(members.reduce((a, m) => a + m.carry_in_paisa, 0))}</td>
              </tr>
              <tr>
                <th scope="row" className="p-3 text-start font-normal">+ {t("people.deposited")}</th>
                {members.map((m) => <td key={m.member_id} className={td}>{money(m.paid_paisa)}</td>)}
                <td className={td}>{money(s.paid_paisa)}</td>
              </tr>
              <tr>
                <th scope="row" className="p-3 text-start font-normal">+ {t("people.spent")}</th>
                {members.map((m) => <td key={m.member_id} className={td}>{money(m.spent_paisa)}</td>)}
                <td className={td}>{money(s.spent_paisa)}</td>
              </tr>
              <tr>
                <th scope="row" className="p-3 text-start font-normal">− {t("steps.ownShare")}</th>
                {members.map((m) => <td key={m.member_id} className={td}>{money(m.share_paisa)}</td>)}
                <td className={td}>{money(s.charged_paisa)}</td>
              </tr>
              {s.shared_extra_paisa > 0 ? (
                <tr>
                  <th scope="row" className="p-3 text-start font-normal">+ {t("account.spare")}</th>
                  {members.map((m) => <td key={m.member_id} className={td}>{money(m.shared_extra_paisa ?? 0)}</td>)}
                  <td className={td}>{money(s.shared_extra_paisa)}</td>
                </tr>
              ) : null}
            </tbody>
            <tfoot>
              <tr className="border-t border-border bg-default/40 font-semibold" data-testid="people-total">
                <th scope="row" className="p-3 text-start">= {t("steps.balance", { month: thisName })}</th>
                {members.map((m) => <td key={m.member_id} className={td} data-testid={`people-row-${m.member_id}`}>{balanceCell(m.balance_paisa)}</td>)}
                <td className={td}>{money(creditTotal - dueTotal)}</td>
              </tr>
            </tfoot>
          </table>
        </div>
        <p className="text-sm text-muted" data-testid="account-check">
          {creditTotal - dueTotal === cash.in_hand_paisa
            ? t("steps.checkCash", { credit: money(creditTotal), due: money(dueTotal), cash: money(cash.in_hand_paisa) })
            : t("steps.checkUnpaid", { credit: money(creditTotal), due: money(dueTotal), cash: money(cash.in_hand_paisa), unpaid: money(cash.unpaid_fixed_bills_paisa) })}
        </p>
      </section>

      {/* Step 3: the next month, after a clear gap */}
      {next ? (
        <div className="report-gap mt-6 flex flex-col gap-3 border-t-4 border-dashed border-border pt-8 print:break-before-page" data-testid="part-two">
          <section aria-labelledby="rep-step3" className="flex flex-col gap-3" data-testid="section-next">
            <StepHead
              id="rep-step3"
              n={t("steps.three")}
              title={t("steps.nextTitle", { month: nextName })}
              hint={next.fixed_deadline ? t("next.deadline", { date: formatDate(next.fixed_deadline, locale) }) : undefined}
            />
            {next.rows.length === 0 ? (
              <p className="text-muted">{t("next.empty")}</p>
            ) : (
              <div className={tableWrap}>
                <table className="w-full text-sm tabular-nums" data-testid="next-table">
                  <thead>
                    <tr className="border-b border-border">
                      <th scope="col" className="p-3 text-start font-medium text-muted">{t("balances.tableMember")}</th>
                      {next.rows.map((r) => <th key={r.member_id} scope="col" className={th}>{r.display_name}</th>)}
                      <th scope="col" className={th}>{t("steps.total")}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {nextCols.map((c) => (
                      <tr key={c.category_id}>
                        <th scope="row" className="p-3 text-start font-normal">{c.name}</th>
                        {next.rows.map((r) => <td key={r.member_id} className={td}>{money(r.by_category.find((x) => x.category_id === c.category_id)?.amount_paisa ?? 0)}</td>)}
                        <td className={td}>{money(next.rows.reduce((a, r) => a + (r.by_category.find((x) => x.category_id === c.category_id)?.amount_paisa ?? 0), 0))}</td>
                      </tr>
                    ))}
                    <tr className="bg-default/40 font-semibold">
                      <th scope="row" className="p-3 text-start">= {t("steps.nextBills", { month: nextName })}</th>
                      {next.rows.map((r) => <td key={r.member_id} className={td}>{money(nextBillTotal(r))}</td>)}
                      <td className={td}>{money(next.rows.reduce((a, r) => a + nextBillTotal(r), 0))}</td>
                    </tr>
                    <tr>
                      <th scope="row" className="p-3 text-start font-normal">{t("steps.carryLine", { month: thisName })}</th>
                      {/* A credit shows as a minus: it comes off the total. */}
                      {next.rows.map((r) => <td key={r.member_id} className={td}>{money(r.last_month_due_paisa - r.last_month_credit_paisa)}</td>)}
                      <td className={td}>{money(next.rows.reduce((a, r) => a + r.last_month_due_paisa - r.last_month_credit_paisa, 0))}</td>
                    </tr>
                  </tbody>
                  <tfoot>
                    <tr className="border-t border-border bg-default/40 font-semibold">
                      <th scope="row" className="p-3 text-start">= {t("steps.toPay", { month: nextName })}</th>
                      {next.rows.map((r) => <td key={r.member_id} className={td} data-testid={`next-row-${r.member_id}`}>{money(r.total_paisa)}</td>)}
                      <td className={td}>{money(next.rows.reduce((a, r) => a + r.total_paisa, 0))}</td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            )}
            <p className="text-sm text-muted">{t("steps.carryNote", { month: thisName })}</p>
          </section>
        </div>
      ) : null}

      {/* Bottom: every expense, with its date and where the money came from */}
      <section aria-labelledby="rep-exp" className="flex flex-col gap-3 rounded-2xl border border-border bg-surface p-4" data-testid="section-expenses">
        <div>
          <h2 id="rep-exp" className="text-lg font-semibold">{t("expenses.title", { month: thisName })}</h2>
          <p className="text-sm text-muted">{t("expenses.subtitle")}</p>
        </div>
        {expenses.length === 0 ? (
          <p className="text-muted">{t("expenses.empty")}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm tabular-nums">
              <thead>
                <tr className="border-b border-border text-muted">
                  <th scope="col" className="p-2 text-start">{t("expenses.date")}</th>
                  <th scope="col" className="p-2 text-start">{t("expenses.category")}</th>
                  <th scope="col" className="p-2 text-start">{t("expenses.note")}</th>
                  <th scope="col" className="p-2 text-end">{t("expenses.amount")}</th>
                  <th scope="col" className="p-2 text-start">{t("expenses.cameFrom")}</th>
                </tr>
              </thead>
              <tbody>
                {expenses.map((e) => (
                  <tr key={e.id} className="border-b border-border" data-testid={`expense-${e.id}`}>
                    <td className="p-2">{formatDate(e.spent_on, locale)}</td>
                    <td className="p-2">{e.category ?? ""}</td>
                    <td className="p-2 text-muted">{e.note ?? ""}</td>
                    <td className="p-2 text-end">{money(e.amount_paisa)}</td>
                    <td className="p-2">{e.paid_by === "cash" ? t("expenses.messCash") : t("expenses.ownPocket", { name: e.payer_name ?? "" })}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="font-semibold">
                  <th scope="row" colSpan={3} className="p-2 text-start">
                    {t("expenses.total")} · {t("expenses.split", { cash: money(s.cash_spent_paisa), pocket: money(s.spent_paisa) })}
                  </th>
                  <td className="p-2 text-end" data-testid="expenses-total">{money(s.expenses_paisa)}</td>
                  <td />
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </section>

      {payments.length > 0 ? (
        <section aria-labelledby="rep-pay" className="flex flex-col gap-3 rounded-2xl border border-border bg-surface p-4" data-testid="section-payments">
          <h2 id="rep-pay" className="text-lg font-semibold">{t("payments.listTitle", { month: thisName })}</h2>
          <div className="overflow-x-auto">
            <table className="w-full text-sm tabular-nums">
              <thead>
                <tr className="border-b border-border text-muted">
                  <th scope="col" className="p-2 text-start">{t("expenses.date")}</th>
                  <th scope="col" className="p-2 text-start">{t("payments.member")}</th>
                  <th scope="col" className="p-2 text-start">{t("expenses.note")}</th>
                  <th scope="col" className="p-2 text-end">{t("expenses.amount")}</th>
                </tr>
              </thead>
              <tbody>
                {payments.map((p) => (
                  <tr key={p.id} className="border-b border-border">
                    <td className="p-2">{formatDate(p.paid_on, locale)}</td>
                    <td className="p-2">{p.display_name}</td>
                    <td className="p-2 text-muted">{p.note ?? ""}</td>
                    <td className="p-2 text-end">{money(p.amount_paisa)}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="font-semibold">
                  <th scope="row" colSpan={3} className="p-2 text-start">{t("payments.grand")}</th>
                  <td className="p-2 text-end" data-testid="pay-total-paid">{money(s.paid_paisa)}</td>
                </tr>
              </tfoot>
            </table>
          </div>
        </section>
      ) : null}
    </>
  );
}
