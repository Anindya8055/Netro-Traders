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
  FormDescription,
} from "@/components/ui/form"
import { useAuth } from "@/hooks/use-auth"
import { useUpdateProfile } from "@/hooks/use-profile"
import { getApiErrorMessage } from "@/lib/api"

const profileSchema = z
  .object({
    full_name: z.string().min(2, "Full name is required"),
    current_password: z.string().optional(),
    new_password: z.string().optional().or(z.literal("")),
  })
  .refine((data) => !data.new_password || data.new_password.length >= 8, {
    message: "New password must be at least 8 characters",
    path: ["new_password"],
  })
  .refine((data) => !data.new_password || !!data.current_password, {
    message: "Enter your current password to set a new one",
    path: ["current_password"],
  })

type ProfileFormValues = z.infer<typeof profileSchema>

export function EditProfileDialog({
  open,
  onOpenChange,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  const { user } = useAuth()
  const updateProfile = useUpdateProfile()

  const form = useForm<ProfileFormValues>({
    resolver: zodResolver(profileSchema),
    defaultValues: { full_name: "", current_password: "", new_password: "" },
  })

  React.useEffect(() => {
    if (open) {
      form.reset({ full_name: user?.full_name ?? "", current_password: "", new_password: "" })
    }
  }, [open, user, form])

  async function onSubmit(values: ProfileFormValues) {
    try {
      await updateProfile.mutateAsync({
        full_name: values.full_name,
        current_password: values.new_password ? values.current_password : undefined,
        password: values.new_password || undefined,
      })
      toast.success("Profile updated")
      onOpenChange(false)
    } catch (error) {
      toast.error(getApiErrorMessage(error, "Failed to update profile"))
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Edit Profile</DialogTitle>
          <DialogDescription>Update your name or change your password.</DialogDescription>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
            <FormField
              control={form.control}
              name="full_name"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Full Name</FormLabel>
                  <FormControl>
                    <Input {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <div className="rounded-lg border border-border p-3">
              <p className="mb-3 text-xs font-medium text-muted-foreground">Change Password (optional)</p>
              <div className="space-y-3">
                <FormField
                  control={form.control}
                  name="current_password"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Current Password</FormLabel>
                      <FormControl>
                        <Input type="password" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="new_password"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>New Password</FormLabel>
                      <FormControl>
                        <Input type="password" {...field} />
                      </FormControl>
                      <FormDescription>Leave blank to keep your current password.</FormDescription>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={updateProfile.isPending}>
                {updateProfile.isPending ? "Saving..." : "Save Changes"}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  )
}
