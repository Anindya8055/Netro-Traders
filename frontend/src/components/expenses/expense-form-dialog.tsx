"use client"

import * as React from "react"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { z } from "zod"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Checkbox } from "@/components/ui/checkbox"
import { useCreateExpense, useUpdateExpense } from "@/hooks/use-expenses"
import { usePettyCashBalance } from "@/hooks/use-petty-cash"
import { getApiErrorMessage } from "@/lib/api"
import { formatCurrency } from "@/lib/format"
import type { Expense, PaymentMethod } from "@/types"

const PAYMENT_METHODS: { value: PaymentMethod; label: string }[] = [
  { value: "cash", label: "Cash" },
  { value: "card", label: "Card" },
  { value: "mobile_banking", label: "Mobile Banking" },
  { value: "bank_transfer", label: "Bank Transfer" },
  { value: "cheque", label: "Cheque" },
]

export type ExpensePeriod = "daily" | "monthly" | "yearly"

// Each period only accepts its own set of categories — a daily van/labor
// cost can't be logged as a monthly bill and vice versa.
export const EXPENSE_CATEGORIES: Record<ExpensePeriod, string[]> = {
  daily: ["Labor Cost", "Van Fee", "Breakfast", "Fuel", "Others"],
  monthly: ["Employee Salary", "Current Bill", "Apartment Bill", "Others"],
  yearly: ["Annual License", "Insurance", "Equipment Purchase", "Others"],
}

export const EXPENSE_PERIOD_LABELS: Record<ExpensePeriod, string> = {
  daily: "Daily",
  monthly: "Monthly",
  yearly: "Yearly",
}

function today(): string {
  return new Date().toISOString().slice(0, 10)
}

const OTHERS = "Others"

const expenseSchema = z
  .object({
    category: z.string().min(1, "Category is required"),
    custom_category: z.string().optional(),
    amount: z.number({ error: "Enter a valid amount" }).min(0.01, "Must be greater than 0"),
    payment_method: z.enum(["cash", "card", "mobile_banking", "bank_transfer", "cheque"]),
    funded_by_petty_cash: z.boolean(),
    expense_date: z.string().min(1, "Date is required"),
    notes: z.string().optional(),
  })
  .refine((v) => v.category !== OTHERS || (v.custom_category ?? "").trim().length > 0, {
    message: "Enter a name for this expense",
    path: ["custom_category"],
  })

type ExpenseFormValues = z.infer<typeof expenseSchema>

