import { useState } from "react";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useAllCategories, useCategoryMutations } from "@/hooks/useCategories";

const ADD_NEW = "__add_new__";

export function CategoryPicker({
  trackerId,
  value,
  onChange,
  className,
  label = "Category",
}: {
  trackerId: string;
  value: string;
  onChange: (category: string) => void;
  className?: string;
  label?: string;
}) {
  const { categories } = useAllCategories(trackerId);
  const { createCategory } = useCategoryMutations(trackerId);
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState("");

  const options = categories.includes(value) ? categories : [value, ...categories];

  async function submitNew() {
    const trimmed = name.trim();
    if (!trimmed) return;
    await createCategory(trimmed);
    onChange(trimmed);
    setName("");
    setAdding(false);
  }

  if (adding) {
    return (
      <div className={`flex flex-wrap gap-2 ${className ?? ""}`}>
        <Input
          autoFocus
          value={name}
          placeholder="New category name"
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              void submitNew();
            }
          }}
        />
        <Button type="button" onClick={submitNew} disabled={!name.trim()}>
          Add
        </Button>
        <Button type="button" variant="ghost" onClick={() => setAdding(false)}>
          Cancel
        </Button>
      </div>
    );
  }

  return (
    <Select
      value={value}
      onValueChange={(next) => (next === ADD_NEW ? setAdding(true) : onChange(next))}
    >
      <SelectTrigger aria-label={label} className={`w-full min-w-0 ${className ?? ""}`}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {options.map((c) => (
          <SelectItem key={c} value={c}>
            {c}
          </SelectItem>
        ))}
        <SelectItem value={ADD_NEW}>
          <span className="flex items-center gap-1">
            <Plus className="size-3.5" /> Add new category
          </span>
        </SelectItem>
      </SelectContent>
    </Select>
  );
}
