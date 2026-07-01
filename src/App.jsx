import { useMemo, useState } from "react";
import "./App.css";

function App() {
  const [folder, setFolder] = useState("");
  const [days, setDays] = useState(60);
  const [groups, setGroups] = useState([]);
  const [selectedFiles, setSelectedFiles] = useState([]);
  const [openGroups, setOpenGroups] = useState({});
  const [isScanning, setIsScanning] = useState(false);
  const [lastScanType, setLastScanType] = useState("");

  const formatSize = (bytes) => {
    const mb = bytes / (1024 * 1024);
    if (mb < 1024) return `${mb.toFixed(1)} MB`;
    return `${(mb / 1024).toFixed(2)} GB`;
  };

  const allFiles = useMemo(
    () => groups.flatMap((group) => group.files),
    [groups],
  );

  const selectedSize = useMemo(() => {
    return allFiles
      .filter((file) => selectedFiles.includes(file.path))
      .reduce((sum, file) => sum + file.size, 0);
  }, [allFiles, selectedFiles]);

  const totalSize = useMemo(() => {
    return allFiles.reduce((sum, file) => sum + file.size, 0);
  }, [allFiles]);

  const handleSelectFolder = async () => {
    const result = await window.electronAPI.selectFolder();

    if (result) {
      setFolder(result);
      setGroups([]);
      setSelectedFiles([]);
      setOpenGroups({});
      setLastScanType("");
    }
  };

  const safeScan = async (scanFunction) => {
    try {
      setIsScanning(true);
      const result = await scanFunction();
      setGroups(result);
      setSelectedFiles([]);
      setOpenGroups({});
    } catch (error) {
      alert("Something went wrong while scanning. Please try another folder.");
      console.error(error);
    } finally {
      setIsScanning(false);
    }
  };

  const handleScanSelectedFolder = async () => {
    if (!folder) return;

    setLastScanType("Selected Folder");
    await safeScan(() => window.electronAPI.scanFiles(folder, days));
  };

  const handleSmartScan = async () => {
    setLastScanType("Default Folders");
    await safeScan(() => window.electronAPI.scanDefaultFolders(days));
  };

  const toggleFile = (filePath) => {
    setSelectedFiles((prev) =>
      prev.includes(filePath)
        ? prev.filter((f) => f !== filePath)
        : [...prev, filePath],
    );
  };

  const toggleGroup = (group) => {
    const groupPaths = group.files.map((f) => f.path);
    const allSelected = groupPaths.every((p) => selectedFiles.includes(p));

    if (allSelected) {
      setSelectedFiles((prev) => prev.filter((p) => !groupPaths.includes(p)));
    } else {
      setSelectedFiles((prev) => [...new Set([...prev, ...groupPaths])]);
    }
  };

  const selectLowRiskFiles = () => {
    const lowRiskFiles = groups
      .filter((group) => group.risk === "Low")
      .flatMap((group) => group.files.map((file) => file.path));

    setSelectedFiles((prev) => [...new Set([...prev, ...lowRiskFiles])]);
  };

  const clearSelection = () => {
    setSelectedFiles([]);
  };

  const handleDelete = async () => {
    if (selectedFiles.length === 0) return;

    const confirmDelete = confirm(
      `Move ${selectedFiles.length} selected file(s) worth ${formatSize(
        selectedSize,
      )} to Trash?`,
    );

    if (!confirmDelete) return;

    await window.electronAPI.deleteFiles(selectedFiles);

    setGroups((prevGroups) =>
      prevGroups
        .map((group) => ({
          ...group,
          files: group.files.filter((f) => !selectedFiles.includes(f.path)),
        }))
        .filter((group) => group.files.length > 0),
    );

    setSelectedFiles([]);
    alert("Selected files moved to Trash.");
  };

  const toggleOpenGroup = (groupName) => {
    setOpenGroups((prev) => ({
      ...prev,
      [groupName]: !prev[groupName],
    }));
  };

  const totalFiles = allFiles.length;
  const totalGroups = groups.length;

  const riskClass = (risk) => {
    if (risk === "Low") return "risk low";
    if (risk === "High") return "risk high";
    return "risk medium";
  };

  const cardRiskClass = (risk) => {
    if (risk === "Low") return "group-card risk-low";
    if (risk === "High") return "group-card risk-high";
    return "group-card risk-medium";
  };

  const handleOpenFile = async (filePath) => {
    await window.electronAPI.openFile(filePath);
  };

  const collapseAllGroups = () => {
    setOpenGroups({});
  };

 const scrollToTop = () => {
   const main = document.querySelector(".main");

   if (main) {
     main.scrollTo({
       top: 0,
       behavior: "smooth",
     });
   }

   document.documentElement.scrollTo({
     top: 0,
     behavior: "smooth",
   });

   document.body.scrollTo({
     top: 0,
     behavior: "smooth",
   });
 };

  const groupIcon = (groupName) => {
    const name = groupName.toLowerCase();

    if (name.includes("compressed")) return "📦";
    if (name.includes("installer")) return "⚙️";
    if (name.includes("screenshot")) return "📸";
    if (name.includes("video")) return "🎬";
    if (name.includes("image")) return "🖼️";
    if (name.includes("document")) return "📄";
    if (name.includes("code")) return "💻";
    if (name.includes("large")) return "💾";

    return "🗂️";
  };

  return (
    <div className="app">
      <aside className="sidebar">
        <div>
          <div className="logo">
            <div className="logo-icon">🧹</div>
            <div>
              <strong>CleanPilot</strong>
              <span>Local smart cleaner</span>
            </div>
          </div>

          <p className="side-text">
            Scan old files, group them by risk, review patterns, and move only
            what you approve to Trash.
          </p>
        </div>

        <div className="sidebar-divider" />

        <button
          className="primary-btn"
          onClick={handleSmartScan}
          disabled={isScanning}
        >
          Smart Scan Default Folders
        </button>

        <button
          className="secondary-btn"
          onClick={handleSelectFolder}
          disabled={isScanning}
        >
          Choose Folder
        </button>

        <button
          className="secondary-btn"
          onClick={handleScanSelectedFolder}
          disabled={!folder || isScanning}
        >
          Scan Selected Folder
        </button>

        <div className="setting-box">
          <label>Age Threshold</label>

          <div className="input-row">
            <input
              type="number"
              value={days}
              min={1}
              onChange={(e) => setDays(Number(e.target.value))}
            />
            <span>days old</span>
          </div>
        </div>

        {groups.length > 0 && (
          <div className="quick-actions">
            <button onClick={selectLowRiskFiles}>Select Low Risk</button>
            <button
              onClick={clearSelection}
              disabled={selectedFiles.length === 0}
            >
              Clear Selection
            </button>
          </div>
        )}

        <div className="delete-panel">
          <div>
            <span>Ready to remove</span>
            <strong>{formatSize(selectedSize)}</strong>
          </div>

          <button
            className="danger-btn"
            onClick={handleDelete}
            disabled={selectedFiles.length === 0}
          >
            Move {selectedFiles.length > 0 ? `${selectedFiles.length} ` : ""}
            Selected to Trash
          </button>
        </div>
      </aside>

      <main className="main">
        <header className="header">
          <div>
            <p className="eyebrow">Desktop cleanup assistant</p>
            <h1>Smart File Cleaner</h1>
            <p>
              Review grouped suggestions before deleting anything. Recursive
              scan is enabled for folders inside folders.
            </p>
          </div>

          <div className="status-pill">
            <span className={`status-dot${isScanning ? " scanning" : ""}`} />
            {isScanning ? "Scanning…" : "Ready"}
          </div>
        </header>

        {folder && (
          <div className="folder-box">
            <strong>Selected folder:</strong>
            <span className="folder-path">{folder}</span>
          </div>
        )}

        <section className="stats-grid">
          <div className="stat-card">
            <span>Total files</span>
            <strong>{totalFiles}</strong>
          </div>

          <div className="stat-card">
            <span>Potential cleanup</span>
            <strong>{formatSize(totalSize)}</strong>
          </div>

          <div className="stat-card selected">
            <span>Selected</span>
            <strong>{formatSize(selectedSize)}</strong>
          </div>
        </section>

        {lastScanType && (
          <div className="scan-summary">
            <span>Last scan:</span>
            <strong>{lastScanType}</strong>
            <span>•</span>
            <strong>{totalGroups} groups</strong>
            <span>•</span>
            <strong>{days}+ days old</strong>
          </div>
        )}

        {groups.length > 0 && (
          <div className="floating-tools">
            <button onClick={collapseAllGroups}>Collapse All</button>
            <button onClick={scrollToTop}>↑ Top</button>
          </div>
        )}

        {groups.length === 0 ? (
          <div className="empty-state">
            <div className="empty-icon">📂</div>
            <h2>No scan results yet</h2>
            <p>
              Use Smart Scan for Downloads, Desktop, and Documents,
              <br />
              or choose a folder to scan its nested files.
            </p>
          </div>
        ) : (
          <section className="groups">
            {groups.map((group) => {
              const groupPaths = group.files.map((f) => f.path);
              const selectedInGroup = groupPaths.filter((p) =>
                selectedFiles.includes(p),
              ).length;

              return (
                <div
                  className={cardRiskClass(group.risk)}
                  key={group.groupName}
                >
                  <div className="group-top">
                    <div className="group-title-wrap">
                      <div className="group-icon">
                        {groupIcon(group.groupName)}
                      </div>

                      <div>
                        <h2>{group.groupName}</h2>
                        <p>{group.reason}</p>
                      </div>
                    </div>

                    <span className={riskClass(group.risk)}>
                      {group.risk} Risk
                    </span>
                  </div>

                  <div className="group-meta">
                    <span>{group.files.length} files</span>

                    {selectedInGroup > 0 && (
                      <span>{selectedInGroup} selected</span>
                    )}

                    <span>{group.readableTotalSize}</span>
                  </div>

                  <div className="group-actions">
                    <button onClick={() => toggleGroup(group)}>
                      {selectedInGroup === group.files.length
                        ? "Deselect All"
                        : "Select All"}
                    </button>

                    <button onClick={() => toggleOpenGroup(group.groupName)}>
                      {openGroups[group.groupName]
                        ? "Hide Files"
                        : "Review Files"}
                    </button>
                  </div>

                  {openGroups[group.groupName] && (
                    <div className="file-list">
                      {group.files.map((file) => (
                        <label className="file-row" key={file.path}>
                          <input
                            type="checkbox"
                            checked={selectedFiles.includes(file.path)}
                            onChange={() => toggleFile(file.path)}
                          />

                          <div className="file-info">
                            <strong>{file.name}</strong>

                            <p>
                              {file.readableSize} · {file.daysOld}d old ·{" "}
                              {file.extension}
                            </p>

                            {file.folder && (
                              <small title={file.folder}>{file.folder}</small>
                            )}
                            <button
                              type="button"
                              className="preview-btn"
                              onClick={(e) => {
                                e.preventDefault();
                                handleOpenFile(file.path);
                              }}
                            >
                              Open Preview
                            </button>
                          </div>
                        </label>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </section>
        )}
        {selectedFiles.length > 0 && (
          <div className="floating-delete-bar">
            <div>
              <strong>{selectedFiles.length} selected</strong>
              <span>{formatSize(selectedSize)} ready to move to Trash</span>
            </div>

            <button onClick={handleDelete}>Move to Trash</button>
          </div>
        )}
      </main>
    </div>
  );
}

export default App;
