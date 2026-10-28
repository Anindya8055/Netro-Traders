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
import { useCreateInvestment, useUpdateInvestment } from "@/hooks/use-investments"
import { getApiErrorMessage } from "@/lib/api"
import type { Investment } from "@/types"

export const INVESTMENT_TYPE_LABELS: Record<string, string> = {
  investor: "Investor",
  bank_loan: "Bank Loan",
  others: "Others",
}

const LOAN_TYPE_OTHERS = "Others"
const LOAN_TYPES = ["Term Loan", "Overdraft", "Working Capital Loan", LOAN_TYPE_OTHERS]

function today(): string {
  return new Date().toISOString().slice(0, 10)
}

const investmentSchema = z
  .object({
    type: z.string().min(1, "Type is required"),
    source_name: z.string().min(1, "Source name is required"),
    phone: z.string().optional(),
    loan_type: z.string().optional(),
    custom_loan_type: z.string().optional(),
    amount: z.number({ error: "Enter a valid amount" }).min(0.01, "Must be greater than 0"),
    interest_rate: z.number().min(0, "Cannot be negative").optional(),
    investment_date: z.string().min(1, "Date is required"),
    notes: z.string().optional(),
  })
  .refine((v) => v.type !== "investor" || (v.phone ?? "").trim().length > 0, {
    message: "Phone number is required",
    path: ["phone"],
  })
  .refine((v) => v.type !== "bank_loan" || v.loan_type !== LOAN_TYPE_OTHERS || (v.custom_loan_type ?? "").trim().length > 0, {
    message: "Enter a name for this loan type",
    path: ["custom_loan_type"],
  })

type InvestmentFormValues = z.infer<typeof investmentSchema>

