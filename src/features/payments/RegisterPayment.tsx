import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { t } from "../../lib/i18n";
import { todayKey } from "../cycles/cycles";
import {
  paymentsApi,
  methods,
  type Obligation,
  type PaymentRegistration,
  type PaymentInput,
  type PaymentRow,
  type ReceiptDocumentType,
  type ReceiptRelationship,
} from "../../services/payments.api";
import { money, periodLabel } from "./formatting";
import {
  payerFieldValue,
  validatePayerInformation,
  type PayerFieldErrors,
} from "./payerValidation";
import { paymentErrorKey } from "./paymentErrors";

const keyFor = (charge: Obligation) =>
  `${charge.paymentType}:${charge.period ?? "enrollment"}`;
const cents = (value: string) => Math.round(Number(value) * 100);
const sum = (charges: Obligation[], field: keyof Obligation) =>
  charges.reduce((total, charge) => total + cents(String(charge[field])), 0) /
  100;
const minimumFor = (charges: Obligation[]) => {
  if (charges.length === 0) return 0;
  return (
    charges
      .slice(0, -1)
      .reduce((total, charge) => total + cents(charge.balance), 0) +
    Math.min(3000, cents(charges[charges.length - 1].balance))
  ) / 100;
};

export function RegisterPayment({
  row,
  onCancel,
  onSaved,
  onBusyChange,
  registerPayment,
}: {
  row: PaymentRow;
  onCancel: () => void;
  onSaved: (registration: PaymentRegistration, evidence?: File) => void;
  onBusyChange?: (busy: boolean) => void;
  registerPayment?: (input: PaymentInput) => Promise<PaymentRegistration>;
}) {
  const [busy, setBusy] = useState(false);
  const submitting = useRef(false);
  const [error, setError] = useState("");
  const [payerErrors, setPayerErrors] = useState<PayerFieldErrors>({});
  const [documentType, setDocumentType] = useState<ReceiptDocumentType>(
    row.student.representativeDocumentType ?? "DNI",
  );
  const [payerRelationship, setPayerRelationship] =
    useState<ReceiptRelationship>(row.student.relationship);
  const [paymentMethod, setPaymentMethod] =
    useState<(typeof methods)[number]>("CASH");
  const pending = useMemo(
    () =>
      row.obligations
        .filter((charge) => Number(charge.balance) > 0)
        .sort((left, right) => {
          if (left.paymentType !== right.paymentType)
            return left.paymentType === "ENROLLMENT" ? -1 : 1;
          return (left.period ?? "").localeCompare(right.period ?? "");
        }),
    [row.obligations],
  );
  const pensionCharges = pending.filter(
    (charge) => charge.paymentType === "PENSION",
  );
  const moduleCharge = pending.find(
    (charge) => charge.paymentType === "ENROLLMENT",
  );
  const firstOutstanding = moduleCharge ?? pensionCharges[0];
  const firstOutstandingKey = firstOutstanding
    ? keyFor(firstOutstanding)
    : null;
  const [selected, setSelected] = useState<string[]>(
    firstOutstandingKey ? [firstOutstandingKey] : [],
  );
  const selectedCharges = pending.filter((charge) =>
    selected.includes(keyFor(charge)),
  );
  const totalBalance = sum(selectedCharges, "balance");
  const [amount, setAmount] = useState(() =>
    minimumFor(firstOutstanding ? [firstOutstanding] : []).toFixed(2),
  );
  const multiple = selectedCharges.length > 1;
  const minimumPayment = minimumFor(selectedCharges);

  const applySelection = (keys: string[]) => {
    const requiredKeys = firstOutstandingKey
      ? [firstOutstandingKey, ...keys]
      : keys;
    const nextKeys = requiredKeys.filter(
      (value, index, values) => values.indexOf(value) === index,
    );
    const nextCharges = pending.filter((charge) =>
      nextKeys.includes(keyFor(charge)),
    );
    setSelected(nextKeys);
    setAmount(minimumFor(nextCharges).toFixed(2));
  };

  useEffect(() => {
    const availableKeys = new Set(pending.map(keyFor));
    const nextKeys = selected.filter((key) => availableKeys.has(key));
    applySelection(nextKeys);
    // Outstanding balances can change after a successful payment or refresh.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [row.obligations]);

  const choose = (charge: Obligation) => {
    const key = keyFor(charge);
    setError("");
    if (key === firstOutstandingKey) return;
    if (selected.includes(key)) {
      applySelection(selected.filter((value) => value !== key));
      return;
    }
    applySelection([...selected, key]);
  };

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting.current) return;
    const data = new FormData(event.currentTarget);
    const amountNumber = Number(amount);
    if (selectedCharges.length === 0 || !Number.isFinite(amountNumber)) {
      setError(t("payments.invalidAmount"));
      return;
    }
    if (firstOutstandingKey && !selected.includes(firstOutstandingKey)) {
      setError(t("payments.firstObligationRequired"));
      return;
    }
    if (Math.round(amountNumber * 100) < Math.round(minimumPayment * 100)) {
      setError(
        t("payments.belowSequentialMinimum", {
          amount: money(minimumPayment.toFixed(2)),
        }),
      );
      return;
    }
    if (Math.round(amountNumber * 100) > Math.round(totalBalance * 100)) {
      setError(
        t("payments.exceedsSelectedBalance", {
          amount: money(totalBalance.toFixed(2)),
        }),
      );
      return;
    }
    const payerName = payerFieldValue(String(data.get("payerName") ?? ""));
    const payerDocumentNumber = payerFieldValue(
      String(data.get("payerDocumentNumber") ?? ""),
    );
    const payerRelationshipOther = payerFieldValue(
      String(data.get("payerRelationshipOther") ?? ""),
    );
    const evidence = data.get("evidence");
    if (
      evidence instanceof File &&
      evidence.size > 0 &&
      (evidence.size > 5 * 1024 * 1024 ||
        !["image/jpeg", "image/png", "application/pdf"].includes(evidence.type))
    ) {
      setError(t("payments.invalidEvidence"));
      return;
    }
    const validationErrors = validatePayerInformation({
      payerName,
      documentType,
      payerDocumentNumber,
    });
    if (Object.keys(validationErrors).length > 0) {
      setPayerErrors(validationErrors);
      setError("");
      return;
    }
    setPayerErrors({});
    submitting.current = true;
    setBusy(true);
    onBusyChange?.(true);
    setError("");
    try {
      const input: PaymentInput = {
        obligations: selectedCharges.map((charge) => ({
          paymentType: charge.paymentType,
          period: charge.period,
        })),
        amount,
        paymentDate: String(data.get("paymentDate")),
        paymentMethod,
        reference: String(data.get("reference") ?? "").trim(),
        notes: String(data.get("notes")).trim(),
        payerName,
        payerDocumentType: documentType,
        payerDocumentNumber,
        payerRelationship,
        payerRelationshipOther,
      };
      const registration = await (registerPayment
        ? registerPayment(input)
        : paymentsApi.register(row.id, input));
      onSaved(
        registration,
        evidence instanceof File && evidence.size > 0 ? evidence : undefined,
      );
    } catch (cause) {
      submitting.current = false;
      setError(t(paymentErrorKey(cause)));
    } finally {
      setBusy(false);
      onBusyChange?.(false);
    }
  }

  return (
    <form
      onSubmit={(event) => void submit(event)}
      className="space-y-6"
      noValidate
    >
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {[
            ["student", row.student.fullName],
            ["cycle", row.cycle],
            ["group", row.group.name],
            ["balance", money(row.balance)],
          ].map(([key, value]) => (
            <div key={key}>
              <label htmlFor={`payment-${key}`} className="field-label">
                {t(`payments.${key}`)}
              </label>
              <input
                id={`payment-${key}`}
                readOnly
                value={value}
                className="field bg-slate-50"
              />
            </div>
          ))}
        </div>
        <fieldset disabled={busy} className="mt-4 rounded-xl bg-slate-50 p-4">
          <legend className="text-sm font-semibold text-sky-950">
            {t("receipts.payerInformation")}
          </legend>
          <p className="mt-1 text-xs text-slate-500">
            {t("receipts.payerSnapshotHelp")}
          </p>
          <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label htmlFor="payer-name" className="field-label">
                {t("admin.representativeName")}
              </label>
              <input
                id="payer-name"
                name="payerName"
                defaultValue={payerFieldValue(row.student.representativeName)}
                placeholder={t("receipts.unregisteredPlaceholder")}
                aria-invalid={Boolean(payerErrors.payerName)}
                aria-describedby={
                  payerErrors.payerName ? "payer-name-error" : undefined
                }
                onInput={() =>
                  setPayerErrors((current) => ({
                    ...current,
                    payerName: undefined,
                  }))
                }
                className={`field bg-white ${payerErrors.payerName ? "border-red-500 focus:border-red-500 focus:ring-red-500" : ""}`}
              />
              {payerErrors.payerName && (
                <p
                  id="payer-name-error"
                  role="alert"
                  className="mt-1 text-sm text-red-600"
                >
                  {t("receipts.payerNameRequired")}
                </p>
              )}
            </div>
            <div>
              <label htmlFor="payer-document-type" className="field-label">
                {t("receipts.documentType")}
              </label>
              <select
                id="payer-document-type"
                name="payerDocumentType"
                value={documentType}
                onChange={(event) => {
                  setDocumentType(event.target.value as ReceiptDocumentType);
                  setPayerErrors((current) => ({
                    ...current,
                    payerDocumentNumber: undefined,
                  }));
                }}
                className="field bg-white"
              >
                {(["DNI", "CE", "PASSPORT"] as const).map((type) => (
                  <option key={type} value={type}>
                    {t(`receipts.documentTypes.${type}`)}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="payer-document-number" className="field-label">
                {t("receipts.documentNumber")}
              </label>
              <input
                id="payer-document-number"
                name="payerDocumentNumber"
                defaultValue={payerFieldValue(
                  row.student.representativeDocumentNumber,
                )}
                placeholder={t("receipts.unregisteredPlaceholder")}
                aria-invalid={Boolean(payerErrors.payerDocumentNumber)}
                aria-describedby={
                  payerErrors.payerDocumentNumber
                    ? "payer-document-number-error"
                    : undefined
                }
                onInput={() =>
                  setPayerErrors((current) => ({
                    ...current,
                    payerDocumentNumber: undefined,
                  }))
                }
                className={`field bg-white ${payerErrors.payerDocumentNumber ? "border-red-500 focus:border-red-500 focus:ring-red-500" : ""}`}
              />
              {payerErrors.payerDocumentNumber && (
                <p
                  id="payer-document-number-error"
                  role="alert"
                  className="mt-1 text-sm text-red-600"
                >
                  {t(
                    payerErrors.payerDocumentNumber === "required"
                      ? "receipts.payerDocumentRequired"
                      : documentType === "DNI"
                        ? "receipts.payerDocumentInvalidDni"
                        : "receipts.payerDocumentInvalidOther",
                  )}
                </p>
              )}
            </div>
            <div>
              <label htmlFor="payer-relationship" className="field-label">
                {t("receipts.relationshipPdf")}
              </label>
              <select
                id="payer-relationship"
                name="payerRelationship"
                value={payerRelationship}
                onChange={(event) =>
                  setPayerRelationship(
                    event.target.value as ReceiptRelationship,
                  )
                }
                className="field bg-white"
              >
                {(["FATHER", "MOTHER", "GUARDIAN", "OTHER"] as const).map(
                  (relationship) => (
                    <option key={relationship} value={relationship}>
                      {t(`receipts.relationships.${relationship}`)}
                    </option>
                  ),
                )}
              </select>
            </div>
            {payerRelationship === "OTHER" && (
              <div>
                <label
                  htmlFor="payer-relationship-other"
                  className="field-label"
                >
                  {t("receipts.relationshipOther")}
                </label>
                <input
                  id="payer-relationship-other"
                  name="payerRelationshipOther"
                  defaultValue={payerFieldValue(row.student.relationshipOther)}
                  placeholder={t("receipts.unregisteredPlaceholder")}
                  maxLength={100}
                  className="field bg-white"
                />
              </div>
            )}
          </div>
        </fieldset>
      </section>

      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1.8fr)_minmax(360px,0.8fr)] xl:gap-8">
        <fieldset
          disabled={busy}
          className="space-y-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <legend className="field-label mb-0">
              {t("payments.selectObligation")}
            </legend>
            {pensionCharges.length > 1 && (
              <div className="flex gap-3 text-xs font-medium">
                <button
                  type="button"
                  className="text-sky-700 hover:text-sky-900"
                  onClick={() =>
                    applySelection([
                      ...selected.filter((key) => !key.startsWith("PENSION:")),
                      ...pensionCharges.map((charge) => keyFor(charge)),
                    ])
                  }
                >
                  {t("payments.selectAll")}
                </button>
                <button
                  type="button"
                  className="text-slate-500 hover:text-slate-800"
                  onClick={() =>
                    applySelection(
                      firstOutstandingKey ? [firstOutstandingKey] : [],
                    )
                  }
                >
                  {t("payments.clearSelection")}
                </button>
              </div>
            )}
          </div>
          {pending.length === 0 ? (
            <p className="rounded-xl bg-slate-50 p-4 text-sm text-slate-500">
              {t("payments.noPendingInstallments")}
            </p>
          ) : (
            <div className="space-y-2 rounded-xl border border-slate-200 p-2">
              {pending.map((item) => {
                const key = keyFor(item);
                const checked = selected.includes(key);
                const mandatory = key === firstOutstandingKey;
                const hasDiscount = Number(item.discountAmount) > 0;
                return (
                  <label
                    key={key}
                    className={`block rounded-lg border p-3 ${mandatory ? "cursor-not-allowed" : "cursor-pointer"} ${checked ? "border-sky-600 bg-sky-50" : "border-transparent hover:bg-slate-50"}`}
                  >
                    <span className="flex items-start gap-3">
                      <input
                        className="mt-1"
                        type="checkbox"
                        name="obligation"
                        value={key}
                        checked={checked}
                        disabled={mandatory}
                        onChange={() => choose(item)}
                      />
                      <span className="min-w-0 flex-1 text-sm">
                        <span className="block font-medium text-sky-950">
                          {item.paymentType === "ENROLLMENT"
                            ? row.enrollmentFeeName
                            : (row.pensionName ?? t("payments.types.PENSION"))}
                        </span>
                        <span className="text-xs capitalize text-slate-500">
                          {item.period
                            ? periodLabel(item.period)
                            : t("payments.types.ENROLLMENT")}
                          {t("payments.periodDetail", {
                            period: t(`payments.status.${item.status}`),
                          })}
                          {mandatory && (
                            <span className="ml-2 font-semibold text-sky-700">
                              {t("payments.mandatoryObligation")}
                            </span>
                          )}
                        </span>
                      </span>
                      <span className="text-right text-xs text-slate-500">
                        {t("payments.balance")}
                        <strong className="block text-sm text-sky-950 tabular-nums">
                          {money(item.balance)}
                        </strong>
                      </span>
                    </span>
                    <span className="mt-3 grid gap-2 rounded-lg bg-white/70 p-2 text-xs text-slate-500 sm:grid-cols-3">
                      <span>
                        {t("payments.originalAmount")}
                        <strong className="block text-slate-700 tabular-nums">
                          {money(item.originalAmount)}
                        </strong>
                      </span>
                      <span>
                        {t("payments.discountApplied")}
                        <strong className="block text-slate-700 tabular-nums">
                          {hasDiscount
                            ? money(item.discountAmount)
                            : t("payments.noDiscount")}
                        </strong>
                      </span>
                      <span>
                        {t("payments.finalPendingAmount")}
                        <strong className="block text-slate-700 tabular-nums">
                          {money(item.balance)}
                        </strong>
                      </span>
                    </span>
                  </label>
                );
              })}
            </div>
          )}
        </fieldset>

        <fieldset
          disabled={busy}
          className="space-y-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm lg:sticky lg:top-6 sm:p-6"
        >
          <div className="rounded-xl border border-cyan-100 bg-cyan-50/70 p-4">
            <h3 className="font-semibold text-sky-950">
              {t("payments.paymentSummary")}
            </h3>
            <dl className="mt-3 space-y-2 text-sm">
              <SummaryRow
                label={t("payments.selectedInstallments")}
                value={String(selectedCharges.length)}
              />
              <SummaryRow
                label={t("payments.originalSubtotal")}
                value={money(sum(selectedCharges, "originalAmount").toFixed(2))}
              />
              <SummaryRow
                label={t("payments.totalDiscount")}
                value={money(sum(selectedCharges, "discountAmount").toFixed(2))}
              />
              <SummaryRow
                label={t("payments.alreadyPaid")}
                value={money(sum(selectedCharges, "amountPaid").toFixed(2))}
              />
              <SummaryRow
                label={t("payments.minimumPayment")}
                value={money(minimumPayment.toFixed(2))}
              />
              <SummaryRow
                strong
                label={t("payments.maximumPayment")}
                value={money(totalBalance.toFixed(2))}
              />
            </dl>
          </div>

          <div>
            <label htmlFor="payment-amount" className="field-label">
              {t("payments.amount")}
            </label>
            <input
              autoFocus
              id="payment-amount"
              name="amount"
              type="number"
              min={minimumPayment.toFixed(2)}
              max={totalBalance.toFixed(2)}
              step="0.01"
              required
              value={amount}
              onWheel={(event) => event.currentTarget.blur()}
              onChange={(event) => setAmount(event.target.value)}
              className="field monetary-input"
            />
            {multiple && (
              <p className="mt-1 text-xs text-slate-500">
                {t("payments.sequentialPaymentHelp")}
              </p>
            )}
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="payment-date" className="field-label">
                {t("payments.date")}
              </label>
              <input
                id="payment-date"
                name="paymentDate"
                type="date"
                defaultValue={todayKey()}
                max="9999-12-31"
                required
                className="field"
              />
            </div>
            <div>
              <label htmlFor="payment-method" className="field-label">
                {t("payments.method")}
              </label>
              <select
                id="payment-method"
                name="paymentMethod"
                required
                value={paymentMethod}
                onChange={(event) =>
                  setPaymentMethod(
                    event.target.value as (typeof methods)[number],
                  )
                }
                className="field"
              >
                {methods.map((method) => (
                  <option key={method} value={method}>
                    {t(`payments.methods.${method}`)}
                  </option>
                ))}
              </select>
            </div>
          </div>
          {paymentMethod !== "CASH" && (
            <div>
              <label htmlFor="payment-reference" className="field-label">
                {t("payments.operationReference")}
              </label>
              <input
                id="payment-reference"
                name="reference"
                maxLength={200}
                className="field"
              />
            </div>
          )}
          <div>
            <label htmlFor="payment-evidence" className="field-label">
              {t("payments.attachEvidence")}
            </label>
            <input
              id="payment-evidence"
              name="evidence"
              type="file"
              accept=".jpg,.jpeg,.png,.pdf,image/jpeg,image/png,application/pdf"
              className="field file:mr-3 file:rounded-lg file:border-0 file:bg-sky-50 file:px-3 file:py-2 file:font-semibold file:text-sky-800"
            />
            <p className="mt-1 text-xs text-slate-500">
              {t("payments.evidenceHelp")}
            </p>
          </div>
          <div>
            <label htmlFor="payment-notes" className="field-label">
              {t("payments.notes")}
            </label>
            <textarea
              id="payment-notes"
              name="notes"
              maxLength={1000}
              rows={2}
              className="field"
            />
          </div>
          {error && (
            <p role="alert" className="text-sm text-red-700">
              {error}
            </p>
          )}
          <div className="flex flex-wrap justify-end gap-3">
            <button
              type="button"
              disabled={busy}
              onClick={onCancel}
              className="rounded-xl border px-4 py-2"
            >
              {t("admin.cancel")}
            </button>
            <button
              disabled={
                busy || selectedCharges.length === 0 || totalBalance <= 0
              }
              className="primary-button"
            >
              {t(busy ? "admin.saving" : "payments.register")}
            </button>
          </div>
        </fieldset>
      </div>
    </form>
  );
}

function SummaryRow({
  label,
  value,
  strong = false,
}: {
  label: string;
  value: string;
  strong?: boolean;
}) {
  return (
    <div
      className={`flex justify-between gap-4 ${strong ? "border-t border-cyan-200 pt-2 font-bold text-sky-950" : "text-slate-600"}`}
    >
      <dt>{label}</dt>
      <dd className="shrink-0 tabular-nums">{value}</dd>
    </div>
  );
}
