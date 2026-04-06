import * as React from "react";
import {
  AppShell,
  Brand,
  Card,
  CardBody,
  CategoryTile,
  EmptyState,
  Footer,
  Header,
  PageSection,
  SearchBar,
  Text,
  TextLink,
} from "@/ui";

export type CategoryHomeTemplateCategory = {
  key: string;
  title: string;
  subtitle: string;
};

export type CategoryHomeTemplateListing = {
  id: string;
  title: string;
  price: string;
  meta: string;
};

export function CategoryHomeTemplate(props: {
  brandName: string;
  brandSub: string;
  categories: CategoryHomeTemplateCategory[];

  // Controlled state (логика в features/странице, шаблон — только сборка UI)
  query: string;
  onQueryChange: (value: string) => void;
  activeCategory: string;
  onCategoryChange: (key: string) => void;

  listings: CategoryHomeTemplateListing[];
  loading?: boolean;
  error?: string | null;

  onOpenItem: (id: string) => void;
  headerRight?: React.ReactNode;
}) {
  const reset = () => {
    props.onQueryChange("");
    props.onCategoryChange(props.categories[0]?.key ?? "all");
  };

  return (
    <AppShell>
      <Header left={<Brand name={props.brandName} sub={props.brandSub} />} center={null} right={props.headerRight ?? null} />

      <PageSection>
        <div className="grid gap-3">
          <Card>
            <CardBody className="grid gap-2">
              <Text as="h1" tone="h2">
                {props.brandSub}
              </Text>
              <Text as="div" tone="muted">
                Тестовый запуск: минимум функционала, максимум простоты.
              </Text>

              <SearchBar value={props.query} onChange={props.onQueryChange} placeholder="Поиск по объявлениям" />

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {props.categories.map((c) => (
                  <CategoryTile
                    key={c.key}
                    title={c.title}
                    subtitle={c.subtitle}
                    active={c.key === props.activeCategory}
                    onClick={() => props.onCategoryChange(c.key)}
                  />
                ))}
              </div>

              {(props.query || props.activeCategory !== (props.categories[0]?.key ?? "all")) && (
                <div className="flex items-center justify-between">
                  <Text as="div" tone="muted">
                    Фильтр включён
                  </Text>
                  <TextLink onClick={reset}>Сбросить</TextLink>
                </div>
              )}
            </CardBody>
          </Card>

          <Card>
            <CardBody className="grid gap-2">
              <Text as="h2" tone="h3">
                Объявления
              </Text>

              {props.error ? (
                <EmptyState
                  title="Не удалось загрузить"
                  description={props.error}
                  actionText="Повторить"
                  onAction={reset}
                />
              ) : props.loading ? (
                <EmptyState title="Загрузка" description="Получаем объявления…" />
              ) : props.listings.length === 0 ? (
                <EmptyState
                  title="Ничего не найдено"
                  description="Попробуйте другой запрос или сбросьте фильтр."
                  actionText="Сбросить"
                  onAction={reset}
                />
              ) : (
                <div className="grid gap-2">
                  {props.listings.map((x) => (
                    <Card key={x.id} onClick={() => props.onOpenItem(x.id)} role="button" tabIndex={0}>
                      <CardBody className="grid gap-1">
                        <Text as="div" tone="body">
                          {x.title}
                        </Text>
                        <div className="flex items-baseline justify-between gap-2">
                          <Text as="div" tone="price">
                            {x.price}
                          </Text>
                          <Text as="div" tone="caption">
                            {x.meta}
                          </Text>
                        </div>
                      </CardBody>
                    </Card>
                  ))}
                </div>
              )}
            </CardBody>
          </Card>
        </div>
      </PageSection>

      <Footer />
    </AppShell>
  );
}
