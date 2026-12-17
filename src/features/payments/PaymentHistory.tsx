import { useEffect, useRef, useState } from "react";
import { Download, Eye, FilePlus2, Paperclip, Printer, Trash2 } from "lucide-react";
import { t } from "../../lib/i18n";
import { formatCycleDate } from "../cycles/cycles";
import {
  paymentsApi,
  type Payment,
  type PaymentRow,
} from "../../services/payments.api";
import { money, periodLabel } from "./formatting";
import { ReceiptDialog } from "./ReceiptDialog";
import {
  downloadThermalReceiptPdf,
  printThermalReceiptPdf,
  viewThermalReceiptPdf,
} from "./thermalReceiptPdf";
import { newestPaymentsFirst, PAYMENT_HIGHLIGHT_MS } from "./paymentFeedback";
import { useAuth } from "../../auth/useAuth";
import { canManageAdministrators } from "../../auth/types";
import { PaymentDialog } from "./PaymentDialog";

export function PaymentHistory({
  row,
  recentPayments,
  version = 0,
}: {
  row: PaymentRow;
  recentPayments?: Payment[];
  version?: number;
}) {
  const { user } = useAuth();
  const canDelete = canManageAdministrators(user);
  const [payments, setPayments] = useState<Payment[] | null>(null);
  const [error, setError] = useState(false);
  const [retryVersion, setRetryVersion] = useState(0);
  const [receiptPayment, setReceiptPayment] = useState<Payment | null>(null);
  const [deletingPayment, setDeletingPayment] = useState<Payment | null>(null);
  const [message, setMessage] = useState("");
  const [busyId, setBusyId] = useState<number | null>(null);
  const [highlightedIds, setHighlightedIds] = useState<number[]>([]);
  const highlightedRegistration = useRef<Payment[] | undefined>(undefined);

  useEffect(() => {
    let cancelled = false;
    paymentsApi
      .history(row.id)
      .then((result) => {
        if (!cancelled) {
          setError(false);
          setPayments(newestPaymentsFirst(result));
          if (
            recentPayments &&
            highlightedRegistration.current !== recentPayments
          ) {
            highlightedRegistration.current = recentPayments;
            setHighlightedIds(recentPayments.map((payment) => payment.id));
          }
        }
      })
      .catch(() => {
        if (!cancelled) setError(true);
      });
    return () => {
      cancelled = true;
    };
  }, [row.id, version, recentPayments, retryVersion]);

  useEffect(() => {
    if (highlightedIds.length === 0) return;
    const timer = window.setTimeout(
      () => setHighlightedIds([]),
      PAYMENT_HIGHLIGHT_MS,
    );
    return () => window.clearTimeout(timer);
  }, [highlightedIds]);

  async function handleReceipt(
    payment: Payment,
    mode: "view" | "download" | "thermal",
  ) {
    setBusyId(payment.id);
    setMessage("");
    try {
      const receipt = await paymentsApi.receipt(payment.id);
      if (mode === "view") await viewThermalReceiptPdf(receipt);
      else if (mode === "thermal") await printThermalReceiptPdf(receipt);
      else await downloadThermalReceiptPdf(receipt);
    } catch {
      setMessage(t("receipts.downloadError"));
    } finally {
      setBusyId(null);
    }
  }

  if (error)
    return (
      <div role="alert">
        <p>{t("payments.historyLoadError")}</p>
        <button
          type="button"
          className="primary-button mt-2"
          onClick={() => setRetryVersion((value) => value + 1)}
        >
          {t("dashboard.retry")}
        </button>
      </div>
    );
  if (!payments) return <p role="status">{t("payments.loading")}</p>;
  if (payments.length === 0)
    return (
      <p className="rounded-2xl border border-slate-200 bg-white p-6 text-sm text-slate-500">
        {t("payments.noHistory")}
      </p>
    );

  return (
    <>
      {message && (
        <p role="alert" className="mb-4 text-sm text-red-700">
          {message}
        </p>
      )}
      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="overflow-x-auto">
          <table className="min-w-full text-left text-sm">
            <thead className="bg-slate-50 text-xs font-semibold text-slate-500 uppercase">
              <tr>
                {[
                  "historyDate",
                  "historyConcept",
                  "historyAmount",
                  "method",
                  "receiptNumber",
                  "ticketColumn",
                ].map((key) => (
                  <th key={key} className="px-4 py-3">
                    {t(`payments.${key}`)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {payments.map((payment) => (
                <tr
                  key={payment.id}
                  className={
                    highlightedIds.includes(payment.id)
                      ? "payment-new-highlight"
                      : undefined
                  }
                >
                  <td className="whitespace-nowrap px-4 py-3">
                    {formatCycleDate(payment.paymentDate.slice(0, 10))}
                  </td>
                  <td className="px-4 py-3">
                    {t(`payments.types.${payment.paymentType}`)}
                    {payment.period ? ` · ${periodLabel(payment.period)}` : ""}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 font-semibold tabular-nums">
                    {money(payment.amount)}
                  </td>
                  <td className="px-4 py-3">
                    {t(`payments.methods.${payment.paymentMethod}`)}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3">
                    {payment.receiptNumber ?? t("admin.unavailable")}
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-1">
                      {payment.receiptNumber ? (
                        <>
                          <button
                            type="button"
                            disabled={busyId === payment.id}
                            onClick={() => void handleReceipt(payment, "view")}
                            aria-label={t("receipts.viewNumber", {
                              number: payment.receiptNumber,
                            })}
                            className="rounded-lg p-2 text-sky-700 hover:bg-sky-50 disabled:opacity-50"
                          >
                            <Eye size={18} aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            disabled={busyId === payment.id}
                            onClick={() =>
                              void handleReceipt(payment, "download")
                            }
                            aria-label={t("receipts.downloadNumber", {
                              number: payment.receiptNumber,
                            })}
                            className="rounded-lg p-2 text-sky-700 hover:bg-sky-50 disabled:opacity-50"
                          >
                            <Download size={18} aria-hidden="true" />
                          </button>
                          <button
                            type="button"
                            disabled={busyId === payment.id}
                            onClick={() =>
                              void handleReceipt(payment, "thermal")
                            }
                            aria-label={t("receipts.printTicketNumber", {
                              number: payment.receiptNumber,
                            })}
                            title={t("receipts.printTicket")}
                            className="rounded-lg p-2 text-slate-700 hover:bg-slate-100 disabled:opacity-50"
                          >
                            <Printer size={18} aria-hidden="true" />
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setReceiptPayment(payment)}
                          className="inline-flex items-center gap-2 rounded-lg px-2 py-1.5 font-semibold text-sky-700 hover:bg-sky-50"
                        >
                          <FilePlus2 size={18} aria-hidden="true" />
                          {t("receipts.generate")}
                        </button>
                      )}
                      {payment.paymentEvidenceKey && (
                        <>
                          <a
                            href={paymentsApi.evidenceUrl(payment.id)}
                            target="_blank"
                            rel="noreferrer"
                            aria-label={t("payments.viewEvidence")}
                            title={t("payments.viewEvidence")}
                            className="rounded-lg p-2 text-emerald-700 hover:bg-emerald-50"
                          >
                            <Paperclip size={18} aria-hidden="true" />
                          </a>
                          <a
                            href={paymentsApi.evidenceUrl(payment.id, true)}
                            aria-label={t("payments.downloadEvidence")}
                            title={t("payments.downloadEvidence")}
                            className="rounded-lg p-2 text-emerald-700 hover:bg-emerald-50"
                          >
                            <Download size={18} aria-hidden="true" />
                          </a>
                        </>
                      )}
                      {canDelete && (
                        <button
                          type="button"
                          onClick={() => setDeletingPayment(payment)}
                          aria-label={t("payments.deletePayment")}
                          title={t("payments.deletePayment")}
                          className="rounded-lg p-2 text-red-700 hover:bg-red-50"
                        >
                          <Trash2 size={18} aria-hidden="true" />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
      {receiptPayment && (
        <ReceiptDialog
          payment={receiptPayment}
          defaultPayer={{
            name:
              receiptPayment.payerName ?? row.student.representativeName ?? "",
            documentType:
              receiptPayment.payerDocumentType ??
              row.student.representativeDocumentType,
            documentNumber:
              receiptPayment.payerDocumentNumber ??
              row.student.representativeDocumentNumber,
            relationship:
              receiptPayment.payerRelationship ?? row.student.relationship,
            relationshipOther:
              receiptPayment.payerRelationship === "OTHER"
                ? receiptPayment.payerRelationshipOther
                : receiptPayment.payerRelationship
                  ? null
                  : row.student.relationshipOther,
          }}
          onClose={() => setReceiptPayment(null)}
          onGenerated={(receipt) => {
            setPayments((current) =>
              current
                ? current.map((payment) =>
                    payment.id === receipt.paymentId
                      ? { ...payment, receiptNumber: receipt.receiptNumber }
                      : payment,
                  )
                : current,
            );
            setReceiptPayment(null);
            setMessage(t("receipts.generated"));
          }}
        />
      )}
      {deletingPayment && (
        <DeletePaymentConfirmation
          payment={deletingPayment}
          onClose={() => setDeletingPayment(null)}
          onDeleted={() => {
            setPayments((current) => current?.filter(({ id }) => id !== deletingPayment.id) ?? current);
            setDeletingPayment(null);
            setMessage(t("payments.deletedPayment"));
          }}
        />
      )}
    </>
  );
}

function DeletePaymentConfirmation({ payment, onClose, onDeleted }: {
  payment: Payment;
  onClose: () => void;
  onDeleted: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(false);
  async function remove() {
    if (busy) return;
    setBusy(true);
    setError(false);
    try {
      await paymentsApi.delete(payment.id);
      onDeleted();
    } catch {
      setError(true);
      setBusy(false);
    }
  }
  return <PaymentDialog title={t("payments.deletePaymentTitle")} busy={busy} onClose={onClose}>
    <p className="font-semibold text-sky-950">{t("payments.paymentRecord", { id: payment.id })}</p>
    <p className="mt-3 text-red-700">{t("deletion.permanent")}</p>
    <p className="mt-3 text-sm text-slate-600">{t("payments.deletePaymentAssociations")}</p>
    <p className="mt-2 text-sm text-slate-600">{t("payments.deletePaymentPreserved")}</p>
    {error && <p role="alert" className="mt-4 text-sm text-red-700">{t("payments.deletePaymentError")}</p>}
    <div className="mt-6 flex justify-end gap-3">
      <button type="button" disabled={busy} onClick={onClose} className="secondary-button">{t("admin.cancel")}</button>
      <button type="button" disabled={busy} onClick={() => void remove()} className="rounded-xl bg-red-700 px-4 py-2 font-semibold text-white disabled:opacity-60">{t(busy ? "deletion.deleting" : "deletion.confirm")}</button>
    </div>
  </PaymentDialog>;
}
