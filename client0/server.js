// server.js
import express from 'express';
import { createProxyMiddleware } from 'http-proxy-middleware';
import history from 'connect-history-api-fallback';
import serveStatic from 'serve-static';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();

// 1) ������ �� ��������� ���
app.use(
  '/api',
  createProxyMiddleware({
    target: 'http://localhost:8010',
    changeOrigin: true,
    ws: true,
    proxyTimeout: 30_000,
  }),
);

// 2) SPA fallback (����� ������ �������� �� /route ��������)
app.use(history());

// 3) ������� ����-������
app.use(serveStatic(path.join(__dirname, 'dist')));

const PORT = process.env.PORT || 4173;
app.listen(PORT, () => {
  console.log(`Prod server on http://localhost:${PORT}`);
});
