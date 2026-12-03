const STORAGE_KEY = "bookmark-nav:v1";
const DEFAULT_FOLDER = "未分类";

const state = {
  bookmarks: [],
  folders: [],
  folderOrder: [],
  columns: "auto",
  query: "",
  currentFolder: "全部",
  editingId: null,
};

const els = {
  importFile: document.getElementById("importFile"),
  importBtn: document.getElementById("importBtn"),
  addBtn: document.getElementById("addBtn"),
  exportMenu: document.querySelector(".export-menu"),
  clearDataBtn: document.getElementById("clearDataBtn"),
  manageFoldersBtn: document.getElementById("manageFoldersBtn"),
  searchInput: document.getElementById("searchInput"),
  columnSelect: document.getElementById("columnSelect"),
  stats: document.getElementById("stats"),
  folderList: document.getElementById("folderList"),
  folderTotal: document.getElementById("folderTotal"),
  listTitle: document.getElementById("listTitle"),
  listCount: document.getElementById("listCount"),
  bookmarkGrid: document.getElementById("bookmarkGrid"),
  emptyState: document.getElementById("emptyState"),
  emptyTitle: document.getElementById("emptyTitle"),
  emptyText: document.getElementById("emptyText"),
  emptyAddBtn: document.getElementById("emptyAddBtn"),
  emptyImportBtn: document.getElementById("emptyImportBtn"),
  editorDialog: document.getElementById("editorDialog"),
  editorForm: document.getElementById("editorForm"),
  dialogTitle: document.getElementById("dialogTitle"),
  titleInput: document.getElementById("titleInput"),
  urlInput: document.getElementById("urlInput"),
  folderInput: document.getElementById("folderInput"),
  folderOptions: document.getElementById("folderOptions"),
  closeDialog: document.getElementById("closeDialog"),
  cancelBtn: document.getElementById("cancelBtn"),
  folderDialog: document.getElementById("folderDialog"),
  folderForm: document.getElementById("folderForm"),
  folderDialogTitle: document.getElementById("folderDialogTitle"),
  newFolderInput: document.getElementById("newFolderInput"),
  folderManagerList: document.getElementById("folderManagerList"),
  closeFolderDialog: document.getElementById("closeFolderDialog"),
  closeFolderManager: document.getElementById("closeFolderManager"),
  toast: document.getElementById("toast"),
};

init();

async function init() {
  const saved = loadState();
  if (saved.hasData) {
    applyLoadedData(saved);
  } else {
    const shared = await loadSharedData();
    if (shared) {
      applyLoadedData(shared);
      saveState();
    }
  }
  ensureFolderOrder();
  bindEvents();
  render();
}

function bindEvents() {
  els.addBtn.addEventListener("click", () => openEditor());
  els.emptyAddBtn.addEventListener("click", () => {
    if (els.emptyAddBtn.dataset.action === "clear") {
      clearFilters();
      return;
    }
    openEditor();
  });

  els.importBtn.addEventListener("click", () => els.importFile.click());
  els.emptyImportBtn.addEventListener("click", () => els.importFile.click());
  els.importFile.addEventListener("change", handleImportFile);

  els.exportMenu.querySelectorAll("[data-export]").forEach((button) => {
    button.addEventListener("click", () => {
      const action = button.dataset.export;
      if (action === "html") {
        exportHtml();
      } else if (action === "json") {
        exportJson();
      } else if (action === "shared") {
        exportShared();
      } else if (action === "reload") {
        reloadSharedData();
      }
      els.exportMenu.open = false;
    });
  });

  els.clearDataBtn.addEventListener("click", clearAllData);
  els.manageFoldersBtn.addEventListener("click", openFolderManager);
  els.closeFolderDialog.addEventListener("click", () => els.folderDialog.close());
  els.closeFolderManager.addEventListener("click", () => els.folderDialog.close());
  els.folderDialog.addEventListener("click", (event) => {
    if (event.target === els.folderDialog) els.folderDialog.close();
  });
  els.folderForm.addEventListener("submit", handleAddFolder);
  els.folderManagerList.addEventListener("click", handleFolderManagerAction);
  els.folderManagerList.addEventListener("keydown", (event) => {
    if (
      event.key === "Enter" &&
      event.target.classList.contains("folder-rename-input")
    ) {
      event.preventDefault();
      const row = event.target.closest(".folder-manager-row");
      if (row) renameFolder(row.dataset.name, event.target.value);
    }
  });

  document.addEventListener("click", (event) => {
    if (!event.target.closest(".export-menu")) {
      els.exportMenu.open = false;
    }
    if (!event.target.closest(".tag-wrap")) {
      document.querySelectorAll(".tag-color-menu:not([hidden])").forEach((menu) => {
        menu.hidden = true;
      });
      document
        .querySelectorAll('.tag-color-toggle[aria-expanded="true"]')
        .forEach((button) => button.setAttribute("aria-expanded", "false"));
    }
  });

  els.searchInput.addEventListener("input", (event) => {
    state.query = event.target.value.trim();
    render();
  });

  els.columnSelect.addEventListener("change", (event) => {
    state.columns = sanitizeColumns(event.target.value);
    saveState();
    applyColumns();
  });

  els.folderList.addEventListener("click", (event) => {
    const button = event.target.closest("[data-folder]");
    if (!button) return;
    state.currentFolder = button.dataset.folder;
    render();
  });

  els.bookmarkGrid.addEventListener("click", (event) => {
    const button = event.target.closest("[data-action]");
    if (!button) return;
    const id = button.dataset.id;
    if (button.dataset.action === "delete") {
      deleteBookmark(id);
    } else if (button.dataset.action === "edit") {
      openEditor(id);
    } else if (button.dataset.action === "tag-color-toggle") {
      toggleTagColorMenu(button);
    } else if (button.dataset.action === "set-tag-color") {
      setTagColor(id, button.dataset.color);
    }
  });

  els.closeDialog.addEventListener("click", () => els.editorDialog.close());
  els.cancelBtn.addEventListener("click", () => els.editorDialog.close());
  els.editorDialog.addEventListener("close", () => {
    state.editingId = null;
  });
  els.editorDialog.addEventListener("click", (event) => {
    if (event.target === els.editorDialog) els.editorDialog.close();
  });
  els.editorForm.addEventListener("submit", handleEditorSubmit);
}

