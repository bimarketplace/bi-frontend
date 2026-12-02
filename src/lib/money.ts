export const formatMoneyInput = (value: string): string => {
  const sanitized = value.replace(/,/g, "").replace(/[^\d.]/g, "");
  const decimalIndex = sanitized.indexOf(".");
  const whole = decimalIndex === 0
    ? "0"
    : decimalIndex === -1
      ? sanitized
      : sanitized.slice(0, decimalIndex);
  const fraction = decimalIndex === -1
    ? ""
    : sanitized.slice(decimalIndex + 1).replace(/\./g, "").slice(0, 2);
  const groupedWhole = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ",");

  return decimalIndex === -1 ? groupedWhole : `${groupedWhole}.${fraction}`;
};

export const sanitizeMoneyValue = (value: string): string =>
  value.replace(/,/g, "").trim();
