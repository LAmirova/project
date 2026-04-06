import * as React from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { AppShell, Brand, Button, Card, CardBody, EmptyState, Footer, Header, Input, PageSection, Text } from '@/ui';
import { useChats } from '@/features/messages/useChats';
import { useChatMessages } from '@/features/messages/useChatMessages';
import { useDealByChat } from '@/features/messages/useDealByChat';

function parseChatId(id?: string): number | null {
  if (!id) return null;
  const n = Number(id);
  return Number.isFinite(n) ? n : null;
}

export default function Messages() {
  const navigate = useNavigate();
  const { chatId: chatIdParam } = useParams();
  const activeChatId = parseChatId(chatIdParam);

  const { threads, loading, error, reload } = useChats();
  const { messages, loading: loadingMsgs, error: errorMsgs, send, sending, sendError } = useChatMessages(
    activeChatId ?? undefined,
  );

  
const [draft, setDraft] = React.useState('');

const [startAt, setStartAt] = React.useState('');
const [endAt, setEndAt] = React.useState('');
 const onSelect = (id: number) => navigate(`/messages/${id}`);

  const activeThread = activeChatId ? threads.find((t) => t.id === activeChatId) : null;

  const { deal, role, loading: loadingDeal, error: errorDeal, canCreate, create, decideOwner, actionLoading: dealBusy, actionError: dealError, downloadContract } = useDealByChat(activeChatId ?? undefined, activeThread?.item_id ?? null);


  return (
    <AppShell>
      <Header
        left={<Brand name="Бейс" sub="Messages" />}
        center={null}
        right={
          <Button variant="ghost" onClick={() => navigate('/tools')}>
            ← Tools
          </Button>
        }
      />

      <PageSection>
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
          <Card className="lg:col-span-1">
            <CardBody className="grid gap-2">
              <div className="flex items-center justify-between">
                <Text as="h2" tone="h3">
                  Чаты
                </Text>
                <Button variant="ghost" onClick={reload}>
                  Обновить
                </Button>
              </div>

              {error ? (
                <EmptyState title="Ошибка" description={error} actionText="Повторить" onAction={reload} />
              ) : loading ? (
                <EmptyState title="Загрузка" description="Получаем список чатов…" />
              ) : threads.length === 0 ? (
                <EmptyState title="Нет чатов" description="Откройте объявление и нажмите “Связаться”." />
              ) : (
                <div className="grid gap-2">
                  {threads.map((t) => (
                    <Card
                      key={t.id}
                      onClick={() => onSelect(t.id)}
                      role="button"
                      tabIndex={0}
                      className={activeChatId === t.id ? 'ring-2 ring-blue-500' : undefined}
                    >
                      <CardBody className="grid gap-1">
                        <Text as="div" tone="body">
                          {t.title || (t.item_id ? `Объявление #${t.item_id}` : `Чат #${t.id}`)}
                        </Text>
                        <Text as="div" tone="caption">
                          {t.last_message || '—'}
                        </Text>
                      </CardBody>
                    </Card>
                  ))}
                </div>
              )}
            </CardBody>
          </Card>

          <Card className="lg:col-span-2">
            <CardBody className="grid gap-2">
              <Text as="h2" tone="h3">
                {activeThread ? activeThread.title || `Чат #${activeThread.id}` : 'Выберите чат'}
              </Text>

{activeChatId ? (
  <Card>
    <CardBody className="grid gap-2">
      <Text as="div" tone="h3">Сделка</Text>

      {errorDeal ? (
        <Text as="div" tone="caption">{errorDeal}</Text>
      ) : loadingDeal ? (
        <Text as="div" tone="caption">Загрузка…</Text>
      ) : !deal ? (
        <div className="grid gap-2">
          <Text as="div" tone="caption">Сделка ещё не создана. Для MVP можно договориться в чате, но если нужно — создайте сделку.</Text>
          {canCreate ? (
            <div className="grid gap-2">
              <Input type="datetime-local" value={startAt} onChange={(e) => setStartAt(e.target.value)} />
              <Input type="datetime-local" value={endAt} onChange={(e) => setEndAt(e.target.value)} />
              <Button
                onClick={async () => {
                  if (!startAt || !endAt) return;
                  await create({ start_at: new Date(startAt).toISOString(), end_at: new Date(endAt).toISOString() });
                }}
                disabled={dealBusy || !startAt || !endAt}
              >
                {dealBusy ? 'Создаём…' : 'Создать сделку'}
              </Button>
            </div>
          ) : (
            <Text as="div" tone="caption">Не удалось определить item_id для этого чата.</Text>
          )}
        </div>
      ) : (
        <div className="grid gap-2">
          <Text as="div" tone="body">Статус: {String(deal.status)}</Text>
          <Text as="div" tone="caption">
            {deal.start_at ? new Date(deal.start_at).toLocaleString() : '—'} → {deal.end_at ? new Date(deal.end_at).toLocaleString() : '—'}
          </Text>
          {deal.price_total ? <Text as="div" tone="caption">Сумма: {deal.price_total} ₽</Text> : null}

          <div className="flex gap-2">
            <Button variant="ghost" onClick={downloadContract} disabled={!deal?.id}>
              Договор
            </Button>

            {role === 'owner' ? (
              <>
                <Button variant="ghost" onClick={() => decideOwner('accept')} disabled={dealBusy}>
                  Принять
                </Button>
                <Button variant="ghost" onClick={() => decideOwner('reject')} disabled={dealBusy}>
                  Отклонить
                </Button>
              </>
            ) : null}
          </div>

          {dealError ? <Text as="div" tone="caption">{dealError}</Text> : null}
        </div>
      )}
    </CardBody>
  </Card>
) : null}

              {!activeChatId ? (
                <EmptyState title="Чат не выбран" description="Слева выберите чат." />
              ) : errorMsgs ? (
                <EmptyState title="Ошибка" description={errorMsgs} />
              ) : loadingMsgs ? (
                <EmptyState title="Загрузка" description="Получаем сообщения…" />
              ) : (
                <div className="grid gap-2">
                  {messages.length === 0 ? (
                    <EmptyState title="Пока пусто" description="Напишите первое сообщение." />
                  ) : (
                    <div className="grid gap-2">
                      {messages.map((m) => (
                        <Card key={m.id}>
                          <CardBody className="grid gap-1">
                            <Text as="div" tone="caption">
                              {m.created_at ? new Date(m.created_at).toLocaleString() : '—'}
                            </Text>
                            <Text as="div" tone="body">
                              {m.text || '—'}
                            </Text>
                          </CardBody>
                        </Card>
                      ))}
                    </div>
                  )}

                  <div className="grid gap-2 pt-2">
                    <Input value={draft} onChange={(e) => setDraft(e.target.value)} placeholder="Сообщение" />
                    <Button
                      onClick={async () => {
                        await send(draft);
                        setDraft('');
                      }}
                      disabled={sending || !draft.trim()}
                    >
                      {sending ? 'Отправляем…' : 'Отправить'}
                    </Button>
                    {sendError ? (
                      <Text as="div" tone="caption">
                        {sendError}
                      </Text>
                    ) : null}
                  </div>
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
