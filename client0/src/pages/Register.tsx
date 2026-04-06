import * as React from 'react';
import { useNavigate } from 'react-router-dom';
import { AppShell, Brand, Button, Card, CardBody, Footer, Header, Input, PageSection, Text, TextLink, EmptyState } from '@/ui';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';

type Step = 'phone' | 'code' | 'password';

export default function Register() {
  const navigate = useNavigate();
  const { token } = useAuth();

  const [step, setStep] = React.useState<Step>('phone');
  const [phone, setPhone] = React.useState('');
  const [code, setCode] = React.useState('');
  const [password, setPassword] = React.useState('');

  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (token) navigate('/tools', { replace: true });
  }, [token]);

  async function callRegister() {
    setBusy(true);
    setError(null);
    try {
      await api.post('/register', { phone });
      setStep('code');
    } catch (e: any) {
      setError(e?.response?.data?.detail || e?.message || 'Не удалось отправить код');
    } finally {
      setBusy(false);
    }
  }

  async function callVerify() {
    setBusy(true);
    setError(null);
    try {
      await api.post('/verify', { phone, code });
      setStep('password');
    } catch (e: any) {
      setError(e?.response?.data?.detail || e?.message || 'Неверный код');
    } finally {
      setBusy(false);
    }
  }

  async function callSetPassword() {
    setBusy(true);
    setError(null);
    try {
      await api.post('/set-password', { phone, password });
      navigate('/login');
    } catch (e: any) {
      setError(e?.response?.data?.detail || e?.message || 'Не удалось завершить регистрацию');
    } finally {
      setBusy(false);
    }
  }

  return (
    <AppShell>
      <Header
        left={<Brand name="Бейс" sub="Register" />}
        center={null}
        right={
          <Button variant="ghost" onClick={() => navigate('/tools')}>
            ← Tools
          </Button>
        }
      />
      <PageSection>
        <div className="grid gap-3 max-w-md">
          <Text as="h1" tone="h2">Регистрация</Text>

          <Card>
            <CardBody className="grid gap-3">
              {step === 'phone' ? (
                <>
                  <Text as="div" tone="muted">Введите телефон — отправим код.</Text>
                  <Input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+7…" />
                  <Button onClick={callRegister} disabled={busy || !phone.trim()}>
                    {busy ? 'Отправляем…' : 'Отправить код'}
                  </Button>
                </>
              ) : step === 'code' ? (
                <>
                  <Text as="div" tone="muted">Введите код из SMS.</Text>
                  <Input value={code} onChange={(e) => setCode(e.target.value)} placeholder="0000" inputMode="numeric" />
                  <div className="flex gap-2">
                    <Button variant="ghost" onClick={() => setStep('phone')} disabled={busy}>Назад</Button>
                    <Button onClick={callVerify} disabled={busy || !code.trim()}>
                      {busy ? 'Проверяем…' : 'Проверить'}
                    </Button>
                  </div>
                </>
              ) : (
                <>
                  <Text as="div" tone="muted">Придумайте пароль.</Text>
                  <Input type="password" value={password} onChange={(e) => setPassword(e.target.value)} placeholder="••••••••" />
                  <div className="flex gap-2">
                    <Button variant="ghost" onClick={() => setStep('code')} disabled={busy}>Назад</Button>
                    <Button onClick={callSetPassword} disabled={busy || password.length < 6}>
                      {busy ? 'Сохраняем…' : 'Завершить'}
                    </Button>
                  </div>
                  <Text as="div" tone="caption">Минимум 6 символов.</Text>
                </>
              )}

              {error ? <Text as="div" tone="caption">{error}</Text> : null}

              <Text as="div" tone="caption">
                Уже есть аккаунт? <TextLink onClick={() => navigate('/login')}>Войти</TextLink>
              </Text>
            </CardBody>
          </Card>
        </div>
      </PageSection>
      <Footer />
    </AppShell>
  );
}
