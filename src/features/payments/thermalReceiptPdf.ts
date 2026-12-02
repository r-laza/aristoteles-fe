import { t } from "../../lib/i18n";
import type { PaymentReceipt } from "../../services/payments.api";
import { formatCycleDate } from "../cycles/cycles";
import { money, periodLabel } from "./formatting";
import { amountInWords } from "./amountInWords";

type PdfDocument = InstanceType<(typeof import("jspdf"))["jsPDF"]>;

function relationship(receipt: PaymentReceipt) {
  if (!receipt.payer.relationship) return t("receipts.notRegistered");
  return receipt.payer.relationship === "OTHER" &&
    receipt.payer.relationshipOther
    ? receipt.payer.relationshipOther
    : t(`receipts.relationships.${receipt.payer.relationship}`);
}

function renderThermalReceipt(doc: PdfDocument, receipt: PaymentReceipt) {
  const left = 4;
  const right = 76;
  const width = right - left;
  let y = 6;
  const center = (value: string, size = 9, bold = false) => {
    doc.setFont("helvetica", bold ? "bold" : "normal");
    doc.setFontSize(size);
    const lines = doc.splitTextToSize(value, width) as string[];
    doc.text(lines, 40, y, { align: "center" });
    y += lines.length * (size * 0.42) + 1.5;
  };
  const separator = () => {
    y += 1;
    doc.setDrawColor(0);
    doc.setLineWidth(0.2);
    doc.line(left, y, right, y);
    y += 3;
  };
  const line = (label: string, value: string) => {
    doc.setFontSize(7.5);
    doc.setFont("helvetica", "bold");
    doc.text(`${label}:`, left, y);
    doc.setFont("helvetica", "normal");
    const lines = doc.splitTextToSize(value, 48) as string[];
    doc.text(lines, 28, y);
    y += Math.max(4, lines.length * 3.4);
  };
  const amountLine = (label: string, value: string, bold = false) => {
    doc.setFont("helvetica", bold ? "bold" : "normal");
    doc.setFontSize(bold ? 9 : 7.5);
    doc.text(label, left, y);
    doc.text(value, right, y, { align: "right" });
    y += bold ? 5 : 4;
  };

  center(t("receipts.academy"), 12, true);
  if (receipt.academyRuc)
    center(t("receipts.rucValue", { ruc: receipt.academyRuc }), 8);
  center(t("receipts.simpleTicketTitle"), 10, true);
  separator();
  line(t("receipts.receiptNumber"), receipt.transactionReceiptNumber);
  line(
    t("receipts.date"),
    formatCycleDate(receipt.payment.date.slice(0, 10)),
  );
  line(t("receipts.student"), receipt.student.name);
  line(t("receipts.academicCycle"), receipt.student.cycle);
  line(t("cycles.branch"), receipt.student.branch);
  line(t("receipts.group"), receipt.student.group);
  separator();
  center(t("receipts.payerInformationHeading"), 8, true);
  line(t("receipts.payerName"), receipt.payer.name);
  line(
    t("receipts.document"),
    `${t(`receipts.documentTypes.${receipt.payer.documentType}`)} ${receipt.payer.documentNumber}`,
  );
  line(t("receipts.relationshipPdf"), relationship(receipt));
  line(
    t("receipts.whatsapp"),
    receipt.payer.phone?.trim() || t("receipts.notRegistered"),
  );
  separator();
  center(t("receipts.paymentDetails"), 8, true);
  for (const obligation of receipt.obligations) {
    const period = obligation.period
      ? periodLabel(obligation.period)
      : t(`payments.types.${obligation.paymentType}`);
    center(
      t("receipts.obligationConcept", {
        name:
          obligation.name ?? t(`payments.types.${obligation.paymentType}`),
        period,
      }),
      7.5,
      true,
    );
    amountLine(t("receipts.original"), money(obligation.originalAmount));
    amountLine(t("receipts.discount"), money(obligation.discountAmount));
    amountLine(t("receipts.finalObligation"), money(obligation.finalAmount));
    amountLine(t("receipts.paidInTransaction"), money(obligation.paidAmount));
    amountLine(
      t("receipts.remainingBalance"),
      money(obligation.remainingBalance),
    );
    y += 1;
  }
  separator();
  line(
    t("receipts.paymentMethod"),
    t(`payments.methods.${receipt.payment.method}`),
  );
  amountLine(
    t("receipts.totalPaid"),
    money(receipt.payment.transactionTotal),
    true,
  );
  center(amountInWords(receipt.payment.transactionTotal), 7.5, true);
  separator();
  center(t("receipts.thankYou"), 8, true);
  center(t("receipts.generatedBySystem"), 6.5);
  return y + 4;
}

async function createThermalReceiptPdf(receipt: PaymentReceipt) {
  const { jsPDF } = await import("jspdf");
  const measuringDocument = new jsPDF({
    unit: "mm",
    format: [80, 500],
    orientation: "portrait",
  });
  const height = renderThermalReceipt(measuringDocument, receipt);
  const document = new jsPDF({
    unit: "mm",
    format: [80, Math.max(80, height)],
    orientation: "portrait",
  });
  renderThermalReceipt(document, receipt);
  return document;
}

export async function viewThermalReceiptPdf(receipt: PaymentReceipt) {
  const document = await createThermalReceiptPdf(receipt);
  window.open(document.output("bloburl"), "_blank", "noopener,noreferrer");
}

export async function downloadThermalReceiptPdf(receipt: PaymentReceipt) {
  const document = await createThermalReceiptPdf(receipt);
  document.save(
    t("receipts.thermalFileName", {
      number: receipt.transactionReceiptNumber,
    }),
  );
}

export async function printThermalReceiptPdf(receipt: PaymentReceipt) {
  const document = await createThermalReceiptPdf(receipt);
  window.open(document.output("bloburl"), "_blank", "noopener,noreferrer");
}
