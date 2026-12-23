import { RadioGroup as RadioGroupPrimitive } from "radix-ui";
import type { ReactNode } from "react";
import { cn } from "../../lib/utils";

/** A radio group drawn as a segmented control: arrow keys move and select, as in any radio group. */
export function Segmented<T extends string>({
  label,
  value,
  options,
  onChange,
  name,
  disabled,
  size = "default",
  className,
}: {
  label: string;
  value: T;
  options: { value: T; label: string; title?: string; count?: number; icon?: ReactNode; badge?: ReactNode }[];
  onChange: (value: T) => void;
  name?: string;
  disabled?: boolean;
  size?: "sm" | "default";
  className?: string;
}) {
  return (
    <RadioGroupPrimitive.Root
      aria-label={label}
      name={name}
      value={value}
      disabled={disabled}
      orientation="horizontal"
      onValueChange={(next) => onChange(next as T)}
      className={cn("inline-flex gap-0.5 rounded-[9px] bg-sunken p-[3px] ring-1 ring-inset ring-border", className)}
    >
      {options.map((option) => (
        <RadioGroupPrimitive.Item
          key={option.value}
          value={option.value}
          title={option.title}
          className={cn(
            "inline-flex items-center gap-2 rounded-[7px] px-3 text-ui font-medium text-muted-foreground transition-[color,background-color,box-shadow] duration-150 hover:text-foreground disabled:cursor-not-allowed disabled:opacity-55 data-[state=checked]:bg-background data-[state=checked]:text-foreground data-[state=checked]:ring-1 data-[state=checked]:ring-border-strong",
            size === "sm" ? "h-7" : "h-8",
          )}
        >
          {option.icon}
          {option.label}
          {option.count === undefined ? null : <span className="text-meta font-semibold text-faint">{option.count}</span>}
          {option.badge}
        </RadioGroupPrimitive.Item>
      ))}
    </RadioGroupPrimitive.Root>
  );
}
