import * as React from "react";
import { Card, CardBody } from "./Card";
import { Button } from "./Button";
import { Text } from "./Text";
import { cn } from "./cn";

export type ListingCardProps = {
  title: string;
  price: string;
  meta?: string;
  onOpen?: () => void;
  className?: string;
};

export function ListingCard({
  title,
  price,
  meta,
  onOpen,
  className,
}: ListingCardProps) {
  return (
    <Card className={cn("overflow-hidden", className)}>
      <div className="aspect-[16/10] bg-gray-100 border-b border-gray-200" />
      <CardBody className="flex flex-col gap-2">
        <Text as="div" tone="h3" className="leading-snug">
          {title}
        </Text>

        <div className="flex items-baseline justify-between gap-2">
          <div className="text-sm font-bold">{price}</div>
          {meta ? <div className="text-xs text-gray-600">{meta}</div> : null}
        </div>

        <Button variant="secondary" className="w-full" onClick={onOpen}>
          Открыть
        </Button>
      </CardBody>
    </Card>
  );
}
