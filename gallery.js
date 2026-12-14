// Photo gallery for shared Google Drive folders (needs an API key in config.js).
const Gallery = (() => {
  const cfg = () => window.VV_CONFIG || {};
  const enabled = () => !!cfg().apiKey;
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const folderId = (u) => ((u || "").match(/id=([\w-]+)/) || [])[1];

  async function list(fid) {
    let files = [], tok = "";
    do {
      const q = encodeURIComponent(`'${fid}' in parents and trashed=false and mimeType contains 'image/'`);
      const url = `https://www.googleapis.com/drive/v3/files?q=${q}&pageSize=1000&orderBy=name&fields=nextPageToken,files(id,name,mimeType,thumbnailLink)&key=${cfg().apiKey}` + (tok ? `&pageToken=${encodeURIComponent(tok)}` : "");
      const r = await fetch(url);
      if (!r.ok) throw new Error("Google Drive replied " + r.status);
      const d = await r.json();
      files = files.concat(d.files || []);
      tok = d.nextPageToken || "";
    } while (tok);
    return files;
  }
  const thumb = (f, s) => f.thumbnailLink ? f.thumbnailLink.replace(/=s\d+(-c)?$/, `=s${s}`) : `https://drive.google.com/thumbnail?id=${f.id}&sz=w${s}`;
  const mediaUrl = (f) => `https://www.googleapis.com/drive/v3/files/${f.id}?alt=media&key=${cfg().apiKey}`;

  // ---- minimal ZIP (store, no compression) ----
  const crcT = (() => { const t = []; for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  const crc32 = (u8) => { let c = 0xFFFFFFFF; for (let i = 0; i < u8.length; i++) c = crcT[(c ^ u8[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };
  function makeZip(entries) {
    const enc = new TextEncoder(), parts = [], central = [];
    let off = 0, csize = 0;
    for (const e of entries) {
      const n = enc.encode(e.name), crc = crc32(e.data), sz = e.data.length;
      const lh = new DataView(new ArrayBuffer(30));
      lh.setUint32(0, 0x04034b50, true); lh.setUint16(4, 20, true); lh.setUint16(6, 0x0800, true);
      lh.setUint16(12, 0x21, true); lh.setUint32(14, crc, true); lh.setUint32(18, sz, true); lh.setUint32(22, sz, true); lh.setUint16(26, n.length, true);
      parts.push(lh.buffer, n, e.data);
      const ch = new DataView(new ArrayBuffer(46));
      ch.setUint32(0, 0x02014b50, true); ch.setUint16(4, 20, true); ch.setUint16(6, 20, true); ch.setUint16(8, 0x0800, true);
      ch.setUint16(14, 0x21, true); ch.setUint32(16, crc, true); ch.setUint32(20, sz, true); ch.setUint32(24, sz, true); ch.setUint16(28, n.length, true); ch.setUint32(42, off, true);
      central.push(ch.buffer, n); csize += 46 + n.length; off += 30 + n.length + sz;
    }
    const end = new DataView(new ArrayBuffer(22));
    end.setUint32(0, 0x06054b50, true); end.setUint16(8, entries.length, true); end.setUint16(10, entries.length, true); end.setUint32(12, csize, true); end.setUint32(16, off, true);
    return new Blob([...parts, ...central, end.buffer], { type: "application/zip" });
  }

  function saveBlob(blob, name) {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 60000);
  }

  function notice() {
    return new Promise((resolve) => {
      const m = document.createElement("div");
      m.className = "gal-modal";
      m.innerHTML = `<div class="gal-dialog" role="alertdialog" aria-modal="true">
        <h2>📷 Before you download</h2>
        <p><strong>Please do not post any images of other students online or on social media.</strong></p>
        <p class="hint">These photos are shared privately for your family only.</p>
        <div class="row" style="justify-content:flex-end"><button class="secondary" id="nNo">Cancel</button><button id="nYes">I understand – download</button></div></div>`;
      document.body.appendChild(m);
      m.querySelector("#nYes").onclick = () => { m.remove(); resolve(true); };
      m.querySelector("#nNo").onclick = () => { m.remove(); resolve(false); };
    });
  }

  async function open(fid, title) {
    const root = document.createElement("div");
    root.className = "gal";
    root.innerHTML = `
      <div class="gal-bar"><button class="secondary small" id="gClose">✕ Close</button><strong class="gal-title">${esc(title || "Gallery")}</strong></div>
      <div class="gal-tools">
        <button class="secondary small" id="gAll">Select all</button>
        <button class="secondary small" id="gNone">Clear</button>
        <button class="small" id="gDlSel" disabled>Download selected (0)</button>
        <button class="small" id="gDlAll">Download all</button>
      </div>
      <div class="gal-status" id="gStatus">Loading photos…</div>
      <div class="gal-grid" id="gGrid"></div>`;
    document.body.appendChild(root);
    document.body.style.overflow = "hidden";
    const $ = (id) => root.querySelector("#" + id);
    const status = (t) => ($("gStatus").textContent = t);
    let files = [];
    const sel = new Set();
    let lb = null, idx = 0;

    const close = () => { lb && closeLb(); root.remove(); document.body.style.overflow = ""; document.removeEventListener("keydown", onKey); };
    $("gClose").onclick = close;

    function refreshCount() {
      $("gDlSel").textContent = `Download selected (${sel.size})`;
      $("gDlSel").disabled = !sel.size;
      root.querySelectorAll(".gal-item").forEach((el) => {
        const on = sel.has(el.dataset.id);
        el.classList.toggle("on", on);
        el.querySelector("input").checked = on;
      });
      if (lb) lb.querySelector("#lbTick").checked = sel.has(files[idx].id);
    }
    const toggle = (id) => { sel.has(id) ? sel.delete(id) : sel.add(id); refreshCount(); };

    async function download(list) {
      if (!list.length) return;
      if (!(await notice())) return;
      try {
        if (list.length === 1) {
          status("Downloading…");
          const r = await fetch(mediaUrl(list[0])); if (!r.ok) throw new Error(r.status);
          saveBlob(await r.blob(), list[0].name);
        } else {
          const entries = [], used = new Set();
          for (let i = 0; i < list.length; i++) {
            status(`Preparing ${i + 1} of ${list.length}… please keep this page open`);
            const r = await fetch(mediaUrl(list[i])); if (!r.ok) throw new Error(r.status);
            let name = list[i].name, n = 1;
            while (used.has(name)) name = list[i].name.replace(/(\.[^.]*)?$/, ` (${n++})$1`);
            used.add(name);
            entries.push({ name, data: new Uint8Array(await r.arrayBuffer()) });
          }
          saveBlob(makeZip(entries), "photos.zip");
        }
        status(`${files.length} photo${files.length === 1 ? "" : "s"} – tap a photo to view it bigger.`);
      } catch (e) {
        status("Sorry, the download didn’t work. Try fewer photos at once, or open the folder in Google Drive.");
      }
    }
    $("gAll").onclick = () => { files.forEach((f) => sel.add(f.id)); refreshCount(); };
    $("gNone").onclick = () => { sel.clear(); refreshCount(); };
    $("gDlSel").onclick = () => download(files.filter((f) => sel.has(f.id)));
    $("gDlAll").onclick = () => download(files);

    // ---- lightbox ----
    function showLb(i) {
      idx = (i + files.length) % files.length;
      const f = files[idx];
      lb.querySelector("#lbImg").src = thumb(f, 1600);
      lb.querySelector("#lbCap").textContent = `${idx + 1} / ${files.length}`;
      lb.querySelector("#lbTick").checked = sel.has(f.id);
    }
    function openLb(i) {
      lb = document.createElement("div");
      lb.className = "gal-lb";
      lb.innerHTML = `<button class="lb-x" id="lbX" aria-label="Close">✕</button>
        <button class="lb-n lb-prev" id="lbPrev" aria-label="Previous">‹</button>
        <img id="lbImg" alt="">
        <button class="lb-n lb-next" id="lbNext" aria-label="Next">›</button>
        <div class="lb-foot"><label><input type="checkbox" id="lbTick"> Select this photo</label><span id="lbCap"></span></div>`;
      root.appendChild(lb);
      lb.querySelector("#lbX").onclick = closeLb;
      lb.querySelector("#lbPrev").onclick = () => showLb(idx - 1);
      lb.querySelector("#lbNext").onclick = () => showLb(idx + 1);
      lb.querySelector("#lbTick").onchange = () => toggle(files[idx].id);
      let x0 = null;
      lb.addEventListener("touchstart", (e) => (x0 = e.touches[0].clientX), { passive: true });
      lb.addEventListener("touchend", (e) => { if (x0 === null) return; const dx = e.changedTouches[0].clientX - x0; if (Math.abs(dx) > 50) showLb(idx + (dx < 0 ? 1 : -1)); x0 = null; });
      showLb(i);
    }
    function closeLb() { lb && lb.remove(); lb = null; }
    function onKey(e) {
      if (e.key === "Escape") lb ? closeLb() : close();
      else if (lb && e.key === "ArrowLeft") showLb(idx - 1);
      else if (lb && e.key === "ArrowRight") showLb(idx + 1);
    }
    document.addEventListener("keydown", onKey);

    try {
      files = await list(fid);
      if (!files.length) { status("No photos found in this folder."); $("gDlAll").disabled = true; return; }
      status(`${files.length} photo${files.length === 1 ? "" : "s"} – tap a photo to view it bigger, or tick the box to select it.`);
      $("gGrid").innerHTML = files.map((f, i) => `<div class="gal-item" data-id="${f.id}" data-i="${i}">
          <img loading="lazy" src="${thumb(f, 400)}" alt="${esc(f.name)}" onerror="this.onerror=null;this.src='https://drive.google.com/thumbnail?id=${f.id}&sz=w400'">
          <label class="gal-tick"><input type="checkbox" aria-label="Select ${esc(f.name)}"></label></div>`).join("");
      $("gGrid").onclick = (e) => {
        const item = e.target.closest(".gal-item"); if (!item) return;
        if (e.target.closest(".gal-tick")) { if (e.target.tagName === "INPUT") toggle(item.dataset.id); return; }
        openLb(+item.dataset.i);
      };
    } catch (e) {
      status("Sorry, the gallery couldn’t load. Please use the folder view instead.");
    }
  }
  return { enabled, folderId, open };
})();