export function InvestmentFormDialog({
  open,
  onOpenChange,
  investment,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  investment?: Investment | null
}) {
  const createInvestment = useCreateInvestment()
  const updateInvestment = useUpdateInvestment()
  const isEditing = !!investment

  const form = useForm<InvestmentFormValues>({
    resolver: zodResolver(investmentSchema),
    defaultValues: {
      type: "investor",
      source_name: "",
      phone: "",
      loan_type: "",
      custom_loan_type: "",
      amount: 0,
      interest_rate: undefined,
      investment_date: today(),
      notes: "",
    },
  })

  const type = form.watch("type")
  const loanType = form.watch("loan_type")

  React.useEffect(() => {
    if (open) {
      const isCustomLoanType = !!investment?.loan_type && !LOAN_TYPES.includes(investment.loan_type)
      form.reset({
        type: investment?.type ?? "investor",
        source_name: investment?.source_name ?? "",
        phone: investment?.investor_phone ?? "",
        loan_type: isCustomLoanType ? LOAN_TYPE_OTHERS : (investment?.loan_type ?? ""),
        custom_loan_type: isCustomLoanType ? investment!.loan_type! : "",
        amount: investment?.amount ?? 0,
        interest_rate: investment?.interest_rate ?? undefined,
        investment_date: investment?.investment_date ?? today(),
        notes: investment?.notes ?? "",
      })
    }
  }, [open, investment, form])

  async function onSubmit(values: InvestmentFormValues) {
    const { custom_loan_type, ...rest } = values
    const payload = {
      ...rest,
      interest_rate: values.type === "bank_loan" ? values.interest_rate ?? null : null,
      phone: values.type === "investor" ? values.phone : undefined,
      loan_type:
        values.type === "bank_loan"
          ? values.loan_type === LOAN_TYPE_OTHERS
            ? custom_loan_type?.trim()
            : values.loan_type
          : undefined,
      notes: values.notes || undefined,
    }
    try {
      if (isEditing && investment) {
        await updateInvestment.mutateAsync({ id: investment.id, payload })
        toast.success("Investment updated")
      } else {
        await createInvestment.mutateAsync(payload)
        toast.success("Investment recorded")
      }
      onOpenChange(false)
    } catch (error) {
      toast.error(getApiErrorMessage(error, "Failed to save investment"))
    }
  }

  const isSubmitting = createInvestment.isPending || updateInvestment.isPending

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>{isEditing ? "Edit Investment" : "Add Investment"}</DialogTitle>
          <DialogDescription>
            {isEditing
              ? "Update this investment entry."
              : "Record money invested by an investor, or a loan taken from a bank."}
          </DialogDescription>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <FormField
              control={form.control}
              name="type"
              render={({ field }) => (
                <FormItem className="sm:col-span-2">
                  <FormLabel>Type</FormLabel>
                  <Select
                    items={[
                      { value: "investor", label: "Investor" },
                      { value: "bank_loan", label: "Bank Loan" },
                      { value: "others", label: "Others" },
                    ]}
                    value={field.value || undefined}
                    onValueChange={field.onChange}
                  >
                    <FormControl>
                      <SelectTrigger className="w-full">
                        <SelectValue placeholder="Select type" />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      <SelectItem value="investor">Investor</SelectItem>
                      <SelectItem value="bank_loan">Bank Loan</SelectItem>
                      <SelectItem value="others">Others</SelectItem>
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="source_name"
              render={({ field }) => (
                <FormItem className="sm:col-span-2">
                  <FormLabel>
                    {type === "bank_loan" ? "Bank Name" : type === "others" ? "Name / Description" : "Investor Name"}
                  </FormLabel>
                  <FormControl>
                    <Input
                      placeholder={
                        type === "bank_loan"
                          ? "e.g. Bengal Bank Ltd."
                          : type === "others"
                            ? "e.g. Apartment advance, Office laptop"
                            : "e.g. Rahim Uddin"
                      }
                      {...field}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            {type === "investor" && (
              <FormField
                control={form.control}
                name="phone"
                render={({ field }) => (
                  <FormItem className="sm:col-span-2">
                    <FormLabel>Phone Number</FormLabel>
                    <FormControl>
                      <Input placeholder="e.g. 01712345678" {...field} />
                    </FormControl>
                    <p className="text-xs text-muted-foreground">
                      Links every contribution and withdrawal from this number to the same account.
                    </p>
                    <FormMessage />
                  </FormItem>
                )}
              />
            )}
            {type === "bank_loan" && (
              <FormField
                control={form.control}
                name="loan_type"
                render={({ field }) => (
                  <FormItem className="sm:col-span-2">
                    <FormLabel>Loan Type</FormLabel>
                    <Select
                      items={LOAN_TYPES.map((t) => ({ value: t, label: t }))}
                      value={field.value || undefined}
                      onValueChange={field.onChange}
                    >
                      <FormControl>
                        <SelectTrigger className="w-full">
                          <SelectValue placeholder="Select loan type" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        {LOAN_TYPES.map((t) => (
                          <SelectItem key={t} value={t}>
                            {t}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />
            )}
            {type === "bank_loan" && loanType === LOAN_TYPE_OTHERS && (
              <FormField
                control={form.control}
                name="custom_loan_type"
                render={({ field }) => (
                  <FormItem className="sm:col-span-2">
                    <FormLabel>Loan Type Name</FormLabel>
                    <FormControl>
                      <Input placeholder="e.g. Equipment Financing" {...field} />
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
              name="investment_date"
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
            {type === "bank_loan" && (
              <FormField
                control={form.control}
                name="interest_rate"
                render={({ field }) => (
                  <FormItem className="sm:col-span-2">
                    <FormLabel>Interest Rate (%)</FormLabel>
                    <FormControl>
                      <Input
                        type="number"
                        step="0.01"
                        min="0"
                        placeholder="Optional"
                        {...field}
                        value={field.value ?? ""}
                        onFocus={(e) => e.target.select()}
                        onChange={(e) =>
                          field.onChange(Number.isNaN(e.target.valueAsNumber) ? undefined : e.target.valueAsNumber)
                        }
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            )}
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
            <DialogFooter className="sm:col-span-2">
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={isSubmitting}>
                {isSubmitting ? "Saving..." : isEditing ? "Save Changes" : "Add Investment"}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  )
}
