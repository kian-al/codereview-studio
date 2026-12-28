import 'dotenv/config';
import express from 'express';
import path from 'node:path';
import { SqliteDatabase } from './server/db';
import { RpcHandler, type JsonRpcRequest } from './server/rpcHandler';
import { LocalCredentialVault } from './server/vault';

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '5mb' }));

  const store = new SqliteDatabase(process.env.CODEREVIEW_DB_PATH);
  const vault = new LocalCredentialVault(store);
  const rpc = new RpcHandler(store, vault);

  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      runtime: 'node-sqlite-rpc',
      dbPath: store.dbPath,
      migrationsApplied: store.getMigrations().length,
      geminiEnvConfigured: Boolean(process.env.GEMINI_API_KEY),
    });
  });

  app.post('/api/rpc', async (req, res) => {
    const payload = req.body as JsonRpcRequest;
    const response = await rpc.handle(payload);
    res.status(response.error && response.error.code === -32600 ? 400 : 200).json(response);
  });

  if (isProduction) {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  const server = app.listen(PORT, '0.0.0.0', () => {
    console.log(
      `CodeReview Studio server listening on http://0.0.0.0:${PORT} (SQLite: ${store.dbPath})`
    );
  });

  const shutdown = () => {
    server.close(() => {
      store.close();
      process.exit(0);
    });
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

startServer().catch((err) => {
  console.error('Failed to start CodeReview Studio server:', err);
  process.exit(1);
});
