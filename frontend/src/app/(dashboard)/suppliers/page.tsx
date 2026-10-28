"use client"

import * as React from "react"
import Link from "next/link"
import { Plus, Search, Pencil, Trash2, History, Truck } from "lucide-react"
import { toast } from "sonner"

import { PageHeader } from "@/components/shared/page-header"
import { EmptyState } from "@/components/shared/empty-state"
import { ConfirmDialog } from "@/components/shared/confirm-dialog"
import { SupplierFormDialog } from "@/components/suppliers/supplier-form-dialog"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Card, CardContent } from "@/components/ui/card"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Skeleton } from "@/components/ui/skeleton"
import { useDeleteSupplier, useSuppliers } from "@/hooks/use-suppliers"
import { useAuth } from "@/hooks/use-auth"
import { getApiErrorMessage } from "@/lib/api"
import { formatCurrency } from "@/lib/format"
import type { Supplier } from "@/types"

export default function SuppliersPage() {
  const { hasRole } = useAuth()
  const canManage = hasRole("admin")
  const canDelete = hasRole("admin")

  const [search, setSearch] = React.useState("")
  const [formOpen, setFormOpen] = React.useState(false)
  const [editing, setEditing] = React.useState<Supplier | null>(null)
  const [deleteTarget, setDeleteTarget] = React.useState<Supplier | null>(null)

  const { data, isLoading } = useSuppliers(search)
  const deleteSupplier = useDeleteSupplier()

  async function confirmDelete() {
    if (!deleteTarget) return
    try {
      await deleteSupplier.mutateAsync(deleteTarget.id)
      toast.success("Supplier deleted")
      setDeleteTarget(null)
    } catch (error) {
      toast.error(getApiErrorMessage(error, "Failed to delete supplier"))
    }
  }

  return (
    <div>
      <PageHeader
        title="Suppliers"
        description="Manage your material suppliers and their outstanding dues"
        actions={
          canManage && (
            <Button
              onClick={() => {
                setEditing(null)
                setFormOpen(true)
              }}
            >
              <Plus className="h-4 w-4" />
              Add Supplier
            </Button>
          )
        }
      />

      <Card className="shadow-sm">
        <CardContent>
          <div className="relative mb-4 max-w-sm">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input placeholder="Search suppliers..." className="pl-8" value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>

          {isLoading ? (
            <Skeleton className="h-96 w-full" />
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Name</TableHead>
                    <TableHead>Mobile</TableHead>
                    <TableHead>Email</TableHead>
                    <TableHead className="text-right">Outstanding Due</TableHead>
                    <TableHead className="w-32 text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data?.items.map((supplier) => (
                    <TableRow key={supplier.id}>
                      <TableCell className="font-medium">
                        <Link href={`/suppliers/${supplier.id}`} className="text-blue-600 hover:underline dark:text-blue-400">
                          {supplier.name}
                        </Link>
                      </TableCell>
                      <TableCell>{supplier.mobile}</TableCell>
                      <TableCell className="text-muted-foreground">{supplier.email || "—"}</TableCell>
                      <TableCell className="text-right">
                        {supplier.previous_due > 0 ? (
                          <span className="font-medium text-destructive">{formatCurrency(supplier.previous_due)}</span>
                        ) : supplier.previous_due < 0 ? (
                          <span className="font-medium text-sky-600 dark:text-sky-400">
                            Credit {formatCurrency(Math.abs(supplier.previous_due))}
                          </span>
                        ) : (
                          <span className="text-muted-foreground">{formatCurrency(0)}</span>
                        )}
                      </TableCell>
                      <TableCell>
                        <div className="flex justify-end gap-1">
                          <Button variant="ghost" size="icon" render={<Link href={`/suppliers/${supplier.id}`} />}>
                            <History className="h-4 w-4" />
                          </Button>
                          {canManage && (
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={() => {
                                setEditing(supplier)
                                setFormOpen(true)
                              }}
                            >
                              <Pencil className="h-4 w-4" />
                            </Button>
                          )}
                          {canDelete && (
                            <Button variant="ghost" size="icon" onClick={() => setDeleteTarget(supplier)}>
                              <Trash2 className="h-4 w-4 text-destructive" />
                            </Button>
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                  {data?.items.length === 0 && (
                    <TableRow>
                      <TableCell colSpan={5}>
                        <EmptyState icon={Truck} title="No suppliers found" description="Add a supplier to start recording purchases." />
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      {canManage && <SupplierFormDialog open={formOpen} onOpenChange={setFormOpen} supplier={editing} />}
      {canDelete && (
        <ConfirmDialog
          open={!!deleteTarget}
          onOpenChange={(open) => !open && setDeleteTarget(null)}
          title="Delete supplier?"
          description={`"${deleteTarget?.name}" will be deactivated and removed from active listings.`}
          confirmLabel="Delete"
          isLoading={deleteSupplier.isPending}
          onConfirm={confirmDelete}
        />
      )}
    </div>
  )
}
