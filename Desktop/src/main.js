const { app, BrowserWindow, ipcMain, dialog, shell } = require("electron");
const fs = require("node:fs/promises");
const path = require("node:path");

let win;
const userDir = () => app.getPath("userData");
const libraryFile = () => path.join(userDir(), "library.json");
const cacheDir = () => path.join(userDir(), "payload-cache");

async function readLibrary() {
  try { return JSON.parse(await fs.readFile(libraryFile(), "utf8")); }
  catch { return []; }
}
async function writeLibrary(items) {
  await fs.mkdir(userDir(), { recursive: true });
  await fs.writeFile(libraryFile(), JSON.stringify(items, null, 2));
}
function parseRepo(input) {
  let url;
  try { url = new URL(input.trim()); } catch { throw new Error("Enter a valid GitHub repository URL."); }
  if (url.hostname.toLowerCase() !== "github.com") throw new Error("Only public github.com repositories are supported.");
  const parts = url.pathname.split("/").filter(Boolean);
  if (parts.length < 2) throw new Error("Use https://github.com/owner/repository.");
  const owner = parts[0], name = parts[1].replace(/\.git$/i, "");
  if (!/^[A-Za-z0-9_.-]+$/.test(owner) || !/^[A-Za-z0-9_.-]+$/.test(name)) throw new Error("Invalid repository address.");
  return { owner, name, fullName: owner + "/" + name, url: "https://github.com/" + owner + "/" + name };
}
async function githubJson(url) {
  const response = await fetch(url, { headers: { Accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28", "User-Agent": "RunPayload-Desktop" } });
  if (response.status === 404) throw new Error("Repository or published release not found.");
  if (response.status === 403 || response.status === 429) throw new Error("GitHub API rate limit reached. Wait and try again.");
  if (!response.ok) throw new Error("GitHub API error: HTTP " + response.status);
  return response.json();
}
async function inspectRepository(repo) {
  const release = await githubJson("https://api.github.com/repos/" + repo.fullName + "/releases/latest");
  const assets = (release.assets || []).filter(a => a.name.toLowerCase().endsWith(".elf"));
  return { ...repo, releaseTag: release.tag_name || release.name || "Latest release",
    releaseName: release.name || release.tag_name || "Latest release", publishedAt: release.published_at || null,
    assets: assets.map(a => ({ id: a.id, name: a.name, size: a.size, url: a.browser_download_url, updatedAt: a.updated_at })),
    supported: assets.length > 0, checkedAt: new Date().toISOString() };
}
async function refreshOne(fullName) {
  const list = await readLibrary();
  const old = list.find(x => x.fullName.toLowerCase() === fullName.toLowerCase());
  if (!old) throw new Error("Repository is not in your library.");
  const fresh = await inspectRepository(parseRepo(old.url));
  const merged = { ...old, ...fresh, cached: old.cached || [] };
  await writeLibrary(list.map(x => x.fullName === fullName ? merged : x));
  return merged;
}
async function downloadAsset(fullName, assetId) {
  const list = await readLibrary();
  const repo = list.find(x => x.fullName === fullName);
  if (!repo) throw new Error("Repository is not in your library.");
  const asset = (repo.assets || []).find(x => x.id === assetId);
  if (!asset) throw new Error("ELF asset is no longer available. Refresh the repository.");
  await fs.mkdir(cacheDir(), { recursive: true });
  const safeRepo = fullName.replace(/[^a-z0-9_-]/gi, "_");
  const fileName = safeRepo + "__" + asset.name.replace(/[^a-z0-9._-]/gi, "_");
  const destination = path.join(cacheDir(), fileName);
  const response = await fetch(asset.url, { headers: { "User-Agent": "RunPayload-Desktop", Accept: "application/octet-stream" } });
  if (!response.ok) throw new Error("Unable to download ELF asset: HTTP " + response.status);
  const bytes = Buffer.from(await response.arrayBuffer());
  if (bytes.length < 4 || bytes.subarray(0, 4).toString("ascii") !== "\x7fELF") throw new Error("Downloaded asset is not a valid ELF file.");
  await fs.writeFile(destination, bytes);
  const cached = { assetId, name: asset.name, fileName, path: destination, size: bytes.length, releaseTag: repo.releaseTag };
  repo.cached = (repo.cached || []).filter(x => x.assetId !== assetId);
  repo.cached.push(cached);
  await writeLibrary(list);
  return cached;
}
function createWindow() {
  win = new BrowserWindow({ width: 1120, height: 800, minWidth: 850, minHeight: 640, backgroundColor: "#0b1118",
    title: "RunPayload", webPreferences: { preload: path.join(__dirname, "preload.js"), contextIsolation: true, nodeIntegration: false, sandbox: true } });
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith("https://t.me/")) shell.openExternal(url);
    return { action: "deny" };
  });
  win.loadFile(path.join(__dirname, "index.html"));
}
app.whenReady().then(async () => {
  await fs.mkdir(cacheDir(), { recursive: true });
  createWindow();
  app.on("activate", () => { if (BrowserWindow.getAllWindows().length === 0) createWindow(); });
});
app.on("window-all-closed", () => { if (process.platform !== "darwin") app.quit(); });

ipcMain.handle("library:list", readLibrary);
ipcMain.handle("library:add", async (_event, input) => {
  const repo = parseRepo(input), list = await readLibrary();
  if (list.some(x => x.fullName.toLowerCase() === repo.fullName.toLowerCase())) throw new Error("This repository is already in your library.");
  const details = await inspectRepository(repo);
  list.push({ ...details, cached: [] });
  await writeLibrary(list);
  return details;
});
ipcMain.handle("library:refresh", (_event, fullName) => refreshOne(fullName));
ipcMain.handle("library:refreshAll", async () => {
  const list = await readLibrary(), results = [];
  for (const item of list) {
    try { results.push({ ok: true, item: await refreshOne(item.fullName) }); }
    catch (error) { results.push({ ok: false, fullName: item.fullName, error: error.message }); }
  }
  return results;
});
ipcMain.handle("library:remove", async (_event, fullName) => {
  const list = (await readLibrary()).filter(x => x.fullName !== fullName);
  await writeLibrary(list);
  return list;
});
ipcMain.handle("asset:download", (_event, fullName, assetId) => downloadAsset(fullName, assetId));
ipcMain.handle("asset:reveal", async (_event, filePath) => { await shell.showItemInFolder(filePath); });
ipcMain.handle("dialog:import", async () => {
  const result = await dialog.showOpenDialog(win, { title: "Import ELF payloads", properties: ["openFile", "multiSelections"], filters: [{ name: "PS5 ELF payloads", extensions: ["elf"] }] });
  return result.canceled ? [] : result.filePaths;
});
