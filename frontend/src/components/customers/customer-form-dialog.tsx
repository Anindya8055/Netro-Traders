"use client"

import * as React from "react"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { z } from "zod"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form"
import { useCreateCustomer, useUpdateCustomer } from "@/hooks/use-customers"
import { getApiErrorMessage } from "@/lib/api"
import type { Customer } from "@/types"

const customerSchema = z.object({
  name: z.string().min(2, "Customer name is required"),
  mobile: z.string().min(6, "Enter a valid mobile number"),
  previous_due: z.number().min(0, "Must be 0 or more").optional(),
})

type CustomerFormValues = z.infer<typeof customerSchema>

export function CustomerFormDialog({
  open,
  onOpenChange,
  customer,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  customer?: Customer | null
}) {
  const createCustomer = useCreateCustomer()
  const updateCustomer = useUpdateCustomer()
  const isEditing = !!customer

  const form = useForm<CustomerFormValues>({
    resolver: zodResolver(customerSchema),
    defaultValues: { name: "", mobile: "", previous_due: 0 },
  })

  React.useEffect(() => {
    if (open) {
      form.reset({
        name: customer?.name ?? "",
        mobile: customer?.mobile ?? "",
        previous_due: customer?.previous_due ?? 0,
      })
    }
  }, [open, customer, form])

  async function onSubmit(values: CustomerFormValues) {
    try {
      if (isEditing && customer) {
        await updateCustomer.mutateAsync({ id: customer.id, payload: values })
        toast.success("Customer updated")
      } else {
        await createCustomer.mutateAsync(values)
        toast.success("Customer created")
      }
      onOpenChange(false)
    } catch (error) {
      toast.error(getApiErrorMessage(error, "Failed to save customer"))
    }
  }

  const isSubmitting = createCustomer.isPending || updateCustomer.isPending

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>{isEditing ? "Edit Customer" : "Add Customer"}</DialogTitle>
          <DialogDescription>
            {isEditing ? "Update customer details." : "Add a new customer to your directory."}
          </DialogDescription>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
            <FormField
              control={form.control}
              name="name"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Customer Name</FormLabel>
                  <FormControl>
                    <Input {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="mobile"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Phone Number</FormLabel>
                  <FormControl>
                    <Input {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="previous_due"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Outstanding Due</FormLabel>
                  <FormControl>
                    <Input
                      type="number"
                      step="0.01"
                      min="0"
                      {...field}
                      value={field.value ?? ""}
                      onChange={(e) => field.onChange(e.target.valueAsNumber)}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={isSubmitting}>
                {isSubmitting ? "Saving..." : isEditing ? "Save Changes" : "Add Customer"}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  )
}
