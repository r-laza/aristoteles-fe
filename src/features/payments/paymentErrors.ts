import { ApiError } from "../../services/api";
import { enrollmentErrorKey } from "../cycles/enrollment";

export function paymentErrorKey(error: unknown) {
  if (!(error instanceof ApiError)) return "payments.saveError";
  if (
    error.code?.startsWith("ENROLLMENT_") ||
    error.code === "STUDENT_ACTIVE_CYCLE_ENROLLMENT" ||
    error.code === "CYCLE_NOT_ACTIVE"
  )
    return enrollmentErrorKey(error);
  const byCode: Record<string, string> = {
    PAYMENT_AMOUNT_INVALID: "payments.invalidAmount",
    PAYMENT_DATE_INVALID: "payments.invalidDate",
    PAYMENT_METHOD_INVALID: "payments.invalidMethod",
    PAYMENT_OBLIGATIONS_INVALID: "payments.invalidObligations",
    PAYMENT_OBLIGATION_UNAVAILABLE: "payments.obligationUnavailable",
    PAYMENT_OBLIGATION_CHANGED: "payments.obligationChanged",
    PAYMENT_EXCEEDS_BALANCE: "payments.balanceChanged",
    PAYMENT_BELOW_SEQUENTIAL_MINIMUM: "payments.minimumChanged",
    PAYMENT_MODULE_REQUIRED: "payments.moduleRequiredBeforePension",
    PAYMENT_FIRST_OBLIGATION_REQUIRED: "payments.firstObligationRequired",
    PAYMENT_PAYER_REQUIRED: "payments.payerRequired",
    PAYMENT_PAYER_DOCUMENT_INVALID: "payments.payerDocumentInvalid",
    PAYMENT_PAYER_RELATIONSHIP_INVALID: "payments.payerRelationshipInvalid",
    PAYMENT_DUPLICATE: "payments.duplicatePayment",
    PAYMENT_RETRY_REQUIRED: "payments.retryRequired",
    PAYMENT_ENROLLMENT_NOT_FOUND: "payments.enrollmentNotFound",
    PAYMENT_INVALID_REQUEST: "payments.invalidRequest",
    PAYMENT_CONFLICT: "payments.obligationChanged",
    PAYMENT_SCHEMA_MISMATCH: "payments.serviceUnavailable",
    PAYMENT_INTERNAL_ERROR: "payments.serviceUnavailable",
  };
  return (
    (error.code && byCode[error.code]) ||
    (error.status === 409
      ? "payments.obligationChanged"
      : "payments.saveError")
  );
}
