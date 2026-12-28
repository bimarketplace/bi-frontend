// Turns a DRF error response (detail, a list, or field errors) into one readable sentence.
export function apiErrorMessage(error: unknown, fallback: string): string {
  const data = (error as { response?: { data?: unknown } } | null)?.response?.data as
    | string
    | unknown[]
    | Record<string, unknown>
    | undefined;
  if (!data) return fallback;
  if (typeof data === "string") return data.length < 200 && !data.startsWith("<") ? data : fallback;
  if (Array.isArray(data)) return String(data[0] ?? fallback);
  if (typeof data.detail === "string") return data.detail;
  for (const [field, value] of Object.entries(data)) {
    const message = Array.isArray(value) ? value[0] : value;
    if (typeof message !== "string") continue;
    return field === "non_field_errors" ? message : `${field.replace(/_/g, " ")}: ${message}`;
  }
  return fallback;
}
