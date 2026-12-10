import { clsx, type ClassValue } from "clsx"
import { extendTailwindMerge } from "tailwind-merge"

const twMerge = extendTailwindMerge({
  extend: {
    classGroups: {
      "font-size": [
        {
          text: [
            "headline-lg",
            "headline-md",
            "headline-sm",
            "body-base",
            "body-lg",
            "body-lg-medium",
            "body-md",
            "body-md-medium",
            "body-md-strong",
            "body-sm",
            "body-sm-medium",
            "label-sm",
            "label-md",
            "data-display",
          ],
        },
      ],
    },
  },
})

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}