export function ExpenseFormDialog({
  open,
  onOpenChange,
  expense,
  period,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  expense?: Expense | null
  /** Which period this expense belongs to — determines the allowed categories. */
  period: ExpensePeriod
}) {
  const createExpense = useCreateExpense()
  const updateExpense = useUpdateExpense()
  const { data: pettyCashBalance } = usePettyCashBalance()
  const isEditing = !!expense
  const categories = EXPENSE_CATEGORIES[period]
  const categoryItems = categories.map((c) => ({ value: c, label: c }))

  const form = useForm<ExpenseFormValues>({
    resolver: zodResolver(expenseSchema),
    defaultValues: {
      category: "",
      custom_category: "",
      amount: 0,
      payment_method: "cash",
      funded_by_petty_cash: false,
      expense_date: today(),
      notes: "",
    },
  })

  React.useEffect(() => {
    if (open) {
      // An existing expense's category might be a custom name typed under
      // "Others" (not one of the presets) — reopen it the same way: the
      // dropdown shows "Others" and the real name goes in the text field.
      const isCustom = !!expense && !categories.includes(expense.category)
      form.reset({
        category: isCustom ? OTHERS : (expense?.category ?? ""),
        custom_category: isCustom ? expense!.category : "",
        amount: expense?.amount ?? 0,
        payment_method: expense?.payment_method ?? "cash",
        funded_by_petty_cash: expense?.funded_by_petty_cash ?? false,
        expense_date: expense?.expense_date ?? today(),
        notes: expense?.notes ?? "",
      })
    }
  }, [open, expense, form, categories])

  const categoryValue = form.watch("category")

  async function onSubmit(values: ExpenseFormValues) {
    const { custom_category, ...rest } = values
    const payload = {
      ...rest,
      category: values.category === OTHERS ? custom_category!.trim() : values.category,
      period_type: period,
      notes: values.notes || undefined,
    }
    try {
      if (isEditing && expense) {
        await updateExpense.mutateAsync({ id: expense.id, payload })
        toast.success("Expense updated")
      } else {
        await createExpense.mutateAsync(payload)
        toast.success("Expense recorded")
      }
      onOpenChange(false)
    } catch (error) {
      toast.error(getApiErrorMessage(error, "Failed to save expense"))
    }
  }

  const isSubmitting = createExpense.isPending || updateExpense.isPending

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>{isEditing ? "Edit Expense" : `Add ${EXPENSE_PERIOD_LABELS[period]} Expense`}</DialogTitle>
          <DialogDescription>
            {isEditing
              ? "Update this expense entry."
              : `Record a new ${period} business expense.`}
          </DialogDescription>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <FormField
              control={form.control}
              name="category"
              render={({ field }) => (
                <FormItem className="sm:col-span-2">
                  <FormLabel>Category</FormLabel>
                  <Select items={categoryItems} value={field.value || undefined} onValueChange={field.onChange}>
                    <FormControl>
                      <SelectTrigger className="w-full">
                        <SelectValue placeholder="Select category" />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      {categories.map((c) => (
                        <SelectItem key={c} value={c}>
                          {c}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )}
            />
            {categoryValue === OTHERS && (
              <FormField
                control={form.control}
                name="custom_category"
                render={({ field }) => (
                  <FormItem className="sm:col-span-2">
                    <FormLabel>Expense Name</FormLabel>
                    <FormControl>
                      <Input placeholder="e.g. Tea for guests" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            )}
            <FormField
              control={form.control}
              name="amount"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Amount</FormLabel>
                  <FormControl>
                    <Input
                      type="number"
                      step="0.01"
                      min="0"
                      {...field}
                      value={field.value ?? ""}
                      onFocus={(e) => e.target.select()}
                      onChange={(e) => field.onChange(e.target.valueAsNumber)}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="payment_method"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Payment Method</FormLabel>
                  <Select items={PAYMENT_METHODS} value={field.value} onValueChange={field.onChange}>
                    <FormControl>
                      <SelectTrigger className="w-full">
                        <SelectValue placeholder="Select method" />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      {PAYMENT_METHODS.map((m) => (
                        <SelectItem key={m.value} value={m.value}>
                          {m.label}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="expense_date"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Date</FormLabel>
                  <FormControl>
                    <Input type="date" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="notes"
              render={({ field }) => (
                <FormItem className="sm:col-span-2">
                  <FormLabel>Notes</FormLabel>
                  <FormControl>
                    <Textarea rows={3} placeholder="Optional" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="funded_by_petty_cash"
              render={({ field }) => (
                <FormItem className="sm:col-span-2">
                  <div className="flex items-center gap-2">
                    <FormControl>
                      <Checkbox checked={field.value} onCheckedChange={(v) => field.onChange(v === true)} />
                    </FormControl>
                    <FormLabel className="cursor-pointer font-normal">
                      Paid from petty cash (Remaining Amount)
                    </FormLabel>
                  </div>
                  <p className="pl-6 text-xs text-muted-foreground">
                    Already-handed-out money, e.g. an advance for daily snacks — draws down Remaining Amount
                    instead of Cash in Hand.
                    {pettyCashBalance !== undefined && (
                      <> Currently available: <span className="money">{formatCurrency(pettyCashBalance)}</span>.</>
                    )}
                  </p>
                  <FormMessage />
                </FormItem>
              )}
            />
            <DialogFooter className="sm:col-span-2">
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={isSubmitting}>
                {isSubmitting ? "Saving..." : isEditing ? "Save Changes" : "Add Expense"}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  )
}
