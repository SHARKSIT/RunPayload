const $ = s => document.querySelector(s);
const API = "https://runpayload-api.sharksit.workers.dev";
const files = [];

let building = false;

const setStatus = (message, percent) => {
  $("#status").textContent = message;
  $("#progress").style.width = percent + "%";
};

function render() {
  $("#items").innerHTML = "";
  files.forEach((file, index) => {
    const li = document.createElement("li");
    const name = document.createElement("span");
    name.className = "name";
    name.textContent = file.name + " · " + (file.size / 1024 / 1024).toFixed(2) + " MB";

    const up = document.createElement("button");
    up.textContent = "↑";
    up.disabled = index === 0 || building;
    up.onclick = () => {
      [files[index - 1], files[index]] = [files[index], files[index - 1]];
      render();
    };

    const down = document.createElement("button");
    down.textContent = "↓";
    down.disabled = index === files.length - 1 || building;
    down.onclick = () => {
      [files[index + 1], files[index]] = [files[index], files[index + 1]];
      render();
    };

    const remove = document.createElement("button");
    remove.textContent = "×";
    remove.className = "remove";
    remove.disabled = building;
    remove.onclick = () => {
      files.splice(index, 1);
      render();
    };

    li.append(name, up, down, remove);
    $("#items").append(li);
  });

  $("#build").disabled = !files.length || building;
  $("#files").disabled = building;
}

function add(fileList) {
  for (const file of fileList) {
    if (!file.name.toLowerCase().endsWith(".elf")) continue;
    if (!files.some(item => item.name === file.name && item.size === file.size)) {
      files.push(file);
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

async function requestJson(path, options = {}) {
  const response = await fetch(API + path, options);
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.error || "Service error (HTTP " + response.status + ").");
  }
  return data;
}

async function waitForBuild(job) {
  const started = Date.now();

  while (Date.now() - started < 20 * 60 * 1000) {
    const result = await requestJson("/status?job=" + encodeURIComponent(job));

    if (result.ready) {
      setStatus("Build completed! Retrieving RunPayload.elf…", 95);
      const response = await fetch(API + "/download?job=" + encodeURIComponent(job));
      if (!response.ok) {
        const error = await response.json().catch(() => ({}));
        throw new Error(error.error || "Unable to download the build artifact.");
      }

      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const link = $("#runlink");
      link.href = url;
      link.download = "RunPayload-" + job + ".zip";
      link.textContent = "Download RunPayload.elf (ZIP)";
      link.removeAttribute("target");
      link.hidden = false;
      setStatus("Done! Download the ZIP file: it contains RunPayload.elf.", 100);
      return;
    }

    if (result.status === "completed") {
      throw new Error("The build finished with result: " + (result.conclusion || "unknown") + ".");
    }

    setStatus(
      result.status === "in_progress"
        ? "Build in progress on GitHub Actions…"
        : "Build queued on GitHub Actions…",
      85
    );
    await new Promise(resolve => setTimeout(resolve, 5000));
  }

  throw new Error("Maximum wait time exceeded. Check the build details.");
}

$("#build").addEventListener("click", async () => {
  if (!files.length || building) return;

  building = true;
  $("#runlink").hidden = true;
  render();
  setStatus("Checking and uploading payloads…", 5);

  try {
    const form = new FormData();
    files.forEach(file => form.append("files", file, file.name));
    // Legacy backend compatibility: launcher no longer displays these messages.
    form.append("start_message", "RunPayload");
    form.append("end_message", "RunPayload");

    const started = await requestJson("/build", { method: "POST", body: form });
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
