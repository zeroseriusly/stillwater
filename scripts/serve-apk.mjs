import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const APK_PATH = path.join(ROOT, 'Stillwater.apk');
const GRADLE_PATH = path.join(ROOT, 'android', 'app', 'build.gradle');

function getAppVersion() {
  try {
    const content = fs.readFileSync(GRADLE_PATH, 'utf8');
    const match = content.match(/versionName\s+"([^"]+)"/);
    return match ? match[1] : '1.2';
  } catch {
    return '1.2';
  }
}

function getLanIPs() {
  const nets = os.networkInterfaces();
  const ips = [];
  for (const name of Object.keys(nets)) {
    for (const net of nets[name] ?? []) {
      if (net.family === 'IPv4' && !net.internal) {
        ips.push({ name, address: net.address });
      }
    }
  }
  return ips;
}

function getApkMeta() {
  if (!fs.existsSync(APK_PATH)) return null;
  const stat = fs.statSync(APK_PATH);
  return {
    sizeBytes: stat.size,
    sizeMb: (stat.size / (1024 * 1024)).toFixed(2),
    updatedAt: stat.mtime.toLocaleString(undefined, {
      dateStyle: 'medium',
      timeStyle: 'short',
    }),
  };
}

function renderHtml(meta) {
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>Download Stillwater for Android</title>
  <style>
    * { box-sizing: border-box; }
    body {
      margin: 0;
      min-height: 100vh;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 24px 16px;
      background: #F6F3EC;
      color: #24231F;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
    }
    .card {
      width: 100%;
      max-width: 440px;
      background: #FCFBF7;
      border: 1px solid #E4DEC9;
      border-radius: 20px;
      padding: 28px 24px;
      box-shadow: 0 10px 28px rgba(36, 35, 31, 0.08);
    }
    .brand { display: flex; align-items: center; gap: 10px; margin-bottom: 14px; }
    h1 { font-family: Georgia, serif; font-size: 1.7rem; font-weight: 500; margin: 0 0 6px; }
    .meta { color: #6E6A61; font-size: 0.9rem; margin: 0 0 20px; }
    .btn {
      display: block;
      width: 100%;
      text-align: center;
      padding: 14px 18px;
      border-radius: 12px;
      background: #4F6D5A;
      color: #FCFBF7;
      text-decoration: none;
      font-weight: 600;
      font-size: 1rem;
      margin-bottom: 18px;
    }
    .btn:hover { background: #425C4C; }
    .note {
      background: rgba(79, 109, 90, 0.1);
      border: 1px solid rgba(79, 109, 90, 0.25);
      border-radius: 12px;
      padding: 12px 14px;
      font-size: 0.88rem;
      line-height: 1.5;
      color: #35473C;
      margin-bottom: 18px;
    }
    ol { margin: 0; padding-left: 20px; color: #4C4942; font-size: 0.92rem; line-height: 1.65; }
    li + li { margin-top: 6px; }
    .missing { color: #A14F44; font-weight: 500; }
  </style>
</head>
<body>
  <div class="card">
    <div class="brand">
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="34" height="34">
        <circle cx="32" cy="32" r="26" fill="none" stroke="#4F6D5A" stroke-width="2.5" opacity="0.28"/>
        <circle cx="32" cy="32" r="17" fill="none" stroke="#4F6D5A" stroke-width="3" opacity="0.58"/>
        <circle cx="32" cy="32" r="8.5" fill="none" stroke="#4F6D5A" stroke-width="3.5" opacity="0.95"/>
        <circle cx="32" cy="32" r="2.8" fill="#B67B43"/>
      </svg>
      <span style="font-family: Georgia, serif; font-size: 1.4rem;">Stillwater</span>
    </div>
    <h1>Install on Android</h1>
    ${
      meta
        ? `<p class="meta">Version ${getAppVersion()} · ${meta.sizeMb} MB · Built ${meta.updatedAt}</p>
           <a class="btn" href="/Stillwater.apk" download="Stillwater.apk">Download Stillwater.apk</a>`
        : `<p class="missing">Stillwater.apk was not found in this folder yet.</p>`
    }
    <div class="note">
      <strong>Updating an older Stillwater?</strong> Just install this new APK right over it — <strong>all your saved notes, goals, principles, and finances stay safe</strong> (do not uninstall first).
    </div>
    <ol>
      <li>Tap <strong>Download Stillwater.apk</strong> above.</li>
      <li>Open the downloaded file from your notification bar or <strong>Downloads</strong>.</li>
      <li>If asked, allow <em>Install unknown apps</em> for your browser, then tap <strong>Install / Update</strong>.</li>
    </ol>
  </div>
</body>
</html>`;
}

const server = http.createServer((req, res) => {
  const urlPath = (req.url || '/').split('?')[0];

  if (urlPath === '/Stillwater.apk') {
    const meta = getApkMeta();
    if (!meta) {
      res.writeHead(404, { 'Content-Type': 'text/plain' });
      res.end('Stillwater.apk not found');
      return;
    }
    res.writeHead(200, {
      'Content-Type': 'application/vnd.android.package-archive',
      'Content-Disposition': 'attachment; filename="Stillwater.apk"',
      'Content-Length': meta.sizeBytes,
      'Cache-Control': 'no-cache',
    });
    if (req.method === 'HEAD') {
      res.end();
      return;
    }
    fs.createReadStream(APK_PATH).pipe(res);
    return;
  }

  const html = renderHtml(getApkMeta());
  res.writeHead(200, {
    'Content-Type': 'text/html; charset=utf-8',
    'Cache-Control': 'no-cache',
  });
  if (req.method === 'HEAD') {
    res.end();
    return;
  }
  res.end(html);
});

function start(port) {
  server.once('error', (err) => {
    if (err.code === 'EADDRINUSE' && port === 8080) {
      start(8081);
      return;
    }
    console.error('Could not start APK download server:', err.message);
    process.exit(1);
  });

  server.listen(port, '0.0.0.0', () => {
    const ips = getLanIPs();
    console.log('');
    console.log('Stillwater APK download site is live on your Wi-Fi:');
    console.log(`  This PC : http://localhost:${port}/`);
    for (const ip of ips) {
      console.log(`  Phone   : http://${ip.address}:${port}/  (${ip.name})`);
    }
    console.log('');
    console.log('Make sure your phone is on the same Wi-Fi network, open the Phone link, and tap Download.');
  });
}

start(8080);
