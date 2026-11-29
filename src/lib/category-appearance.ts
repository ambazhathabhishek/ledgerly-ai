import {
  Banknote,
  BookOpen,
  Car,
  CirclePlus,
  Clapperboard,
  Gift,
  HeartPulse,
  House,
  Plane,
  Scissors,
  ShoppingBag,
  ShoppingBasket,
  Tag,
  Utensils,
  Zap,
  type LucideIcon,
} from "lucide-react";

const styles: Record<string, [LucideIcon, string]> = {
  "Food & Dining": [Utensils, "#9b694f"],
  Groceries: [ShoppingBasket, "#477b80"],
  Transport: [Car, "#667d9e"],
  Shopping: [ShoppingBag, "#8d6475"],
  "Bills & Utilities": [Zap, "#a48957"],
  "Rent & Housing": [House, "#294360"],
  Health: [HeartPulse, "#a45c60"],
  Entertainment: [Clapperboard, "#74688f"],
  Travel: [Plane, "#5e86a7"],
  Education: [BookOpen, "#527c69"],
  "Personal Care": [Scissors, "#9d777e"],
  "Gifts & Donations": [Gift, "#ad8257"],
  "Fees & Charges": [Banknote, "#657883"],
  Other: [CirclePlus, "#8799b2"],
};

const customColors = ["#6e839e", "#739482", "#8799b2", "#8c7292", "#668e91"];

export function categoryAppearance(category: string): [LucideIcon, string] {
  const predefined = Object.hasOwn(styles, category) ? styles[category] : undefined;
  if (predefined) return predefined;
  const hash = Array.from(category).reduce(
    (value, char) => (value * 31 + char.charCodeAt(0)) >>> 0,
    0,
  );
  return [Tag, customColors[hash % customColors.length]!];
}
