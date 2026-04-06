import * as React from "react";
import { cn } from "./cn";

export function Card({
  className,
  ...props
}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn("rounded-2xl border border-gray-200 bg-white", className)}
      {...props}
    />
  );
}

export function CardBody({
  className,
  size = "md",
  ...props
}: React.HTMLAttributes<HTMLDivElement> & { size?: "sm" | "md" | "lg" }) {
  const paddings: Record<"sm" | "md" | "lg", string> = { sm: "p-3", md: "p-4", lg: "p-5" };
  return <div className={cn(paddings[size], className)} {...props} />;
}
