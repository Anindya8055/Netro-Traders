import type { Role } from "@/types"
import {
  LayoutDashboard,
  Package,
  Boxes,
  Truck,
  Users,
  ShoppingCart,
  ClipboardList,
  BarChart3,
  UserCog,
  History,
  Settings,
  Receipt,
  Wallet,
  type LucideIcon,
} from "lucide-react"

export interface NavItem {
  label: string
  href: string
  icon: LucideIcon
  roles?: Role[]
}

export interface NavGroup {
  label: string
  items: NavItem[]
}

export const NAV_GROUPS: NavGroup[] = [
  {
    label: "Overview",
    items: [{ label: "Dashboard", href: "/dashboard", icon: LayoutDashboard }],
  },
  {
    label: "Operations",
    items: [
      { label: "Sales / POS", href: "/sales", icon: ShoppingCart },
      { label: "Purchases", href: "/purchases", icon: ClipboardList, roles: ["admin", "manager"] },
      { label: "Expense", href: "/expenses", icon: Receipt, roles: ["admin", "manager"] },
      { label: "Investment", href: "/investments", icon: Wallet, roles: ["admin", "manager"] },
      { label: "Products", href: "/products", icon: Package },
      { label: "Inventory", href: "/inventory", icon: Boxes },
    ],
  },
  {
    label: "Contacts",
    items: [
      { label: "Suppliers", href: "/suppliers", icon: Truck, roles: ["admin", "manager"] },
      { label: "Customers", href: "/customers", icon: Users },
    ],
  },
  {
    label: "Insights",
    items: [{ label: "Reports", href: "/reports", icon: BarChart3, roles: ["admin", "manager"] }],
  },
  {
    label: "Administration",
    items: [
      { label: "Staff", href: "/users", icon: UserCog, roles: ["admin"] },
      { label: "Activity Logs", href: "/activity-logs", icon: History, roles: ["admin"] },
      { label: "Settings", href: "/settings", icon: Settings, roles: ["admin"] },
    ],
  },
]
