# Stillwater Setup Guide (Simple & Free — $0)

Stillwater is built so you **never have to pay** for servers, databases, or app stores.  
Everything works right on your device first. You can turn on the free AI and free Google Drive sync whenever you are ready.

---

## 1. Install `Stillwater.apk` directly on your Android phone (recommended!)

I built a real standalone Android app file right inside this folder: **`Stillwater.apk`**.

1. **Download `Stillwater.apk` straight over your home Wi-Fi:**
   - Run `npm run apk:share` in this folder on your PC.
   - Open the **Phone** link it prints (e.g., `http://192.168.x.x:8080/`) in Chrome on your Android phone (connected to the same Wi-Fi).
   - Tap **Download Stillwater.apk**.
   - *(Or copy `Stillwater.apk` to your phone via USB cable / WhatsApp / Google Drive.)*
2. On your Android phone, tap **`Stillwater.apk`**.
3. If Android asks *"For your security, your phone is not allowed to install unknown apps"*, tap **Settings → Allow from this source**, then go back and tap **Install / Update**.
4. **Updating never deletes your data:** Because every APK uses the exact same app ID (`com.stillwater.app`), installing a newer version right over the old one keeps all your saved notes, goals, principles, and finances intact. *(Never uninstall the old version first!)*

### Backing up from your Android phone
- Tap **Settings → Download Backup** inside Stillwater.
- Android's **Share menu** opens so you can save the `.json` backup straight into **Google Drive** or **Files** in 2 taps.
- Your free **Google Gemini API key** and **Copy Context / Paste AI Updates** both work right inside the APK.

### Updating the APK later on Windows
Whenever we make changes to Stillwater in the future, run:
```powershell
npm run android:sync
```
Then open `android/` in Gradle (or ask me to rebuild `Stillwater.apk`) and install the new APK over the old one — your saved data stays intact!

---

## 2. Run Stillwater on your Windows computer

1. Open the Stillwater project folder in Terminal / PowerShell.
2. Type:
   ```powershell
   npm run dev
   ```
3. Open the link it shows (usually `http://localhost:5173`) in Chrome or Edge.
4. That's it! Everything you write is saved safely inside your browser on your computer.

---

## 2. Get your free Google Gemini AI key (no credit card)

This unlocks the built-in AI partner inside the **Reflect** tab.

1. Go to [Google AI Studio](https://aistudio.google.com/apikey) and sign in with your Google account.
2. Click **Create API key**.
3. Copy the key (it usually starts with `AIza...`).
4. Open **Stillwater → Settings (gear icon)**.
5. Paste the key under **Free Built-in AI (Google Gemini)**.
6. Click **Test Connection**. When it says *Connected successfully*, you're ready!

> **Privacy note:** Your Gemini key is stored **only on that device**. It is never included in backup files and never sent to Google Drive.
>
> Don't want to set up a key? You can skip this completely and use **Copy Context → chat in ChatGPT/Gemini → Paste AI Updates** in the Reflect tab to automatically turn your reflection into one-tap cards for Life Areas, Goals, Tasks, Principles, and Journal notes.

---

## 3. Auto-adding Goals, Tasks, Principles & Life Areas from ChatGPT / Gemini

1. Open **Stillwater → Reflect**.
2. Tap **Copy Context** and paste it into ChatGPT, Gemini, or Claude.
3. Chat freely as long as you want.
4. When you're done, ask the AI for your Stillwater updates (or tap **Paste AI Updates → Copy follow-up ask** and send that message).
5. Copy the AI's reply, go back to **Stillwater → Reflect → Paste AI Updates**, paste it in, and tap **Find & Preview Updates**.
6. Review each suggestion and tap **Approve** (or **Approve all**) — nothing changes until you say yes!

---

## 4. Put Stillwater online for $0 & add it to your phone

To use Stillwater on both your phone and computer (and install it like a real app on your home screen), publish it on a free host. **Cloudflare Pages** or **Vercel** both have generous free plans with no credit card needed.

### Easiest way (no coding needed)

1. Run this command once on your computer to build the final app folder:
   ```powershell
   npm run build
   ```
   This creates a folder called `dist`.
2. Go to [Netlify Drop](https://app.netlify.com/drop) or [Cloudflare Pages](https://pages.cloudflare.com/) and create a free account.
3. Upload the **`dist`** folder (drag and drop it onto the page).
4. You'll get a free private web link (like `https://my-stillwater.netlify.app`).

### Add it to your phone's home screen

- **Android (Chrome):** Open your link → tap the **⋮ menu** → tap **Add to Home screen** / **Install app**.
- **iPhone (Safari):** Open your link → tap the **Share** button → tap **Add to Home Screen**.

Now Stillwater opens full-screen just like a normal app—even offline!

---

## 4. Set up free Google Drive Sync (optional)

Your data is already protected with the **Download Backup / Restore Backup** buttons in Settings.  
If you also want automatic cloud backup + syncing between your phone and PC through your own private Google Drive:

1. Go to [Google Cloud Console](https://console.cloud.google.com/) and sign in.
2. Click **Select a project → New Project**, name it `Stillwater`, and click **Create**.
3. In the left menu, go to **APIs & Services → Library**.
   - Search for **Google Drive API** and click **Enable**.
4. Go to **APIs & Services → OAuth consent screen**.
   - Choose **External** (for personal Gmail) → click **Create**.
   - Fill in App name (`Stillwater`) and your email → save through the steps.
   - Under **Test users**, add your own Gmail address so only you can sign in while it's private.
   - Under **Scopes**, add `.../auth/drive.appdata` (this gives Stillwater access **only** to its own hidden folder—it can never see your personal photos or documents).
5. Go to **APIs & Services → Credentials → Create Credentials → OAuth client ID**.
   - Application type: **Web application**.
   - Under **Authorized JavaScript origins**, add:
     - `http://localhost:5173` (for testing on your computer)
     - Your deployed link, e.g. `https://my-stillwater.netlify.app` (for your phone & PC)
   - Click **Create** and copy the **Client ID** (ends with `.apps.googleusercontent.com`).
6. Open **Stillwater → Settings → Google Drive Sync & Backup**.
7. Paste your Client ID, click **Save Client ID**, then click **Connect & Sync Now**.

> **Smart merging:** When you sync from your phone and PC, Stillwater merges your notes safely instead of overwriting them, and it always keeps every version of your evolving principles!

---

## 5. Renaming the app later

If you decide to launch Stillwater under a different name, simply change `"Stillwater"` in:
- `index.html`
- `public/manifest.webmanifest`
- `src/components/Layout.tsx`
- `src/components/WelcomeOnboarding.tsx`
