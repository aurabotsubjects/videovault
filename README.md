# Video Vault

Private, QR-code-only video sharing for a classroom. Videos stay in SharePoint; this site only holds an encrypted list.

## Put it on GitHub Pages
1. Create a repo (e.g. `videovault`) and upload every file in this folder (keep the `vendor` folder).
2. Repo → Settings → Pages → Source: *Deploy from a branch* → `main` / root → Save.
3. Your site will be at `https://YOURNAME.github.io/videovault/`.

## Each video
1. In SharePoint share the video with **"Anyone with the link can view"** (parents aren't in your school's Microsoft tenant, so people-only links won't work for them).
2. Open `https://YOURNAME.github.io/videovault/admin.html`, paste the link (or the Embed code), add title and student name.
3. Click **Download videos.json**, upload it to the repo (replace the old one).
4. Click **Check what's published** until the video shows *Published*, then **Print QR**.

## Security model
- Each QR code contains `index.html#ID.KEY`. The part after `#` is never sent to any server.
- `videos.json` contains only AES-256-GCM encrypted data; without a video's KEY nobody can read its link or even its title.
- The Admin button on the landing page asks for a password (checked in the browser; it is a convenience gate, not strong security – the real protection is that nothing sensitive is stored on the site).
- The library with keys lives in the admin's browser (localStorage). Use **Backup** (keep private; do not upload to GitHub).
- Removing a video + re-uploading `videos.json` kills its QR code. To fully revoke, also stop sharing the file in SharePoint.
