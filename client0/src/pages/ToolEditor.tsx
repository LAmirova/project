import * as React from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { AppShell, Brand, Button, Card, CardBody, EmptyState, FileInput, Footer, Header, Input, PageSection, Text, TextArea } from '@/ui';
import { useAuth } from '@/lib/auth';
import { useToolEditor } from '@/features/tools/useToolEditor';

function parseId(id?: string): number | undefined {
  if (!id) return undefined;
  const n = Number(id);
  return Number.isFinite(n) ? n : undefined;
}

export default function ToolEditor({ mode }: { mode: 'new' | 'edit' }) {
  const navigate = useNavigate();
  const { id: idParam } = useParams();
  const id = mode === 'edit' ? parseId(idParam) : undefined;

  const { user } = useAuth();
  const { item, loading, error, save, saving, saveError } = useToolEditor(id);

  const [title, setTitle] = React.useState('');
  const [priceDay, setPriceDay] = React.useState('');
  const [address, setAddress] = React.useState('');
  const [desc, setDesc] = React.useState('');
  const [deposit, setDeposit] = React.useState(false);

  const [photos, setPhotos] = React.useState<File[]>([]);

  React.useEffect(() => {
    if (mode !== 'edit') return;
    if (!item) return;
    setTitle(item.title || '');
    setPriceDay(item.price_day ? String(item.price_day) : '');
    setAddress(item.address || '');
    setDesc(item.description || '');
    setDeposit(Boolean(item.deposit));
  }, [item, mode]);

  return (
    <AppShell>
      <Header
        left={<Brand name="Бейс" sub="Tools" />}
        center={null}
        right={
          <div className="flex gap-2">
            <Button variant="ghost" onClick={() => navigate('/tools/my')}>
              ← Мои
            </Button>
            <Button variant="ghost" onClick={() => navigate('/tools')}>
              Каталог
            </Button>
          </div>
        }
      />

      <PageSection>
        <div className="grid gap-3 max-w-2xl">
          <Text as="h1" tone="h2">
            {mode === 'new' ? 'Добавить инструмент' : 'Редактировать инструмент'}
          </Text>

          {!user ? (
            <EmptyState
              title="Нужен вход"
              description="Чтобы создавать и редактировать объявления, войдите в аккаунт."
              actionText="Войти"
              onAction={() => navigate('/login')}
            />
          ) : error ? (
            <EmptyState title="Ошибка" description={error} />
          ) : loading ? (
            <EmptyState title="Загрузка" description="Получаем данные…" />
          ) : (
            <Card>
              <CardBody className="grid gap-3">
                <div className="grid gap-1">
                  <Text as="div" tone="caption">Название</Text>
                  <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Например: перфоратор Makita" />
                </div>

                <div className="grid gap-1">
                  <Text as="div" tone="caption">Цена за день (₽)</Text>
                  <Input value={priceDay} onChange={(e) => setPriceDay(e.target.value)} placeholder="1500" inputMode="numeric" />
                </div>

                <div className="grid gap-1">
                  <Text as="div" tone="caption">Адрес</Text>
                  <Input value={address} onChange={(e) => setAddress(e.target.value)} placeholder="Город, улица, дом" />
                </div>

                <div className="grid gap-1">
                  <Text as="div" tone="caption">Описание</Text>
                  <TextArea value={desc} onChange={(e) => setDesc(e.target.value)} placeholder="Коротко: состояние, что входит, условия" />
                </div>

                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={deposit}
                    onChange={(e) => setDeposit(e.target.checked)}
                    className="h-4 w-4"
                  />
                  <Text as="div" tone="body">Требуется залог</Text>
                </label>

                <div className="grid gap-1">
                  <Text as="div" tone="caption">Фото (1–5)</Text>
                  <FileInput
                    multiple
                    accept="image/*"
                    onChange={(e) => setPhotos(Array.from(e.target.files ?? []))}
                  />
                  <Text as="div" tone="caption">
                    Выбрано: {photos.length}
                  </Text>
                </div>

                <Button
                  onClick={async () => {
                    if (!title.trim()) return alert('Введите название');
                    const res = await save(
                      { id, title, description: desc, address, price_day: priceDay, deposit },
                      photos.length ? { cardPhotos: photos } : undefined,
                    );
                    const newId = Number(res?.id || id);
                    if (newId) navigate(`/tools/${newId}`);
                    else navigate('/tools/my');
                  }}
                  disabled={saving}
                >
                  {saving ? 'Сохраняем…' : 'Сохранить'}
                </Button>

                {saveError ? (
                  <Text as="div" tone="caption">
                    {saveError}
                  </Text>
                ) : null}
              </CardBody>
            </Card>
          )}
        </div>
      </PageSection>

      <Footer />
    </AppShell>
  );
}
