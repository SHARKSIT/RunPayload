const $ = s => document.querySelector(s);
const API = "https://runpayload-api.sharksit.workers.dev";
const files = [];
const DEFAULT_PAUSE = 250;
const MAX_PAUSE = 5000;

let building = false;
let dragState = null;

function normalizedName(file) {
  return String(file?.name || "").toLowerCase().replace(/[^a-z0-9]/g, "");
}

function payloadPriority(file) {
  const name = normalizedName(file);
  if (name.includes("kstuff")) return 0;
  if (name.includes("shadowmountplus") || name.includes("backpork")) return 1;
  if (/onionhen|nexhen|etahen|aniketos/.test(name)) return 3;
  return 2;
}

function getPayloadConflicts() {
  const mounts = files.filter(item => /shadowmountplus|backpork/.test(normalizedName(item.file)));
  const hens = files.filter(item => /onionhen|nexhen|etahen|aniketos/.test(normalizedName(item.file)));
  const conflicts = [];
  if (mounts.length > 1) conflicts.push("Choose only one of ShadowMountPlus or BackPork: " + mounts.map(item => item.file.name).join(", ") + ".");
  if (hens.length > 1) conflicts.push("Choose only one HEN payload (OnionHEN, NexHEN, EtaHEN or Aniketos): " + hens.map(item => item.file.name).join(", ") + ".");
  return conflicts;
}

function insertPayloadInDefaultPosition(item) {
  const priority = payloadPriority(item.file);
  const index = files.findIndex(existing => payloadPriority(existing.file) > priority);
  if (index === -1) files.push(item);
  else files.splice(index, 0, item);
}

async function refreshBuildCounter() {
  const counter = $("#build-count");
  if (!counter) return;

  try {
    const stats = await requestJson("/stats");
    if (!stats.configured) throw new Error("Counter not configured");
    counter.textContent = new Intl.NumberFormat("en-US").format(stats.total);
    counter.title = "Total successful RunPayload builds";
  } catch {
    counter.textContent = "Unavailable";
    counter.title = "Build counter is temporarily unavailable";
  }
}

const setStatus = (message, percent) => {
  $("#status").textContent = message;
  $("#progress").style.width = percent + "%";
};

function syncNotificationOption() {
  $("#end-message").disabled = building || !$("#end-notification-enabled").checked;
}

function render() {
  $("#items").innerHTML = "";
  files.forEach((item, index) => {
    const li = document.createElement("li");
    li.className = "payload-card";
    li.dataset.index = String(index);

    const handle = document.createElement("span");
    handle.className = "payload-drag-handle";
    handle.textContent = "⠿";
    handle.title = "Drag to reorder";
    handle.setAttribute("aria-label", "Drag to reorder payload");
    handle.addEventListener("pointerdown", event => {
      if (building || event.button > 0) return;
      event.preventDefault();
      dragState = { from: index, to: index };
      li.classList.add("dragging");
      handle.setPointerCapture?.(event.pointerId);
    });

    const number = document.createElement("span");
    number.className = "payload-number";
    number.textContent = String(index + 1).padStart(2, "0");

    const details = document.createElement("div");
    details.className = "payload-details";

    const name = document.createElement("strong");
    name.className = "payload-name";
    name.textContent = item.file.name;

    const meta = document.createElement("span");
    meta.className = "payload-meta";
    meta.textContent = "ELF payload · " + (item.file.size / 1024 / 1024).toFixed(2) + " MB";

    details.append(name, meta);

    const actions = document.createElement("div");
    actions.className = "payload-actions";

    const up = document.createElement("button");
    up.type = "button";
    up.textContent = "↑";
    up.title = "Move payload up";
    up.disabled = index === 0 || building;
    up.onclick = () => {
      [files[index - 1], files[index]] = [files[index], files[index - 1]];
      render();
    };

    const down = document.createElement("button");
    down.type = "button";
    down.textContent = "↓";
    down.title = "Move payload down";
    down.disabled = index === files.length - 1 || building;
    down.onclick = () => {
      [files[index + 1], files[index]] = [files[index], files[index + 1]];
      render();
    };

    const remove = document.createElement("button");
    remove.type = "button";
    remove.textContent = "×";
    remove.className = "remove";
    remove.title = "Remove payload";
    remove.disabled = building;
    remove.onclick = () => {
      files.splice(index, 1);
      render();
    };

    actions.append(up, down, remove);
    li.append(handle, number, details, actions);
    $("#items").append(li);

    if (index < files.length - 1) {
      const pauseRow = document.createElement("li");
      pauseRow.className = "pause-row";
      const pauseTitle = document.createElement("span");
      pauseTitle.className = "pause-title";
      pauseTitle.textContent = "Pause between payloads";
      const pause = document.createElement("input");
      pause.type = "number";
      pause.min = "0";
      pause.max = String(MAX_PAUSE);
      pause.step = "50";
      pause.value = String(item.pause);
      pause.title = "Delay after payload " + (index + 1) + ", in milliseconds";
      pause.disabled = building;
      pause.addEventListener("change", () => {
        const value = Number(pause.value);
        item.pause = Number.isFinite(value) ? Math.min(MAX_PAUSE, Math.max(0, Math.round(value))) : DEFAULT_PAUSE;
        pause.value = String(item.pause);
      });
      const unit = document.createElement("span");
      unit.className = "pause-unit";
      unit.textContent = "ms";
      pauseRow.append(pauseTitle, pause, unit);
      $("#items").append(pauseRow);
    }
  });

  const conflicts = getPayloadConflicts();
  const warning = $("#payload-conflicts");
  warning.hidden = conflicts.length === 0;
  warning.textContent = conflicts.join(" ");
  const buildDisabled = !files.length || building || conflicts.length > 0;
  $("#build-official").disabled = buildDisabled;
  $("#build-beta").disabled = buildDisabled;
  // TEST stays disabled until its dedicated Worker route is deployed.
  $("#build-test").disabled = true;
  $("#files").disabled = building;
  $("#nonotify").disabled = building;
  $("#end-notification-enabled").disabled = building;
  syncNotificationOption();
}

