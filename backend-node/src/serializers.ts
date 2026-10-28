import type {
  User,
  Category,
  Unit,
  Product,
  Supplier,
  Customer,
  Sale,
  SaleItem,
  SaleReturn,
  SaleReturnItem,
  Purchase,
  PurchaseItem,
  InventoryLog,
  StockAdjustment,
  Expense,
  ActivityLog,
  Settings,
  Investment,
  InvestmentRepayment,
  PettyCashTopUp,
  Investor,
} from "@prisma/client";
import {
  roleToApi,
  saleStatusToApi,
  purchaseStatusToApi,
  paymentMethodToApi,
  movementTypeToApi,
  adjustmentReasonToApi,
  investmentTypeToApi,
} from "./utils/enums";
import { toNumber } from "./utils/money";

export function serializeUser(user: User) {
  return {
    id: user.id,
    full_name: user.fullName,
    email: user.email,
    role: roleToApi(user.role),
    is_active: user.isActive,
    last_login_at: user.lastLoginAt ? user.lastLoginAt.toISOString() : null,
    created_at: user.createdAt.toISOString(),
  };
}

export function serializeCategory(category: Category) {
  return {
    id: category.id,
    name: category.name,
    description: category.description,
    is_default: category.isDefault,
  };
}

export function serializeUnit(unit: Unit) {
  return { id: unit.id, name: unit.name, abbreviation: unit.abbreviation };
}

type ProductWithRelations = Product & { category?: Category | null; unit?: Unit | null; supplier?: Supplier | null };

export function serializeProduct(product: ProductWithRelations) {
  const currentStock = toNumber(product.currentStock);
  const reservedStock = toNumber(product.reservedStock);
  const minimumStock = toNumber(product.minimumStock);
  const availableStock = currentStock - reservedStock;
  const stockStatus =
    currentStock <= 0 ? "out_of_stock" : currentStock <= minimumStock ? "low_stock" : "in_stock";

  return {
    id: product.id,
    sku: product.sku,
    name: product.name,
    category_id: product.categoryId,
    category: product.category ? product.category.name : null,
    unit_id: product.unitId,
    unit: product.unit ? product.unit.abbreviation : null,
    purchase_price: toNumber(product.purchasePrice),
    selling_price: toNumber(product.sellingPrice),
    current_stock: currentStock,
    reserved_stock: reservedStock,
    available_stock: availableStock,
    minimum_stock: minimumStock,
    supplier_id: product.supplierId,
    supplier: product.supplier ? product.supplier.name : null,
    warehouse_location: product.warehouseLocation,
    description: product.description,
    stock_status: stockStatus,
    is_active: product.isActive,
    created_at: product.createdAt.toISOString(),
    updated_at: product.updatedAt.toISOString(),
  };
}

export function serializeSupplier(supplier: Supplier) {
  return {
    id: supplier.id,
    name: supplier.name,
    mobile: supplier.mobile,
    email: supplier.email,
    address: supplier.address,
    previous_due: toNumber(supplier.previousDue),
    is_active: supplier.isActive,
    created_at: supplier.createdAt.toISOString(),
  };
}

export function serializeCustomer(customer: Customer) {
  return {
    id: customer.id,
    name: customer.name,
    mobile: customer.mobile,
    previous_due: toNumber(customer.previousDue),
    is_active: customer.isActive,
    created_at: customer.createdAt.toISOString(),
  };
}

export function serializeSaleItem(item: SaleItem & { product?: Product | null }) {
  return {
    id: item.id,
    product_id: item.productId,
    product_name: item.product ? item.product.name : null,
    quantity: toNumber(item.quantity),
    unit_price: toNumber(item.unitPrice),
    discount: toNumber(item.discount),
    vat: toNumber(item.vat),
    total: toNumber(item.total),
  };
}

type SaleWithRelations = Sale & {
  customer?: Customer | null;
  createdBy?: User | null;
  // Always required internally (even when not exposed in the response) so
  // is_due_payment can be computed correctly regardless of withItems.
  items: (SaleItem & { product?: Product | null })[];
};