function emptyStateData() {
  return {
    bookmarks: [],
    folders: [],
    folderOrder: [],
    columns: "auto",
  };
}

function normalizeStateData(parsed) {
  const data = emptyStateData();
  if (!parsed || typeof parsed !== "object") return data;

  const list = Array.isArray(parsed) ? parsed : parsed.bookmarks;
  if (!Array.isArray(list)) return data;

  return {
    bookmarks: list.map(sanitizeBookmark).filter(Boolean),
    folders: sanitizeFolders(Array.isArray(parsed) ? [] : parsed.folders),
    folderOrder: sanitizeFolderOrder(
      Array.isArray(parsed) ? [] : parsed.folderOrder
    ),
    columns: sanitizeColumns(parsed.columns),
  };
}

function loadState() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...emptyStateData(), hasData: false };
    return { ...normalizeStateData(JSON.parse(raw)), hasData: true };
  } catch {
    return { ...emptyStateData(), hasData: false };
  }
}

async function loadSharedData() {
  try {
    const response = await fetch("./bookmarks.json", { cache: "no-store" });
    if (!response.ok) return null;
    return normalizeStateData(await response.json());
  } catch {
    return null;
  }
}

function applyLoadedData(data) {
  state.bookmarks = data.bookmarks || [];
  state.folders = data.folders || [];
  state.folderOrder = data.folderOrder || [];
  state.columns = sanitizeColumns(data.columns);
  ensureFolderOrder();
}

function saveState() {
  ensureFolderOrder();
  try {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        version: 1,
        columns: state.columns,
        folders: state.folders,
        folderOrder: state.folderOrder,
        bookmarks: state.bookmarks,
      })
    );
  } catch {
    showToast("保存失败：浏览器存储空间不可用");
  }
}

function sanitizeFolders(value) {
  if (!Array.isArray(value)) return [];
  const result = [];
  value.forEach((folder) => {
    const name = cleanText(folder);
    if (name && name !== DEFAULT_FOLDER && !result.includes(name)) {
      result.push(name);
    }
  });
  return result;
}

function sanitizeFolderOrder(value) {
  if (!Array.isArray(value)) return [];
  const result = [];
  value.forEach((folder) => {
    const name = cleanText(folder);
    if (name && !result.includes(name)) result.push(name);
  });
  return result;
}

function sanitizeColumns(value) {
  const normalized = String(value ?? "auto");
  if (normalized === "auto") return "auto";
  const count = Number(normalized);
  return Number.isInteger(count) && count >= 1 && count <= 10
    ? String(count)
    : "auto";
}

function ensureFolderOrder() {
  const names = getFolders().map(([name]) => name);
  state.folderOrder = state.folderOrder.filter((name) => names.includes(name));
  names.forEach((name) => {
    if (!state.folderOrder.includes(name)) state.folderOrder.push(name);
  });
}

function applyColumns() {
  els.bookmarkGrid.dataset.columns = state.columns;
  els.columnSelect.value = state.columns;
}

function sanitizeBookmark(raw) {
  if (!raw || typeof raw !== "object") return null;
  const url = normalizeUrl(raw.url || raw.href);
  if (!url) return null;

  const folderValue = Array.isArray(raw.folderPath)
    ? raw.folderPath.join(" / ")
    : raw.folder || raw.category || "";
  const createdRaw = Number(raw.createdAt || raw.addDate || raw.add_date);
  const createdAt =
    createdRaw > 0
      ? createdRaw > 1e12
        ? createdRaw
        : createdRaw * 1000
      : Date.now();

  return {
    id: String(raw.id || createId()),
    title: cleanText(raw.title || raw.name) || getHost(url),
    url,
    folder: cleanText(folderValue) || DEFAULT_FOLDER,
    tagColor: ["green", "red"].includes(raw.tagColor) ? raw.tagColor : "default",
    desc: cleanText(raw.desc || raw.description),
    createdAt,
  };
}

