document.addEventListener("DOMContentLoaded", () => {
  const text = "Hello! Welcome to the retro notes site, where every thought is stored.";
  const speed = 75;
  let index = 0;
  let typingTimer = null;
  let activeFileName = null;
  let currentFileContent = "";

  const fileActions = document.getElementById("file-actions");
  const editFileBtn = document.getElementById("edit-file-btn");
  const deleteFileBtn = document.getElementById("delete-file-btn");
  const fileEditorBox = document.getElementById("file-editor-box");
  const editFileContent = document.getElementById("edit-file-content");
  const saveEditBtn = document.getElementById("save-edit-btn");
  const cancelEditBtn = document.getElementById("cancel-edit-btn");

  const target = document.getElementById("typed-text");
  const dbBtn = document.getElementById("access-db-btn");
  const vaultPanel = document.getElementById("vault-panel");
  const fileListEl = document.getElementById("file-list");
  const fileViewer = document.getElementById("file-viewer");
  const createForm = document.getElementById("create-file-form");
  const nameInput = document.getElementById("new-file-name");
  const contentInput = document.getElementById("new-file-content");
  const vaultStatus = document.getElementById("vault-status");

  const toggleGraphBtn = document.getElementById("toggle-graph-btn");
  const graphPanel = document.getElementById("graph-panel");
  const graphExprInput = document.getElementById("graph-expr");
  const graphXMinInput = document.getElementById("graph-xmin");
  const graphXMaxInput = document.getElementById("graph-xmax");
  const plotGraphBtn = document.getElementById("plot-graph-btn");
  const graphCanvas = document.getElementById("graph-canvas");
  const graphStatus = document.getElementById("graph-status");

  function compileMathExpression(rawExpr) {
    let expr = rawExpr.trim().toLowerCase();
    if (!expr) throw new Error("Enter an equation in terms of x.");

    // Support common implicit multiplication like 2x, 3(x+1), or 2sin(x)
    expr = expr
      .replace(/(\d)(x|\(|pi\b|e\b|sin\(|cos\(|tan\(|sqrt\(|abs\(|log\(|exp\()/g, "$1*$2")
      .replace(/\)(x|\(|sin\(|cos\(|tan\(|sqrt\(|abs\(|log\(|exp\()/g, ")*$1")
      .replace(/\^/g, "**")
      .replace(/\bpi\b/g, "Math.PI")
      .replace(/\be\b/g, "Math.E")
      .replace(
        /\b(sin|cos|tan|asin|acos|atan|sqrt|cbrt|abs|log|log10|exp|floor|ceil|round)\(/g,
        "Math.$1("
      );

    const allowed = expr.replace(/Math\.[a-z0-9]+/g, "");
    if (/[^0-9x+\-*/().%,\s]/i.test(allowed)) {
      throw new Error("Unsupported characters in equation.");
    }

    return new Function("x", `"use strict"; return (${expr});`);
  }

  function drawGraph() {
    if (!graphCanvas) return;
    const ctx = graphCanvas.getContext("2d");
    const width = graphCanvas.width;
    const height = graphCanvas.height;

    const xMin = parseFloat(graphXMinInput.value);
    const xMax = parseFloat(graphXMaxInput.value);

    if (!Number.isFinite(xMin) || !Number.isFinite(xMax) || xMin >= xMax) {
      if (graphStatus) graphStatus.textContent = "[ERR] Ensure X-min is smaller than X-max.";
      return;
    }

    let fn;
    try {
      fn = compileMathExpression(graphExprInput.value);
    } catch (err) {
      if (graphStatus) graphStatus.textContent = `[ERR] ${err.message}`;
      return;
    }

    const spanX = xMax - xMin;
    const yMin = -spanX / 2;
    const yMax = spanX / 2;

    const toCanvasX = (x) => ((x - xMin) / (xMax - xMin)) * width;
    const toCanvasY = (y) => height - ((y - yMin) / (yMax - yMin)) * height;

    ctx.clearRect(0, 0, width, height);

    ctx.strokeStyle = "rgba(0, 255, 65, 0.35)";
    ctx.lineWidth = 1;
    if (yMin <= 0 && yMax >= 0) {
      const yAxis = toCanvasY(0);
      ctx.beginPath();
      ctx.moveTo(0, yAxis);
      ctx.lineTo(width, yAxis);
      ctx.stroke();
    }
    if (xMin <= 0 && xMax >= 0) {
      const xAxis = toCanvasX(0);
      ctx.beginPath();
      ctx.moveTo(xAxis, 0);
      ctx.lineTo(xAxis, height);
      ctx.stroke();
    }

    ctx.strokeStyle = "#00ff41";
    ctx.lineWidth = 2;
    ctx.beginPath();

    let penDown = false;
    const steps = width * 2;
    const dx = (xMax - xMin) / steps;

    for (let i = 0; i <= steps; i++) {
      const x = xMin + i * dx;
      let y;
      try {
        y = fn(x);
      } catch {
        penDown = false;
        continue;
      }

      if (!Number.isFinite(y) || Math.abs(y) > (yMax - yMin) * 4) {
        penDown = false;
        continue;
      }

      const cx = toCanvasX(x);
      const cy = toCanvasY(y);

      if (!penDown) {
        ctx.moveTo(cx, cy);
        penDown = true;
      } else {
        ctx.lineTo(cx, cy);
      }
    }

    ctx.stroke();
    if (graphStatus) {
      graphStatus.textContent = `Plotted f(x) = ${graphExprInput.value} on [${xMin}, ${xMax}].`;
    }
  }

  if (toggleGraphBtn && graphPanel) {
    toggleGraphBtn.addEventListener("click", () => {
      graphPanel.hidden = !graphPanel.hidden;
      if (!graphPanel.hidden) drawGraph();
    });
  }

  if (plotGraphBtn) {
    plotGraphBtn.addEventListener("click", drawGraph);
  }

  function typeWriter() {
    if (!target) return;
    if (index < text.length) {
      target.textContent += text.charAt(index);
      index++;
      typingTimer = setTimeout(typeWriter, speed);
    }
  }

  typeWriter();

  function highlightActiveFileButton(filename) {
    document.querySelectorAll(".file-item-btn").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.filename === filename);
    });
  }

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

  async function loadFiles(fileToOpenAfter = "") {
    if (vaultStatus) vaultStatus.textContent = "Syncing vault index...";
    try {
      const res = await fetch("/api/files");
      if (!res.ok) throw new Error("Failed to list files");
      const data = await res.json();
      renderFileButtons(data.files || []);
      if (vaultStatus) {
        vaultStatus.textContent = `Vault ready (${(data.files || []).length} file(s)).`;
      }

      if (fileToOpenAfter) {
        await openFile(fileToOpenAfter);
      }
    } catch {
      if (vaultStatus) {
        vaultStatus.textContent = "[OFFLINE] Start python3 server.py to use the vault.";
      }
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
      await loadFiles();
    });
  }

  if (createForm) {
    createForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      const name = nameInput.value.trim();
      const content = contentInput.value;

      if (!name) return;
      if (vaultStatus) vaultStatus.textContent = `Writing ${name} to vault/...`;

      try {
        const res = await fetch("/api/files/create", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ name, content }),
        });
        const data = await res.json();
        if (!res.ok) {
          if (vaultStatus) {
            vaultStatus.textContent = `[ERROR] ${data.error || "Could not save file."}`;
          }
          return;
        }
        nameInput.value = "";
        contentInput.value = "";
        await loadFiles(data.name);
        if (vaultStatus) {
          vaultStatus.textContent = `Saved ${data.name} to vault/.`;
        }
      } catch {
        if (vaultStatus) {
          vaultStatus.textContent = "[OFFLINE] Could not reach server.py.";
        }
      }
    });
  }

  if (editFileBtn) {
    editFileBtn.addEventListener("click", () => {
      if (!activeFileName) return;
      editFileContent.value = currentFileContent;
      fileEditorBox.hidden = false;
      editFileContent.focus();
    });
  }

  if (cancelEditBtn) {
    cancelEditBtn.addEventListener("click", () => {
      fileEditorBox.hidden = true;
    });
  }

  if (saveEditBtn) {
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
        if (vaultStatus) vaultStatus.textContent = data.error || "Failed to update file.";
        return;
      }

      currentFileContent = updatedContent;
      fileViewer.textContent = updatedContent;
      fileEditorBox.hidden = true;
      if (vaultStatus) vaultStatus.textContent = `Updated ${data.name}.`;
    });
  }

  if (deleteFileBtn) {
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
        if (vaultStatus) vaultStatus.textContent = data.error || "Failed to delete file.";
        return;
      }

      activeFileName = null;
      currentFileContent = "";
      fileViewer.textContent = "No file open. Pick one on the left or create a new file below.";
      fileActions.hidden = true;
      fileEditorBox.hidden = true;
      if (vaultStatus) vaultStatus.textContent = `Deleted ${data.name}.`;
      await loadFiles();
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