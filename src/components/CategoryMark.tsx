import { categoryAppearance } from "@/lib/category-appearance";

export function CategoryMark({ category }: { category: string }) {
  const [Icon, color] = categoryAppearance(category);
  return (
    <span
      aria-hidden="true"
      className="grid size-9 shrink-0 place-items-center rounded-lg text-primary"
      style={{ backgroundColor: `color-mix(in srgb, ${color} 19%, white)` }}
    >
      <Icon size={16} strokeWidth={1.8} />
    </span>
  );
}
