"use client"

import * as React from "react"
import { Plus, Pencil, Trash2 } from "lucide-react"
import { toast } from "sonner"

import { PageHeader } from "@/components/shared/page-header"
import { RequireRole } from "@/components/shared/require-role"
import { ConfirmDialog } from "@/components/shared/confirm-dialog"
import { UserFormDialog } from "@/components/users/user-form-dialog"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Switch } from "@/components/ui/switch"
import { Card, CardContent } from "@/components/ui/card"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Skeleton } from "@/components/ui/skeleton"
import { useAuth } from "@/hooks/use-auth"
import { useDeleteUser, useUpdateUser, useUsers } from "@/hooks/use-users"
import { getApiErrorMessage } from "@/lib/api"
import { formatDateTime } from "@/lib/format"
import type { User } from "@/types"

const ROLE_STYLES: Record<string, string> = {
  admin: "bg-primary/10 text-primary",
  manager: "bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-400",
}

export default function UsersPage() {
  return (
    <RequireRole roles={["admin"]}>
      <UsersContent />
    </RequireRole>
  )
}

function UsersContent() {
  const { user: currentUser } = useAuth()
  const { data, isLoading } = useUsers()
  const updateUser = useUpdateUser()
  const deleteUser = useDeleteUser()

  const [formOpen, setFormOpen] = React.useState(false)
  const [editing, setEditing] = React.useState<User | null>(null)
  const [deleteTarget, setDeleteTarget] = React.useState<User | null>(null)

  async function toggleActive(user: User, isActive: boolean) {
    try {
      await updateUser.mutateAsync({ id: user.id, payload: { is_active: isActive } })
      toast.success(isActive ? "User activated" : "User deactivated")
    } catch (error) {
      toast.error(getApiErrorMessage(error, "Failed to update user"))
    }
  }

  async function confirmDelete() {
    if (!deleteTarget) return
    try {
      await deleteUser.mutateAsync(deleteTarget.id)
      toast.success("User deactivated")
      setDeleteTarget(null)
    } catch (error) {
      toast.error(getApiErrorMessage(error, "Failed to delete user"))
    }
  }

  return (
    <div>
      <PageHeader
        title="Staff"
        description="Admins and managers — create accounts, set roles, and control access"
        actions={
          <Button
            onClick={() => {
              setEditing(null)
              setFormOpen(true)
            }}
          >
            <Plus className="h-4 w-4" />
            Add User
          </Button>
        }
      />

      <Card className="shadow-sm">
        <CardContent>
          {isLoading ? (
            <Skeleton className="h-96 w-full" />
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Name</TableHead>
                    <TableHead>Email</TableHead>
                    <TableHead>Role</TableHead>
                    <TableHead>Last Login</TableHead>
                    <TableHead>Active</TableHead>
                    <TableHead className="w-24 text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data?.items.map((user) => (
                    <TableRow key={user.id}>
                      <TableCell className="font-medium">{user.full_name}</TableCell>
                      <TableCell className="text-muted-foreground">{user.email}</TableCell>
                      <TableCell>
                        <Badge className={`capitalize ${ROLE_STYLES[user.role]}`} variant="outline">
                          {user.role}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-muted-foreground">
                        {user.last_login_at ? formatDateTime(user.last_login_at) : "Never"}
                      </TableCell>
                      <TableCell>
                        <Switch
                          checked={user.is_active}
                          disabled={user.id === currentUser?.id}
                          onCheckedChange={(checked) => toggleActive(user, checked === true)}
                        />
                      </TableCell>
                      <TableCell>
                        <div className="flex justify-end gap-1">
                          <Button
                            variant="ghost"
                            size="icon"
                            onClick={() => {
                              setEditing(user)
                              setFormOpen(true)
                            }}
                          >
                            <Pencil className="h-4 w-4" />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            disabled={user.id === currentUser?.id}
                            onClick={() => setDeleteTarget(user)}
                          >
                            <Trash2 className="h-4 w-4 text-destructive" />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      <UserFormDialog open={formOpen} onOpenChange={setFormOpen} user={editing} />
      <ConfirmDialog
        open={!!deleteTarget}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
        title="Deactivate user?"
        description={`"${deleteTarget?.full_name}" will lose access to the system.`}
        confirmLabel="Deactivate"
        isLoading={deleteUser.isPending}
        onConfirm={confirmDelete}
      />
    </div>
  )
}
