import express from 'express';
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '../../..');
const zones = JSON.parse(readFileSync(join(root, 'content/zones.json'), 'utf8'));

const app = express();
app.get('/api/health', (_req, res) => res.json({ ok: true }));
app.get('/api/zones', (_req, res) => res.json(zones));

// Em produção serve o frontend compilado (npm start)
const dist = join(root, 'apps/web/dist');
if (existsSync(dist)) app.use(express.static(dist));

const port = process.env.PORT || 3001;
app.listen(port, () => console.log(`[api] http://localhost:${port}`));
