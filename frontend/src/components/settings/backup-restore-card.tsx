"use client"

import * as React from "react"
import { Download, Upload } from "lucide-react"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { ConfirmDialog } from "@/components/shared/confirm-dialog"
import { api, API_URL, getApiErrorMessage } from "@/lib/api"

export function BackupRestoreCard() {
  const [file, setFile] = React.useState<File | null>(null)
  const [confirmOpen, setConfirmOpen] = React.useState(false)
  const [isRestoring, setIsRestoring] = React.useState(false)

  async function handleRestore() {
    if (!file) return
    setIsRestoring(true)
    try {
      const formData = new FormData()
      formData.append("file", file)
      formData.append("confirm", "RESTORE")
      await api.post("/settings/restore", formData, {
        headers: { "Content-Type": "multipart/form-data" },
      })
      toast.success("Database restored successfully")
      setFile(null)
      setConfirmOpen(false)
    } catch (error) {
      toast.error(getApiErrorMessage(error, "Restore failed"))
    } finally {
      setIsRestoring(false)
    }
  }

  return (
    <Card className="shadow-sm">
      <CardHeader>
        <CardTitle className="text-base">Backup & Restore</CardTitle>
        <CardDescription>Download a full database backup, or restore from a previous backup file.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div>
          <Button variant="outline" render={<a href={`${API_URL}/settings/backup`} target="_blank" rel="noopener noreferrer" />}>
            <Download className="h-4 w-4" />
            Download Backup
          </Button>
        </div>

        <div className="space-y-1.5 border-t border-border pt-4">
          <Label>Restore from Backup</Label>
          <p className="text-xs text-muted-foreground">
            This will overwrite the current database. This action cannot be undone.
          </p>
          <div className="flex gap-2">
            <Input type="file" accept=".sql" onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
            <Button variant="destructive" disabled={!file} onClick={() => setConfirmOpen(true)}>
              <Upload className="h-4 w-4" />
              Restore
            </Button>
          </div>
        </div>
      </CardContent>

      <ConfirmDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        title="Restore database from backup?"
        description={`This will permanently overwrite all current data with the contents of "${file?.name}". This cannot be undone.`}
        confirmLabel="Restore Database"
        isLoading={isRestoring}
        onConfirm={handleRestore}
      />
    </Card>
  )
}