export function serializeSale(sale: SaleWithRelations, withItems = true) {
  const data: Record<string, unknown> = {
    id: sale.id,
    invoice_no: sale.invoiceNo,
    customer_id: sale.customerId,
    customer: sale.customer ? sale.customer.name : "Walk-in Customer",
    customer_phone: sale.customer ? sale.customer.mobile : null,
    created_by: sale.createdBy ? sale.createdBy.fullName : null,
    status: saleStatusToApi(sale.status),
    payment_method: paymentMethodToApi(sale.paymentMethod),
    subtotal: toNumber(sale.subtotal),
    discount_total: toNumber(sale.discountTotal),
    vat_total: toNumber(sale.vatTotal),
    previous_due: toNumber(sale.previousDue),
    items_total: toNumber(sale.itemsTotal),
    is_due_payment: sale.items.length === 0 && toNumber(sale.previousDue) > 0,
    grand_total: toNumber(sale.grandTotal),
    amount_paid: toNumber(sale.amountPaid),
    amount_due: toNumber(sale.amountDue),
    notes: sale.notes,
    created_at: sale.createdAt.toISOString(),
  };
  if (withItems) {
    data.items = (sale.items ?? []).map(serializeSaleItem);
  }
  return data;
}

export function serializeSaleReturnItem(item: SaleReturnItem & { product?: Product | null }) {
  return {
    id: item.id,
    sale_item_id: item.saleItemId,
    product_id: item.productId,
    product_name: item.product ? item.product.name : null,
    quantity: toNumber(item.quantity),
    unit_price: toNumber(item.unitPrice),
    unit_cost: toNumber(item.unitCost),
    total: toNumber(item.total),
  };
}

type SaleReturnWithRelations = SaleReturn & {
  sale?: Sale | null;
  customer?: Customer | null;
  createdBy?: User | null;
  items: (SaleReturnItem & { product?: Product | null })[];
};

export function serializeSaleReturn(saleReturn: SaleReturnWithRelations, withItems = true) {
  const data: Record<string, unknown> = {
    id: saleReturn.id,
    return_no: saleReturn.returnNo,
    sale_id: saleReturn.saleId,
    sale_invoice_no: saleReturn.sale ? saleReturn.sale.invoiceNo : null,
    customer_id: saleReturn.customerId,
    customer: saleReturn.customer ? saleReturn.customer.name : "Walk-in Customer",
    created_by: saleReturn.createdBy ? saleReturn.createdBy.fullName : null,
    refund_method: paymentMethodToApi(saleReturn.refundMethod),
    goods_value: toNumber(saleReturn.goodsValue),
    refund_amount: toNumber(saleReturn.refundAmount),
    credit_amount: toNumber(saleReturn.creditAmount),
    notes: saleReturn.notes,
    created_at: saleReturn.createdAt.toISOString(),
  };
  if (withItems) {
    data.items = (saleReturn.items ?? []).map(serializeSaleReturnItem);
  }
  return data;
}

export function serializePurchaseItem(item: PurchaseItem & { product?: Product | null }) {
  return {
    id: item.id,
    product_id: item.productId,
    product_name: item.product ? item.product.name : null,
    quantity: toNumber(item.quantity),
    unit_price: toNumber(item.unitPrice),
    discount: toNumber(item.discount),
    vat: toNumber(item.vat),
    total: toNumber(item.total),
  };
}

type PurchaseWithRelations = Purchase & {
  supplier?: Supplier | null;
  createdBy?: User | null;
  items: (PurchaseItem & { product?: Product | null })[];
};

export function serializePurchase(purchase: PurchaseWithRelations, withItems = true) {
  const data: Record<string, unknown> = {
    id: purchase.id,
    invoice_no: purchase.invoiceNo,
    supplier_id: purchase.supplierId,
    supplier: purchase.supplier ? purchase.supplier.name : null,
    supplier_mobile: purchase.supplier ? purchase.supplier.mobile : null,
    created_by: purchase.createdBy ? purchase.createdBy.fullName : null,
    status: purchaseStatusToApi(purchase.status),
    payment_method: paymentMethodToApi(purchase.paymentMethod),
    subtotal: toNumber(purchase.subtotal),
    discount_total: toNumber(purchase.discountTotal),
    vat_total: toNumber(purchase.vatTotal),
    previous_due: toNumber(purchase.previousDue),
    items_total: toNumber(purchase.itemsTotal),
    is_due_payment: purchase.items.length === 0 && toNumber(purchase.previousDue) > 0,
    // A no-items purchase made while the supplier had no due (or was
    // already in credit) — an advance, distinct from clearing a real due.
    is_advance_payment: purchase.items.length === 0 && toNumber(purchase.previousDue) <= 0,
    grand_total: toNumber(purchase.grandTotal),
    amount_paid: toNumber(purchase.amountPaid),
    amount_due: toNumber(purchase.amountDue),
    notes: purchase.notes,
    created_at: purchase.createdAt.toISOString(),
  };
  if (withItems) {
    data.items = (purchase.items ?? []).map(serializePurchaseItem);
  }
  return data;
}

