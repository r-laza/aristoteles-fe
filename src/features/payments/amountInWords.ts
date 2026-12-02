import { t } from "../../lib/i18n";

function underHundred(value: number): string {
  if (value <= 29) return t(`receipts.numberWords.${value}`);
  const tens = Math.floor(value / 10) * 10;
  const unit = value % 10;
  return unit
    ? `${t(`receipts.numberWords.${tens}`)} ${t("receipts.numberWords.connector")} ${t(`receipts.numberWords.${unit}`)}`
    : t(`receipts.numberWords.${tens}`);
}

function underThousand(value: number): string {
  if (value < 100) return underHundred(value);
  if (value === 100) return t("receipts.numberWords.100");
  const hundreds = Math.floor(value / 100) * 100;
  const prefix =
    hundreds === 100
      ? t("receipts.numberWords.100prefix")
      : t(`receipts.numberWords.${hundreds}`);
  const remainder = value % 100;
  return remainder ? `${prefix} ${underHundred(remainder)}` : prefix;
}

function integerInWords(value: number): string {
  if (value < 1_000) return underThousand(value);
  if (value < 1_000_000) {
    const thousands = Math.floor(value / 1_000);
    const prefix =
      thousands === 1
        ? t("receipts.numberWords.thousand")
        : `${underThousand(thousands)} ${t("receipts.numberWords.thousand")}`;
    const remainder = value % 1_000;
    return remainder ? `${prefix} ${underThousand(remainder)}` : prefix;
  }
  if (value < 1_000_000_000) {
    const millions = Math.floor(value / 1_000_000);
    const prefix =
      millions === 1
        ? t("receipts.numberWords.oneMillion")
        : `${integerInWords(millions)} ${t("receipts.numberWords.millions")}`;
    const remainder = value % 1_000_000;
    return remainder ? `${prefix} ${integerInWords(remainder)}` : prefix;
  }
  const billions = Math.floor(value / 1_000_000_000);
  const prefix =
    billions === 1
      ? t("receipts.numberWords.oneBillion")
      : `${integerInWords(billions)} ${t("receipts.numberWords.billions")}`;
  const remainder = value % 1_000_000_000;
  return remainder ? `${prefix} ${integerInWords(remainder)}` : prefix;
}

export function amountInWords(value: string) {
  const normalized = value.trim().replace(",", ".");
  const [integerPart = "0", decimalPart = ""] = normalized.split(".");
  const integer = Number(integerPart);
  const cents = Number(decimalPart.padEnd(2, "0").slice(0, 2));
  const result = t("receipts.amountWords", {
    words: integerInWords(integer),
    cents: String(cents).padStart(2, "0"),
  });
  return result.charAt(0).toUpperCase() + result.slice(1);
}
