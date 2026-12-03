"use client"

import { Button as ButtonPrimitive } from "@base-ui/react/button"
import { cva, type VariantProps } from "class-variance-authority"

import { cn } from "@/lib/utils"

const buttonVariants = cva(
  "group/button inline-flex shrink-0 items-center justify-center gap-1.5 rounded-full font-bold text-sm whitespace-nowrap transition-all duration-150 outline-none disabled:pointer-events-none disabled:opacity-50 aria-invalid:border-destructive",
  {
    variants: {
      variant: {
        default:
          "bg-primary text-primary-foreground border-[2px] border-[var(--primary-dark)] hover:bg-[var(--primary-hover)] active:scale-[0.98]",
        outline:
          "border-[2px] border-border bg-white text-foreground hover:bg-[#EFF6FF] hover:border-primary hover:text-primary active:scale-[0.98]",
        secondary:
          "bg-secondary text-secondary-foreground border-[2px] border-border hover:border-primary/50 active:scale-[0.98]",
        ghost: "hover:bg-muted hover:text-foreground",
        destructive:
          "bg-destructive/10 text-destructive border-[2px] border-destructive/30 hover:bg-destructive/20 focus-visible:border-destructive/40 focus-visible:ring-destructive/20",
        link: "text-primary underline-offset-4 hover:underline",
        category:
          "border-[2px] border-border bg-white text-foreground hover:border-primary hover:text-primary active:scale-[0.98]",
        "category-active":
          "bg-primary text-white border-[2px] border-[var(--primary-dark)]",
      },
      size: {
        default: "h-10 gap-1.5 px-6 text-sm",
        xs: "h-7 gap-1 px-3 text-xs rounded-full",
        sm: "h-8 gap-1 px-4 text-sm rounded-full",
        lg: "h-12 gap-2 px-8 text-base",
        icon: "size-10",
        "icon-xs":
          "size-7 rounded-[min(var(--radius-md),10px)] in-data-[slot=button-group]:rounded-lg [&_svg:not([class*='size-'])]:size-3",
        "icon-sm":
          "size-8 rounded-[min(var(--radius-md),12px)] in-data-[slot=button-group]:rounded-lg",
        "icon-lg": "size-12",
        "category-sm": "h-8 gap-1 px-4 text-sm rounded-full",
        "category-default": "h-9 gap-2 px-5 text-sm rounded-full",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
)

function Button({
  className,
  variant = "default",
  size = "default",
  ...props
}: ButtonPrimitive.Props & VariantProps<typeof buttonVariants>) {
  return (
    <ButtonPrimitive
      data-slot="button"
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  )
}

export { Button, buttonVariants }
