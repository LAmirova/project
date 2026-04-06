import * as React from "react";
import { cn } from "./cn";

export function TextLink({
  className,
  ...props
}: React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      className={cn("text-sm font-medium text-gray-900 hover:underline", className)}
      {...props}
    />
  );
}
