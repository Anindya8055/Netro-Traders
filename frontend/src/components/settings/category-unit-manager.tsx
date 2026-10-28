"use client"

import * as React from "react"
import { Plus, Trash2 } from "lucide-react"
import { toast } from "sonner"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { useCategories, useCreateCategory, useDeleteCategory } from "@/hooks/use-categories"
import { useCreateUnit, useUnits } from "@/hooks/use-units"
import { getApiErrorMessage } from "@/lib/api"

export function CategoryManager() {
  const { data: categories } = useCategories()
  const createCategory = useCreateCategory()
  const deleteCategory = useDeleteCategory()
  const [name, setName] = React.useState("")

  async function handleAdd() {
    if (!name.trim()) return
    try {
      await createCategory.mutateAsync({ name: name.trim() })
      setName("")
      toast.success("Category added")
    } catch (error) {
      toast.error(getApiErrorMessage(error, "Failed to add category"))
    }
  }

  async function handleDelete(id: number) {
    try {
      await deleteCategory.mutateAsync(id)
      toast.success("Category deleted")
    } catch (error) {
      toast.error(getApiErrorMessage(error, "Failed to delete category"))
    }
  }

  return (
    <Card className="shadow-sm">
      <CardHeader>
        <CardTitle className="text-base">Product Categories</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex gap-2">
          <Input placeholder="New category name" value={name} onChange={(e) => setName(e.target.value)} />
          <Button onClick={handleAdd} disabled={createCategory.isPending}>
            <Plus className="h-4 w-4" />
            Add
          </Button>
        </div>
        <div className="flex flex-wrap gap-2">
          {categories?.map((category) => (
            <Badge key={category.id} variant="outline" className="gap-1.5 py-1 pl-3 pr-1.5">
              {category.name}
              {!category.is_default && (
                <button
                  type="button"
                  onClick={() => handleDelete(category.id)}
                  className="rounded-full p-0.5 hover:bg-destructive/10"
                >
                  <Trash2 className="h-3 w-3 text-destructive" />
                </button>
              )}
            </Badge>
          ))}
        </div>
      </CardContent>
    </Card>
  )
}

export function UnitManager() {
  const { data: units } = useUnits()
  const createUnit = useCreateUnit()
  const [name, setName] = React.useState("")
  const [abbreviation, setAbbreviation] = React.useState("")

  async function handleAdd() {
    if (!name.trim() || !abbreviation.trim()) return
    try {
      await createUnit.mutateAsync({ name: name.trim(), abbreviation: abbreviation.trim() })
      setName("")
      setAbbreviation("")
      toast.success("Unit added")
    } catch (error) {
      toast.error(getApiErrorMessage(error, "Failed to add unit"))
    }
  }

  return (
    <Card className="shadow-sm">
      <CardHeader>
        <CardTitle className="text-base">Units</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex gap-2">
          <Input placeholder="Name (e.g. Cubic Feet)" value={name} onChange={(e) => setName(e.target.value)} />
          <Input
            placeholder="Abbr. (e.g. cft)"
            className="w-28"
            value={abbreviation}
            onChange={(e) => setAbbreviation(e.target.value)}
          />
          <Button onClick={handleAdd} disabled={createUnit.isPending}>
            <Plus className="h-4 w-4" />
            Add
          </Button>
        </div>
        <div className="flex flex-wrap gap-2">
          {units?.map((unit) => (
            <Badge key={unit.id} variant="outline">
              {unit.name} ({unit.abbreviation})
            </Badge>
          ))}
        </div>
      </CardContent>
    </Card>
  )
}
