import { Prisma } from "@prisma/client";

export class ValidationError extends Error {}

/** Mirrors Python's to_decimal(): parses a value into a Prisma-compatible
 * Decimal, raising a ValidationError (→ 400 response) on invalid input. */
export function toDecimal(value: unknown, fallback: string = "0"): Prisma.Decimal {
  const raw = value === null || value === undefined || value === "" ? fallback : value;
  try {
    return new Prisma.Decimal(String(raw));
  } catch {
    throw new ValidationError(`Invalid numeric value: ${raw}`);
  }
}

export function toNumber(value: Prisma.Decimal | number | null | undefined): number {
  if (value === null || value === undefined) return 0;
  return typeof value === "number" ? value : Number(value.toString());
}

export const ZERO = new Prisma.Decimal(0);
