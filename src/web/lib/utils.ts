import { clsx, type ClassValue } from "clsx";
import { extendTailwindMerge } from "tailwind-merge";

// The app's type scale names would otherwise read as text colours, and a merge would drop the real colour.
// `animation-duration-*` comes from the animation plugin, so without its own group a later one would not win.
const merge = extendTailwindMerge<"animation-duration">({
  extend: {
    theme: { text: ["meta", "ui", "body", "lead", "title", "display", "mega"] },
    classGroups: { "animation-duration": [{ "animation-duration": [() => true] }] },
  },
});

export function cn(...inputs: ClassValue[]): string {
  return merge(clsx(inputs));
}
