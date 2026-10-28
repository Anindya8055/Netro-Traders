"use client"

import { PageHeader } from "@/components/shared/page-header"
import { RequireRole } from "@/components/shared/require-role"
import { ShopSettingsForm } from "@/components/settings/shop-settings-form"
import { CategoryManager, UnitManager } from "@/components/settings/category-unit-manager"
import { BackupRestoreCard } from "@/components/settings/backup-restore-card"

export default function SettingsPage() {
  return (
    <RequireRole roles={["admin"]}>
      <div>
        <PageHeader title="Settings" description="Shop information, catalog configuration and data management" />
        <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
          <ShopSettingsForm />
          <div className="space-y-4">
            <CategoryManager />
            <UnitManager />
          </div>
        </div>
        <div className="mt-4">
          <BackupRestoreCard />
        </div>
      </div>
    </RequireRole>
  )
}
