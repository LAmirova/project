import * as React from 'react';
import { useNavigate } from 'react-router-dom';
import { AppShell, Brand, Button, Card, CardBody, EmptyState, Footer, Header, Input, PageSection, Text, TextLink } from '@/ui';
import { useAuth } from '@/lib/auth';

export default function Login() {
  const navigate = useNavigate();
  const { token, login } = useAuth();

  const [username, setUsername] = React.useState('');
  const [password, setPassword] = React.useState('');
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (token) navigate('/tools', { replace: true });
  }, [token]);

  return (
    <AppShell>
      <Header
        left={<Brand name="Бейс" sub="Login" />}
        center={null}
        right={
          <Button variant="ghost" onClick={() => navigate('/tools')}>
            ← Tools
          </Button>
        }
      />
      <PageSection>
        <div className="grid gap-3 max-w-md">
          <Text as="h1" tone="h2">Вход</Text>

          <Card>
            <CardBody className="grid gap-3">
              <div className="grid gap-1">
                <Text as="div" tone="caption">Телефон / логин</Text>
                <Input value={username} onChange={(e) => setUsername(e.target.value)} placeholder="+7…" />
              </div>

              <div className="grid gap-1">
                <Text as="div" tone="caption">Пароль</Text>
                <Input type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="••••••••" />
              </div>

              <Button
                onClick={async () => {
                  try {
                    setBusy(true);
                    setError(null);
                    await login({ username, password });
                    navigate('/tools');
                  } catch (e: any) {
                    setError(e?.message || 'Не удалось войти');
                  } finally {
                    setBusy(false);
                  }
                }}
                disabled={busy || !username.trim() || !password.trim()}
              >
                {busy ? 'Входим…' : 'Войти'}
              </Button>

              {error ? (
                <Text as="div" tone="caption">{error}</Text>
              ) : null}

              <Text as="div" tone="caption">
                Нет аккаунта? <TextLink onClick={() => navigate('/register')}>Регистрация</TextLink>
              </Text>
            </CardBody>
          </Card>
        </div>
      </PageSection>
      <Footer />
    </AppShell>
  );
}
