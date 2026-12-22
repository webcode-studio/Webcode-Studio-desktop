const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("desktop", {
  isDesktop: true,
  openFolder: () => ipcRenderer.invoke("dialog:openFolder"),
  listFiles: (folderPath) => ipcRenderer.invoke("fs:listFiles", folderPath),
  readFile: (filePath) => ipcRenderer.invoke("fs:readFile", filePath),
  writeFile: (filePath, content) =>
    ipcRenderer.invoke("fs:writeFile", { filePath, content }),
  syncRepoFiles: (rootFolder, files) =>
    ipcRenderer.invoke("fs:syncRepoFiles", { rootFolder, files })
});
