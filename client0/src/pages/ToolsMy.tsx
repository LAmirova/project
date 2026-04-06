import { useNavigate } from 'react-router-dom';
import { AppShell, Brand, Button, Card, CardBody, EmptyState, Footer, Header, PageSection, Text } from '@/ui';
import { useAuth } from '@/lib/auth';
import { useMyTools } from '@/features/tools/useMyTools';
import { fileUrl } from '@/api/http';

function mainPhotoPath(item: any): string {
  const p =
    item?.photos?.find((x: any) => x.is_main)?.path ||
    item?.photos?.find((x: any) => x.type === 'CARD')?.path ||
    item?.photos?.[0]?.path ||
    '';
  return p || '';
}

export default function ToolsMy() {
  const navigate = useNavigate();
  const { user } = useAuth();
  const { items, loading, error, reload, remove, deletingId } = useMyTools();

  return (
    <AppShell>
      <Header
        left={<Brand name="Бейс" sub="Tools" />}
        center={null}
        right={
          <div className="flex gap-2">
            <Button variant="ghost" onClick={() => navigate('/tools')}>
              ← Каталог
            </Button>
            <Button onClick={() => navigate('/tools/new')}>+ Добавить</Button>
          </div>
        }
      />

      <PageSection>
        <div className="grid gap-3">
          <Text as="h1" tone="h2">
            Мои инструменты
          </Text>

          {!user ? (
            <EmptyState
              title="Нужен вход"
              description="Чтобы управлять объявлениями, войдите в аккаунт."
              actionText="Войти"
              onAction={() => navigate('/login')}
            />
          ) : error ? (
            <EmptyState title="Ошибка" description={error} actionText="Повторить" onAction={reload} />
          ) : loading ? (
            <EmptyState title="Загрузка" description="Получаем ваши объявления…" />
          ) : items.length === 0 ? (
            <EmptyState
              title="Пока нет объявлений"
              description="Добавьте первый инструмент — и он появится в каталоге."
              actionText="Добавить"
              onAction={() => navigate('/tools/new')}
            />
          ) : (
            <div className="grid gap-2">
              {items.map((it: any) => {
                const photo = mainPhotoPath(it);
                return (
                  <Card key={it.id}>
                    <CardBody className="grid gap-2">
                      {photo ? (
                        <img src={fileUrl(photo)} alt={it.title} className="h-40 w-full rounded-xl object-cover" />
                      ) : null}

                      <div className="grid gap-1">
                        <Text as="div" tone="body">
                          {it.title}
                        </Text>
                        <Text as="div" tone="caption">
                          {it.price_day ? `${it.price_day} ₽/день` : 'Цена не указана'}
                        </Text>
                      </div>

                      <div className="flex gap-2">
                        <Button variant="ghost" onClick={() => navigate(`/tools/${it.id}`)}>
                          Открыть
                        </Button>
                        <Button variant="ghost" onClick={() => navigate(`/tools/${it.id}/edit`)}>
                          Редактировать
                        </Button>
                        <Button
                          variant="ghost"
                          onClick={async () => {
                            // тупо и надёжно: подтверждение браузером
                            if (!confirm('Удалить объявление?')) return;
                            await remove(it.id);
                          }}
                          disabled={deletingId === it.id}
                        >
                          {deletingId === it.id ? 'Удаляем…' : 'Удалить'}
                        </Button>
                      </div>
                    </CardBody>
                  </Card>
                );
              })}
            </div>
          )}
        </div>
      </PageSection>

      <Footer />
    </AppShell>
  );
}
