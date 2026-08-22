import { useCountUp } from "@/hooks/useCountUp";
import { formatMoney } from "@/lib/money";
import type { CurrencyCode } from "@/lib/money";

/** Animated money display. Value is still the exact deterministic amount once settled. */
export function AnimatedMoney({
  minor,
  currency,
  className,
}: {
  minor: number;
  currency: CurrencyCode;
  className?: string;
}) {
  const animated = useCountUp(minor);
  return <span className={className}>{formatMoney(Math.round(animated), currency)}</span>;
}

export function AnimatedPercent({
  value,
  decimals = 1,
  className,
}: {
  value: number;
  decimals?: number;
  className?: string;
}) {
  const animated = useCountUp(value);
  const rounded = Number(animated.toFixed(decimals));
  return <span className={className}>{rounded}%</span>;
}

export function AnimatedCount({ value, className }: { value: number; className?: string }) {
  const animated = useCountUp(value);
  return <span className={className}>{Math.round(animated)}</span>;
}
