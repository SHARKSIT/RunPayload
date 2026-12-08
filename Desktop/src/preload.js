const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("runpayload", {
  list: () => ipcRenderer.invoke("library:list"),
  add: url => ipcRenderer.invoke("library:add", url),
  refresh: name => ipcRenderer.invoke("library:refresh", name),
  refreshAll: () => ipcRenderer.invoke("library:refreshAll"),
  remove: name => ipcRenderer.invoke("library:remove", name),
  download: (name, id) => ipcRenderer.invoke("asset:download", name, id),
  reveal: file => ipcRenderer.invoke("asset:reveal", file),
  importFiles: () => ipcRenderer.invoke("dialog:import")
});
