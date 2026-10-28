import { Role, PurchaseStatus, PaymentMethod, SaleStatus, MovementType, AdjustmentReason, InvestmentType } from "@prisma/client";

/** Prisma enums are stored/returned in UPPER_SNAKE_CASE; the API contract
 * (matching the original Flask/Python enum .value) is lower_snake_case.
 * These helpers convert both ways so the JSON shape never changes. */

function toLower<T extends string>(value: T): string {
  return value.toLowerCase();
}

function toUpper(value: string): string {
  return value.toUpperCase();
}

export const roleToApi = (v: Role) => toLower(v);
export const roleFromApi = (v: string): Role => toUpper(v) as Role;
export function isValidRole(v: string): boolean {
  return Object.values(Role).includes(toUpper(v) as Role);
}

export const purchaseStatusToApi = (v: PurchaseStatus) => toLower(v);
export const purchaseStatusFromApi = (v: string): PurchaseStatus => toUpper(v) as PurchaseStatus;

export const saleStatusToApi = (v: SaleStatus) => toLower(v);
export const saleStatusFromApi = (v: string): SaleStatus => toUpper(v) as SaleStatus;

export const paymentMethodToApi = (v: PaymentMethod) => toLower(v);
export const paymentMethodFromApi = (v: string): PaymentMethod => toUpper(v) as PaymentMethod;

export const movementTypeToApi = (v: MovementType) => toLower(v);
export const movementTypeFromApi = (v: string): MovementType => toUpper(v) as MovementType;

export const adjustmentReasonToApi = (v: AdjustmentReason) => toLower(v);
export const adjustmentReasonFromApi = (v: string): AdjustmentReason => toUpper(v) as AdjustmentReason;

export function isValidPaymentMethod(v: string): boolean {
  return Object.values(PaymentMethod).includes(toUpper(v) as PaymentMethod);
}

export const investmentTypeToApi = (v: InvestmentType) => toLower(v);
export const investmentTypeFromApi = (v: string): InvestmentType => toUpper(v) as InvestmentType;
export function isValidInvestmentType(v: string): boolean {
  return Object.values(InvestmentType).includes(toUpper(v) as InvestmentType);
}