function clearDragStyles() {
  document.querySelectorAll(".payload-card.dragging, .payload-card.drag-over").forEach(card => {
    card.classList.remove("dragging", "drag-over");
  });
}

document.addEventListener("pointermove", event => {
  if (!dragState) return;
  event.preventDefault();
  const target = document.elementFromPoint(event.clientX, event.clientY)?.closest(".payload-card");
  if (!target) return;
  const index = Number(target.dataset.index);
  if (!Number.isInteger(index)) return;
  dragState.to = index;
  document.querySelectorAll(".payload-card.drag-over").forEach(card => card.classList.remove("drag-over"));
  if (index !== dragState.from) target.classList.add("drag-over");
}, { passive: false });

document.addEventListener("pointerup", () => {
  if (!dragState) return;
  const { from, to } = dragState;
  dragState = null;
  clearDragStyles();
  if (from !== to && to >= 0 && to < files.length) {
    const [moved] = files.splice(from, 1);
    files.splice(to, 0, moved);
    render();
  }
});

document.addEventListener("pointercancel", () => {
  dragState = null;
  clearDragStyles();
});

function add(fileList) {
  for (const file of fileList) {
    if (!file.name.toLowerCase().endsWith(".elf")) continue;
    if (!files.some(item => item.file.name === file.name && item.file.size === file.size)) {
      insertPayloadInDefaultPosition({ file, pause: DEFAULT_PAUSE });
    }
  }
  render();
}

$("#files").addEventListener("change", event => {
  add(event.target.files);
  event.target.value = "";
});

$("#drop").addEventListener("dragenter", event => {
  event.preventDefault();
  if (!building) $("#drop").classList.add("dragover");
});
$("#drop").addEventListener("dragover", event => event.preventDefault());
$("#drop").addEventListener("dragleave", event => {
  if (!event.relatedTarget || !$("#drop").contains(event.relatedTarget)) {
    $("#drop").classList.remove("dragover");
  }
});
$("#drop").addEventListener("drop", event => {
  event.preventDefault();
  $("#drop").classList.remove("dragover");
  if (!building) add(event.dataTransfer.files);
});

async function fetchGetWithRetry(url, attempts = 4) {
  let lastError;

  for (let attempt = 0; attempt < attempts; attempt++) {
    try {
      const response = await fetch(url);
      if (![500, 502, 503, 504, 520, 522, 524].includes(response.status) || attempt === attempts - 1) {
        return response;
      }
      lastError = new Error("Temporary service error (HTTP " + response.status + ").");
    } catch (error) {
      lastError = error;
      if (attempt === attempts - 1) throw error;
    }

    await new Promise(resolve => setTimeout(resolve, 1000 * (attempt + 1)));
  }

  throw lastError || new Error("The service is temporarily unavailable.");
}

async function requestJson(path, options = {}) {
  const method = (options.method || "GET").toUpperCase();
  const response = method === "GET"
    ? await fetchGetWithRetry(API + path)
    : await fetch(API + path, options);
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.error || "Service error (HTTP " + response.status + ").");
  }
  return data;
}

async function waitForBuild(job, routes, label) {
  const started = Date.now();
  while (Date.now() - started < 20 * 60 * 1000) {
    const result = await requestJson(routes.status + "?job=" + encodeURIComponent(job));
    if (result.ready) {
      setStatus(label + " build completed! Retrieving RunPayload.elf…", 95);
      const response = await fetchGetWithRetry(API + routes.download + "?job=" + encodeURIComponent(job));
      if (!response.ok) {
        const error = await response.json().catch(() => ({}));
        throw new Error(error.error || "Unable to download the build artifact.");
      }
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const link = $("#runlink");
      link.href = url;
      link.download = "RunPayload-" + label + "-" + job + ".zip";
      link.textContent = "Download " + label + " RunPayload.elf (ZIP)";
      link.removeAttribute("target");
      link.hidden = false;
      setStatus("Done! " + label + " ZIP is ready.", 100);
      await refreshBuildCounter();
      return;
    }
    if (result.status === "completed") throw new Error("The build finished with result: " + (result.conclusion || "unknown") + ".");
    setStatus(result.status === "in_progress" ? label + " build in progress on GitHub Actions…" : label + " build queued on GitHub Actions…", 85);
    await new Promise(resolve => setTimeout(resolve, 5000));
  }
  throw new Error("Maximum wait time exceeded. Check the build details.");
}

