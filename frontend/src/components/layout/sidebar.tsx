"use client"

import * as React from "react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { cn } from "@/lib/utils"
import { NAV_GROUPS } from "@/components/layout/nav-items"
import { useAuth } from "@/hooks/use-auth"
import { useSettings } from "@/hooks/use-settings"
import { API_URL } from "@/lib/api"

export function Sidebar({ className }: { className?: string }) {
  const pathname = usePathname()
  const { user } = useAuth()
  const { data: settings } = useSettings()
  const [logoFailed, setLogoFailed] = React.useState(false)

  // logo_url takes precedence when configured (matches invoice/report usage
  // of API_URL for backend-relative paths); fall back to the bundled static
  // asset, and to a text mark if even that fails to load.
  const logoSrc = settings?.logo_url
    ? settings.logo_url.startsWith("http")
      ? settings.logo_url
      : `${API_URL}${settings.logo_url}`
    : "/logo.png"

  React.useEffect(() => {
    setLogoFailed(false)
  }, [logoSrc])

  const groups = NAV_GROUPS.map((group) => ({
    ...group,
    items: group.items.filter((item) => !item.roles || (user && item.roles.includes(user.role))),
  })).filter((group) => group.items.length > 0)

  return (
    <aside className={cn("flex h-full w-64 shrink-0 flex-col border-r border-border bg-sidebar", className)}>
      <div className="flex h-16 flex-col items-start justify-center gap-0.5 border-b border-sidebar-border px-5">
        {logoFailed ? (
          // Text mark fallback so a broken/missing logo path never leaves an empty box.
          <span className="text-sm font-semibold text-sidebar-foreground">
            {settings?.shop_name ?? "Netro Traders"}
          </span>
        ) : (
          // Plain <img>, not next/image: logo_url can point at an arbitrary
          // backend/remote host that isn't known ahead of time, so it can't
          // be added to next.config's remotePatterns.
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={logoSrc}
            alt={settings?.shop_name ?? "Netro Traders"}
            width={73}
            height={28}
            className="h-7 w-auto"
            onError={() => setLogoFailed(true)}
          />
        )}
        <p className="text-[11px] text-sidebar-foreground/50">Construction Materials</p>
      </div>
      <nav className="flex-1 space-y-5 overflow-y-auto px-3 py-4">
        {groups.map((group) => (
          <div key={group.label}>
            <p className="mb-1.5 px-3 text-[10px] font-semibold uppercase tracking-wider text-sidebar-foreground/40">
              {group.label}
            </p>
            <div className="space-y-0.5">
              {group.items.map((item) => {
                const active = pathname === item.href || pathname.startsWith(`${item.href}/`)
                const Icon = item.icon
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={cn(
                      "group relative flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
                      active
                        ? "bg-sidebar-accent text-sidebar-primary"
                        : "text-sidebar-foreground/70 hover:bg-sidebar-accent/60 hover:text-sidebar-foreground"
                    )}
                  >
                    {active && (
                      <span className="absolute left-0 top-1/2 h-4 w-0.5 -translate-y-1/2 rounded-full bg-sidebar-primary" />
                    )}
                    <Icon className={cn("h-4 w-4 shrink-0", active ? "text-sidebar-primary" : "text-sidebar-foreground/50 group-hover:text-sidebar-foreground")} />
                    <span className="truncate">{item.label}</span>
                  </Link>
                )
              })}
            </div>
          </div>
        ))}
      </nav>
    </aside>
  )
}
