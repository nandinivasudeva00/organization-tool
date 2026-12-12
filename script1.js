document.addEventListener("DOMContentLoaded", () => {
  const text = "Hello! Welcome to the retro notes site, where every thought is stored in messy organization.";
  const speed = 75;
  let index = 0;
  let typingTimer = null;

  const fileActions = document.getElementById("file-actions");
  const editFileBtn = document.getElementById("edit-file-btn");
  const deleteFileBtn = document.getElementById("delete-file-btn");
  const fileEditorBox = document.getElementById("file-editor-box");
  const editFileContent = document.getElementById("edit-file-content");
  const saveEditBtn = document.getElementById("save-edit-btn");
  const cancelEditBtn = document.getElementById("cancel-edit-btn");

  let activeFileName = null;
  let currentFileContent = "";

  const target = document.getElementById("typed-text");
  const dbBtn = document.getElementById("access-db-btn");
  const vaultPanel = document.getElementById("vault-panel");
  const fileListEl = document.getElementById("file-list");
  const fileViewerEl = document.getElementById("file-viewer");
  const createForm = document.getElementById("create-file-form");
  const nameInput = document.getElementById("new-file-name");
  const contentInput = document.getElementById("new-file-content");
  const statusEl = document.getElementById("vault-status");

  function typeWriter() {
    if (!target) return;
    if (index < text.length) {
      target.textContent += text.charAt(index);
      index++;
      typingTimer = setTimeout(typeWriter, speed);
    }
  }

  typeWriter();

async function openFile(name) {
  const res = await fetch(`/api/files/open?name=${encodeURIComponent(name)}`);
  const data = await res.json();

  if (!res.ok) {
    fileViewer.textContent = data.error || "Could not open file.";
    fileActions.hidden = true;
    fileEditorBox.hidden = true;
    return;
  }

  activeFileName = data.name;
  currentFileContent = data.content ?? "";
  fileViewer.textContent = currentFileContent;
  fileActions.hidden = false;
  fileEditorBox.hidden = true;
  highlightActiveFileButton(activeFileName);
}


  function renderFileButtons(files) {
    fileListEl.innerHTML = "";
    if (!files.length) {
      fileListEl.innerHTML = "<li>(empty vault)</li>";
      return;
    }

    for (const file of files) {
      const li = document.createElement("li");
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = `file-item-btn${file === activeFileName ? " active" : ""}`;
      btn.dataset.filename = file;
      btn.textContent = `[ ${file} ]`;
      btn.addEventListener("click", () => openFile(file));
      li.appendChild(btn);
      fileListEl.appendChild(li);
    }
  }

  async function refreshFiles(fileToOpenAfter = "") {
    statusEl.textContent = "Syncing vault index...";
    try {
      const res = await fetch("/api/files");
      if (!res.ok) throw new Error("Failed to list files");
      const data = await res.json();
      renderFileButtons(data.files || []);
      statusEl.textContent = `Vault ready (${(data.files || []).length} file(s)).`;

      if (fileToOpenAfter) {
        await openFile(fileToOpenAfter);
      }
    } catch {
      statusEl.textContent = "[OFFLINE] Start python3 server.py to use the vault.";
    }
  }

  if (dbBtn) {
    dbBtn.addEventListener("click", async () => {
      clearTimeout(typingTimer);
      if (target) {
        target.textContent = "VAULT MOUNTED // CHOOSE OR CREATE A FILE";
      }
      if (vaultPanel) {
        vaultPanel.hidden = false;
      }
      await refreshFiles();
    });
  }

  if (createForm) {
    createForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      const name = nameInput.value.trim();
      const content = contentInput.value;

      if (!name) return;
      statusEl.textContent = `Writing ${name} to vault/...`;

      try {
        const res = await fetch("/api/files/create", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name, content }),
        });
        const data = await res.json();
        if (!res.ok) {
          statusEl.textContent = `[ERROR] ${data.error || "Could not save file."}`;
          return;
        }
        nameInput.value = "";
        contentInput.value = "";
        await refreshFiles(data.name);
        statusEl.textContent = `Saved ${data.name} to vault/.`;
      } catch {
        statusEl.textContent = "[OFFLINE] Could not reach server.py.";
      }
    });
  }

  const glitchSequence = ["flash", "flash", "slow", "slow"];
  const gapBetweenGlitches = 100;

  function playGlitchSequence(step = 0) {
    if (!target) return;

    if (step >= glitchSequence.length) {
      target.classList.remove("glitch-active", "glitch-flash", "glitch-slow");
      return;
    }

    const mode = glitchSequence[step];
    const modeClass = mode === "flash" ? "glitch-flash" : "glitch-slow";
    const durationMs = mode === "flash" ? 80 : 750;

    target.classList.add("glitch-active", modeClass);

    setTimeout(() => {
      target.classList.remove("glitch-active", modeClass);

      setTimeout(() => {
        playGlitchSequence(step + 1);
      }, gapBetweenGlitches);
    }, durationMs);
  }

  setTimeout(() => {
    playGlitchSequence(0);
  }, 1000);
}); 
editFileBtn.addEventListener("click", () => {
  if (!activeFileName) return;
  editFileContent.value = currentFileContent;
  fileEditorBox.hidden = false;
  editFileContent.focus();
});

cancelEditBtn.addEventListener("click", () => {
  fileEditorBox.hidden = true;
});

saveEditBtn.addEventListener("click", async () => {
  if (!activeFileName) return;

  const updatedContent = editFileContent.value;
  const res = await fetch("/api/files/update", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name: activeFileName, content: updatedContent }),
  });
  const data = await res.json();

  if (!res.ok) {
    vaultStatus.textContent = data.error || "Failed to update file.";
    return;
  }

  currentFileContent = updatedContent;
  fileViewer.textContent = updatedContent;
  fileEditorBox.hidden = true;
  vaultStatus.textContent = `Updated ${data.name}.`;
});

deleteFileBtn.addEventListener("click", async () => {
  if (!activeFileName) return;

  const targetName = activeFileName;
  const res = await fetch("/api/files/delete", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name: targetName }),
  });
  const data = await res.json();

  if (!res.ok) {
    vaultStatus.textContent = data.error || "Failed to delete file.";
    return;
  }

  activeFileName = null;
  currentFileContent = "";
  fileViewer.textContent = "No file open. Pick one on the left or create a new file below.";
  fileActions.hidden = true;
  fileEditorBox.hidden = true;
  vaultStatus.textContent = `Deleted ${data.name}.`;
  await loadFiles();
});
