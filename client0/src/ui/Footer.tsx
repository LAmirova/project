import * as React from "react";
import { Container } from "./Container";
import { Text } from "./Text";
import { Button } from "./Button";

export function Footer() {
  return (
    <footer className="border-t border-gray-200 bg-white">
      <Container className="py-6 flex items-center justify-between gap-3">
        <Text as="div" tone="muted">
          © {new Date().getFullYear()} Бейс
        </Text>
        <div className="flex items-center gap-2">
          <Button variant="ghost">Правила</Button>
          <Button variant="ghost">Контакты</Button>
        </div>
      </Container>
    </footer>
  );
}
