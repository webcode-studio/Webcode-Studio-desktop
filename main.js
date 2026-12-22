const { app, BrowserWindow, ipcMain, dialog } = require("electron");
const path = require("path");
const fs = require("fs/promises");
const { autoUpdater } = require("electron-updater");

const WEBCODE_URL = "https://webcode-studio.komboismail56.workers.dev";
const ICON_PATH = path.join(__dirname, "build", "icon.ico");

function setupAutoUpdates(win) {
  if (!app.isPackaged) return;

  autoUpdater.autoDownload = true;
  autoUpdater.autoInstallOnAppQuit = true;

  autoUpdater.on("update-available", (info) => {
    if (!win.isDestroyed()) {
      win.webContents.send("updater:status", {
        state: "available",
        version: info.version
      });
    }
  });

  autoUpdater.on("update-downloaded", (info) => {
    if (!win.isDestroyed()) {
      win.webContents.send("updater:status", {
        state: "downloaded",
        version: info.version
      });
    }
  });

  autoUpdater.on("error", (err) => {
    if (!win.isDestroyed()) {
      win.webContents.send("updater:status", {
        state: "error",
        message: err.message
      });
    }
  });

  autoUpdater.checkForUpdatesAndNotify();
}

function createWindow() {
  const win = new BrowserWindow({
    width: 1360,
    height: 860,
    minWidth: 960,
    minHeight: 620,
    icon: ICON_PATH,
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false
    }
  });

  win.loadURL(WEBCODE_URL);
  return win;
}

function isInsideRoot(rootFolder, targetPath) {
  const resolvedRoot = path.resolve(rootFolder);
  const resolvedTarget = path.resolve(targetPath);
  return (
    resolvedTarget === resolvedRoot ||
    resolvedTarget.startsWith(resolvedRoot + path.sep)
  );
}

async function walkFiles(dir, baseDir = dir) {
  const entries = await fs.readdir(dir, { withFileTypes: true });
  const results = [];

  for (const entry of entries) {
    if (entry.name === "node_modules" || entry.name === ".git") continue;
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...(await walkFiles(fullPath, baseDir)));
    } else {
      results.push({
        relativePath: path.relative(baseDir, fullPath).replace(/\\/g, "/"),
        fullPath
      });
    }
  }

  return results;
}

ipcMain.handle("dialog:openFolder", async () => {
  const result = await dialog.showOpenDialog({
    properties: ["openDirectory", "createDirectory"]
  });
  if (result.canceled || !result.filePaths[0]) return null;
  return result.filePaths[0];
});

ipcMain.handle("fs:listFiles", async (_event, folderPath) => {
  return walkFiles(folderPath);
});

ipcMain.handle("fs:readFile", async (_event, filePath) => {
  return fs.readFile(filePath, "utf8");
});

ipcMain.handle("fs:writeFile", async (_event, { filePath, content }) => {
  await fs.mkdir(path.dirname(filePath), { recursive: true });
  await fs.writeFile(filePath, content, "utf8");
  return true;
});

ipcMain.handle("fs:syncRepoFiles", async (_event, { rootFolder, files }) => {
  // files: [{ path: "src/index.html", content: "..." }]
  for (const file of files) {
    const targetPath = path.join(rootFolder, file.path);
    if (!isInsideRoot(rootFolder, targetPath)) {
      throw new Error(`Blocked path outside workspace: ${file.path}`);
    }
    await fs.mkdir(path.dirname(targetPath), { recursive: true });
    await fs.writeFile(targetPath, file.content, "utf8");
  }
  return { count: files.length };
});

app.whenReady().then(() => {
  const win = createWindow();
  setupAutoUpdates(win);

  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      const nextWin = createWindow();
      setupAutoUpdates(nextWin);
    }
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") app.quit();
});
