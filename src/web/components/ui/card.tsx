import { cva, type VariantProps } from "class-variance-authority";
import type { HTMLAttributes } from "react";
import { cn } from "../../lib/utils";

/**
 * Three surfaces, and most blocks need none: a section sits on the page under its heading. `flat` is a hairline box
 * for a group that must read as one object, `sunken` is a fill for a group inside another surface, and `wash` is the
 * tinted panel for the one thing to do next.
 */
export const cardVariants = cva("text-card-foreground", {
  variants: {
    variant: {
      flat: "rounded-xl border border-border bg-card",
      sunken: "rounded-lg bg-sunken",
      wash: "wash rounded-xl border border-border",
    },
  },
  defaultVariants: { variant: "flat" },
});

export function Card({ className, variant, ...rest }: HTMLAttributes<HTMLDivElement> & VariantProps<typeof cardVariants>) {
  return <div className={cn(cardVariants({ variant }), className)} {...rest} />;
}

export function CardHeader({ className, ...rest }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("flex flex-col gap-1 px-5 pt-5", className)} {...rest} />;
}

export function CardTitle({ className, ...rest }: HTMLAttributes<HTMLHeadingElement>) {
  return <h3 className={cn("text-lead font-semibold text-foreground", className)} {...rest} />;
}

export function CardDescription({ className, ...rest }: HTMLAttributes<HTMLParagraphElement>) {
  return <p className={cn("text-ui text-muted-foreground", className)} {...rest} />;
}

export function CardContent({ className, ...rest }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("px-5 py-4", className)} {...rest} />;
}

export function CardFooter({ className, ...rest }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("flex items-center gap-2 border-t border-border px-5 py-3", className)} {...rest} />;
}
