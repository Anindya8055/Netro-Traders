"use client"

import * as React from "react"
import Link from "next/link"
import { Plus, Search, Pencil, Trash2, History, Users } from "lucide-react"
import { toast } from "sonner"

import { PageHeader } from "@/components/shared/page-header"
import { EmptyState } from "@/components/shared/empty-state"
import { ConfirmDialog } from "@/components/shared/confirm-dialog"
import { CustomerFormDialog } from "@/components/customers/customer-form-dialog"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent } from "@/components/ui/card"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Skeleton } from "@/components/ui/skeleton"
import { useCustomers, useDeleteCustomer } from "@/hooks/use-customers"
import { useAuth } from "@/hooks/use-auth"
import { getApiErrorMessage } from "@/lib/api"
import { formatCurrency } from "@/lib/format"
import type { Customer } from "@/types"

export default function CustomersPage() {
  const { hasRole } = useAuth()
  const canManage = hasRole("admin")

  const [search, setSearch] = React.useState("")
  const [formOpen, setFormOpen] = React.useState(false)
  const [editing, setEditing] = React.useState<Customer | null>(null)
  const [deleteTarget, setDeleteTarget] = React.useState<Customer | null>(null)

  const { data, isLoading } = useCustomers(search)
  const deleteCustomer = useDeleteCustomer()

  async function confirmDelete() {
    if (!deleteTarget) return
    try {
      await deleteCustomer.mutateAsync(deleteTarget.id)
      toast.success("Customer deleted")
      setDeleteTarget(null)
    } catch (error) {
      toast.error(getApiErrorMessage(error, "Failed to delete customer"))
    }
  }

  return (
    <div>
      <PageHeader
        title="Customers"
        description="Customer records, purchase history and outstanding dues"
        actions={
          canManage && (
            <Button
              onClick={() => {
                setEditing(null)
                setFormOpen(true)
              }}
            >
              <Plus className="h-4 w-4" />
              Add Customer
            </Button>
          )
        }
      />

      <Card className="shadow-sm">
        <CardContent>
          <div className="relative mb-4 max-w-sm">
            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              placeholder="Search by name or phone number..."
              className="pl-8"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>

          {isLoading ? (
            <Skeleton className="h-96 w-full" />
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Name</TableHead>
                    <TableHead>Phone Number</TableHead>
                    <TableHead className="text-right">Outstanding Due</TableHead>
                    <TableHead className="w-32 text-right">Actions</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data?.items.map((customer) => (
                    <TableRow key={customer.id}>
                      <TableCell className="font-medium">
                        <Link href={`/customers/${customer.id}`} className="text-blue-600 hover:underline dark:text-blue-400">
                          {customer.name}
                        </Link>
                      </TableCell>
                      <TableCell>{customer.mobile}</TableCell>
                      <TableCell className="text-right">
                        {customer.previous_due > 0 ? (
                          <Badge variant="destructive">{formatCurrency(customer.previous_due)}</Badge>
                        ) : (
                          <span className="text-muted-foreground">{formatCurrency(0)}</span>
                        )}
                      </TableCell>
                      <TableCell>
                        <div className="flex justify-end gap-1">
                          <Button variant="ghost" size="sm" render={<Link href={`/customers/${customer.id}`} />}>
                            <History className="h-4 w-4" />
                            History
                          </Button>
                          {canManage && (
                            <>
                              <Button
                                variant="ghost"
                                size="icon"
                                onClick={() => {
                                  setEditing(customer)
                                  setFormOpen(true)
                                }}
                              >
                                <Pencil className="h-4 w-4" />
                              </Button>
                              <Button variant="ghost" size="icon" onClick={() => setDeleteTarget(customer)}>
                                <Trash2 className="h-4 w-4 text-destructive" />
                              </Button>
                            </>
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                  {data?.items.length === 0 && (
                    <TableRow>
                      <TableCell colSpan={4}>
                        <EmptyState
                          icon={Users}
                          title="No customers found"
                          description="Customers are added automatically when you record a sale with their name and phone."
                        />
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      {canManage && (
        <>
          <CustomerFormDialog open={formOpen} onOpenChange={setFormOpen} customer={editing} />
          <ConfirmDialog
            open={!!deleteTarget}
            onOpenChange={(open) => !open && setDeleteTarget(null)}
            title="Delete customer?"
            description={`"${deleteTarget?.name}" will be deactivated and removed from active listings.`}
            confirmLabel="Delete"
            isLoading={deleteCustomer.isPending}
            onConfirm={confirmDelete}
          />
        </>
      )}
    </div>
  )
}