function normalizeUrl(value) {
  let raw = String(value || "").trim();
  if (!raw) return "";
  if (!/^[a-z][a-z\d+.-]*:/i.test(raw)) {
    raw = `https://${raw}`;
  }
  try {
    const url = new URL(raw);
    if (!["http:", "https:"].includes(url.protocol)) return "";
    return url.toString();
  } catch {
    return "";
  }
}

function urlKey(url) {
  try {
    const parsed = new URL(url);
    const host = parsed.hostname.replace(/^www\./, "").toLowerCase();
    const path = parsed.pathname.replace(/\/+$/, "");
    return `${host}${path}${parsed.search}`.toLowerCase();
  } catch {
    return String(url).toLowerCase();
  }
}

function getHost(url) {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return String(url);
  }
}

function cleanText(value) {
  return String(value ?? "").trim();
}

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (char) => {
    const map = {
      "&": "&amp;",
      "<": "&lt;",
      ">": "&gt;",
      '"': "&quot;",
      "'": "&#39;",
    };
    return map[char];
  });
}

function createId() {
  if (globalThis.crypto && typeof globalThis.crypto.randomUUID === "function") {
    return globalThis.crypto.randomUUID();
  }
  return `bm-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

function hashString(value) {
  let hash = 0;
  for (const char of String(value)) {
    hash = (hash * 31 + char.charCodeAt(0)) | 0;
  }
  return Math.abs(hash);
}

function compareFolderNames(a, b) {
  if (a === b) return 0;
  if (a === DEFAULT_FOLDER) return 1;
  if (b === DEFAULT_FOLDER) return -1;
  return a.localeCompare(b, "zh-CN");
}

function getFolders() {
  const counts = new Map();
  state.folders.forEach((folder) => counts.set(folder, 0));
  state.bookmarks.forEach((bookmark) => {
    counts.set(bookmark.folder, (counts.get(bookmark.folder) || 0) + 1);
  });

  const order = new Map(state.folderOrder.map((name, index) => [name, index]));
  return [...counts.entries()].sort((a, b) => {
    const aIndex = order.has(a[0]) ? order.get(a[0]) : Infinity;
    const bIndex = order.has(b[0]) ? order.get(b[0]) : Infinity;
    if (aIndex !== bIndex) return aIndex - bIndex;
    return compareFolderNames(a[0], b[0]);
  });
}

function getFilteredBookmarks() {
  const query = state.query.toLowerCase();
  return state.bookmarks.filter((bookmark) => {
    if (
      state.currentFolder !== "全部" &&
      bookmark.folder !== state.currentFolder
    ) {
      return false;
    }
    if (!query) return true;
    return [bookmark.title, bookmark.url, bookmark.folder, bookmark.desc]
      .join(" ")
      .toLowerCase()
      .includes(query);
  });
}

function render() {
  applyColumns();
  const folders = getFolders();
  if (state.currentFolder !== "全部" && !folders.some(([name]) => name === state.currentFolder)) {
    state.currentFolder = "全部";
  }

  renderStats(folders.length);
  renderFolders(folders);
  renderBookmarks();
}

function renderStats(folderCount) {
  els.stats.innerHTML = `<strong>${state.bookmarks.length}</strong> 个书签 · <strong>${folderCount}</strong> 个文件夹`;
  els.folderTotal.textContent = String(folderCount);
}

function renderFolders(folders) {
  const entries = [["全部", state.bookmarks.length], ...folders];
  els.folderList.innerHTML = entries
    .map(
      ([name, count]) => `
        <button
          type="button"
          class="folder-btn ${name === state.currentFolder ? "active" : ""}"
          data-folder="${escapeHtml(name)}"
        >
          <span class="folder-name">${escapeHtml(name)}</span>
          <span class="folder-count">${count}</span>
        </button>
      `
    )
    .join("");

  els.folderOptions.innerHTML = folders
    .map(([name]) => `<option value="${escapeHtml(name)}"></option>`)
    .join("");
}

function renderBookmarks() {
  const filtered = getFilteredBookmarks();
  els.listTitle.textContent = state.query
    ? "搜索结果"
    : state.currentFolder === "全部"
      ? "全部书签"
      : state.currentFolder;
  els.listCount.textContent = `${filtered.length} 个`;
  els.emptyState.hidden = filtered.length > 0;

  if (filtered.length === 0) {
    renderEmptyState();
    els.bookmarkGrid.innerHTML = "";
    return;
  }

  const groups = new Map();
  filtered.forEach((bookmark) => {
    const folder = bookmark.folder || DEFAULT_FOLDER;
    if (!groups.has(folder)) groups.set(folder, []);
    groups.get(folder).push(bookmark);
  });

  const folderRank = new Map(
    getFolders().map(([name], index) => [name, index])
  );
  const entries = [...groups.entries()].sort((a, b) => {
    const aIndex = folderRank.has(a[0]) ? folderRank.get(a[0]) : Infinity;
    const bIndex = folderRank.has(b[0]) ? folderRank.get(b[0]) : Infinity;
    if (aIndex !== bIndex) return aIndex - bIndex;
    return compareFolderNames(a[0], b[0]);
  });
  els.bookmarkGrid.innerHTML = entries
    .map(([folder, items]) => createGroupHtml(folder, items))
    .join("");
}

function createGroupHtml(folder, items) {
  const hue = hashString(folder) % 360;
  return `
    <section class="folder-group">
      <div class="group-head">
        <div class="group-title-wrap">
          <span class="group-dot" style="background: hsl(${hue}, 68%, 55%)"></span>
          <h3>${escapeHtml(folder)}</h3>
        </div>
        <span class="group-count">${items.length} 个</span>
      </div>
      <div class="bookmark-grid">
        ${items.map(createCardHtml).join("")}
      </div>
    </section>
  `;
}

function renderEmptyState() {
  const noBookmarks = state.bookmarks.length === 0;
  const hasFilter = Boolean(state.query) || state.currentFolder !== "全部";

  if (noBookmarks) {
    els.emptyTitle.textContent = "还没有书签";
    els.emptyText.textContent = "添加第一个书签，或导入浏览器导出的书签文件。";
    els.emptyAddBtn.textContent = "添加书签";
    els.emptyAddBtn.dataset.action = "add";
    els.emptyImportBtn.hidden = false;
    return;
  }

  if (hasFilter) {
    els.emptyTitle.textContent = "没有匹配的书签";
    els.emptyText.textContent = "换个关键词，或清除当前筛选条件。";
    els.emptyAddBtn.textContent = "清除筛选";
    els.emptyAddBtn.dataset.action = "clear";
    els.emptyImportBtn.hidden = true;
    return;
  }

  els.emptyTitle.textContent = "这个文件夹还是空的";
  els.emptyText.textContent = "添加书签时选择这个文件夹即可。";
  els.emptyAddBtn.textContent = "添加书签";
  els.emptyAddBtn.dataset.action = "add";
  els.emptyImportBtn.hidden = true;
}

function createCardHtml(bookmark) {
  const letter = cleanText(bookmark.title).charAt(0).toUpperCase() || "书";
  const hue = hashString(bookmark.url) % 360;
  const displayedUrl = formatUrlForCard(bookmark.url);
  const tagColor = ["green", "red"].includes(bookmark.tagColor)
    ? bookmark.tagColor
    : "default";
  const tagColorLabel =
    tagColor === "green" ? "绿色" : tagColor === "red" ? "红色" : "默认";
  const description = bookmark.desc
    ? `<p class="card-desc">${escapeHtml(bookmark.desc)}</p>`
    : "";

  return `
    <article class="bookmark-card">
      <div class="card-actions">
        <button
          class="icon-btn"
          type="button"
          data-action="edit"
          data-id="${escapeHtml(bookmark.id)}"
          aria-label="编辑 ${escapeHtml(bookmark.title)}"
          title="编辑"
        >
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m14.5 5.5 4 4M4 20l4.2-1 10.3-10.3a2 2 0 0 0 0-2.8l-1.4-1.4a2 2 0 0 0-2.8 0L4 16.8 4 20Z" /></svg>
        </button>
        <button
          class="icon-btn danger"
          type="button"
          data-action="delete"
          data-id="${escapeHtml(bookmark.id)}"
          aria-label="删除 ${escapeHtml(bookmark.title)}"
          title="删除"
        >
          <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M9 7V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2M6 7l1 13h10l1-13M10 11v5m4-5v5" /></svg>
        </button>
      </div>
      <div class="card-top">
        <div class="card-avatar" style="background: hsl(${hue}, 68%, 55%)">${escapeHtml(letter)}</div>
        <div style="min-width: 0">
          <a
            class="card-title"
            href="${escapeHtml(bookmark.url)}"
            target="_blank"
            rel="noopener noreferrer"
            title="${escapeHtml(bookmark.title)}"
          >${escapeHtml(bookmark.title)}</a>
          <div class="card-url" title="${escapeHtml(bookmark.url)}">${escapeHtml(displayedUrl)}</div>
        </div>
      </div>
      ${description}
      <div class="card-footer">
        <div class="tag-wrap">
          <span class="folder-pill tag-color-${tagColor}">${escapeHtml(bookmark.folder)}</span>
          <button
            class="tag-color-toggle"
            type="button"
            data-action="tag-color-toggle"
            data-id="${escapeHtml(bookmark.id)}"
            title="设置标签颜色（当前：${tagColorLabel}）"
            aria-label="设置标签颜色，当前${tagColorLabel}"
            aria-expanded="false"
          >
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3s6 6.3 6 10a6 6 0 0 1-12 0c0-3.7 6-10 6-10Z" /></svg>
          </button>
          <div class="tag-color-menu" hidden>
            ${createTagColorMenuHtml(bookmark, tagColor)}
          </div>
        </div>
      </div>
    </article>
  `;
}

function createTagColorMenuHtml(bookmark, current) {
  return [
    ["default", "默认"],
    ["green", "绿色"],
    ["red", "红色"],
  ]
    .map(
      ([value, label]) => `
        <button
          type="button"
          class="tag-swatch ${value === current ? "active" : ""}"
          data-action="set-tag-color"
          data-color="${value}"
          data-id="${escapeHtml(bookmark.id)}"
          title="${label}"
          aria-label="设为${label}标签"
        ></button>
      `
    )
    .join("");
}

function formatUrlForCard(url) {
  try {
    const parsed = new URL(url);
    const path = parsed.pathname === "/" ? "" : parsed.pathname;
    return `${parsed.hostname.replace(/^www\./, "")}${path}${parsed.search}`;
  } catch {
    return url;
  }
}

function clearFilters() {
  state.query = "";
  state.currentFolder = "全部";
  els.searchInput.value = "";
  render();
}

function openEditor(id = null) {
  const bookmark = id ? state.bookmarks.find((item) => item.id === id) : null;
  if (id && !bookmark) return;

  state.editingId = bookmark ? bookmark.id : null;
  els.dialogTitle.textContent = bookmark ? "编辑书签" : "添加书签";
  els.titleInput.value = bookmark ? bookmark.title : "";
  els.urlInput.value = bookmark ? bookmark.url : "";
  els.folderInput.value = bookmark ? bookmark.folder : "";

  if (!els.editorDialog.open) {
    els.editorDialog.showModal();
  }
  els.titleInput.focus();
}

function handleEditorSubmit(event) {
  event.preventDefault();

  const title = cleanText(els.titleInput.value);
  const url = normalizeUrl(els.urlInput.value);
  const folder = cleanText(els.folderInput.value) || DEFAULT_FOLDER;

  if (!title || !url) {
    showToast("请填写有效的名称和网址");
    return;
  }

  const duplicated = state.bookmarks.some(
    (item) => item.id !== state.editingId && urlKey(item.url) === urlKey(url)
  );
  if (duplicated) {
    showToast("这个网址已经在书签里了");
    return;
  }

  const existing = state.bookmarks.find((item) => item.id === state.editingId);
  if (existing) {
    existing.title = title;
    existing.url = url;
    existing.folder = folder;
  } else {
    state.bookmarks.push({
      id: createId(),
      title,
      url,
      folder,
      tagColor: "default",
      desc: "",
      createdAt: Date.now(),
    });
  }

  saveState();
  clearFilters();
  els.editorDialog.close();
  showToast(existing ? "书签已更新" : "书签已添加");
}

function deleteBookmark(id) {
  const bookmark = state.bookmarks.find((item) => item.id === id);
  if (!bookmark) return;
  if (!confirm(`确定删除“${bookmark.title}”吗？`)) return;

  state.bookmarks = state.bookmarks.filter((item) => item.id !== id);
  saveState();
  render();
  showToast("书签已删除");
}

function toggleTagColorMenu(button) {
  const wrap = button.closest(".tag-wrap");
  const menu = wrap && wrap.querySelector(".tag-color-menu");
  if (!menu) return;

  const shouldOpen = menu.hidden;
  document.querySelectorAll(".tag-color-menu").forEach((item) => {
    item.hidden = true;
  });
  document.querySelectorAll(".tag-color-toggle").forEach((item) => {
    item.setAttribute("aria-expanded", "false");
  });

  menu.hidden = !shouldOpen;
  button.setAttribute("aria-expanded", String(shouldOpen));
}

function setTagColor(id, color) {
  const bookmark = state.bookmarks.find((item) => item.id === id);
  if (!bookmark) return;

  bookmark.tagColor = ["green", "red"].includes(color) ? color : "default";
  saveState();
  render();
  showToast(
    bookmark.tagColor === "default"
      ? "标签颜色已重置"
      : `标签颜色已设为${bookmark.tagColor === "green" ? "绿色" : "红色"}`
  );
}

function openFolderManager() {
  els.newFolderInput.value = "";
  renderFolderManagerList();
  if (!els.folderDialog.open) {
    els.folderDialog.showModal();
  }
  els.newFolderInput.focus();
}

function renderFolderManagerList() {
  ensureFolderOrder();
  const folders = getFolders();

  if (!folders.length) {
    els.folderManagerList.innerHTML =
      '<p class="folder-manager-empty">还没有分组，先添加一个吧。</p>';
    return;
  }

  els.folderManagerList.innerHTML = folders
    .map(([name, count], index) => {
      const isDefault = name === DEFAULT_FOLDER;
      const isFirst = index === 0;
      const isLast = index === folders.length - 1;
      const disabledEdit = isDefault ? "disabled" : "";
      return `
        <div class="folder-manager-row" data-name="${escapeHtml(name)}">
          <input
            class="folder-rename-input"
            type="text"
            maxlength="60"
            value="${escapeHtml(name)}"
            aria-label="分组名称"
            ${disabledEdit}
          />
          <span class="folder-manager-count">${count} 个</span>
          <button
            class="icon-btn"
            type="button"
            data-folder-action="move-up"
            data-old="${escapeHtml(name)}"
            title="上移"
            aria-label="上移分组 ${escapeHtml(name)}"
            ${isFirst ? "disabled" : ""}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 15 6-6 6 6" /></svg>
          </button>
          <button
            class="icon-btn"
            type="button"
            data-folder-action="move-down"
            data-old="${escapeHtml(name)}"
            title="下移"
            aria-label="下移分组 ${escapeHtml(name)}"
            ${isLast ? "disabled" : ""}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>
          </button>
          <button
            class="icon-btn"
            type="button"
            data-folder-action="rename"
            data-old="${escapeHtml(name)}"
            title="保存名称"
            aria-label="保存分组 ${escapeHtml(name)}"
            ${disabledEdit}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12 4.5 4.5L19 7" /></svg>
          </button>
          <button
            class="icon-btn danger"
            type="button"
            data-folder-action="delete"
            data-old="${escapeHtml(name)}"
            title="删除分组"
            aria-label="删除分组 ${escapeHtml(name)}"
            ${disabledEdit}
          >
            <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16M9 7V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2M6 7l1 13h10l1-13M10 11v5m4-5v5" /></svg>
          </button>
        </div>
      `;
    })
    .join("");
}

function handleAddFolder(event) {
  event.preventDefault();
  const name = cleanText(els.newFolderInput.value);

  if (!name) {
    showToast("请输入分组名称");
    return;
  }
  if (name === DEFAULT_FOLDER) {
    showToast("“未分类”是保留分组");
    return;
  }
  if (getFolders().some(([folder]) => folder === name)) {
    showToast("分组已存在");
    return;
  }

  state.folders.push(name);
  saveState();
  render();
  els.newFolderInput.value = "";
  renderFolderManagerList();
  showToast("分组已添加");
}

function handleFolderManagerAction(event) {
  const button = event.target.closest("[data-folder-action]");
  if (!button) return;

  const oldName = button.dataset.old;
  const row = button.closest(".folder-manager-row");
  const input = row && row.querySelector(".folder-rename-input");

  const action = button.dataset.folderAction;

  if (action === "move-up") {
    moveFolder(oldName, -1);
  } else if (action === "move-down") {
    moveFolder(oldName, 1);
  } else if (action === "rename" && input) {
    renameFolder(oldName, input.value);
  } else if (action === "delete") {
    deleteFolder(oldName);
  }
}

function moveFolder(folderName, direction) {
  ensureFolderOrder();
  const index = state.folderOrder.indexOf(folderName);
  if (index === -1) return;

  const target = index + direction;
  if (target < 0 || target >= state.folderOrder.length) return;

  [state.folderOrder[index], state.folderOrder[target]] = [
    state.folderOrder[target],
    state.folderOrder[index],
  ];

  saveState();
  render();
  renderFolderManagerList();
  showToast("分组顺序已更新");
}

function renameFolder(oldName, value) {
  const newName = cleanText(value);

  if (!newName) {
    showToast("分组名称不能为空");
    return;
  }
  if (newName === oldName) {
    showToast("分组名称没有变化");
    return;
  }
  if (newName === DEFAULT_FOLDER) {
    showToast("“未分类”是保留分组");
    return;
  }
  if (getFolders().some(([folder]) => folder === newName)) {
    showToast("分组已存在");
    return;
  }

  const wasCustom = state.folders.includes(oldName);
  state.folders = state.folders.map((folder) =>
    folder === oldName ? newName : folder
  );
  state.folderOrder = state.folderOrder.map((folder) =>
    folder === oldName ? newName : folder
  );
  if (!wasCustom) {
    state.folders.push(newName);
  }
  state.bookmarks.forEach((bookmark) => {
    if (bookmark.folder === oldName) bookmark.folder = newName;
  });
  if (state.currentFolder === oldName) {
    state.currentFolder = newName;
  }

  saveState();
  render();
  renderFolderManagerList();
  showToast("分组已重命名");
}

function deleteFolder(folderName) {
  const count = state.bookmarks.filter(
    (bookmark) => bookmark.folder === folderName
  ).length;
  const message = count
    ? `确定删除分组“${folderName}”吗？该分组下的 ${count} 个书签会移动到“未分类”。`
    : `确定删除分组“${folderName}”吗？`;

  if (!confirm(message)) return;

  state.folders = state.folders.filter((folder) => folder !== folderName);
  state.folderOrder = state.folderOrder.filter(
    (folder) => folder !== folderName
  );
  state.bookmarks.forEach((bookmark) => {
    if (bookmark.folder === folderName) bookmark.folder = DEFAULT_FOLDER;
  });
  if (state.currentFolder === folderName) {
    state.currentFolder = "全部";
  }

  saveState();
  render();
  renderFolderManagerList();
  showToast(
    count ? `分组已删除，${count} 个书签已移动到未分类` : "分组已删除"
  );
}

function clearAllData() {
  if (!state.bookmarks.length && !state.folders.length) {
    showToast("当前没有可清除的数据");
    return;
  }

  const confirmed = confirm(
    "确定清除当前浏览器中保存的所有书签数据吗？\n\n这会删除导入的书签、手动添加的书签和全部分组，且不可恢复。建议先导出备份。"
  );
  if (!confirmed) return;

  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    // 存储不可用时，仍清空当前页面状态
  }

  state.bookmarks = [];
  state.folders = [];
  state.folderOrder = [];
  state.query = "";
  state.currentFolder = "全部";
  els.searchInput.value = "";

  if (els.editorDialog.open) els.editorDialog.close();
  if (els.folderDialog.open) els.folderDialog.close();
  render();
  showToast("已清除浏览器本地书签数据");
}

async function handleImportFile(event) {
  const file = event.target.files && event.target.files[0];
  if (!file) return;

  try {
    const content = (await file.text()).replace(/^\uFEFF/, "");
    const isJson = file.name.toLowerCase().endsWith(".json");
    const parsed = isJson
      ? parseJsonBookmarks(content)
      : parseHtmlBookmarks(content);

    if (!parsed.items.length && !parsed.folders.length) {
      showToast("没有找到可导入的书签");
      return;
    }

    mergeImported(
      parsed.items,
      parsed.folders,
      parsed.folderOrder,
      parsed.columns
    );
  } catch (error) {
    console.error(error);
    showToast("导入失败：文件格式不正确");
  } finally {
    els.importFile.value = "";
  }
}

function parseJsonBookmarks(content) {
  const parsed = JSON.parse(content);
  const hasMeta = Boolean(parsed) && !Array.isArray(parsed);
  const list = hasMeta ? parsed.bookmarks : parsed;
  if (!Array.isArray(list)) {
    throw new Error("Invalid JSON bookmark file");
  }
  return {
    items: list,
    folders: hasMeta ? sanitizeFolders(parsed.folders) : [],
    folderOrder: hasMeta ? sanitizeFolderOrder(parsed.folderOrder) : [],
    columns: hasMeta && parsed.columns ? sanitizeColumns(parsed.columns) : null,
  };
}

function parseHtmlBookmarks(content) {
  const doc = new DOMParser().parseFromString(content, "text/html");
  const allDls = [...doc.querySelectorAll("dl")];
  const roots = allDls.filter((dl) => {
    let parent = dl.parentElement;
    while (parent) {
      if (parent.tagName === "DL") return false;
      parent = parent.parentElement;
    }
    return true;
  });

  const result = [];

  function directChild(node, tagName) {
    return [...node.children].find((child) => child.tagName === tagName);
  }

  function pushAnchor(anchor, path) {
    const url = normalizeUrl(anchor.getAttribute("href"));
    if (!url) return;
    const addDate = Number(anchor.getAttribute("add_date"));
    result.push({
      title: cleanText(anchor.textContent) || getHost(url),
      url,
      folder: path.length ? path.join(" / ") : DEFAULT_FOLDER,
      createdAt: addDate ? addDate * 1000 : Date.now(),
      desc: "",
    });
  }

  function parseDL(dl, path) {
    const nodes = [...dl.children];

    for (let i = 0; i < nodes.length; i += 1) {
      const node = nodes[i];
      const tag = node.tagName;

      if (tag === "DT") {
        const heading = directChild(node, "H3") || directChild(node, "H2");
        const anchor = directChild(node, "A");

        if (heading) {
          const folderName = cleanText(heading.textContent) || DEFAULT_FOLDER;
          const nestedDl = directChild(node, "DL");
          const next = nodes[i + 1];
          if (nestedDl) {
            parseDL(nestedDl, [...path, folderName]);
          } else if (next && next.tagName === "DL") {
            parseDL(next, [...path, folderName]);
            i += 1;
          }
          continue;
        }

        if (anchor) {
          pushAnchor(anchor, path);
          continue;
        }

        const nestedAnchor = node.querySelector("a[href]");
        if (nestedAnchor) pushAnchor(nestedAnchor, path);
      } else if (tag === "H3" || tag === "H2") {
        const folderName = cleanText(node.textContent) || DEFAULT_FOLDER;
        const next = nodes[i + 1];
        if (next && next.tagName === "DL") {
          parseDL(next, [...path, folderName]);
          i += 1;
        }
      } else if (tag === "A") {
        pushAnchor(node, path);
      } else if (tag === "DL") {
        parseDL(node, path);
      }
    }
  }

  const targets = roots.length ? roots : allDls.slice(0, 1);
  if (targets.length) {
    targets.forEach((dl) => parseDL(dl, []));
  } else {
    doc.querySelectorAll("a[href]").forEach((anchor) => pushAnchor(anchor, []));
  }
  return { items: result, folders: [], folderOrder: [], columns: null };
}

function mergeImported(items, folders = [], folderOrder = [], columns = null) {
  const seen = new Set(state.bookmarks.map((item) => urlKey(item.url)));
  let added = 0;
  let skipped = 0;

  items.forEach((raw) => {
    const bookmark = sanitizeBookmark(raw);
    if (!bookmark) {
      skipped += 1;
      return;
    }
    const key = urlKey(bookmark.url);
    if (seen.has(key)) {
      skipped += 1;
      return;
    }
    seen.add(key);
    state.bookmarks.push(bookmark);
    added += 1;
  });

  let addedFolders = 0;
  folders.forEach((folder) => {
    const name = cleanText(folder);
    if (name && name !== DEFAULT_FOLDER && !state.folders.includes(name)) {
      state.folders.push(name);
      addedFolders += 1;
    }
  });

  folderOrder.forEach((folder) => {
    const name = cleanText(folder);
    if (name && !state.folderOrder.includes(name)) {
      state.folderOrder.push(name);
    }
  });
  if (columns) {
    state.columns = sanitizeColumns(columns);
  }

  saveState();
  clearFilters();
  showToast(`导入完成：新增 ${added} 个书签、${addedFolders} 个分组，跳过 ${skipped} 个`);
}

function exportHtml() {
  const root = buildFolderTree(state.bookmarks);
  const lines = [
    "<!DOCTYPE NETSCAPE-Bookmark-file-1>",
    "<!-- This is an automatically generated bookmark file. -->",
    '<META HTTP-EQUIV="Content-Type" CONTENT="text/html; charset=UTF-8">',
    "<TITLE>Bookmarks</TITLE>",
    "<H1>Bookmarks</H1>",
    "<DL><p>",
  ];

  function writeNode(node, indent) {
    node.bookmarks.forEach((bookmark) => {
      const date = Math.floor(bookmark.createdAt / 1000);
      lines.push(
        `${indent}<DT><A HREF="${escapeHtml(bookmark.url)}" ADD_DATE="${date}">${escapeHtml(bookmark.title)}</A>`
      );
    });

    node.children.forEach((child, name) => {
      lines.push(`${indent}<DT><H3>${escapeHtml(name)}</H3>`);
      lines.push(`${indent}<DL><p>`);
      writeNode(child, `${indent}    `);
      lines.push(`${indent}</DL><p>`);
    });
  }

  writeNode(root, "    ");
  lines.push("</DL><p>");
  downloadFile(lines.join("\n"), `bookmarks-${dateStamp()}.html`, "text/html;charset=utf-8");
  showToast("HTML 书签文件已导出");
}

function createStatePayload() {
  return {
    version: 1,
    exportedAt: new Date().toISOString(),
    columns: state.columns,
    folders: state.folders,
    folderOrder: state.folderOrder,
    bookmarks: state.bookmarks,
  };
}

function exportJson() {
  downloadFile(
    JSON.stringify(createStatePayload(), null, 2),
    `bookmarks-${dateStamp()}.json`,
    "application/json;charset=utf-8"
  );
  showToast("JSON 备份文件已导出");
}

function exportShared() {
  downloadFile(
    JSON.stringify(createStatePayload(), null, 2),
    "bookmarks.json",
    "application/json;charset=utf-8"
  );
  showToast("已下载 bookmarks.json，替换仓库里的同名文件后所有设备都能读取");
}

async function reloadSharedData() {
  const shared = await loadSharedData();
  if (!shared) {
    showToast("读取共享文件失败：请确认已部署到网页且仓库中有 bookmarks.json");
    return;
  }

  if (state.bookmarks.length || state.folders.length) {
    const confirmed = confirm(
      "重新载入会用仓库里的 bookmarks.json 覆盖当前浏览器中的书签和分组，确定继续吗？"
    );
    if (!confirmed) return;
  }

  applyLoadedData(shared);
  saveState();
  clearFilters();
  showToast("已从共享文件重新载入");
}

function buildFolderTree(bookmarks) {
  const root = { bookmarks: [], children: new Map() };

  bookmarks.forEach((bookmark) => {
    const parts = splitFolder(bookmark.folder);
    let node = root;
    parts.forEach((part) => {
      if (!node.children.has(part)) {
        node.children.set(part, { bookmarks: [], children: new Map() });
      }
      node = node.children.get(part);
    });
    node.bookmarks.push(bookmark);
  });

  return root;
}

function splitFolder(folder) {
  const parts = String(folder || "")
    .split(/\s*\/\s*/)
    .map((part) => part.trim())
    .filter(Boolean);
  return parts.length ? parts : [DEFAULT_FOLDER];
}

function downloadFile(content, filename, type) {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function dateStamp() {
  const date = new Date();
  const pad = (value) => String(value).padStart(2, "0");
  return `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}`;
}

let toastTimer = null;
function showToast(message) {
  els.toast.textContent = message;
  els.toast.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    els.toast.classList.remove("show");
  }, 2600);
}