async function runBuild(mode) {
  if (!files.length || building) return;
  const conflicts = getPayloadConflicts();
  if (conflicts.length) {
    setStatus("Fix the payload conflicts before building: " + conflicts.join(" "), 0);
    return;
  }
  const routes = mode === "official"
    ? { start: "/build", status: "/status", download: "/download", label: "UFFICIALE" }
    : { start: "/beta/build", status: "/beta/status", download: "/beta/download", label: "BETA" };
  const notificationEnabled = $("#end-notification-enabled").checked;
  const endMessage = $("#end-message").value.trim();
  if (notificationEnabled && !endMessage) {
    setStatus("Enter a final PS5 notification message.", 0);
    $("#end-message").focus();
    return;
  }
  if (notificationEnabled && new TextEncoder().encode(endMessage).length > 3000) {
    setStatus("The final notification must not exceed 3000 UTF-8 bytes.", 0);
    $("#end-message").focus();
    return;
  }
  building = true;
  $("#runlink").hidden = true;
  render();
  setStatus("Preparing " + routes.label + " build…", 5);
  try {
    const form = new FormData();
    files.forEach((item, index) => {
      const originalName = item.file.name.replace(/\.elf$/i, "").replace(/[^a-zA-Z0-9._-]/g, "_").replace(/^\.+/, "").slice(0, 100) || "Unknown_payload";
      const uploadName = String(index).padStart(4, "0") + "-p" + item.pause + ($("#nonotify").checked ? "-nn" : "") + "-" + originalName + ".elf";
      form.append("files", item.file, uploadName);
    });
    form.append("start_message", "RunPayload");
    form.append("end_message", notificationEnabled ? endMessage : "RunPayload");
    form.append("end_notification_enabled", notificationEnabled ? "true" : "false");
    const started = await requestJson(routes.start, { method: "POST", body: form });
    if (!started.job) throw new Error("The service did not return a build ID.");
    setStatus(routes.label + " payloads uploaded. Waiting for the build…", 75);
    await waitForBuild(started.job, routes, routes.label);
  } catch (error) {
    setStatus(routes.label + " error: " + error.message, 0);
  } finally {
    building = false;
    render();
  }
}

$("#end-notification-enabled").addEventListener("change", syncNotificationOption);
$("#build-official").addEventListener("click", () => runBuild("official"));
$("#build-beta").addEventListener("click", () => runBuild("beta"));
$("#end-notification-enabled").addEventListener("change", syncNotificationOption);

$("#build").addEventListener("click", async () => {
  if (!files.length || building) return;
  const conflicts = getPayloadConflicts();
  if (conflicts.length) {
    setStatus("Fix the payload conflicts before building: " + conflicts.join(" "), 0);
    return;
  }

  const notificationEnabled = $("#end-notification-enabled").checked;
  const endMessage = $("#end-message").value.trim();
  if (notificationEnabled && !endMessage) {
    setStatus("Enter a final PS5 notification message.", 0);
    $("#end-message").focus();
    return;
  }
  if (notificationEnabled && new TextEncoder().encode(endMessage).length > 3000) {
    setStatus("The final notification must not exceed 3000 UTF-8 bytes.", 0);
    $("#end-message").focus();
    return;
  }

  building = true;
  $("#runlink").hidden = true;
  render();
  setStatus("Checking and uploading payloads…", 5);

  try {
    const form = new FormData();
    files.forEach((item, index) => {
      const originalName = item.file.name.replace(/\.elf$/i, "").replace(/[^a-zA-Z0-9._-]/g, "_").replace(/^\.+/, "").slice(0, 100) || "Unknown_payload";
      const uploadName = String(index).padStart(4, "0") + "-p" + item.pause + ($("#nonotify").checked ? "-nn" : "") + "-" + originalName + ".elf";
      form.append("files", item.file, uploadName);
    });
    // The start message is retained for compatibility with the current Worker.
    form.append("start_message", "RunPayload");
    form.append("end_message", notificationEnabled ? endMessage : "RunPayload");
    form.append("end_notification_enabled", notificationEnabled ? "true" : "false");

    const started = await requestJson("/beta/build", { method: "POST", body: form });
    if (!started.job) throw new Error("The service did not return a build ID.");

    setStatus("Payloads uploaded. Waiting for the build…", 75);
    await waitForBuild(started.job);
  } catch (error) {
    setStatus("Error: " + error.message, 0);
  } finally {
    building = false;
    render();
  }
});

render();
syncNotificationOption();
refreshBuildCounter();
