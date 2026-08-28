const SAFE_LOCALE_PATH = /^\/(en|ur)(\/|$)/;

export function sanitizeReturnTo(
  value: string | null | undefined,
  fallback = "/en/home",
): string {
  if (
    !value ||
    !SAFE_LOCALE_PATH.test(value) ||
    value.startsWith("//") ||
    value.includes("\\") ||
    /[\u0000-\u001f\u007f]/.test(value)
  ) {
    return fallback;
  }

  try {
    const parsed = new URL(value, "https://kameti.invalid");
    if (parsed.origin !== "https://kameti.invalid") {
      return fallback;
    }
    return `${parsed.pathname}${parsed.search}${parsed.hash}`;
  } catch {
    return fallback;
  }
}
