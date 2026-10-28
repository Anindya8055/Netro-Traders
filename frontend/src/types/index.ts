export type Role = "admin" | "manager"

export interface User {
  id: number
  full_name: string
  email: string
  role: Role
  is_active: boolean
  last_login_at: string | null
  created_at: string
}

export interface Category {
  id: number
  name: string
  description: string | null
  is_default: boolean
}

export interface Unit {
  id: number
  name: string
  abbreviation: string
}

export type StockStatus = "in_stock" | "low_stock" | "out_of_stock"

export interface Product {
  id: number
  sku: string
  name: string
  category_id: number
  category: string | null
  unit_id: number
  unit: string | null
  purchase_price: number
  selling_price: number
  current_stock: number
  reserved_stock: number
  available_stock: number
  minimum_stock: number
  supplier_id: number | null
  supplier: string | null
  warehouse_location: string | null
  description: string | null
  stock_status: StockStatus
  is_active: boolean
  created_at: string
  updated_at: string
}

export interface Supplier {
  id: number
  name: string
  mobile: string
  email: string | null
  address: string | null
  previous_due: number
  is_active: boolean
  created_at: string
}

export interface Customer {
  id: number
  name: string
  mobile: string
  previous_due: number
  is_active: boolean
  created_at: string
}

export type PaymentMethod = "cash" | "card" | "mobile_banking" | "bank_transfer" | "cheque"
export type SaleStatus = "completed" | "cancelled" | "returned"
export type PurchaseStatus = "completed" | "cancelled"

export interface LineItem {
  id: number
  product_id: number
  product_name: string | null
  quantity: number
  unit_price: number
  discount: number
  vat: number
  total: number
}

export interface Sale {
  id: number
  invoice_no: string
  customer_id: number | null
  customer: string
  customer_phone: string | null
  created_by: string | null
  status: SaleStatus
  payment_method: PaymentMethod
  subtotal: number
  discount_total: number
  vat_total: number
  previous_due: number
  items_total: number
  is_due_payment: boolean
  grand_total: number
  amount_paid: number
  amount_due: number
  notes: string | null
  created_at: string
  items?: LineItem[]
}

export interface Purchase {
  id: number
  invoice_no: string
  supplier_id: number
  supplier: string | null
  supplier_mobile: string | null
  created_by: string | null
  status: PurchaseStatus
  payment_method: PaymentMethod
  subtotal: number
  discount_total: number
  vat_total: number
  previous_due: number
  items_total: number
  is_due_payment: boolean
  is_advance_payment: boolean
  grand_total: number
  amount_paid: number
  amount_due: number
  notes: string | null
  created_at: string
  items?: LineItem[]
}

export type MovementType = "purchase" | "sale" | "return" | "adjustment" | "damage"
export type AdjustmentReason = "damage" | "missing" | "correction" | "manual"

export interface InventoryLog {
  id: number
  product_id: number
  product_name: string | null
  movement_type: MovementType
  quantity_change: number
  stock_after: number
  reference_type: string | null
  reference_id: number | null
  note: string | null
  created_by: string | null
  created_at: string
}

export interface ActivityLog {
  id: number
  user: string
  action: string
  entity_type: string | null
  entity_id: number | null
  details: string | null
  ip_address: string | null
  created_at: string
}

export interface Settings {
  id: number
  shop_name: string
  logo_url: string | null
  address: string | null
  phone: string | null
  email: string | null
  tax_rate: number
  currency: string
  invoice_footer: string | null
}

export interface Expense {
  id: number
  period_type: "daily" | "monthly" | "yearly"
  category: string
  amount: number
  payment_method: PaymentMethod
  /** True when paid out of the petty-cash fund instead of straight from the till. */
  funded_by_petty_cash: boolean
  expense_date: string
  notes: string | null
  created_by: string | null
  created_at: string
}

export interface PettyCashTopUp {
  id: number
  amount: number
  date: string
  note: string | null
  created_by: string | null
  created_at: string
}

export interface Investment {
  id: number
  type: "investor" | "bank_loan" | "others"
  source_name: string
  /** Only set for type "investor" — links this entry to an Investor account. */
  investor_id: number | null
  investor_phone: string | null
  /** Only set for type "bank_loan" — e.g. "Term Loan", "Overdraft". */
  loan_type: string | null
  amount: number
  interest_rate: number | null
  investment_date: string
  notes: string | null
  created_by: string | null
  created_at: string
  /** Present on the list endpoint only — principal paid back so far / what's left. */
  total_repaid_principal?: number
  outstanding_principal?: number
}

export interface Investor {
  id: number
  name: string
  mobile: string
  notes: string | null
  created_at: string
}

export interface InvestorDetail extends Investor {
  summary: {
    total_contributions: number
    total_invested: number
    total_withdrawn: number
    outstanding_balance: number
  }
  investments: Investment[]
}

export interface InvestmentRepayment {
  id: number
  investment_id: number
  type: "principal" | "interest"
  amount: number
  repayment_date: string
  notes: string | null
  created_by: string | null
  created_at: string
}

export interface PaginationMeta {
  page: number
  page_size: number
  total_items: number
  total_pages: number
}

export interface PaginatedResponse<T> {
  items: T[]
  meta: PaginationMeta
}
