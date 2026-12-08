const $ = selector => document.querySelector(selector);
const toast = message => {
  const el = $("#toast"); el.textContent = message; el.classList.add("show");
  clearTimeout(toast.timer); toast.timer = setTimeout(() => el.classList.remove("show"), 3200);
};
const escapeHtml = value => String(value ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const size = bytes => bytes < 1024*1024 ? (bytes/1024).toFixed(0)+" KB" : (bytes/1024/1024).toFixed(2)+" MB";
let library = [];

async function load() { library = await window.runpayload.list(); render(); }
function render() {
  $("#repo-count").textContent = library.length;
  const root = $("#repository-list");
  if (!library.length) {
    root.innerHTML = '<div class="empty"><div class="empty-icon">⌁</div><strong>Your library is empty</strong><p>Add a GitHub repository above to get started.</p></div>';
    return;
  }
  root.innerHTML = library.map(repo => {
    const assets = repo.assets || [], cached = repo.cached || [];
    const assetHtml = assets.length ? assets.map(asset => {
      const local = cached.find(c => c.assetId === asset.id);
      return '<div class="asset-line"><span>'+escapeHtml(asset.name)+'</span><span>· '+size(asset.size)+'</span>'+
        (local ? '<span style="color:#62d895">✓ Cached</span><button class="small-btn" data-reveal="'+escapeHtml(local.path)+'">Show file</button>' :
        '<button class="small-btn download" data-download="'+escapeHtml(repo.fullName)+'" data-asset="'+asset.id+'">↓ Download</button>')+'</div>';
    }).join("") : '<div class="asset-line">No .elf assets found in the latest published release.</div>';
    return '<article class="repo-card"><div class="repo-main"><div class="repo-title">'+escapeHtml(repo.fullName)+'</div><div class="repo-sub">'+escapeHtml(repo.releaseName || "No release")+' · '+escapeHtml(repo.releaseTag || "")+'</div><div class="repo-meta">'+(repo.supported ? assets.length+" ELF release asset(s)" : "No downloadable ELF release asset")+' · '+cached.length+' cached</div>'+assetHtml+'</div><div class="repo-actions"><button class="small-btn" data-refresh="'+escapeHtml(repo.fullName)+'">↻ Refresh</button><button class="small-btn danger" data-remove="'+escapeHtml(repo.fullName)+'">Remove</button></div></article>';
  }).join("");
}
async function busy(button, action) {
  if (!button) return;
  const old = button.textContent; button.disabled = true;
  try { await action(); } catch (e) { toast(e.message || String(e)); }
  finally { button.disabled = false; button.textContent = old; }
}
$("#add-repo").addEventListener("click", async () => busy($("#add-repo"), async () => {
  const url = $("#repo-url").value.trim(); if (!url) return toast("Paste a GitHub repository URL first.");
  const item = await window.runpayload.add(url); library.push(item); $("#repo-url").value = ""; render();
  toast(item.supported ? "Repository added to your library." : "Repository added, but no ELF release asset was found.");
}));
$("#repo-url").addEventListener("keydown", e => { if (e.key === "Enter") $("#add-repo").click(); });
$("#refresh-all").addEventListener("click", async () => busy($("#refresh-all"), async () => {
  const results = await window.runpayload.refreshAll();
  await load();
  const failed = results.filter(x => !x.ok);
  toast(failed.length ? "Refresh completed with "+failed.length+" error(s)." : "All repositories are up to date.");
}));
$("#repository-list").addEventListener("click", async e => {
  const b = e.target.closest("button"); if (!b) return;
  await busy(b, async () => {
    if (b.dataset.refresh) {
      const fresh = await window.runpayload.refresh(b.dataset.refresh);
      library = library.map(x => x.fullName === fresh.fullName ? fresh : x); render(); toast("Repository refreshed.");
    } else if (b.dataset.remove) {
      library = await window.runpayload.remove(b.dataset.remove); render(); toast("Repository removed from the library.");
    } else if (b.dataset.download) {
      const file = await window.runpayload.download(b.dataset.download, Number(b.dataset.asset));
      await load(); toast("Downloaded and cached: "+file.name);
    } else if (b.dataset.reveal) {
      await window.runpayload.reveal(b.dataset.reveal);
    }
  });
});
load().catch(error => toast(error.message));
