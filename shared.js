// Shared helpers: base64url, AES-GCM encrypt/decrypt, QR as SVG.
const VV = (() => {
  const b64u = {
    enc(buf) {
      const bytes = new Uint8Array(buf);
      let s = "";
      bytes.forEach((b) => (s += String.fromCharCode(b)));
      return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
    },
    dec(str) {
      str = str.replace(/-/g, "+").replace(/_/g, "/");
      while (str.length % 4) str += "=";
      const s = atob(str);
      const out = new Uint8Array(s.length);
      for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
      return out;
    },
  };

  const randomB64u = (n) => b64u.enc(crypto.getRandomValues(new Uint8Array(n)));

  async function importKey(keyB64u) {
    return crypto.subtle.importKey("raw", b64u.dec(keyB64u), "AES-GCM", false, ["encrypt", "decrypt"]);
  }

  async function encrypt(obj, keyB64u) {
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const key = await importKey(keyB64u);
    const data = new TextEncoder().encode(JSON.stringify(obj));
    const ct = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, data);
    return { iv: b64u.enc(iv), ct: b64u.enc(ct) };
  }

  async function decrypt(entry, keyB64u) {
    const key = await importKey(keyB64u);
    const pt = await crypto.subtle.decrypt({ name: "AES-GCM", iv: b64u.dec(entry.iv) }, key, b64u.dec(entry.ct));
    return JSON.parse(new TextDecoder().decode(pt));
  }

  // Accepts a plain link OR a pasted <iframe ...> embed code; returns the URL.
  function extractUrl(input) {
    input = (input || "").trim();
    const m = input.match(/<iframe[^>]*\ssrc\s*=\s*["']([^"']+)["']/i);
    if (m) return m[1].replace(/&amp;/g, "&");
    return input;
  }

  // Turns any Google Drive share link into the embeddable /preview URL.
  // Other links (e.g. SharePoint) are passed through unchanged.
  function toEmbedUrl(input) {
    const url = extractUrl(input);
    let m = url.match(/drive\.google\.com\/file\/d\/([\w-]+)/i) ||
            url.match(/drive\.google\.com\/(?:open|uc)\?(?:[^#]*&)?id=([\w-]+)/i);
    if (m) return `https://drive.google.com/file/d/${m[1]}/preview`;
    // Google Drive folder -> embeddable grid view of the folder's files
    m = url.match(/drive\.google\.com\/(?:drive\/(?:u\/\d+\/)?folders\/|embeddedfolderview\?id=)([\w-]+)/i) ||
        url.match(/drive\.google\.com\/drive\/[^?#]*\?(?:[^#]*&)?id=([\w-]+)/i) ||
        url.match(/drive\.google\.com\/folderview\?(?:[^#]*&)?id=([\w-]+)/i);
    if (m) return `https://drive.google.com/embeddedfolderview?id=${m[1]}#grid`;
    return url;
  }

  const isFolder = (u) => /embeddedfolderview\?id=/i.test(u || "");
  // The normal "open in Drive" page for fallback links
  function openUrl(u) {
    let m = (u || "").match(/embeddedfolderview\?id=([\w-]+)/i);
    if (m) return `https://drive.google.com/drive/folders/${m[1]}`;
    return (u || "").replace(/\/preview(\?.*)?$/, "/view");
  }

  function qrSvg(text, px) {
    const qr = qrcode(0, "M");
    qr.addData(text);
    qr.make();
    const n = qr.getModuleCount();
    const quiet = 4;
    const size = n + quiet * 2;
    let path = "";
    for (let r = 0; r < n; r++)
      for (let c = 0; c < n; c++)
        if (qr.isDark(r, c)) path += `M${c + quiet} ${r + quiet}h1v1h-1z`;
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" width="${px || 220}" height="${px || 220}" shape-rendering="crispEdges"><rect width="${size}" height="${size}" fill="#fff"/><path d="${path}" fill="#000"/></svg>`;
  }

  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  return { b64u, randomB64u, encrypt, decrypt, extractUrl, toEmbedUrl, isFolder, openUrl, qrSvg, esc };
})();
