import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import {fileURLToPath} from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const DEFAULT_APPS_SCRIPT_URL =
  'https://script.google.com/macros/s/AKfycbwpmWmqTSv8uYIaaD7pU95hKurilC5H-bCV-VSXcQeeQBgFHXV27RpCvl6cAaP8CGNx/exec';

function isValidAppsScriptUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw);
    return (
      parsed.protocol === 'https:' &&
      parsed.hostname === 'script.google.com' &&
      parsed.pathname.startsWith('/macros/s/')
    );
  } catch {
    return false;
  }
}

async function startServer() {
  const app = express();
  const port = Number(process.env.PORT) || 3000;

  app.get('/api/health', (_req, res) => {
    res.json({ok: true});
  });

  app.get('/api/sales', async (req, res) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');

    const requestedUrl = typeof req.query.url === 'string' ? req.query.url.trim() : '';
    const targetUrl =
      requestedUrl ||
      process.env.APPS_SCRIPT_URL ||
      process.env.APPS_SCRIPT_WEB_APP_URL ||
      DEFAULT_APPS_SCRIPT_URL;

    if (!isValidAppsScriptUrl(targetUrl)) {
      res.status(400).json({
        ok: false,
        error: 'Invalid Google Apps Script Web App URL. Expected https://script.google.com/macros/s/...',
      });
      return;
    }

    let requestUrl: string;
    try {
      const urlObj = new URL(targetUrl);
      urlObj.searchParams.set('_', String(Date.now()));
      requestUrl = urlObj.toString();
    } catch {
      res.status(400).json({
        ok: false,
        error: 'Malformed Google Apps Script Web App URL.',
      });
      return;
    }

    let bodyText: string;
    try {
      const upstream = await fetch(requestUrl, {
        method: 'GET',
        redirect: 'follow',
        cache: 'no-store',
        headers: {
          Accept: 'application/json',
        },
      });
      bodyText = await upstream.text();
    } catch (err) {
      const reason = err instanceof Error ? err.message : String(err);
      res.status(502).json({
        ok: false,
        error: `Failed to reach Google Apps Script: ${reason}`,
      });
      return;
    }

    if (bodyText.trimStart().startsWith('<')) {
      res.status(200).json({
        ok: false,
        error:
          'The Apps Script URL returned a web page instead of JSON. Check the deployment: Execute as Me, access Anyone, latest version.',
      });
      return;
    }

    let parsed: unknown;
    try {
      parsed = JSON.parse(bodyText);
    } catch (err) {
      const reason = err instanceof Error ? err.message : 'Invalid JSON';
      res.status(200).json({
        ok: false,
        error: `Google Apps Script returned invalid JSON: ${reason}`,
      });
      return;
    }

    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      const payload = parsed as Record<string, unknown>;
      if (payload.ok === true) {
        res.status(200).json(payload);
        return;
      }
      if (payload.ok === false) {
        res.status(200).json({
          ok: false,
          error: String(payload.error || 'Google Apps Script returned an error.'),
        });
        return;
      }
    }

    res.status(200).json({
      ok: false,
      error: 'Google Apps Script JSON response did not match the expected { ok, meta, data } format.',
    });
  });

  if (process.env.NODE_ENV !== 'production') {
    const {createServer: createViteServer} = await import('vite');
    const vite = await createViteServer({
      server: {middlewareMode: true},
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`Server listening on http://0.0.0.0:${port}`);
  });
}

startServer();
