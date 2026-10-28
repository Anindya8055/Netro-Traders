"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { useQuery } from "@tanstack/react-query"
import { Bell, Menu, LogOut, UserCog, User as UserIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import {
  SimpleMenu,
  SimpleMenuItem,
  SimpleMenuLabel,
  SimpleMenuSeparator,
} from "@/components/shared/simple-menu"
import { Sheet, SheetContent, SheetTrigger } from "@/components/ui/sheet"
import { Avatar, AvatarFallback } from "@/components/ui/avatar"
import { Sidebar } from "@/components/layout/sidebar"
import { EditProfileDialog } from "@/components/layout/edit-profile-dialog"
import { useAuth } from "@/hooks/use-auth"
import { api } from "@/lib/api"
import type { Product } from "@/types"

function initials(name: string) {
  return name
    .split(" ")
    .map((p) => p[0])
    .slice(0, 2)
    .join("")
    .toUpperCase()
}

export function Topbar() {
  const { user, logout } = useAuth()
  const router = useRouter()
  const [profileOpen, setProfileOpen] = React.useState(false)

  const { data: alerts } = useQuery({
    queryKey: ["inventory", "alerts"],
    queryFn: async () => {
      const { data } = await api.get<{ low_stock: Product[]; out_of_stock: Product[] }>(
        "/inventory/alerts"
      )
      return data
    },
    refetchInterval: 60_000,
  })

  const alertCount = (alerts?.low_stock.length ?? 0) + (alerts?.out_of_stock.length ?? 0)

  return (
    <header className="flex h-16 shrink-0 items-center gap-3 border-b border-border bg-background px-4 sm:px-6 print:hidden">
      <Sheet>
        <SheetTrigger render={<Button variant="ghost" size="icon" className="lg:hidden" />}>
          <Menu className="h-5 w-5" />
        </SheetTrigger>
        <SheetContent side="left" className="w-64 p-0">
          <Sidebar className="w-full border-r-0" />
        </SheetContent>
      </Sheet>

      <div className="ml-auto flex items-center gap-2">
        <SimpleMenu
          trigger={
            <span className="relative flex h-8 w-8 items-center justify-center rounded-lg hover:bg-muted">
              <Bell className="h-5 w-5" />
              {alertCount > 0 && (
                <Badge className="absolute -right-1 -top-1 h-4.5 min-w-4.5 justify-center rounded-full px-1 text-[10px]" variant="destructive">
                  {alertCount}
                </Badge>
              )}
            </span>
          }
          className="w-72"
        >
          <SimpleMenuLabel>Stock alerts</SimpleMenuLabel>
          <SimpleMenuSeparator />
          {alertCount === 0 && (
            <div className="px-2 py-3 text-sm text-muted-foreground">No alerts right now</div>
          )}
          {alerts?.out_of_stock.slice(0, 5).map((p) => (
            <SimpleMenuItem key={`oos-${p.id}`} onClick={() => router.push("/inventory")}>
              <span className="truncate">{p.name}</span>
              <Badge variant="destructive" className="ml-auto shrink-0">Out of stock</Badge>
            </SimpleMenuItem>
          ))}
          {alerts?.low_stock.slice(0, 5).map((p) => (
            <SimpleMenuItem key={`low-${p.id}`} onClick={() => router.push("/inventory")}>
              <span className="truncate">{p.name}</span>
              <Badge variant="outline" className="ml-auto shrink-0">Low stock</Badge>
            </SimpleMenuItem>
          ))}
        </SimpleMenu>

        <SimpleMenu
          trigger={
            <span className="flex items-center gap-2 rounded-lg px-2 py-1.5 hover:bg-muted">
              <Avatar className="h-7 w-7">
                <AvatarFallback className="bg-primary text-primary-foreground text-xs">
                  {user ? initials(user.full_name) : <UserIcon className="h-3.5 w-3.5" />}
                </AvatarFallback>
              </Avatar>
              <span className="hidden text-sm font-medium sm:inline">{user?.full_name}</span>
            </span>
          }
        >
          <SimpleMenuLabel>
            <span className="block font-medium text-foreground">{user?.full_name}</span>
            <span className="capitalize">{user?.role}</span>
          </SimpleMenuLabel>
          <SimpleMenuSeparator />
          <SimpleMenuItem onClick={() => setProfileOpen(true)}>
            <UserCog className="h-4 w-4" />
            Edit Profile
          </SimpleMenuItem>
          <SimpleMenuItem variant="destructive" onClick={() => logout()}>
            <LogOut className="h-4 w-4" />
            Log out
          </SimpleMenuItem>
        </SimpleMenu>
      </div>

      <EditProfileDialog open={profileOpen} onOpenChange={setProfileOpen} />
    </header>
  )
}
