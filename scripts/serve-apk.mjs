import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const APK_PATH = path.join(ROOT, 'Stillwater.apk');
const RESCUE_APK_PATH = path.join(ROOT, 'Stillwater-Rescue.apk');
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

function getFileMeta(filePath) {
  if (!fs.existsSync(filePath)) return null;
  const stat = fs.statSync(filePath);
  return {
    sizeBytes: stat.size,
    sizeMb: (stat.size / (1024 * 1024)).toFixed(2),
    updatedAt: stat.mtime.toLocaleString(undefined, {
      dateStyle: 'medium',
      timeStyle: 'short',
    }),
  };
}

function renderHtml(meta, rescueMeta) {
  const version = getAppVersion();
  const hasMigration = Boolean(meta && rescueMeta);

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
      max-width: 460px;
      background: #FCFBF7;
      border: 1px solid #E4DEC9;
      border-radius: 20px;
      padding: 28px 24px;
      box-shadow: 0 10px 28px rgba(36, 35, 31, 0.08);
    }
    .brand { display: flex; align-items: center; gap: 10px; margin-bottom: 14px; }
    h1 { font-family: Georgia, serif; font-size: 1.7rem; font-weight: 500; margin: 0 0 6px; }
    h2 { font-size: 1rem; font-weight: 600; margin: 0 0 6px; color: #24231F; }
    .meta { color: #6E6A61; font-size: 0.9rem; margin: 0 0 16px; }
    .btn {
      display: block;
      width: 100%;
      text-align: center;
      padding: 13px 16px;
      border-radius: 12px;
      background: #4F6D5A;
      color: #FCFBF7;
      text-decoration: none;
      font-weight: 600;
      font-size: 0.98rem;
      margin-top: 10px;
    }
    .btn:hover { background: #425C4C; }
    .btn-secondary {
      background: #EAE4D4;
      color: #2D3B32;
      border: 1px solid #D5CEB8;
    }
    .btn-secondary:hover { background: #E0D9C6; }
    .step-box {
      background: #F4F0E6;
      border: 1px solid #E4DEC9;
      border-radius: 14px;
      padding: 14px 16px;
      margin-bottom: 14px;
    }
    .step-box p {
      margin: 0 0 8px;
      font-size: 0.88rem;
      line-height: 1.5;
      color: #4C4942;
    }
    .step-box-primary {
      background: rgba(79, 109, 90, 0.08);
      border-color: rgba(79, 109, 90, 0.28);
    }
    .note {
      background: rgba(79, 109, 90, 0.1);
      border: 1px solid rgba(79, 109, 90, 0.25);
      border-radius: 12px;
      padding: 12px 14px;
      font-size: 0.86rem;
      line-height: 1.5;
      color: #35473C;
      margin-bottom: 16px;
    }
    ol { margin: 0; padding-left: 20px; color: #4C4942; font-size: 0.9rem; line-height: 1.65; }
    li + li { margin-top: 6px; }
    .missing { color: #A14F44; font-weight: 500; }
    code { font-size: 0.83rem; background: rgba(36, 35, 31, 0.07); padding: 1px 5px; border-radius: 5px; }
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
      hasMigration
        ? `<p class="meta">Version ${version} · One-time smooth switch to the official release</p>
           <div class="step-box">
             <h2>Step 1 — Save data from your old test app</h2>
             <p>Only needed if you have saved entries to keep. Install this right over your old Stillwater app, open it, then tap <strong>Settings → Save Backup to Phone</strong> (saves to <code>Downloads/Stillwater/</code>).</p>
             <a class="btn btn-secondary" href="/Stillwater-Rescue.apk" download="Stillwater-Rescue.apk">Download Stillwater-Rescue.apk (${rescueMeta.sizeMb} MB)</a>
           </div>
           <div class="step-box step-box-primary">
             <h2>Step 2 — Install official Stillwater v${version}</h2>
             <p><strong>Uninstall the old app once</strong>, then install this official app. Open it → <strong>Settings → Restore Backup</strong> → pick your file from <code>Downloads/Stillwater/</code>. Every future update installs right over this with no uninstall needed.</p>
             <a class="btn" href="/Stillwater.apk" download="Stillwater.apk">Download Stillwater.apk (${meta.sizeMb} MB)</a>
           </div>`
        : meta
          ? `<p class="meta">Version ${version} · ${meta.sizeMb} MB · Built ${meta.updatedAt}</p>
             <a class="btn" href="/Stillwater.apk" download="Stillwater.apk" style="margin-bottom: 18px;">Download Stillwater.apk</a>
             <div class="note">
               <strong>Updating an older Stillwater?</strong> Just install this new APK right over it — <strong>all your saved notes, goals, principles, and finances stay safe</strong> (do not uninstall first).
             </div>`
          : `<p class="missing">Stillwater.apk was not found in this folder yet.</p>`
    }
    <ol>
      <li>Tap the download button above.</li>
      <li>Open the downloaded file from your notification bar or <strong>Downloads</strong>.</li>
      <li>If asked, allow <em>Install unknown apps</em> for your browser, then tap <strong>Install / Update</strong>.</li>
      <li>If Google Play Protect appears, tap <strong>More details → Install anyway</strong>.</li>
    </ol>
  </div>
</body>
</html>`;
}

function serveApk(req, res, filePath, downloadName) {
  const meta = getFileMeta(filePath);
  if (!meta) {
    res.writeHead(404, { 'Content-Type': 'text/plain' });
    res.end(`${downloadName} not found`);
    return;
  }
  res.writeHead(200, {
    'Content-Type': 'application/vnd.android.package-archive',
    'Content-Disposition': `attachment; filename="${downloadName}"`,
    'Content-Length': meta.sizeBytes,
    'Cache-Control': 'no-cache',
  });
  if (req.method === 'HEAD') {
    res.end();
    return;
  }
  fs.createReadStream(filePath).pipe(res);
}

const server = http.createServer((req, res) => {
  const urlPath = (req.url || '/').split('?')[0];

  if (urlPath === '/Stillwater.apk') {
    serveApk(req, res, APK_PATH, 'Stillwater.apk');
    return;
  }

  if (urlPath === '/Stillwater-Rescue.apk') {
    serveApk(req, res, RESCUE_APK_PATH, 'Stillwater-Rescue.apk');
    return;
  }

  const html = renderHtml(getFileMeta(APK_PATH), getFileMeta(RESCUE_APK_PATH));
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
