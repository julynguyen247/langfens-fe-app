"use client"

import { Button as ButtonPrimitive } from "@base-ui/react/button"
import { cva, type VariantProps } from "class-variance-authority"

import { cn } from "@/lib/utils"

const buttonVariants = cva(
  "group/button inline-flex shrink-0 items-center justify-center gap-1.5 rounded-[14px] font-bold text-sm whitespace-nowrap transition-all duration-100 outline-none disabled:pointer-events-none disabled:translate-y-0 disabled:border-[#E2E8F0] disabled:bg-[#F1F5F9] disabled:text-[#475569] disabled:shadow-none disabled:opacity-100 aria-invalid:border-destructive",
  {
    variants: {
      variant: {
        default:
          "bg-[#2563EB] text-white border-2 border-[#1D4ED8] shadow-[0_4px_0_#1D4ED8] hover:bg-[#3B82F6] active:translate-y-[2px] active:shadow-[0_2px_0_#1D4ED8]",
        outline:
          "border-2 border-[#CBD5E1] bg-white text-[#334155] shadow-[0_4px_0_#CBD5E1] hover:bg-[#F0F9FF] hover:border-[#38BDF8] hover:text-[#1D4ED8] hover:shadow-[0_4px_0_#7DD3FC] active:translate-y-[2px] active:shadow-[0_2px_0_#7DD3FC]",
        secondary:
          "bg-[#F8FAFC] text-[#334155] border-2 border-[#CBD5E1] shadow-[0_4px_0_#CBD5E1] hover:border-[#38BDF8] hover:bg-[#F0F9FF] hover:text-[#1D4ED8] active:translate-y-[2px] active:shadow-[0_2px_0_#7DD3FC]",
        ghost: "hover:bg-[#F1F5F9] hover:text-[#0F172A]",
        destructive:
          "bg-[#DC2626] text-white border-2 border-[#B91C1C] shadow-[0_4px_0_#B91C1C] hover:bg-[#EF4444] active:translate-y-[2px] active:shadow-[0_2px_0_#B91C1C]",
        link: "text-[#2563EB] underline-offset-4 hover:underline",
        category:
          "border-2 border-[#E2E8F0] bg-white text-[#475569] shadow-[0_3px_0_#E2E8F0] hover:border-[#38BDF8] hover:text-[#1D4ED8] hover:shadow-[0_3px_0_#BAE6FD] active:translate-y-[2px] active:shadow-[0_1px_0_#BAE6FD]",
        "category-active":
          "bg-[#EFF6FF] text-[#1D4ED8] border-2 border-[#1CB0F6] shadow-[0_3px_0_#38BDF8] active:translate-y-[2px] active:shadow-[0_1px_0_#38BDF8]",
      },
      size: {
        default: "h-10 gap-1.5 px-5 text-sm",
        xs: "h-7 gap-1 px-3 text-xs rounded-[10px]",
        sm: "h-9 gap-1 px-4 text-sm rounded-[12px]",
        lg: "h-12 gap-2 px-7 text-base rounded-[16px]",
        icon: "size-10 rounded-[12px]",
        "icon-xs":
          "size-7 rounded-[10px] in-data-[slot=button-group]:rounded-lg [&_svg:not([class*='size-'])]:size-3",
        "icon-sm":
          "size-8 rounded-[10px] in-data-[slot=button-group]:rounded-lg",
        "icon-lg": "size-12 rounded-[14px]",
        "category-sm": "h-8 gap-1 px-4 text-sm rounded-[12px]",
        "category-default": "h-9 gap-2 px-5 text-sm rounded-[12px]",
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
