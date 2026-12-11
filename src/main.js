(function () {
  "use strict";

  const tauri = window.__TAURI__ || null;
  const invoke = tauri && tauri.core ? tauri.core.invoke : null;

  const $ = (id) => document.getElementById(id);

  const state = {
    theme: localStorage.getItem("dotexplorer.theme") || "dark",
    viewMode: localStorage.getItem("dotexplorer.view") || "list",
    showHidden: localStorage.getItem("dotexplorer.hidden") === "1",
    sortBy: "name",
    search: "",
    currentPath: "",
    parentPath: null,
    entries: [],
    selected: new Set(),
    history: [],
    historyIdx: -1,
    quickAccess: { home: "", places: [], drives: [] },
    dialogAction: null
  };

  /* ---------- Demo Filesystem (when previewed in browser without Tauri) ---------- */
  const DEMO_FS = {
    "C:\\Users\\angel": [
      { name: "Desktop", path: "C:\\Users\\angel\\Desktop", isDir: true, size: 0, extension: "", modifiedMs: Date.now() - 3600e3, isHidden: false },
      { name: "Documents", path: "C:\\Users\\angel\\Documents", isDir: true, size: 0, extension: "", modifiedMs: Date.now() - 1800e3, isHidden: false },
      { name: "Downloads", path: "C:\\Users\\angel\\Downloads", isDir: true, size: 0, extension: "", modifiedMs: Date.now() - 7200e3, isHidden: false },
      { name: "README.md", path: "C:\\Users\\angel\\README.md", isDir: false, size: 2840, extension: ".md", modifiedMs: Date.now() - 86400e3, isHidden: false }
    ],
    "C:\\Users\\angel\\Documents": [
      { name: "DotExplorer", path: "C:\\Users\\angel\\Documents\\DotExplorer", isDir: true, size: 0, extension: "", modifiedMs: Date.now() - 600e3, isHidden: false },
      { name: "gestorArchivos", path: "C:\\Users\\angel\\Documents\\gestorArchivos", isDir: true, size: 0, extension: "", modifiedMs: Date.now() - 1200e3, isHidden: false },
      { name: "notas-proyecto.txt", path: "C:\\Users\\angel\\Documents\\notas-proyecto.txt", isDir: false, size: 4210, extension: ".txt", modifiedMs: Date.now() - 9400e3, isHidden: false }
    ],
    "C:\\Users\\angel\\Downloads": [
      { name: "WidWatch_0.5.1_x64-setup.exe", path: "C:\\Users\\angel\\Downloads\\WidWatch_0.5.1_x64-setup.exe", isDir: false, size: 3920140, extension: ".exe", modifiedMs: Date.now() - 14400e3, isHidden: false },
      { name: "pack-wallpapers.zip", path: "C:\\Users\\angel\\Downloads\\pack-wallpapers.zip", isDir: false, size: 24501200, extension: ".zip", modifiedMs: Date.now() - 54000e3, isHidden: false }
    ],
    "C:\\Users\\angel\\Desktop": [
      { name: "portfolio.html", path: "C:\\Users\\angel\\Desktop\\portfolio.html", isDir: false, size: 12900, extension: ".html", modifiedMs: Date.now() - 5000e3, isHidden: false }
    ]
  };

  async function api(cmd, args) {
    if (invoke) return invoke(cmd, args);
    // Browser demo fallback
    if (cmd === "get_quick_access") {
      return {
        home: "C:\\Users\\angel",
        places: [
          { id: "home", label: "Usuario", path: "C:\\Users\\angel", kind: "home" },
          { id: "desktop", label: "Escritorio", path: "C:\\Users\\angel\\Desktop", kind: "desktop" },
          { id: "downloads", label: "Descargas", path: "C:\\Users\\angel\\Downloads", kind: "downloads" },
          { id: "documents", label: "Documentos", path: "C:\\Users\\angel\\Documents", kind: "documents" }
        ],
        drives: [{ id: "drive-c", label: "Disco (C:)", path: "C:\\Users\\angel", kind: "drive" }]
      };
    }
    if (cmd === "list_directory") {
      const list = DEMO_FS[args.path] || [];
      const parts = args.path.split("\\").filter(Boolean);
      const parent = parts.length > 2 ? parts.slice(0, -1).join("\\") : null;
      return { path: args.path, parent, entries: list };
    }
    if (cmd === "create_folder") {
      const target = args.parent + "\\" + args.name;
      DEMO_FS[args.parent] = DEMO_FS[args.parent] || [];
      DEMO_FS[args.parent].unshift({
        name: args.name,
        path: target,
        isDir: true,
        size: 0,
        extension: "",
        modifiedMs: Date.now(),
        isHidden: false
      });
      DEMO_FS[target] = [];
      return target;
    }
    if (cmd === "move_to_trash") {
      const list = DEMO_FS[state.currentPath] || [];
      DEMO_FS[state.currentPath] = list.filter((e) => !args.paths.includes(e.path));
      return args.paths.length;
    }
    if (cmd === "rename_entry") {
      const list = DEMO_FS[state.currentPath] || [];
      const found = list.find((e) => e.path === args.path);
      if (found) {
        found.name = args.newName;
        found.path = state.currentPath + "\\" + args.newName;
      }
      return args.newName;
    }
    return null;
  }

  /* ---------- Utilities ---------- */
  function escapeHtml(v) {
    return String(v == null ? "" : v)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function formatSize(bytes, isDir) {
    if (isDir) return "—";
    if (bytes >= 1073741824) return (bytes / 1073741824).toFixed(2) + "\u00A0GB";
    if (bytes >= 1048576) return (bytes / 1048576).toFixed(2) + "\u00A0MB";
    if (bytes >= 1024) return (bytes / 1024).toFixed(1) + "\u00A0KB";
    return bytes + "\u00A0B";
  }

  function formatDate(ms) {
    if (!ms) return "—";
    try {
      return new Intl.DateTimeFormat("es-ES", {
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit"
      }).format(new Date(ms));
    } catch (_) {
      return "—";
    }
  }

  let toastTimer = null;
  function showToast(msg) {
    const el = $("toast");
    if (!el) return;
    el.textContent = msg;
    el.classList.add("is-visible");
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove("is-visible"), 2600);
  }

  function setStatus(msg, isError) {
    $("status-text").textContent = msg;
    $("status-led").style.background = isError ? "var(--accent)" : "var(--ok)";
  }

  /* ---------- Theme & View State ---------- */
  function applyTheme(theme) {
    state.theme = theme;
    document.documentElement.setAttribute("data-theme", theme);
    localStorage.setItem("dotexplorer.theme", theme);
    $("btn-theme").textContent = theme === "dark" ? "☀" : "☾";
    const meta = $("theme-color-meta");
    if (meta) meta.setAttribute("content", theme === "dark" ? "#0A0A0B" : "#F3F2EE");
  }

  function applyViewMode(mode) {
    state.viewMode = mode;
    localStorage.setItem("dotexplorer.view", mode);
    $("btn-view-list").classList.toggle("is-active", mode === "list");
    $("btn-view-list").setAttribute("aria-pressed", String(mode === "list"));
    $("btn-view-grid").classList.toggle("is-active", mode === "grid");
    $("btn-view-grid").setAttribute("aria-pressed", String(mode === "grid"));
    renderEntries();
  }

  /* ---------- Navigation ---------- */
  async function navigate(path, pushHistory) {
    if (!path) return;
    setStatus("Leyendo carpeta…", false);
    try {
      const listing = await api("list_directory", {
        path,
        showHidden: state.showHidden
      });
      state.currentPath = listing.path;
      state.parentPath = listing.parent;
      state.entries = listing.entries || [];
      state.selected.clear();

      if (pushHistory !== false) {
        if (state.history[state.historyIdx] !== state.currentPath) {
          state.history = state.history.slice(0, state.historyIdx + 1);
          state.history.push(state.currentPath);
          state.historyIdx = state.history.length - 1;
        }
      }

      renderSidebar();
      renderBreadcrumbs();
      renderEntries();
      renderInspector();
      updateToolbarState();
      setStatus("Listo", false);
    } catch (err) {
      setStatus(String(err), true);
      showToast(String(err));
    }
  }

  function getFilteredAndSorted() {
    const q = state.search.trim().toLowerCase();
    const list = state.entries.filter((e) => {
      if (!q) return true;
      return e.name.toLowerCase().includes(q) || e.extension.toLowerCase().includes(q);
    });

    list.sort((a, b) => {
      if (a.isDir !== b.isDir) return a.isDir ? -1 : 1;
      if (state.sortBy === "size") return b.size - a.size;
      if (state.sortBy === "date") return b.modifiedMs - a.modifiedMs;
      if (state.sortBy === "ext") {
        return a.extension.localeCompare(b.extension) || a.name.localeCompare(b.name);
      }
      return a.name.localeCompare(b.name, undefined, { sensitivity: "base" });
    });
    return list;
  }

  /* ---------- Renderers ---------- */
  function renderSidebar() {
    const renderGroup = (containerId, items) => {
      const el = $(containerId);
      el.innerHTML = items
        .map((item) => {
          const active = state.currentPath.toLowerCase() === item.path.toLowerCase();
          return (
            '<button type="button" class="sidebar-item' + (active ? " is-active" : "") + '" data-nav-path="' + escapeHtml(item.path) + '">' +
              '<span class="side-dot" aria-hidden="true"></span>' +
              "<span>" + escapeHtml(item.label) + "</span>" +
            "</button>"
          );
        })
        .join("");
    };
    renderGroup("places-list", state.quickAccess.places);
    renderGroup("drives-list", state.quickAccess.drives);
  }

  function renderBreadcrumbs() {
    const nav = $("breadcrumbs");
    const raw = state.currentPath;
    if (!raw) {
      nav.innerHTML = "";
      return;
    }

    const parts = raw.split("\\").filter(Boolean);
    const crumbs = [];
    let acc = "";
    parts.forEach((part, idx) => {
      acc = idx === 0 ? part + "\\" : acc + (acc.endsWith("\\") ? "" : "\\") + part;
      crumbs.push({ label: idx === 0 ? part + "\\" : part, path: acc });
    });

    nav.innerHTML = crumbs
      .map(
        (c, idx) =>
          (idx > 0 ? '<span class="crumb-sep" aria-hidden="true">›</span>' : "") +
          '<button type="button" class="crumb-btn" data-nav-path="' + escapeHtml(c.path) + '">' +
            escapeHtml(c.label) +
          "</button>"
      )
      .join("");
  }

  function renderEntries() {
    const container = $("file-container");
    const items = getFilteredAndSorted();

    $("status-count").textContent = items.length + (items.length === 1 ? " elemento" : " elementos");

    if (items.length === 0) {
      container.innerHTML =
        '<div class="empty-state">' +
          '<p class="empty-title">VACÍO</p>' +
          '<p class="empty-sub">' + (state.search ? "Ningún archivo coincide con la búsqueda." : "Esta carpeta no contiene elementos.") + "</p>" +
        "</div>";
      return;
    }

    if (state.viewMode === "grid") {
      container.innerHTML =
        '<div class="file-grid">' +
        items
          .map((item) => {
            const sel = state.selected.has(item.path) ? " is-selected" : "";
            const hid = item.isHidden ? " entry-hidden" : "";
            const badge = item.isDir ? "DIR" : (item.extension ? item.extension.slice(1, 5).toUpperCase() : "FILE");
            return (
              '<div class="file-tile' + sel + hid + '" data-entry-path="' + escapeHtml(item.path) + '" data-entry-dir="' + String(item.isDir) + '">' +
                '<div class="tile-head">' +
                  '<span class="entry-icon ' + (item.isDir ? "is-dir" : "is-file") + '">' + escapeHtml(item.isDir ? "▣" : "▤") + "</span>" +
                  '<span class="ext-badge">' + escapeHtml(badge) + "</span>" +
                "</div>" +
                '<div class="tile-name">' + escapeHtml(item.name) + "</div>" +
                '<div class="tile-meta">' + escapeHtml(formatSize(item.size, item.isDir)) + "</div>" +
              "</div>"
            );
          })
          .join("") +
        "</div>";
      return;
    }

    container.innerHTML =
      '<table class="file-table">' +
        "<thead><tr>" +
          "<th>NOMBRE</th>" +
          "<th>MODIFICADO</th>" +
          "<th>TIPO</th>" +
          '<th class="col-size">TAMAÑO</th>' +
        "</tr></thead>" +
        "<tbody>" +
        items
          .map((item) => {
            const sel = state.selected.has(item.path) ? " is-selected" : "";
            const hid = item.isHidden ? " entry-hidden" : "";
            const typeLabel = item.isDir ? "Carpeta" : (item.extension || "Archivo");
            return (
              '<tr class="file-row' + sel + hid + '" data-entry-path="' + escapeHtml(item.path) + '" data-entry-dir="' + String(item.isDir) + '">' +
                '<td><div class="name-cell">' +
                  '<span class="entry-icon ' + (item.isDir ? "is-dir" : "is-file") + '">' + (item.isDir ? "▣" : "▤") + "</span>" +
                  '<span class="entry-name">' + escapeHtml(item.name) + "</span>" +
                "</div></td>" +
                '<td class="mono-muted">' + escapeHtml(formatDate(item.modifiedMs)) + "</td>" +
                '<td><span class="ext-badge">' + escapeHtml(typeLabel) + "</span></td>" +
                '<td class="col-size mono-muted">' + escapeHtml(formatSize(item.size, item.isDir)) + "</td>" +
              "</tr>"
            );
          })
          .join("") +
        "</tbody>" +
      "</table>";
  }

  function renderInspector() {
    const el = $("inspector-content");
    const count = state.selected.size;
    $("status-selected").textContent = count + (count === 1 ? " seleccionado" : " seleccionados");

    if (count === 0) {
      el.innerHTML =
        '<div class="empty-state" style="min-height: 180px;">' +
          '<p class="empty-title">DETALLE</p>' +
          '<p class="empty-sub">Selecciona un archivo o carpeta para ver sus metadatos.</p>' +
        "</div>";
      return;
    }

    if (count > 1) {
      const selectedEntries = state.entries.filter((e) => state.selected.has(e.path));
      const totalBytes = selectedEntries.reduce((acc, e) => acc + (e.isDir ? 0 : e.size), 0);
      el.innerHTML =
        '<div class="inspector-card">' +
          '<div class="inspector-hero">' +
            '<div class="inspector-glyph">' + escapeHtml(String(count)) + "</div>" +
            '<p class="inspector-filename">Elementos seleccionados</p>' +
          "</div>" +
          '<div class="inspector-rows">' +
            '<div class="inspector-row"><span class="inspector-key">Tamaño acumulado</span><span class="inspector-val">' + escapeHtml(formatSize(totalBytes, false)) + "</span></div>" +
          "</div>" +
        "</div>";
      return;
    }

    const onlyPath = Array.from(state.selected)[0];
    const entry = state.entries.find((e) => e.path === onlyPath);
    if (!entry) return;

    const glyph = entry.isDir ? "DIR" : (entry.extension ? entry.extension.slice(1, 5).toUpperCase() : "FILE");
    el.innerHTML =
      '<div class="inspector-card">' +
        '<div class="inspector-hero">' +
          '<div class="inspector-glyph" translate="no">' + escapeHtml(glyph) + "</div>" +
          '<p class="inspector-filename">' + escapeHtml(entry.name) + "</p>" +
        "</div>" +
        '<div class="inspector-rows">' +
          '<div class="inspector-row"><span class="inspector-key">Tipo</span><span class="inspector-val">' + escapeHtml(entry.isDir ? "Carpeta" : (entry.extension || "Archivo")) + "</span></div>" +
          '<div class="inspector-row"><span class="inspector-key">Tamaño</span><span class="inspector-val">' + escapeHtml(formatSize(entry.size, entry.isDir)) + "</span></div>" +
          '<div class="inspector-row"><span class="inspector-key">Modificado</span><span class="inspector-val">' + escapeHtml(formatDate(entry.modifiedMs)) + "</span></div>" +
          '<div class="inspector-row"><span class="inspector-key">Ruta</span><span class="inspector-val" translate="no">' + escapeHtml(entry.path) + "</span></div>" +
        "</div>" +
      "</div>";
  }

  function updateToolbarState() {
    const count = state.selected.size;
    $("btn-back").disabled = state.historyIdx <= 0;
    $("btn-forward").disabled = state.historyIdx >= state.history.length - 1;
    $("btn-up").disabled = !state.parentPath;
    $("btn-open").disabled = count !== 1;
    $("btn-rename").disabled = count !== 1;
    $("btn-trash").disabled = count === 0;
    $("btn-reveal").disabled = count !== 1;
    $("btn-hidden").setAttribute("aria-pressed", String(state.showHidden));
  }

  /* ---------- Actions & Dialogs ---------- */
  async function openSelected() {
    if (state.selected.size !== 1) return;
    const onlyPath = Array.from(state.selected)[0];
    const entry = state.entries.find((e) => e.path === onlyPath);
    if (!entry) return;
    if (entry.isDir) {
      await navigate(entry.path, true);
    } else {
      try {
        await api("open_entry", { path: entry.path });
        showToast("Abriendo " + entry.name);
      } catch (err) {
        showToast(String(err));
      }
    }
  }

  function openDialog({ title, message, showInput, defaultValue, confirmLabel, action }) {
    state.dialogAction = action;
    $("dialog-title").textContent = title;
    $("dialog-message").textContent = message;
    $("dialog-error").textContent = "";
    $("dialog-confirm").textContent = confirmLabel;
    const input = $("dialog-input");
    input.hidden = !showInput;
    input.value = defaultValue || "";

    const dlg = $("action-dialog");
    if (typeof dlg.showModal === "function") dlg.showModal();
    if (showInput) {
      setTimeout(() => {
        input.focus();
        input.select();
      }, 20);
    }
  }

  function closeDialog() {
    const dlg = $("action-dialog");
    if (dlg && dlg.open) dlg.close();
    state.dialogAction = null;
  }

  function promptNewFolder() {
    openDialog({
      title: "NUEVA CARPETA",
      message: "Introduce el nombre de la nueva carpeta en esta ubicación:",
      showInput: true,
      defaultValue: "Nueva carpeta",
      confirmLabel: "Crear",
      action: async (val) => {
        await api("create_folder", { parent: state.currentPath, name: val });
        await navigate(state.currentPath, false);
        showToast("Carpeta creada");
      }
    });
  }

  function promptRename() {
    if (state.selected.size !== 1) return;
    const onlyPath = Array.from(state.selected)[0];
    const entry = state.entries.find((e) => e.path === onlyPath);
    if (!entry) return;
    openDialog({
      title: "RENOMBRAR",
      message: "Nuevo nombre para “" + entry.name + "”:",
      showInput: true,
      defaultValue: entry.name,
      confirmLabel: "Renombrar",
      action: async (val) => {
        await api("rename_entry", { path: entry.path, newName: val });
        await navigate(state.currentPath, false);
        showToast("Elemento renombrado");
      }
    });
  }

  function promptTrash() {
    if (state.selected.size === 0) return;
    const paths = Array.from(state.selected);
    openDialog({
      title: "ENVIAR A PAPELERA",
      message: "¿Enviar " + paths.length + (paths.length === 1 ? " elemento" : " elementos") + " a la Papelera de Reciclaje de Windows?",
      showInput: false,
      confirmLabel: "Mover a Papelera",
      action: async () => {
        const moved = await api("move_to_trash", { paths });
        await navigate(state.currentPath, false);
        showToast(moved + " elemento(s) enviado(s) a la Papelera");
      }
    });
  }

  function togglePathEditor(editing) {
    const input = $("path-input");
    const crumbs = $("breadcrumbs");
    if (editing) {
      input.value = state.currentPath;
      crumbs.hidden = true;
      input.hidden = false;
      input.focus();
      input.select();
    } else {
      input.hidden = true;
      crumbs.hidden = false;
    }
  }

  /* ---------- Event Wiring ---------- */
  function bindEvents() {
    $("btn-theme").addEventListener("click", () => applyTheme(state.theme === "dark" ? "light" : "dark"));

    const win = tauri && tauri.window ? tauri.window.getCurrentWindow() : null;
    $("btn-min").addEventListener("click", () => win && win.minimize());
    $("btn-max").addEventListener("click", () => win && win.toggleMaximize());
    $("btn-close").addEventListener("click", () => win && win.close());

    $("btn-back").addEventListener("click", () => {
      if (state.historyIdx > 0) {
        state.historyIdx -= 1;
        navigate(state.history[state.historyIdx], false);
      }
    });
    $("btn-forward").addEventListener("click", () => {
      if (state.historyIdx < state.history.length - 1) {
        state.historyIdx += 1;
        navigate(state.history[state.historyIdx], false);
      }
    });
    $("btn-up").addEventListener("click", () => state.parentPath && navigate(state.parentPath, true));
    $("btn-refresh").addEventListener("click", () => navigate(state.currentPath, false));

    $("btn-edit-path").addEventListener("click", () => togglePathEditor($("path-input").hidden));
    $("path-input").addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        const dest = $("path-input").value.trim();
        togglePathEditor(false);
        if (dest) navigate(dest, true);
      } else if (e.key === "Escape") {
        togglePathEditor(false);
      }
    });
    $("path-input").addEventListener("blur", () => togglePathEditor(false));

    $("search-input").addEventListener("input", (e) => {
      state.search = e.target.value;
      renderEntries();
    });

    $("sort-select").addEventListener("change", (e) => {
      state.sortBy = e.target.value;
      renderEntries();
    });

    $("btn-hidden").addEventListener("click", () => {
      state.showHidden = !state.showHidden;
      localStorage.setItem("dotexplorer.hidden", state.showHidden ? "1" : "0");
      navigate(state.currentPath, false);
    });

    $("btn-view-list").addEventListener("click", () => applyViewMode("list"));
    $("btn-view-grid").addEventListener("click", () => applyViewMode("grid"));

    $("btn-new-folder").addEventListener("click", promptNewFolder);
    $("btn-open").addEventListener("click", openSelected);
    $("btn-rename").addEventListener("click", promptRename);
    $("btn-trash").addEventListener("click", promptTrash);
    $("btn-reveal").addEventListener("click", async () => {
      if (state.selected.size !== 1) return;
      try {
        await api("reveal_in_explorer", { path: Array.from(state.selected)[0] });
      } catch (err) {
        showToast(String(err));
      }
    });

    document.addEventListener("click", (e) => {
      const navTarget = e.target.closest("[data-nav-path]");
      if (navTarget) {
        navigate(navTarget.getAttribute("data-nav-path"), true);
        return;
      }

      const entryEl = e.target.closest("[data-entry-path]");
      if (entryEl) {
        const entryPath = entryEl.getAttribute("data-entry-path");
        if (e.ctrlKey || e.metaKey) {
          if (state.selected.has(entryPath)) state.selected.delete(entryPath);
          else state.selected.add(entryPath);
        } else {
          state.selected.clear();
          state.selected.add(entryPath);
        }
        renderEntries();
        renderInspector();
        updateToolbarState();
      }
    });

    $("file-container").addEventListener("dblclick", (e) => {
      const entryEl = e.target.closest("[data-entry-path]");
      if (!entryEl) return;
      const entryPath = entryEl.getAttribute("data-entry-path");
      state.selected.clear();
      state.selected.add(entryPath);
      openSelected();
    });

    $("dialog-close").addEventListener("click", closeDialog);
    $("dialog-cancel").addEventListener("click", closeDialog);
    $("dialog-form").addEventListener("submit", async (e) => {
      e.preventDefault();
      if (!state.dialogAction) return;
      try {
        await state.dialogAction($("dialog-input").value);
        closeDialog();
      } catch (err) {
        $("dialog-error").textContent = String(err);
      }
    });

    document.addEventListener("keydown", (e) => {
      const inInput = e.target && (e.target.tagName === "INPUT" || e.target.tagName === "SELECT");
      if (e.ctrlKey && e.key.toLowerCase() === "f") {
        e.preventDefault();
        $("search-input").focus();
        return;
      }
      if (e.ctrlKey && e.shiftKey && e.key.toLowerCase() === "n") {
        e.preventDefault();
        promptNewFolder();
        return;
      }
      if (e.altKey && e.key === "ArrowLeft") {
        e.preventDefault();
        $("btn-back").click();
        return;
      }
      if (e.altKey && e.key === "ArrowRight") {
        e.preventDefault();
        $("btn-forward").click();
        return;
      }
      if (e.key === "F5") {
        e.preventDefault();
        navigate(state.currentPath, false);
        return;
      }
      if (inInput) return;

      if (e.key === "Backspace" && state.parentPath) {
        e.preventDefault();
        navigate(state.parentPath, true);
      } else if (e.key === "Enter" && state.selected.size === 1) {
        e.preventDefault();
        openSelected();
      } else if (e.key === "F2" && state.selected.size === 1) {
        e.preventDefault();
        promptRename();
      } else if (e.key === "Delete" && state.selected.size > 0) {
        e.preventDefault();
        promptTrash();
      }
    });
  }

  async function init() {
    if (!invoke) {
      $("env-badge").textContent = "DEMO WEB";
    }
    applyTheme(state.theme);
    applyViewMode(state.viewMode);
    bindEvents();

    state.quickAccess = await api("get_quick_access");
    await navigate(state.quickAccess.home, true);
  }

  init();
})();
