import * as React from "react";
import { cn } from "./cn";
import { Button } from "./Button";
import { Card, CardBody } from "./Card";
import { Text } from "./Text";

export function EmptyState({
  title = "Ничего не найдено",
  description = "Попробуйте изменить запрос или выбрать другую категорию.",
  action,
  actionText = "Сбросить",
  onAction,
  className,
}: {
  title?: string;
  description?: string;
  action?: React.ReactNode;
  actionText?: string;
  onAction?: () => void;
  className?: string;
}) {
  return (
    <Card className={cn(className)}>
      <CardBody className="flex flex-col gap-2">
        <Text as="div" tone="h3">
          {title}
        </Text>
        <Text as="p" tone="muted">
          {description}
        </Text>
        {action ? <div className="pt-2">{action}</div> : null}

        {onAction ? (
          <div className="pt-2">
            <Button variant="secondary" onClick={onAction}>
              {actionText}
            </Button>
          </div>
        ) : null}
      </CardBody>
    </Card>
  );
}
