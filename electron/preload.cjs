const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("electronAPI", {
  selectFolder: () => ipcRenderer.invoke("select-folder"),

  scanFiles: (folderPath, days) =>
    ipcRenderer.invoke("scan-files", folderPath, days),

  scanDefaultFolders: (days) =>
    ipcRenderer.invoke("scan-default-folders", days),

  deleteFiles: (files) => ipcRenderer.invoke("delete-files", files),

  openFile: (filePath) => ipcRenderer.invoke("open-file", filePath),
});
