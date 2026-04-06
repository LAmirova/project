import * as React from "react";
import {
  AppShell,
  Brand,
  Button,
  Card,
  CardBody,
  EmptyState,
  Footer,
  Header,
  MediaPlaceholder,
  PageSection,
  Text,
} from "@/ui";

export type CategoryItemTemplateItem = {
  title: string;
  price: string;
  meta: string;
  desc: string;
};

export function CategoryItemTemplate(props: {
  brandName: string;
  brandSub: string;
  onBack: () => void;
  item?: CategoryItemTemplateItem;
  loading?: boolean;
  error?: string | null;
  onContact?: () => void | Promise<void>;
  primaryBusy?: boolean;
  primaryError?: string | null;
}) {
  const item = props.item;

  if (props.loading) {
    return (
      <AppShell>
        <Header
          left={<Brand name={props.brandName} sub={props.brandSub} />}
          center={null}
          right={
            <Button variant="ghost" onClick={props.onBack}>
              ← Назад
            </Button>
          }
        />

        <PageSection>
          <EmptyState title="Загрузка" description="Получаем объявление…" />
        </PageSection>

        <Footer />
      </AppShell>
    );
  }

  if (props.error) {
    return (
      <AppShell>
        <Header
          left={<Brand name={props.brandName} sub={props.brandSub} />}
          center={null}
          right={
            <Button variant="ghost" onClick={props.onBack}>
              ← Назад
            </Button>
          }
        />

        <PageSection>
          <EmptyState title="Не удалось загрузить" description={props.error} actionText="К списку" onAction={props.onBack} />
        </PageSection>

        <Footer />
      </AppShell>
    );
  }

  if (!item) {
    return (
      <AppShell>
        <Header
          left={<Brand name={props.brandName} sub={props.brandSub} />}
          center={null}
          right={
            <Button variant="ghost" onClick={props.onBack}>
              ← Назад
            </Button>
          }
        />

        <PageSection>
          <EmptyState
            title="Объявление не найдено"
            description="Похоже, ссылка неверная или объявление уже скрыто."
            actionText="К списку"
            onAction={props.onBack}
          />
        </PageSection>

        <Footer />
      </AppShell>
    );
  }

  return (
    <AppShell>
      <Header
        left={<Brand name={props.brandName} sub={props.brandSub} />}
        center={null}
        right={
          <>
            <Button variant="ghost" onClick={props.onBack}>
              ← Назад
            </Button>
            <Button onClick={props.onContact} disabled={!props.onContact || props.primaryBusy}>
              {props.primaryBusy ? "Открываем чат…" : "Связаться"}
            </Button>
          </>
        }
      />

      <PageSection>
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
          <Card className="lg:col-span-2 overflow-hidden">
            <MediaPlaceholder className="aspect-[16/10]" />
            <CardBody className="flex flex-col gap-2">
              <Text as="h1" tone="h2">
                {item.title}
              </Text>
              <Text as="div" tone="muted">
                {item.meta}
              </Text>
              <Text as="p" tone="body">
                {item.desc}
              </Text>
            </CardBody>
          </Card>

          <Card>
            <CardBody className="flex flex-col gap-3">
              <div>
                <Text as="div" tone="muted">
                  Цена
                </Text>
                <Text as="div" tone="price">
                  {item.price}
                </Text>
              </div>

              <Button className="w-full" onClick={props.onContact} disabled={!props.onContact || props.primaryBusy}>
                {props.primaryBusy ? "Открываем чат…" : "Написать владельцу"}
              </Button>
              {props.primaryError ? (
                <Text as="div" tone="caption">
                  {props.primaryError}
                </Text>
              ) : null}

              <Text as="div" tone="caption" className="pt-2">
                Тестовый режим: минимальный сценарий, без сложных шагов.
              </Text>
            </CardBody>
          </Card>
        </div>
      </PageSection>

      <Footer />
    </AppShell>
  );
}
