import * as React from "react";
import { cn } from "./cn";
import { Container } from "./Container";

export function PageSection({
  className,
  children,
}: React.HTMLAttributes<HTMLElement>) {
  return (
    <section className={cn("py-6", className)}>
      <Container>{children}</Container>
    </section>
  );
}
