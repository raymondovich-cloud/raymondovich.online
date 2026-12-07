/* Version: 1.0.0 */
/* Updated: 2026-12-07 */

/**
 * Exact decimal primitives for public market-data normalization.
 * Values remain decimal strings; binary floating-point is never used.
 */
export function parseDecimal(value) {
  if (typeof value !== "string" && typeof value !== "bigint") {
    throw new TypeError("Decimal value must be supplied as a string or bigint; Number may already be imprecise");
  }
  const text = String(value);
  const match = /^([+-]?)(\d+)(?:\.(\d+))?$/.exec(text);
  if (!match) throw new TypeError("Invalid decimal value: " + text);
  const fraction = match[3] || "";
  const digits = match[2] + fraction;
  return { coefficient: BigInt((match[1] === "-" ? "-" : "") + digits), scale: fraction.length };
}

function alignDecimals(left, right) {
  const a = parseDecimal(left);
  const b = parseDecimal(right);
  const scale = Math.max(a.scale, b.scale);
  return {
    left: a.coefficient * (10n ** BigInt(scale - a.scale)),
    right: b.coefficient * (10n ** BigInt(scale - b.scale))
  };
}

export function decimalCompare(left, right) {
  const values = alignDecimals(left, right);
  return values.left < values.right ? -1 : values.left > values.right ? 1 : 0;
}

export function decimalEqual(left, right) {
  return decimalCompare(left, right) === 0;
}

export function decimalSum(values) {
  if (!Array.isArray(values)) throw new TypeError("Decimal sum expects an array");
  if (values.length === 0) return "0";
  const parsed = values.map(parseDecimal);
  const scale = Math.max(...parsed.map(item => item.scale));
  const total = parsed.reduce(
    (sum, item) => sum + item.coefficient * (10n ** BigInt(scale - item.scale)),
    0n
  );
  const negative = total < 0n;
  const absolute = (negative ? -total : total).toString().padStart(scale + 1, "0");
  if (scale === 0) return (negative ? "-" : "") + absolute;
  const integer = absolute.slice(0, -scale);
  const fraction = absolute.slice(-scale).replace(/0+$/, "");
  return (negative ? "-" : "") + integer + (fraction ? "." + fraction : "");
}

export function isDecimalString(value) {
  try {
    parseDecimal(value);
    return true;
  } catch {
    return false;
  }
}
