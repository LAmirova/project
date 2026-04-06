import { AppShell, Brand, Button, Footer, Header, PageSection, Text } from "@/ui";
import { useNavigate } from "react-router-dom";

export default function NotFound() {
  const navigate = useNavigate();
  return (
    <AppShell>
      <Header
        left={<Brand name="Бейс" sub="Tools" />}
        center={null}
        right={
          <Button variant="ghost" onClick={() => navigate("/tools")}>
            На главную
          </Button>
        }
      />
      <PageSection>
        <Text as="h1" tone="h2">
          Страница не найдена
        </Text>
        <Text as="p" tone="muted" className="mt-2">
          Проверьте ссылку или вернитесь в каталог инструментов.
        </Text>
        <div className="mt-4">
          <Button onClick={() => navigate("/tools")}>Перейти в Tools</Button>
        </div>
      </PageSection>

      <Footer />
    </AppShell>
  );
}
