import * as React from "react";
import { cn } from "./cn";

type Tone = "title" | "h2" | "h3" | "body" | "muted" | "price" | "caption";

const tones: Record<Tone, string> = {
  title: "text-4xl font-bold tracking-tight",
  h2: "text-2xl font-bold",
  h3: "text-lg font-semibold",
  body: "text-sm text-gray-900",
  muted: "text-sm text-gray-600",
  price: "text-2xl font-bold text-gray-900",
  caption: "text-xs text-gray-600",
};

export function Text({
  as: Comp = "div",
  tone = "body",
  className,
  ...props
}: React.HTMLAttributes<HTMLElement> & { as?: any; tone?: Tone }) {
  return <Comp className={cn(tones[tone], className)} {...props} />;
}
