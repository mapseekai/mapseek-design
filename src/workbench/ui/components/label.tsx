"use client"

import * as React from "react"

import { cn } from "../lib/utils"

function Label({
  className,
  tone = "default",
  htmlFor,
  children,
  ...props
}: React.ComponentProps<"label"> & { tone?: "default" | "muted" | "destructive" }) {
  return (
    <label
      htmlFor={htmlFor}
      data-slot="label"
      className={cn(
        "flex items-center gap-2 text-body-md leading-none select-none group-data-[disabled=true]:pointer-events-none group-data-[disabled=true]:opacity-50 peer-disabled:cursor-not-allowed peer-disabled:opacity-50",
        tone === "muted" && "text-muted-foreground",
        tone === "destructive" && "text-destructive",
        className,
      )}
      {...props}
    >{children}</label>
  )
}

export { Label }