export function serializeInventoryLog(log: InventoryLog & { product?: Product | null; createdBy?: User | null }) {
  return {
    id: log.id,
    product_id: log.productId,
    product_name: log.product ? log.product.name : null,
    movement_type: movementTypeToApi(log.movementType),
    quantity_change: toNumber(log.quantityChange),
    stock_after: toNumber(log.stockAfter),
    reference_type: log.referenceType,
    reference_id: log.referenceId,
    note: log.note,
    created_by: log.createdBy ? log.createdBy.fullName : null,
    created_at: log.createdAt.toISOString(),
  };
}

export function serializeStockAdjustment(adj: StockAdjustment & { product?: Product | null; createdBy?: User | null }) {
  return {
    id: adj.id,
    product_id: adj.productId,
    product_name: adj.product ? adj.product.name : null,
    quantity_change: toNumber(adj.quantityChange),
    reason: adjustmentReasonToApi(adj.reason),
    note: adj.note,
    created_by: adj.createdBy ? adj.createdBy.fullName : null,
    created_at: adj.createdAt.toISOString(),
  };
}

export function serializeActivityLog(log: ActivityLog & { user?: User | null }) {
  return {
    id: log.id,
    user: log.user ? log.user.fullName : "System",
    action: log.action,
    entity_type: log.entityType,
    entity_id: log.entityId,
    details: log.details,
    ip_address: log.ipAddress,
    created_at: log.createdAt.toISOString(),
  };
}

export function serializeSettings(settings: Settings) {
  return {
    id: settings.id,
    shop_name: settings.shopName,
    logo_url: settings.logoUrl,
    address: settings.address,
    phone: settings.phone,
    email: settings.email,
    tax_rate: toNumber(settings.taxRate),
    currency: settings.currency,
    invoice_footer: settings.invoiceFooter,
  };
}

export function serializeInvestment(
  investment: Investment & { createdBy?: User | null; investor?: Investor | null }
) {
  return {
    id: investment.id,
    type: investmentTypeToApi(investment.type),
    source_name: investment.sourceName,
    investor_id: investment.investorId,
    investor_phone: investment.investor ? investment.investor.mobile : null,
    loan_type: investment.loanType,
    amount: toNumber(investment.amount),
    interest_rate: investment.interestRate !== null ? toNumber(investment.interestRate) : null,
    investment_date: investment.investmentDate.toISOString().slice(0, 10),
    notes: investment.notes,
    created_by: investment.createdBy ? investment.createdBy.fullName : null,
    created_at: investment.createdAt.toISOString(),
  };
}

export function serializeInvestor(investor: Investor) {
  return {
    id: investor.id,
    name: investor.name,
    mobile: investor.mobile,
    notes: investor.notes,
    created_at: investor.createdAt.toISOString(),
  };
}

export function serializeInvestmentRepayment(
  repayment: InvestmentRepayment & { createdBy?: User | null }
) {
  return {
    id: repayment.id,
    investment_id: repayment.investmentId,
    type: repayment.type.toLowerCase(),
    amount: toNumber(repayment.amount),
    repayment_date: repayment.repaymentDate.toISOString().slice(0, 10),
    notes: repayment.notes,
    created_by: repayment.createdBy ? repayment.createdBy.fullName : null,
    created_at: repayment.createdAt.toISOString(),
  };
}

export function serializeExpense(expense: Expense & { createdBy?: User | null }) {
  return {
    id: expense.id,
    period_type: expense.periodType,
    category: expense.category,
    amount: toNumber(expense.amount),
    payment_method: paymentMethodToApi(expense.paymentMethod),
    funded_by_petty_cash: expense.fundedByPettyCash,
    expense_date: expense.expenseDate.toISOString().slice(0, 10),
    notes: expense.notes,
    created_by: expense.createdBy ? expense.createdBy.fullName : null,
    created_at: expense.createdAt.toISOString(),
  };
}

export function serializePettyCashTopUp(topUp: PettyCashTopUp & { createdBy?: User | null }) {
  return {
    id: topUp.id,
    amount: toNumber(topUp.amount),
    date: topUp.date.toISOString().slice(0, 10),
    note: topUp.note,
    created_by: topUp.createdBy ? topUp.createdBy.fullName : null,
    created_at: topUp.createdAt.toISOString(),
  };
}
