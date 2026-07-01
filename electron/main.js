import { app, BrowserWindow, dialog, ipcMain, shell } from "electron";
import path from "path";
import fs from "fs";
import os from "os";
import { fileURLToPath } from "url";



const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const iconPath = path.join(__dirname, "../public/icon.png");



function createWindow() {
  const win = new BrowserWindow({
    width: 1200,
    height: 800,
    icon: iconPath, // ✅ move it here
    webPreferences: {
      preload: path.join(__dirname, "preload.cjs"),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  if (app.isPackaged) {
    win.loadFile(path.join(__dirname, "../dist/index.html"));
  } else {
    win.loadURL("http://localhost:5173");
  };
}

function formatSize(bytes) {
  const mb = bytes / (1024 * 1024);
  if (mb < 1024) return `${mb.toFixed(1)} MB`;
  return `${(mb / 1024).toFixed(2)} GB`;
}

function getFileCategory(fileName, ext, size) {
  const lower = fileName.toLowerCase();

  if ([".zip", ".rar", ".7z", ".tar", ".gz"].includes(ext)) {
    return {
      group: "Old compressed files",
      risk: "Low",
      reason:
        "These are usually downloads, backups, or exported files. Often safe after review.",
    };
  }

  if ([".dmg", ".pkg", ".exe", ".msi"].includes(ext)) {
    return {
      group: "Installers",
      risk: "Low",
      reason:
        "Installer files are often no longer needed after the app is installed.",
    };
  }

  if (
    lower.includes("screenshot") ||
    lower.includes("screen shot") ||
    lower.includes("screenrecording")
  ) {
    return {
      group: "Screenshots and screen recordings",
      risk: "Medium",
      reason:
        "Screenshots are often temporary, but some may contain useful records.",
    };
  }

  if ([".mp4", ".mov", ".mkv", ".avi", ".webm"].includes(ext)) {
    return {
      group: "Videos",
      risk: "Medium",
      reason: "Videos can take large space, but may include important content.",
    };
  }

  if ([".png", ".jpg", ".jpeg", ".gif", ".webp", ".svg"].includes(ext)) {
    return {
      group: "Images",
      risk: "Medium",
      reason:
        "Images may be random downloads or important design/media assets.",
    };
  }

  if (
    [".pdf", ".doc", ".docx", ".xls", ".xlsx", ".ppt", ".pptx"].includes(ext)
  ) {
    return {
      group: "Documents",
      risk: "High",
      reason:
        "Documents may include school, work, receipts, CVs, or personal records.",
    };
  }

  if (
    [
      ".js",
      ".jsx",
      ".ts",
      ".tsx",
      ".py",
      ".html",
      ".css",
      ".json",
      ".env",
    ].includes(ext)
  ) {
    return {
      group: "Code/project files",
      risk: "High",
      reason:
        "These may belong to active development projects. Review carefully.",
    };
  }

  if (size > 500 * 1024 * 1024) {
    return {
      group: "Large files",
      risk: "Medium",
      reason:
        "These files are large and may free up space, but confirm before deleting.",
    };
  }

  return {
    group: "Other old files",
    risk: "Medium",
    reason:
      "These files match the age rule but do not fall into a clear category.",
  };
}

function shouldSkipFolder(folderName) {
  const ignoredFolders = [
    "node_modules",
    ".git",
    ".next",
    "dist",
    "build",
    "Library",
    "Applications",
    ".Trash",
  ];

  return ignoredFolders.includes(folderName);
}

function getAllFiles(folderPath, depth = 0, maxDepth = 8) {
  let allFiles = [];

  if (depth > maxDepth) return allFiles;

  let items = [];

  try {
    items = fs.readdirSync(folderPath);
  } catch {
    return allFiles;
  }

  for (const item of items) {
    const fullPath = path.join(folderPath, item);

    let stats;

    try {
      stats = fs.statSync(fullPath);
    } catch {
      continue;
    }

    if (stats.isDirectory()) {
      if (shouldSkipFolder(item)) continue;

      const nestedFiles = getAllFiles(fullPath, depth + 1, maxDepth);
      allFiles = [...allFiles, ...nestedFiles];
    }

    if (stats.isFile()) {
      allFiles.push(fullPath);
    }
  }

  return allFiles;
}

function scanFolder(folderPath, days = 60) {
  const filePaths = getAllFiles(folderPath);
  const now = Date.now();
  const grouped = {};

  for (const fullPath of filePaths) {
    let stats;

    try {
      stats = fs.statSync(fullPath);
    } catch {
      continue;
    }

    const fileName = path.basename(fullPath);

    const daysOld = Math.floor((now - stats.mtimeMs) / (1000 * 60 * 60 * 24));

    if (daysOld < days) continue;

    const ext = path.extname(fileName).toLowerCase();
    const category = getFileCategory(fileName, ext, stats.size);

    const fileData = {
      name: fileName,
      path: fullPath,
      folder: path.dirname(fullPath),
      extension: ext || "no extension",
      size: stats.size,
      readableSize: formatSize(stats.size),
      daysOld,
    };

    if (!grouped[category.group]) {
      grouped[category.group] = {
        groupName: category.group,
        risk: category.risk,
        reason: category.reason,
        files: [],
        totalSize: 0,
      };
    }

    grouped[category.group].files.push(fileData);
    grouped[category.group].totalSize += stats.size;
  }

  return Object.values(grouped).map((group) => ({
    ...group,
    fileCount: group.files.length,
    readableTotalSize: formatSize(group.totalSize),
  }));
}

ipcMain.handle("select-folder", async () => {
  const result = await dialog.showOpenDialog({
    properties: ["openDirectory"],
  });

  if (result.canceled) return null;
  return result.filePaths[0];
});

ipcMain.handle("scan-files", async (event, folderPath, days) => {
  return scanFolder(folderPath, days);
});

ipcMain.handle("scan-default-folders", async (event, days) => {
  const home = os.homedir();

  const folders = [
    path.join(home, "Downloads"),
    path.join(home, "Desktop"),
    path.join(home, "Documents"),
  ];

  const allGroups = {};

  for (const folder of folders) {
    if (!fs.existsSync(folder)) continue;

    const groups = scanFolder(folder, days);

    for (const group of groups) {
      if (!allGroups[group.groupName]) {
        allGroups[group.groupName] = {
          ...group,
          files: [],
          totalSize: 0,
        };
      }

      allGroups[group.groupName].files.push(...group.files);
      allGroups[group.groupName].totalSize += group.totalSize;
    }
  }

  return Object.values(allGroups).map((group) => ({
    ...group,
    fileCount: group.files.length,
    readableTotalSize: formatSize(group.totalSize),
  }));
});

ipcMain.handle("delete-files", async (event, files) => {
  for (const file of files) {
    await shell.trashItem(file);
  }

  return true;
});

ipcMain.handle("open-file", async (event, filePath) => {
  await shell.openPath(filePath);
  return true;
});

app.whenReady().then(() => {
  if (process.platform === "darwin") {
    app.dock.setIcon(iconPath);
  }

  createWindow();
});
