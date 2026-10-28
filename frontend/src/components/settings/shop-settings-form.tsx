"use client"

import * as React from "react"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { z } from "zod"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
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
import { useSettings, useUpdateSettings } from "@/hooks/use-settings"
import { getApiErrorMessage } from "@/lib/api"

const CURRENCIES = [
  { code: "BDT", label: "BDT — Bangladeshi Taka (৳)" },
  { code: "USD", label: "USD — US Dollar ($)" },
  { code: "EUR", label: "EUR — Euro (€)" },
  { code: "GBP", label: "GBP — British Pound (£)" },
  { code: "INR", label: "INR — Indian Rupee (₹)" },
  { code: "PKR", label: "PKR — Pakistani Rupee (₨)" },
  { code: "AED", label: "AED — UAE Dirham (د.إ)" },
  { code: "SAR", label: "SAR — Saudi Riyal (﷼)" },
  { code: "MYR", label: "MYR — Malaysian Ringgit (RM)" },
  { code: "SGD", label: "SGD — Singapore Dollar (S$)" },
  { code: "AUD", label: "AUD — Australian Dollar (A$)" },
  { code: "CAD", label: "CAD — Canadian Dollar (C$)" },
  { code: "JPY", label: "JPY — Japanese Yen (¥)" },
  { code: "CNY", label: "CNY — Chinese Yuan (¥)" },
]

const settingsSchema = z.object({
  shop_name: z.string().min(2, "Shop name is required"),
  address: z.string().optional(),
  phone: z.string().optional(),
  email: z.string().email("Enter a valid email").optional().or(z.literal("")),
  tax_rate: z.number().min(0).max(100),
  currency: z.enum(CURRENCIES.map((c) => c.code) as [string, ...string[]]),
  invoice_footer: z.string().optional(),
})

type SettingsFormValues = z.infer<typeof settingsSchema>

export function ShopSettingsForm() {
  const { data: settings } = useSettings()
  const updateSettings = useUpdateSettings()

  const form = useForm<SettingsFormValues>({
    resolver: zodResolver(settingsSchema),
    defaultValues: {
      shop_name: "",
      address: "",
      phone: "",
      email: "",
      tax_rate: 0,
      currency: "BDT",
      invoice_footer: "",
    },
  })

  React.useEffect(() => {
    if (settings) {
      form.reset({
        shop_name: settings.shop_name,
        address: settings.address ?? "",
        phone: settings.phone ?? "",
        email: settings.email ?? "",
        tax_rate: settings.tax_rate,
        currency: CURRENCIES.some((c) => c.code === settings.currency) ? settings.currency : "BDT",
        invoice_footer: settings.invoice_footer ?? "",
      })
    }
  }, [settings, form])

  async function onSubmit(values: SettingsFormValues) {
    try {
      await updateSettings.mutateAsync({ ...values, email: values.email || undefined })
      toast.success("Settings updated")
    } catch (error) {
      toast.error(getApiErrorMessage(error, "Failed to update settings"))
    }
  }

  return (
    <Card className="shadow-sm">
      <CardHeader>
        <CardTitle className="text-base">Shop Information</CardTitle>
      </CardHeader>
      <CardContent>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <FormField
              control={form.control}
              name="shop_name"
              render={({ field }) => (
                <FormItem className="sm:col-span-2">
                  <FormLabel>Shop Name</FormLabel>
                  <FormControl>
                    <Input {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="address"
              render={({ field }) => (
                <FormItem className="sm:col-span-2">
                  <FormLabel>Address</FormLabel>
                  <FormControl>
                    <Input {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="phone"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Phone</FormLabel>
                  <FormControl>
                    <Input {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="email"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Email</FormLabel>
                  <FormControl>
                    <Input type="email" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="tax_rate"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Tax Rate (%)</FormLabel>
                  <FormControl>
                    <Input
                      type="number"
                      min="0"
                      max="100"
                      step="0.01"
                      {...field}
                      value={field.value ?? ""}
                      onChange={(e) => field.onChange(e.target.valueAsNumber)}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="currency"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Currency</FormLabel>
                  <Select
                    items={CURRENCIES.map((c) => ({ value: c.code, label: c.label }))}
                    value={field.value}
                    onValueChange={field.onChange}
                  >
                    <FormControl>
                      <SelectTrigger className="w-full">
                        <SelectValue placeholder="Select currency" />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      {CURRENCIES.map((c) => (
                        <SelectItem key={c.code} value={c.code}>
                          {c.label}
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
              name="invoice_footer"
              render={({ field }) => (
                <FormItem className="sm:col-span-2">
                  <FormLabel>Invoice Footer</FormLabel>
                  <FormControl>
                    <Textarea rows={2} placeholder="Thank you for your business!" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <div className="sm:col-span-2">
              <Button type="submit" disabled={updateSettings.isPending}>
                {updateSettings.isPending ? "Saving..." : "Save Settings"}
              </Button>
            </div>
          </form>
        </Form>
      </CardContent>
    </Card>
  )
}
