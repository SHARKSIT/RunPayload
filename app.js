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
  $("#start-message").disabled = building;
  $("#end-message").disabled = building;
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

$("#drop").addEventListener("dragover", event => event.preventDefault());
$("#drop").addEventListener("drop", event => {
  event.preventDefault();
  if (!building) add(event.dataTransfer.files);
});

async function requestJson(path, options = {}) {
  const response = await fetch(API + path, options);
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.error || "Errore del servizio (HTTP " + response.status + ").");
  }
  return data;
}

async function waitForBuild(job) {
  const started = Date.now();

  while (Date.now() - started < 20 * 60 * 1000) {
    const result = await requestJson("/status?job=" + encodeURIComponent(job));

    if (result.ready) {
      setStatus("Build completata! Recupero RunPayload.elf…", 95);
      const response = await fetch(API + "/download?job=" + encodeURIComponent(job));
      if (!response.ok) {
        const error = await response.json().catch(() => ({}));
        throw new Error(error.error || "Impossibile scaricare l'artefatto.");
      }

      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const link = $("#runlink");
      link.href = url;
      link.download = "RunPayload-" + job + ".zip";
      link.textContent = "Download RunPayload.elf (ZIP)";
      link.removeAttribute("target");
      link.hidden = false;
      setStatus("Completato! Scarica lo ZIP: contiene RunPayload.elf.", 100);
      return;
    }

    if (result.status === "completed") {
      throw new Error("La compilazione è terminata con esito: " + (result.conclusion || "sconosciuto") + ".");
    }

    setStatus(
      result.status === "in_progress"
        ? "Compilazione in corso su GitHub Actions…"
        : "Build in coda su GitHub Actions…",
      85
    );
    await new Promise(resolve => setTimeout(resolve, 5000));
  }

  throw new Error("Tempo massimo di attesa superato. Controlla i dettagli della compilazione.");
}

$("#build").addEventListener("click", async () => {
  if (!files.length || building) return;

  building = true;
  $("#runlink").hidden = true;
  render();
  setStatus("Controllo e caricamento dei payload…", 5);

  try {
    const startMessage = $("#start-message").value.trim();
    const endMessage = $("#end-message").value.trim();
    const encoder = new TextEncoder();
    if (!startMessage || !endMessage) {
      throw new Error("Inserisci entrambe le notifiche personalizzate.");
    }
    if (encoder.encode(startMessage).length > 3000 || encoder.encode(endMessage).length > 3000) {
      throw new Error("Ogni notifica può contenere al massimo 3000 byte UTF-8.");
    }
    if (/[\u0000-\u001f\u007f]/.test(startMessage) || /[\u0000-\u001f\u007f]/.test(endMessage)) {
      throw new Error("Le notifiche non possono contenere caratteri di controllo o andare a capo.");
    }

    const form = new FormData();
    files.forEach(file => form.append("files", file, file.name));
    form.append("start_message", startMessage);
    form.append("end_message", endMessage);

    const started = await requestJson("/build", { method: "POST", body: form });
    if (!started.job) throw new Error("Il servizio non ha restituito un ID di compilazione.");

    setStatus("Payload caricati. Attendo la compilazione…", 75);
    await waitForBuild(started.job);
  } catch (error) {
    setStatus("Errore: " + error.message, 0);
  } finally {
    building = false;
    render();
  }
});

render();
