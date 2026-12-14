# Video Vault

Private, QR-code-only video sharing for a classroom. Videos stay in your personal Google Drive; this site only holds an encrypted list.

## Put it on GitHub Pages
1. Create a repo (e.g. `videovault`) and upload every file in this folder (keep the `vendor` folder).
2. Repo → Settings → Pages → Source: *Deploy from a branch* → `main` / root → Save.
3. Your site will be at `https://YOURNAME.github.io/videovault/`.

## Each video
1. In Google Drive, right-click the video → Share → General access → **Anyone with the link** (Viewer) → Copy link.
2. Open `https://YOURNAME.github.io/videovault/admin.html`, paste the link, add title and student name.
3. Click **Download videos.json**, upload it to the repo (replace the old one).
4. Click **Check what's published** until the video shows *Published*, then **Print QR**.

## Security model
- Each QR code contains `index.html#ID.KEY`. The part after `#` is never sent to any server.
- `videos.json` contains only AES-256-GCM encrypted data; without a video's KEY nobody can read its link or even its title.
- The Admin button on the landing page asks for a password (checked in the browser; it is a convenience gate, not strong security – the real protection is that nothing sensitive is stored on the site).
- The library with keys lives in the admin's browser (localStorage). Use **Backup** (keep private; do not upload to GitHub).
- Removing a video + re-uploading `videos.json` kills its QR code. To fully revoke, also stop sharing the file in Google Drive.

## Turning on the photo gallery (optional, for folders)
The gallery lists a shared Drive folder's photos so parents can click through them, tick photos and download them (a ZIP for several). It needs a free Google API key:
1. Go to https://console.cloud.google.com → create a project (any name).
2. APIs & Services → Library → search **Google Drive API** → Enable.
3. APIs & Services → Credentials → Create credentials → **API key**.
4. Edit the key: *Application restrictions* → Websites → add `https://aurabotsubjects.github.io/*`; *API restrictions* → Restrict key → Google Drive API only. Save.
5. Paste the key into `config.js` (between the quotes) and upload `config.js` to the repo.
Without a key the folder still shows in the normal Drive grid view; the "View as gallery" button just doesn't appear.
Note: the key is visible to anyone who views the site's code, which is normal for these keys – the restrictions above are what protect it.
