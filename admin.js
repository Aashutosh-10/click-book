const config = window.CLICK_BOOK_CONFIG || {};

/* pdf.js turns page 1 of a PDF into a cover image. */
if (window.pdfjsLib) {
  window.pdfjsLib.GlobalWorkerOptions.workerSrc =
    "https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.worker.min.js";
}

const setupAlert = document.getElementById("setupAlert");
const loginPanel = document.getElementById("loginPanel");
const deskPanel = document.getElementById("deskPanel");
const loginForm = document.getElementById("loginForm");
const loginError = document.getElementById("loginError");
const logoutBtn = document.getElementById("logoutBtn");
const requestsList = document.getElementById("requestsList");
const bookAdminList = document.getElementById("bookAdminList");
const bookForm = document.getElementById("bookForm");
const bookError = document.getElementById("bookError");
const bookSubmit = document.getElementById("bookSubmit");
const bookFileInput = document.getElementById("book-file");
const batchProgress = document.getElementById("batch-upload-progress");
const fileSizeWarning = document.getElementById("fileSizeWarning");
const statPendingReqs = document.getElementById("stat-pending-reqs");
const statTotalBooks = document.getElementById("stat-total-books");
const statTotalLinks = document.getElementById("stat-total-links");
const statStorageTop = document.getElementById("stat-storage-top");
const adminBooksSearch = document.getElementById("admin-books-search");
const adminBooksStd = document.getElementById("admin-books-std");
const adminLinksSearch = document.getElementById("admin-links-search");
const adminLinksStd = document.getElementById("admin-links-std");
const checkLinksBtn = document.getElementById("check-links-btn");
const bankAdminList = document.getElementById("bankAdminList");
const batchBanksBtn = document.getElementById("batchBanksBtn");
const batchBanksStatus = document.getElementById("batchBanksStatus");
const adminBanksSearch = document.getElementById("admin-banks-search");
const adminBanksType = document.getElementById("admin-banks-type");
const deskEmail = document.getElementById("deskEmail");
const backupBtn = document.getElementById("backupBtn");
const backupStatus = document.getElementById("backupStatus");
const storageUsage = document.getElementById("storageUsage");
const cleanStorageBtn = document.getElementById("cleanStorageBtn");
const restoreBtn = document.getElementById("restoreBtn");
const restoreFile = document.getElementById("restoreFile");
const linkAdminList = document.getElementById("linkAdminList");
const linkStandard = document.getElementById("linkStandard");
const linkForm = document.getElementById("linkForm");
const linkError = document.getElementById("linkError");
const linkSubmit = document.getElementById("linkSubmit");

/* Tell the open site tabs that the shelf or requests changed. */
const statsChannel =
  typeof BroadcastChannel === "function" ? new BroadcastChannel("click-book-stats") : null;
function notifyStatsChanged() {
  if (statsChannel) statsChannel.postMessage("refresh");
  try {
    localStorage.setItem("click-book-stats", String(Date.now()));
  } catch (error) {
    /* ignore blocked storage */
  }
}

const isConfigured = Boolean(
  config.supabaseUrl &&
  config.supabaseAnonKey &&
  window.supabase &&
  typeof window.supabase.createClient === "function"
);

if (!isConfigured) {
  setupAlert.hidden = false;
  loginForm.querySelectorAll("input, button").forEach((el) => {
    el.disabled = true;
  });
}

const db = isConfigured
  ? window.supabase.createClient(config.supabaseUrl, config.supabaseAnonKey)
  : null;

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function getAllowedFileOrigins() {
  const origins = new Set();
  if (typeof window !== "undefined" && window.location && window.location.origin) {
    origins.add(window.location.origin.toLowerCase());
  }
  try {
    if (config.supabaseUrl) origins.add(new URL(config.supabaseUrl).origin.toLowerCase());
  } catch (error) {
    /* ignore invalid supabaseUrl */
  }
  return origins;
}

function safeUrl(value) {
  try {
    const url = new URL(String(value || "").trim());
    if (url.protocol === "https:") return url.href;
    if (
      url.protocol === "http:" &&
      (url.hostname === "127.0.0.1" || url.hostname === "localhost")
    ) {
      return url.href;
    }
    return null;
  } catch (error) {
    return null;
  }
}

function safeBookUrl(value) {
  const href = safeUrl(value);
  if (!href) return null;
  try {
    const parsed = new URL(href);
    const allowed = getAllowedFileOrigins();
    if (allowed.size && !allowed.has(parsed.origin.toLowerCase())) return null;
    return parsed.href;
  } catch (error) {
    return null;
  }
}

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined && text !== null) node.textContent = String(text);
  return node;
}

/* Make "Standard 10", "standard 10 ", "Std 10" and "10" match each other. */
function normalizeStandard(value) {
  return String(value || "")
    .toLowerCase()
    .replace(/[\u2014\u2013-]/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^(standard|std\.?|class|grade)\s*/, "")
    .trim();
}

function formatDate(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleString(undefined, {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

/* ---------- Desk data ---------- */
let adminBooks = [];
let adminLinks = [];
let adminBanks = [];
const linkHealth = new Map();

/* Keep the quick stats bar in sync with the desk lists. */
async function refreshStatsBar() {
  if (statTotalBooks) statTotalBooks.textContent = String(adminBooks.length);
  if (statTotalLinks) {
    const games = adminLinks.filter((link) => link.category === "game").length;
    statTotalLinks.textContent = `${adminLinks.length - games} / ${games}`;
  }
  if (!db || !statPendingReqs) return;
  try {
    const { count, error } = await db
      .from("requests")
      .select("id", { count: "exact", head: true })
      .neq("status", "fulfilled");
    if (!error) statPendingReqs.textContent = String(count || 0);
  } catch (error) {
    /* keep the old number */
  }
}

async function loadRequests() {
  const { data, error } = await db
    .from("requests")
    .select("id, name, standard, purpose, contact, book_title, status, created_at")
    .order("created_at", { ascending: false })
    .limit(100);

  if (error) {
    const p = el("p", "admin-empty", `Could not load requests: ${error.message}`);
    requestsList.replaceChildren(p);
    await refreshStatsBar();
    return;
  }

  await refreshStatsBar();

  if (!data.length) {
    requestsList.replaceChildren(el("p", "admin-empty", "No requests yet."));
    return;
  }

  const wrap = el("div", "table-wrap");
  const table = el("table", "request-table");
  const thead = document.createElement("thead");
  const headRow = document.createElement("tr");
  ["Date", "Student", "Contact", "Standard", "Purpose", "Book asked", "Status", "Action"].forEach(
    (label) => headRow.append(el("th", "", label))
  );
  thead.append(headRow);
  const tbody = document.createElement("tbody");

  data.forEach((row) => {
    const tr = document.createElement("tr");
    tr.append(
      el("td", "", formatDate(row.created_at)),
      el("td", "", row.name),
      el("td", "", row.contact || "—"),
      el("td", "", row.standard),
      el("td", "", row.purpose),
      el("td", "", row.book_title || "—")
    );
    const statusTd = document.createElement("td");
    statusTd.append(el("span", "status", row.status));
    tr.append(statusTd);

    const actionTd = document.createElement("td");
    if (row.status !== "fulfilled") {
      const fulfillBtn = el("button", "link-button", "Fulfill");
      fulfillBtn.type = "button";
      fulfillBtn.dataset.fulfillRequest = String(row.id || "");
      fulfillBtn.dataset.title = String(row.book_title || "");
      fulfillBtn.dataset.standard = String(row.standard || "");
      actionTd.append(fulfillBtn, document.createTextNode(" "));
    }
    const delBtn = el("button", "link-button", "Delete");
    delBtn.type = "button";
    delBtn.dataset.deleteRequest = String(row.id || "");
    actionTd.append(delBtn);
    tr.append(actionTd);
    tbody.append(tr);
  });

  table.append(thead, tbody);
  wrap.append(table);
  const count = el("p", "admin-count", `${data.length} request${data.length === 1 ? "" : "s"}`);
  requestsList.replaceChildren(wrap, count);
}

/* Set when the librarian clicks Fulfill. The next book save marks it fulfilled. */
let activeRequestId = null;

function fulfillRequest(requestId, bookTitle, standard) {
  activeRequestId = requestId;
  const titleInput = document.getElementById("bookTitle");
  const stdSelect = document.getElementById("bookStandard");
  if (titleInput) titleInput.value = bookTitle || "";
  if (stdSelect && standard) stdSelect.value = standard;
  bookForm.scrollIntoView({ behavior: "smooth", block: "start" });
  if (titleInput) titleInput.focus();
  bookError.textContent = "";
}

requestsList.addEventListener("click", async (event) => {
  const fulfillButton = event.target.closest("[data-fulfill-request]");
  if (fulfillButton) {
    fulfillRequest(
      fulfillButton.dataset.fulfillRequest,
      fulfillButton.dataset.title,
      fulfillButton.dataset.standard
    );
    return;
  }

  const button = event.target.closest("[data-delete-request]");
  if (!button) return;

  const ok = window.confirm(
    "Delete this request? This cannot be undone."
  );
  if (!ok) return;

  button.disabled = true;
  const { error } = await db
    .from("requests")
    .delete()
    .eq("id", button.dataset.deleteRequest);

  if (error) {
    button.disabled = false;
    requestsList.append(
      el("p", "admin-empty", `Could not delete the request: ${error.message}`)
    );
    return;
  }
  await loadRequests();
});

/* ---------- 30-day retention for fulfilled requests ---------- */
const cleanFulfilledBtn = document.getElementById("cleanFulfilledBtn");
const requestsCleanupStatus = document.getElementById("requestsCleanupStatus");

if (cleanFulfilledBtn) {
  cleanFulfilledBtn.addEventListener("click", async () => {
    const ok = window.confirm(
      "Delete all requests marked fulfilled that are more than 30 days old? This cannot be undone."
    );
    if (!ok) return;

    const originalText = cleanFulfilledBtn.textContent;
    cleanFulfilledBtn.disabled = true;
    cleanFulfilledBtn.textContent = "Cleaning…";

    const cutoff = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();
    const { count, error } = await db
      .from("requests")
      .delete({ count: "exact" })
      .eq("status", "fulfilled")
      .lt("created_at", cutoff);

    cleanFulfilledBtn.disabled = false;
    cleanFulfilledBtn.textContent = originalText;

    if (error) {
      if (requestsCleanupStatus) {
        requestsCleanupStatus.textContent = `Could not clean requests: ${error.message}`;
      }
      return;
    }

    if (requestsCleanupStatus) {
      requestsCleanupStatus.textContent =
        count > 0
          ? `Removed ${count} fulfilled request${count === 1 ? "" : "s"} older than 30 days.`
          : "No fulfilled requests are older than 30 days.";
    }
    await loadRequests();
  });
}

function renderAdminBooks() {
  if (!adminBooks.length) {
    bookAdminList.replaceChildren(el("p", "admin-empty", "No books added yet."));
    return;
  }

  const query = (adminBooksSearch ? adminBooksSearch.value : "").trim().toLowerCase();
  const standard = adminBooksStd ? adminBooksStd.value : "";
  const rows = adminBooks.filter((book) => {
    if (standard && normalizeStandard(book.standard) !== normalizeStandard(standard)) return false;
    if (!query) return true;
    return [book.title, book.note, book.tags, book.source_name, book.license_note].some((value) =>
      String(value || "").toLowerCase().includes(query)
    );
  });

  if (!rows.length) {
    bookAdminList.replaceChildren(el("p", "admin-empty", "No books match this search."));
    return;
  }

  const allowedCovers = new Set(["cover-1", "cover-2", "cover-3", "cover-4"]);
  const nodes = rows.map((book) => {
    const row = el("div", "book-admin-row");
    row.dataset.id = String(book.id || "");
    const coverColor = allowedCovers.has(book.cover_color) ? book.cover_color : "cover-1";
    row.append(el("span", `swatch ${coverColor}`));

    const textWrap = el("div", "book-admin-text");
    textWrap.append(el("strong", "", book.title || "Untitled"));
    const metaParts = [book.standard];
    if (book.note) metaParts.push(book.note);
    if (book.page_count) metaParts.push(`${book.page_count}p`);
    if (book.file_size_bytes) metaParts.push(formatBytes(book.file_size_bytes));
    if (Array.isArray(book.chapters) && book.chapters.length) {
      metaParts.push(`${book.chapters.length} ch`);
    }
    if (book.has_text_layer === false) metaParts.push("Scanned PDF");
    if (book.source_name) metaParts.push(book.source_name);
    if (book.license_note) metaParts.push(book.license_note);
    textWrap.append(el("span", "", metaParts.filter(Boolean).join(" · ")));
    row.append(textWrap);

    const fileHref = book.file_url ? safeBookUrl(book.file_url) : null;
    const sourceHref = !fileHref && book.source_url ? safeUrl(book.source_url) : null;
    if (fileHref || sourceHref) {
      const link = el("a", "", fileHref ? "File" : "Official source");
      link.href = fileHref || sourceHref;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      row.append(link);
    }

    if (fileHref && /\.pdf(?:[?#]|$)/i.test(fileHref)) {
      const scanBtn = el("button", "link-button", "Scan TOC");
      scanBtn.type = "button";
      scanBtn.dataset.scanPdf = String(book.id || "");
      row.append(scanBtn);
    }

    const editBtn = el("button", "link-button", "Edit");
    editBtn.type = "button";
    editBtn.dataset.edit = String(book.id || "");
    const delBtn = el("button", "link-button", "Remove");
    delBtn.type = "button";
    delBtn.dataset.delete = String(book.id || "");
    row.append(editBtn, delBtn);
    return row;
  });

  bookAdminList.replaceChildren(...nodes);
}

async function loadBooks() {
  let { data, error } = await db
    .from("books")
    .select(
      "id, title, standard, note, cover_color, file_url, cover_url, tags, source_name, source_url, license_note, page_count, file_size_bytes, has_text_layer, chapters"
    )
    .order("created_at", { ascending: false });

  if (error) {
    /* Fallback for databases where PDF metadata/chapter columns have not been added yet. */
    ({ data, error } = await db
      .from("books")
      .select(
        "id, title, standard, note, cover_color, file_url, cover_url, tags, source_name, source_url, license_note"
      )
      .order("created_at", { ascending: false }));
  }

  if (error) {
    /* Fallback for databases where source/license columns have not been added yet. */
    const fallback = await db
      .from("books")
      .select("id, title, standard, note, cover_color, file_url, cover_url, tags")
      .order("created_at", { ascending: false });
    if (fallback.error) {
      adminBooks = [];
      bookAdminList.replaceChildren(
        el("p", "admin-empty", `Could not load books: ${fallback.error.message}`)
      );
      await refreshStatsBar();
      return;
    }
    adminBooks = fallback.data || [];
    renderAdminBooks();
    await refreshStatsBar();
    return;
  }

  adminBooks = data || [];
  renderAdminBooks();
  await refreshStatsBar();
}

/* Standards a link covers. An empty list means all standards. */
function linkStandards(link) {
  if (Array.isArray(link && link.standards) && link.standards.length) {
    return link.standards.filter(Boolean);
  }
  return link && link.standard ? [link.standard] : [];
}

function renderAdminLinks() {
  if (!adminLinks.length) {
    linkAdminList.replaceChildren(el("p", "admin-empty", "No links added yet."));
    return;
  }

  const query = (adminLinksSearch ? adminLinksSearch.value : "").trim().toLowerCase();
  const standard = adminLinksStd ? adminLinksStd.value : "";
  const rows = adminLinks.filter((link) => {
    const standards = linkStandards(link);
    if (
      standard &&
      standards.length &&
      !standards.some((item) => normalizeStandard(item) === normalizeStandard(standard))
    ) {
      return false;
    }
    if (!query) return true;
    return [link.title, link.url, link.tag, link.description, link.category].some((value) =>
      String(value || "").toLowerCase().includes(query)
    );
  });

  if (!rows.length) {
    linkAdminList.replaceChildren(el("p", "admin-empty", "No links match this search."));
    return;
  }

  const nodes = rows.map((link) => {
    const row = el("div", "book-admin-row");
    row.append(el("span", "link-type", link.category === "game" ? "Game" : "Study"));

    const textWrap = el("div", "book-admin-text");
    textWrap.append(el("strong", "", link.title || "Untitled"));
    const standards = linkStandards(link);
    const standardsText = standards.length ? standards.join(", ") : "All standards";
    const detail = [link.url, link.tag, standardsText].filter(Boolean).join(" · ");
    textWrap.append(el("span", "", detail));
    row.append(textWrap);

    const health = linkHealth.get(link.id);
    if (health === true) row.append(el("span", "health-tag ok", "OK"));
    else if (health === false) row.append(el("span", "health-tag bad", "Broken"));

    const href = safeUrl(link.url);
    if (href) {
      const openLink = el("a", "", "Open");
      openLink.href = href;
      openLink.target = "_blank";
      openLink.rel = "noopener noreferrer";
      row.append(openLink);
    }

    const editBtn = el("button", "link-button", "Edit");
    editBtn.type = "button";
    editBtn.dataset.editLink = String(link.id || "");
    const delBtn = el("button", "link-button", "Delete");
    delBtn.type = "button";
    delBtn.dataset.deleteLink = String(link.id || "");
    row.append(editBtn, delBtn);
    return row;
  });

  linkAdminList.replaceChildren(...nodes);
}

async function loadLinks() {
  const { data, error } = await db
    .from("links")
    .select("id, title, url, tag, description, category, standard, standards")
    .order("created_at", { ascending: false });

  if (error) {
    adminLinks = [];
    linkAdminList.replaceChildren(
      el("p", "admin-empty", `Could not load links: ${error.message}`)
    );
    await refreshStatsBar();
    return;
  }

  adminLinks = data || [];
  renderAdminLinks();
  await refreshStatsBar();
}

if (adminBooksSearch) adminBooksSearch.addEventListener("input", renderAdminBooks);
if (adminBooksStd) adminBooksStd.addEventListener("change", renderAdminBooks);
if (adminLinksSearch) adminLinksSearch.addEventListener("input", renderAdminLinks);
if (adminLinksStd) adminLinksStd.addEventListener("change", renderAdminLinks);

/* Check each link from the browser. no-cors gives no status, but a network
   error still marks the link as broken. */
async function checkLinkHealth() {
  if (!db || !adminLinks.length) return;
  checkLinksBtn.disabled = true;
  linkHealth.clear();
  checkLinksBtn.textContent = "CHECKING...";
  const resetButton = () => {
    checkLinksBtn.disabled = false;
    checkLinksBtn.textContent = "CHECK LINKS";
  };

  try {
    const urls = adminLinks.map((link) => link.url).filter((url) => /^https?:\/\//i.test(url));
    const { data, error } = await db.functions.invoke("check-links", {
      body: { urls },
    });

    if (error || !data || !Array.isArray(data.results)) {
      resetButton();
      window.alert("Health check failed. Please try again.");
      return;
    }

    const resultByUrl = new Map(data.results.map((item) => [item.url, Boolean(item.ok)]));
    adminLinks.forEach((link) => {
      if (resultByUrl.has(link.url)) linkHealth.set(link.id, resultByUrl.get(link.url));
    });
    renderAdminLinks();

    const brokenLinks = adminLinks.filter((link) => linkHealth.get(link.id) === false);
    checkLinksBtn.textContent = brokenLinks.length
      ? `DONE — ${brokenLinks.length} BROKEN`
      : "ALL LINKS OK";
    checkLinksBtn.disabled = false;
    window.alert(
      brokenLinks.length
        ? `Found ${brokenLinks.length} broken link(s):\n` +
            brokenLinks.map((link) => link.url).join("\n")
        : "All links are reachable!"
    );
    setTimeout(() => {
      checkLinksBtn.textContent = "CHECK LINKS";
    }, 4000);
  } catch (error) {
    resetButton();
    window.alert(`Health check failed: ${error.message}`);
  }
}

if (checkLinksBtn) checkLinksBtn.addEventListener("click", checkLinkHealth);

async function openDesk(session) {
  loginPanel.hidden = true;
  deskPanel.hidden = false;
  logoutBtn.hidden = false;
  deskEmail.textContent = session.user.email;
  await Promise.all([loadRequests(), loadBooks(), loadLinks(), refreshStorageUsage()]);
  await Promise.all([loadSiteSettings(), loadQuestionBanks()]);
  refreshStatsBar();
}

function closeDesk() {
  loginPanel.hidden = false;
  deskPanel.hidden = true;
  logoutBtn.hidden = true;
  loginError.textContent = "";
}

if (db) {
  db.auth.getSession().then(({ data }) => {
    if (data.session) openDesk(data.session);
  });

  db.auth.onAuthStateChange((event, session) => {
    if (session) openDesk(session);
    else closeDesk();
  });
}

/* ---------- Sign in ---------- */
loginForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  loginError.textContent = "";
  const button = loginForm.querySelector("button");
  button.disabled = true;

  const { error } = await db.auth.signInWithPassword({
    email: document.getElementById("email").value.trim(),
    password: document.getElementById("password").value,
  });

  button.disabled = false;
  if (error) loginError.textContent = error.message;
});

logoutBtn.addEventListener("click", async () => {
  await db.auth.signOut();
  loginForm.reset();
});

/* ---------- Storage space ---------- */
/* The free Supabase plan gives 1 GB for book files (keep 100 MB free). */
const STORAGE_LIMIT_BYTES = 1024 * 1024 * 1024;
const STORAGE_SAFE_BYTES = 900 * 1024 * 1024;

function formatBytes(bytes) {
  if (bytes >= 1024 * 1024 * 1024) {
    const gb = bytes / (1024 * 1024 * 1024);
    return `${gb % 1 === 0 ? gb.toFixed(0) : gb.toFixed(2)} GB`;
  }
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  if (bytes >= 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${bytes} B`;
}

const STORAGE_LIMIT_LABEL = formatBytes(STORAGE_LIMIT_BYTES);

function storageQuota() {
  return {
    limitBytes: STORAGE_LIMIT_BYTES,
    safeBytes: STORAGE_SAFE_BYTES,
    label: STORAGE_LIMIT_LABEL,
  };
}

function storagePathFromUrl(url) {
  if (!url) return null;
  try {
    const path = new URL(url).pathname;
    const marker = "/book-files/";
    const at = path.indexOf(marker);
    if (at === -1) return null;
    return decodeURIComponent(path.slice(at + marker.length));
  } catch (error) {
    return null;
  }
}

function storageRefFromUrl(url) {
  const path = storagePathFromUrl(url);
  return path ? { key: path } : null;
}

/* Upload one file to Supabase Storage (book-files bucket). */
async function uploadToStorage(blob, name, contentType) {
  const { error } = await db.storage.from("book-files").upload(name, blob, {
    cacheControl: "3600",
    upsert: false,
    ...(contentType ? { contentType } : {}),
  });
  if (error) throw new Error(error.message);
  const { data } = db.storage.from("book-files").getPublicUrl(name);
  return { ref: { key: name }, publicUrl: data.publicUrl };
}

/* Delete files from Supabase Storage. strict=true throws on error. */
async function deleteStorageRefs(refs, strict = false) {
  const keys = (refs || []).map((ref) => ref && ref.key).filter(Boolean);
  if (!keys.length) return;
  try {
    const { error } = await db.storage.from("book-files").remove(keys);
    if (error) throw new Error(error.message);
  } catch (error) {
    if (strict) throw error;
    console.warn("Storage delete skipped:", error.message);
  }
}

/* Paginate Supabase listing so usage/cleanup stays accurate past 100 or 1,000 files. */
async function listStorageFiles() {
  const pageSize = 100;
  let offset = 0;
  const all = [];
  while (true) {
    const { data, error } = await db.storage
      .from("book-files")
      .list("", { limit: pageSize, offset, sortBy: { column: "name", order: "asc" } });
    if (error) throw new Error(error.message);
    if (!data || !data.length) break;
    data.forEach((item) => {
      if (item && item.id !== null) all.push(item);
    });
    if (data.length < pageSize) break;
    offset += pageSize;
  }
  return all;
}

async function refreshStorageUsage() {
  if (!storageUsage) return;
  if (statStorageTop) statStorageTop.textContent = `\u2014 / ${STORAGE_LIMIT_LABEL}`;
  try {
    const files = await listStorageFiles();
    const used = files.reduce((sum, file) => sum + (file.metadata?.size || 0), 0);
    const percent = Math.min(100, Math.round((used / STORAGE_LIMIT_BYTES) * 100));
    storageUsage.textContent =
      `Storage: ${formatBytes(used)} of ${STORAGE_LIMIT_LABEL} used (${percent}%), ` +
      `${files.length} file${files.length === 1 ? "" : "s"}.` +
      (used >= STORAGE_SAFE_BYTES
        ? " Space is almost full. Remove old books or clean unused files."
        : "");
    storageUsage.classList.toggle("storage-warn", used >= STORAGE_SAFE_BYTES);
    if (statStorageTop) statStorageTop.textContent = `${formatBytes(used)} / ${STORAGE_LIMIT_LABEL}`;
  } catch (error) {
    storageUsage.textContent = `Could not read storage use: ${error.message}`;
  }
}

if (cleanStorageBtn) {
  cleanStorageBtn.addEventListener("click", async () => {
    const ok = window.confirm(
      "Delete book files that no book on the shelf uses? This frees space and cannot be undone."
    );
    if (!ok) return;

    cleanStorageBtn.disabled = true;
    cleanStorageBtn.textContent = "Cleaning…";

    try {
      const files = await listStorageFiles();
      const { data: books, error } = await db.from("books").select("file_url, cover_url");
      if (error) throw new Error(error.message);

      const usedPaths = new Set(
        books
          .flatMap((book) => [
            storagePathFromUrl(book.file_url),
            storagePathFromUrl(book.cover_url),
          ])
          .filter(Boolean)
      );
      const unused = files.filter((file) => !usedPaths.has(file.name));

      if (!unused.length) {
        storageUsage.textContent = "No unused files found. Nothing to clean.";
      } else {
        const freed = unused.reduce((sum, file) => sum + (file.metadata?.size || 0), 0);
        const { error: removeError } = await db.storage
          .from("book-files")
          .remove(unused.map((file) => file.name));
        if (removeError) throw new Error(removeError.message);
        await refreshStorageUsage();
        storageUsage.textContent =
          `Removed ${unused.length} unused file${unused.length === 1 ? "" : "s"} ` +
          `(${formatBytes(freed)} freed). ` + storageUsage.textContent;
      }
    } catch (error) {
      storageUsage.textContent = `Could not clean the files: ${error.message}`;
    }

    cleanStorageBtn.disabled = false;
    cleanStorageBtn.textContent = "Clean unused files";
  });
}

/* ---------- Backup ---------- */
function safeFileBase(name) {
  const cleaned = String(name || "book")
    .replace(/[\\/:*?"<>|]+/g, "-")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^\.+/, "")
    .slice(0, 80);
  return cleaned || "book";
}

function bookFileExtension(url) {
  try {
    const path = new URL(url).pathname;
    const match = path.match(/\.(pdf|epub)$/i);
    return match ? `.${match[1].toLowerCase()}` : "";
  } catch (error) {
    return "";
  }
}

function saveBlob(blob, fileName) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  document.body.append(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

backupBtn.addEventListener("click", async () => {
  backupBtn.disabled = true;
  backupBtn.textContent = "Preparing…";
  backupStatus.textContent = "";

  try {
    const [requests, books, links] = await Promise.all([
      db.from("requests").select("*").order("created_at", { ascending: true }),
      db.from("books").select("*").order("created_at", { ascending: true }),
      db.from("links").select("*").order("created_at", { ascending: true }),
    ]);

    const failed = [requests, books, links].find((result) => result.error);
    if (failed) throw new Error(failed.error.message);

    const backup = {
      app: "Click Book",
      exported_at: new Date().toISOString(),
      requests: requests.data,
      books: books.data,
      links: links.data,
      files: [],
      covers: [],
    };

    const day = new Date().toISOString().slice(0, 10);
    const withFile = books.data.filter((book) => book.file_url);
    const withCover = books.data.filter((book) => book.cover_url);

    if (typeof window.JSZip !== "function") {
      // The ZIP library did not load. Still save the data file.
      const fileName = `click-book-backup-${day}.json`;
      saveBlob(
        new Blob([JSON.stringify(backup, null, 2)], { type: "application/json" }),
        fileName
      );
      backupStatus.textContent =
        `Saved ${fileName}: ${requests.data.length} requests, ${books.data.length} books, ` +
        `${links.data.length} links. The ZIP library did not load, so book files are not inside.`;
      backupBtn.disabled = false;
      backupBtn.textContent = "Download full backup (.zip)";
      return;
    }

    const zip = new window.JSZip();
    const usedNames = new Set();
    const missing = [];

    for (let i = 0; i < withFile.length; i += 1) {
      const book = withFile[i];
      backupStatus.textContent = `Downloading book ${i + 1} of ${withFile.length}: ${book.title}…`;

      try {
        const response = await fetch(book.file_url);
        if (!response.ok) throw new Error(`server said ${response.status}`);
        const blob = await response.blob();

        const ext = bookFileExtension(book.file_url);
        let base = safeFileBase(book.title) + ext;
        let zipPath = `book-files/${base}`;
        let n = 2;
        while (usedNames.has(zipPath.toLowerCase())) {
          zipPath = `book-files/${safeFileBase(book.title)} (${n})${ext}`;
          n += 1;
        }
        usedNames.add(zipPath.toLowerCase());

        zip.file(zipPath, blob, { binary: true });
        backup.files.push({
          book_id: book.id,
          title: book.title,
          zip_path: zipPath,
          source_url: book.file_url,
          size_bytes: blob.size,
        });
      } catch (error) {
        missing.push(`${book.title} (${error.message})`);
      }
    }

    for (let i = 0; i < withCover.length; i += 1) {
      const book = withCover[i];
      backupStatus.textContent = `Downloading cover ${i + 1} of ${withCover.length}: ${book.title}…`;
      try {
        const response = await fetch(book.cover_url);
        if (!response.ok) throw new Error(`server said ${response.status}`);
        const blob = await response.blob();
        let zipPath = `book-covers/${safeFileBase(book.title)}.webp`;
        let n = 2;
        while (usedNames.has(zipPath.toLowerCase())) {
          zipPath = `book-covers/${safeFileBase(book.title)} (${n}).webp`;
          n += 1;
        }
        usedNames.add(zipPath.toLowerCase());
        zip.file(zipPath, blob, { binary: true });
        backup.covers.push({
          book_id: book.id,
          title: book.title,
          zip_path: zipPath,
          source_url: book.cover_url,
          size_bytes: blob.size,
        });
      } catch (error) {
        missing.push(`cover for ${book.title} (${error.message})`);
      }
    }

    zip.file("backup.json", JSON.stringify(backup, null, 2));

    backupStatus.textContent = "Packing ZIP file…";
    const zipBlob = await zip.generateAsync(
      { type: "blob", compression: "STORE" },
      (meta) => {
        backupStatus.textContent = `Packing ZIP file… ${Math.round(meta.percent)}%`;
      }
    );

    const fileName = `click-book-backup-${day}.zip`;
    saveBlob(zipBlob, fileName);

    const parts = [];
    if (missing.length) {
      parts.push(`${missing.length} asset${missing.length === 1 ? "" : "s"} could not be downloaded: ${missing.join(", ")}.`);
    }
    backupStatus.textContent =
      `Saved ${fileName}: ${requests.data.length} requests, ${books.data.length} books ` +
      `(${backup.files.length} file${backup.files.length === 1 ? "" : "s"}, ${backup.covers.length} cover${backup.covers.length === 1 ? "" : "s"} inside), ` +
      `${links.data.length} links.` + (parts.length ? ` ${parts.join(" ")}` : "");
  } catch (error) {
    backupStatus.textContent = `Could not make the backup: ${error.message}`;
  }

  backupBtn.disabled = false;
  backupBtn.textContent = "Download full backup (.zip)";
});

/* ---------- Restore ---------- */
function normalizeTime(value) {
  const time = Date.parse(value);
  return Number.isNaN(time) ? String(value ?? "") : String(time);
}

function requestFingerprint(row) {
  return [
    row.name ?? "",
    row.contact ?? "",
    row.standard ?? "",
    row.purpose ?? "",
    row.book_title ?? "",
    normalizeTime(row.created_at),
  ].join("|");
}

function pickNewRequests(backupRows, existingRows) {
  const ids = new Set(existingRows.map((row) => row.id).filter(Boolean));
  const keys = new Set(existingRows.map(requestFingerprint));
  return backupRows.filter((row) => {
    if (!row || typeof row !== "object") return false;
    if (row.id && ids.has(row.id)) return false;
    if (keys.has(requestFingerprint(row))) return false;
    return true;
  });
}

function bookKey(row) {
  return `${String(row.title ?? "").trim().toLowerCase()}|${String(row.standard ?? "").trim().toLowerCase()}`;
}

function linkKey(row) {
  const url = String(row.url ?? "").trim().toLowerCase();
  const standards = linkStandards(row)
    .map((item) => String(item).trim().toLowerCase())
    .sort();
  return `${url}|${standards.join(",")}`;
}

async function uploadRestoredFile(blob, originalName, index, contentType) {
  const safeName = String(originalName || "book.pdf").replace(/[^a-zA-Z0-9._-]/g, "-");
  const path = `${Date.now()}-${index}-${safeName}`;
  let type = contentType || blob.type || "";
  if (!type || type === "application/octet-stream") {
    if (/\.epub$/i.test(safeName)) type = "application/epub+zip";
    else if (/\.webp$/i.test(safeName)) type = "image/webp";
    else type = "application/pdf";
  }
  const uploaded = await uploadToStorage(blob, path, type);
  return { path, publicUrl: uploaded.publicUrl, ref: uploaded.ref };
}

async function restoreBackup(file) {
  backupBtn.disabled = true;
  restoreBtn.disabled = true;
  restoreBtn.textContent = "Restoring…";
  backupStatus.textContent = "Reading backup file…";

  try {
    let backup;
    let zip = null;

    if (/\.json$/i.test(file.name || "")) {
      backup = JSON.parse(await file.text());
    } else {
      if (typeof window.JSZip !== "function") {
        throw new Error("The ZIP tool did not load. Check your internet connection and try again.");
      }
      zip = await window.JSZip.loadAsync(file);
      const entry = zip.file("backup.json");
      if (!entry) {
        throw new Error("This ZIP is not a Click Book backup. backup.json is missing.");
      }
      backup = JSON.parse(await entry.async("string"));
    }

    if (!backup || backup.app !== "Click Book") {
      throw new Error("This file is not a Click Book backup.");
    }

    const backupRequests = Array.isArray(backup.requests) ? backup.requests : [];
    const backupBooks = Array.isArray(backup.books) ? backup.books : [];
    const backupLinks = Array.isArray(backup.links) ? backup.links : [];
    const backupFiles = Array.isArray(backup.files) ? backup.files : [];
    const backupCovers = Array.isArray(backup.covers) ? backup.covers : [];
    const fileByBook = new Map(backupFiles.map((item) => [item.book_id, item]));
    const coverByBook = new Map(backupCovers.map((item) => [item.book_id, item]));
    const errors = [];

    /* Requests: add only rows that are not there yet. */
    backupStatus.textContent = "Checking requests…";
    const existingRequests = await db
      .from("requests")
      .select("id, name, contact, standard, purpose, book_title, created_at");
    if (existingRequests.error) {
      throw new Error(`could not read requests (${existingRequests.error.message})`);
    }

    const newRequests = pickNewRequests(backupRequests, existingRequests.data);
    const skippedRequests = backupRequests.length - newRequests.length;
    let restoredRequests = 0;

    for (const row of newRequests) {
      const payload = {
        name: row.name,
        contact: row.contact ?? null,
        standard: row.standard,
        purpose: row.purpose,
        book_title: row.book_title ?? null,
        status: row.status || "new",
      };
      if (row.id) payload.id = row.id;
      if (row.created_at) payload.created_at = row.created_at;

      const { error } = await db.from("requests").insert(payload);
      if (error) errors.push(`request from ${row.name || "unknown"}: ${error.message}`);
      else restoredRequests += 1;
    }

    /* Books: add missing rows and upload their files from the ZIP. */
    backupStatus.textContent = "Checking books…";
    const existingBooks = await db.from("books").select("id, title, standard");
    if (existingBooks.error) {
      throw new Error(`could not read books (${existingBooks.error.message})`);
    }

    const bookIds = new Set(existingBooks.data.map((row) => row.id));
    const bookKeys = new Set(existingBooks.data.map(bookKey));
    let restoredBooks = 0;
    let restoredBookFiles = 0;
    let skippedBooks = 0;

    for (let i = 0; i < backupBooks.length; i += 1) {
      const book = backupBooks[i];
      if (!book || typeof book !== "object") continue;
      const key = bookKey(book);
      if ((book.id && bookIds.has(book.id)) || bookKeys.has(key)) {
        skippedBooks += 1;
        continue;
      }

      backupStatus.textContent = `Restoring book: ${book.title || "untitled"}…`;
      let fileUrl = book.file_url ?? null;
      let coverUrl = book.cover_url ?? null;
      let uploadedFile = false;
      const uploadedRefs = [];
      const fileInfo = book.id ? fileByBook.get(book.id) : null;
      const entry = zip && fileInfo && fileInfo.zip_path ? zip.file(fileInfo.zip_path) : null;

      if (entry) {
        try {
          const blob = await entry.async("blob");
          const originalName = String(fileInfo.zip_path).split("/").pop();
          const uploaded = await uploadRestoredFile(blob, originalName, i + 1);
          fileUrl = uploaded.publicUrl;
          uploadedRefs.push(uploaded.ref);
          uploadedFile = true;
        } catch (error) {
          errors.push(`file for ${book.title || "untitled"}: ${error.message}`);
        }
      }

      const coverInfo = book.id ? coverByBook.get(book.id) : null;
      const coverEntry = zip && coverInfo && coverInfo.zip_path ? zip.file(coverInfo.zip_path) : null;
      if (coverEntry) {
        try {
          const blob = await coverEntry.async("blob");
          const originalName = String(coverInfo.zip_path).split("/").pop();
          const uploaded = await uploadRestoredFile(blob, originalName, i + 1, "image/webp");
          coverUrl = uploaded.publicUrl;
          uploadedRefs.push(uploaded.ref);
        } catch (error) {
          errors.push(`cover for ${book.title || "untitled"}: ${error.message}`);
        }
      }

      const payload = {
        title: book.title,
        standard: book.standard,
        note: book.note ?? null,
        cover_color: book.cover_color || "cover-1",
        file_url: fileUrl,
        cover_url: coverUrl,
        tags: book.tags ?? null,
      };
      if (book.source_name) payload.source_name = book.source_name;
      if (book.source_url) payload.source_url = safeUrl(book.source_url) || null;
      if (book.license_note) payload.license_note = book.license_note;
      if (book.id) payload.id = book.id;
      if (book.created_at) payload.created_at = book.created_at;

      const { error } = await db.from("books").insert(payload);
      if (error) {
        if (uploadedRefs.length) {
          await deleteStorageRefs(uploadedRefs).catch(() => {});
        }
        errors.push(`book ${book.title || "untitled"}: ${error.message}`);
        continue;
      }
      restoredBooks += 1;
      if (uploadedFile) restoredBookFiles += 1;
      if (book.id) bookIds.add(book.id);
      bookKeys.add(key);
    }

    /* Links: add missing rows. */
    backupStatus.textContent = "Checking links…";
    const existingLinks = await db.from("links").select("id, url, standard, standards");
    if (existingLinks.error) {
      throw new Error(`could not read links (${existingLinks.error.message})`);
    }

    const linkIds = new Set(existingLinks.data.map((row) => row.id));
    const linkUrls = new Set(existingLinks.data.map(linkKey));
    let restoredLinks = 0;
    let skippedLinks = 0;

    for (const link of backupLinks) {
      if (!link || typeof link !== "object") continue;
      const url = linkKey(link);
      if ((link.id && linkIds.has(link.id)) || (url && linkUrls.has(url))) {
        skippedLinks += 1;
        continue;
      }

      const linkStandardList = linkStandards(link);
      const payload = {
        title: link.title,
        url: link.url,
        tag: link.tag ?? null,
        description: link.description ?? null,
        category: link.category === "game" ? "game" : "study",
        standard: linkStandardList[0] ?? null,
        standards: linkStandardList,
      };
      if (link.id) payload.id = link.id;
      if (link.created_at) payload.created_at = link.created_at;

      const { error } = await db.from("links").insert(payload);
      if (error) {
        errors.push(`link ${link.title || "untitled"}: ${error.message}`);
        continue;
      }
      restoredLinks += 1;
      if (link.id) linkIds.add(link.id);
      if (url) linkUrls.add(url);
    }

    backupStatus.textContent = "Refreshing the desk…";
    await Promise.all([loadRequests(), loadBooks(), loadLinks()]);
    notifyStatsChanged();

    const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;
    let summary =
      `Restored ${plural(restoredRequests, "request")}, ${plural(restoredBooks, "book")} ` +
      `(${plural(restoredBookFiles, "file")}), ${plural(restoredLinks, "link")}.`;
    const skippedTotal = skippedRequests + skippedBooks + skippedLinks;
    if (skippedTotal > 0) {
      summary +=
        ` Skipped ${plural(skippedRequests, "request")}, ${plural(skippedBooks, "book")}, ` +
        `${plural(skippedLinks, "link")} that already exist.`;
    }
    if (errors.length) {
      summary += ` Could not restore ${errors.length} item${errors.length === 1 ? "" : "s"}: ${errors.join("; ")}.`;
    }
    backupStatus.textContent = summary;
  } catch (error) {
    backupStatus.textContent = `Could not restore the backup: ${error.message}`;
  }

  backupBtn.disabled = false;
  restoreBtn.disabled = false;
  restoreBtn.textContent = "Restore from backup";
}

restoreBtn.addEventListener("click", () => {
  restoreFile.value = "";
  restoreFile.click();
});

restoreFile.addEventListener("change", async () => {
  const file = restoreFile.files[0];
  if (!file) return;

  const ok = window.confirm(
    "Restore from this backup?\n\nMissing requests, books and links are added. Items that already exist are skipped. Nothing is deleted."
  );
  if (!ok) {
    restoreFile.value = "";
    return;
  }

  await restoreBackup(file);
  restoreFile.value = "";
});

/* ---------- Add a link or game ---------- */
linkForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  linkError.textContent = "";

  const title = document.getElementById("linkTitle").value.trim();
  let url = document.getElementById("linkUrl").value.trim();
  const tag = document.getElementById("linkTag").value.trim();
  const description = document.getElementById("linkDescription").value.trim();
  const category = document.getElementById("linkCategory").value;
  const standards = linkStandard
    ? Array.from(linkStandard.selectedOptions).map((option) => option.value).filter(Boolean)
    : [];

  if (!title || !url) {
    linkError.textContent = "Please add a name and a link.";
    return;
  }

  if (!/^https?:\/\//i.test(url)) url = `https://${url}`;
  let parsed = null;
  try {
    parsed = new URL(url);
  } catch (error) {
    parsed = null;
  }

  if (!parsed || !/^https?:$/.test(parsed.protocol)) {
    linkError.textContent = "Please write a full web address, like https://example.com.";
    return;
  }

  linkSubmit.disabled = true;
  linkSubmit.textContent = "Saving…";

  const { error } = await db.from("links").insert({
    title,
    url: parsed.href,
    tag: tag || null,
    description: description || null,
    category,
    standard: standards[0] || null,
    standards,
  });

  linkSubmit.disabled = false;
  linkSubmit.textContent = "Add link";

  if (error) {
    linkError.textContent = `Could not save the link: ${error.message}`;
    return;
  }

  linkForm.reset();
  await loadLinks();
});

linkAdminList.addEventListener("click", async (event) => {
  const button = event.target.closest("[data-delete-link]");
  if (!button) return;

  const ok = window.confirm("Delete this link? This cannot be undone.");
  if (!ok) return;

  button.disabled = true;
  const { error } = await db
    .from("links")
    .delete()
    .eq("id", button.dataset.deleteLink);

  if (error) {
    button.disabled = false;
    linkError.textContent = `Could not delete the link: ${error.message}`;
    return;
  }
  await loadLinks();
});

/* ---------- Add a book ---------- */
const COVER_MAX_WIDTH = 300;
const COVER_QUALITY = 0.7;
const WARN_FILE_MB = 15;

/* Warn before big uploads: the free storage is 1 GB. */
function updateFileSizeWarning() {
  if (!fileSizeWarning || !bookFileInput) return;
  const files = Array.from(bookFileInput.files || []);
  const big = files.filter((file) => file.size > WARN_FILE_MB * 1024 * 1024);
  if (!big.length) {
    fileSizeWarning.hidden = true;
    fileSizeWarning.textContent = "";
    return;
  }
  const totalMb = big.reduce((sum, file) => sum + file.size, 0) / (1024 * 1024);
  fileSizeWarning.hidden = false;
  fileSizeWarning.textContent =
    `${big.length} file${big.length === 1 ? " is" : "s are"} over ${WARN_FILE_MB} MB ` +
    `(${totalMb.toFixed(1)} MB in total). Large files use the 1 GB free storage fast. ` +
    "Tip: compress the PDF first (print or save it at lower quality, or use a PDF compressor) and upload the smaller file.";
}

if (bookFileInput) {
  bookFileInput.addEventListener("change", updateFileSizeWarning);
}

/* Extract PDF TOC (bookmarks/outline), page count, text-layer check, and optional WebP cover. */
async function extractPdfChapters(pdf) {
  const chapters = [];
  const outline = await pdf.getOutline().catch(() => null);
  if (!Array.isArray(outline) || !outline.length) return chapters;

  const walk = async (items, depth) => {
    for (const item of items) {
      if (chapters.length >= 40) return;
      const title = String(item && item.title ? item.title : "").replace(/\s+/g, " ").trim().slice(0, 120);
      let pageNum = 1;
      try {
        let dest = item.dest;
        if (typeof dest === "string") dest = await pdf.getDestination(dest);
        if (Array.isArray(dest) && dest[0]) {
          const idx = await pdf.getPageIndex(dest[0]);
          if (Number.isFinite(idx) && idx >= 0) pageNum = idx + 1;
        }
      } catch {
        pageNum = 0;
      }
      if (title && pageNum >= 1) {
        chapters.push({
          title: depth > 0 ? `${"  ".repeat(Math.min(depth, 2))}${title}` : title,
          page: pageNum,
        });
      }
      if (Array.isArray(item.items) && item.items.length && depth < 1) {
        await walk(item.items, depth + 1);
      }
    }
  };
  await walk(outline, 0);
  return chapters;
}

async function inspectPdfData(arrayBuffer, fileSizeBytes, makeCover) {
  if (!window.pdfjsLib || typeof window.pdfjsLib.getDocument !== "function") {
    throw new Error("The PDF tool did not load. Check your internet connection.");
  }
  const pdf = await window.pdfjsLib.getDocument({ data: arrayBuffer }).promise;
  try {
    const pageCount = Number(pdf.numPages) || null;
    let hasTextLayer = false;
    const samplePages = Math.min(3, pdf.numPages || 0);
    for (let p = 1; p <= samplePages; p += 1) {
      try {
        const pg = await pdf.getPage(p);
        const txt = await pg.getTextContent();
        const chars = (txt.items || []).reduce((sum, it) => sum + String(it.str || "").trim().length, 0);
        if (chars >= 20) {
          hasTextLayer = true;
          break;
        }
      } catch {
        /* ignore single page read failure */
      }
    }
    const chapters = await extractPdfChapters(pdf);

    let coverBlob = null;
    if (makeCover) {
      const page = await pdf.getPage(1);
      const base = page.getViewport({ scale: 1 });
      const scale = Math.min(1, COVER_MAX_WIDTH / base.width);
      const viewport = page.getViewport({ scale });

      /* The canvas stays off-screen. It is never added to the page. */
      const canvas = document.createElement("canvas");
      canvas.width = Math.max(1, Math.round(viewport.width));
      canvas.height = Math.max(1, Math.round(viewport.height));
      const context = canvas.getContext("2d");
      if (!context) throw new Error("The browser could not draw the cover.");
      context.fillStyle = "#ffffff";
      context.fillRect(0, 0, canvas.width, canvas.height);
      await page.render({ canvasContext: context, viewport }).promise;

      const blob = await new Promise((resolve) =>
        canvas.toBlob(resolve, "image/webp", COVER_QUALITY)
      );
      if (blob && blob.type === "image/webp") coverBlob = blob;
    }

    return {
      coverBlob,
      meta: {
        page_count: pageCount,
        file_size_bytes: fileSizeBytes || null,
        has_text_layer: hasTextLayer,
        chapters,
      },
    };
  } finally {
    pdf.destroy();
  }
}

async function makePdfCoverBlob(file) {
  const result = await inspectPdfData(await file.arrayBuffer(), file.size, true);
  if (!result.coverBlob) throw new Error("This browser cannot make WebP images.");
  return result.coverBlob;
}

/* Make searchable topic tags from the book title with the study-tutor function. */
async function generateBookTags(title, standard) {
  try {
    const { data, error } = await db.functions.invoke("study-tutor", {
      body: {
        bookTitle: title,
        subject: "Metadata Extraction",
        standard,
        question:
          `List 12 comma-separated syllabus keywords, chapter topics, and exam terms for "${title}" (${standard}). ` +
          "Output ONLY comma-separated keywords, nothing else.",
      },
    });
    if (error || !data || typeof data.reply !== "string") return "";
    return data.reply
      .split(/[,\n]/)
      .map((tag) =>
        tag
          .replace(/^[\s\d.\-*•]+/, "")
          .replace(/[.*]+$/, "")
          .trim()
          .toLowerCase()
      )
      .filter((tag) => tag && tag.length <= 40)
      .filter((tag, i, all) => all.indexOf(tag) === i)
      .slice(0, 12)
      .join(", ");
  } catch (error) {
    return "";
  }
}

function titleFromFileName(name) {
  return (
    String(name || "Untitled")
      .replace(/\.[^.]+$/, "")
      .replace(/[_]+/g, " ")
      .replace(/\s+/g, " ")
      .trim() || "Untitled"
  );
}

/* Upload and save one book. Cleans up uploaded storage files if the DB insert fails. */
async function uploadOneBook({
  title,
  standard,
  note,
  tags,
  sourceName,
  sourceUrl,
  licenseNote,
  cover,
  file,
}) {
  let fileUrl = null;
  let coverUrl = null;
  let pdfMeta = null;
  const uploadedRefs = [];

  if (file) {
    /* Stop before the free storage quota is full. */
    try {
      const files = await listStorageFiles();
      const quota = storageQuota();
      const used = files.reduce((sum, item) => sum + (item.metadata?.size || 0), 0);
      if (used + file.size > quota.safeBytes) {
        return (
          `Not enough free space. The book files use ${formatBytes(used)} of ${quota.label}. ` +
          "Remove old books or press Clean unused files, then try again."
        );
      }
    } catch (error) {
      return `Could not check the free space: ${error.message}`;
    }

    const isPdf = file.type === "application/pdf" || /\.pdf$/i.test(file.name);
    const uploadType = isPdf ? "application/pdf" : "application/epub+zip";

    /* Make the cover from page 1 and extract PDF chapters/page count. */
    let coverBlob = null;
    if (isPdf) {
      try {
        const inspected = await inspectPdfData(await file.arrayBuffer(), file.size, true);
        coverBlob = inspected.coverBlob;
        pdfMeta = inspected.meta;
        if (pdfMeta.has_text_layer === false && fileSizeWarning) {
          fileSizeWarning.hidden = false;
          fileSizeWarning.textContent =
            `Heads up: "${title}" looks like a scanned-image PDF (no selectable text found on the first 3 pages). It was uploaded normally, though students cannot copy/search text inside it.`;
        }
      } catch (error) {
        console.warn("PDF cover/TOC inspection skipped:", error);
      }
    } else {
      pdfMeta = { file_size_bytes: file.size || null };
    }

    const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "-");
    const stamp = Date.now();
    const path = `${stamp}-${safeName}`;
    try {
      const uploaded = await uploadToStorage(file, path, uploadType);
      uploadedRefs.push(uploaded.ref);
      fileUrl = uploaded.publicUrl;
    } catch (error) {
      return `Upload failed for ${file.name}: ${error.message}`;
    }

    if (coverBlob) {
      const coverPath = `${stamp}-cover.webp`;
      try {
        const uploadedCover = await uploadToStorage(coverBlob, coverPath, "image/webp");
        uploadedRefs.push(uploadedCover.ref);
        coverUrl = uploadedCover.publicUrl;
      } catch (error) {
        console.warn("Cover upload skipped:", error.message);
      }
    }
  }

  if (!fileUrl && !sourceUrl) {
    return `Add a PDF or EPUB file, or an official source URL for ${title}.`;
  }

  const payload = {
    title,
    standard,
    note: note || null,
    cover_color: cover,
    file_url: fileUrl,
    cover_url: coverUrl,
    tags: tags || null,
    source_name: sourceName || null,
    source_url: sourceUrl || null,
    license_note: licenseNote || null,
    ...(pdfMeta || {}),
  };

  let { error } = await db.from("books").insert(payload);
  /* Graceful fallback if DB hasn't run PDF metadata/chapters migration yet. */
  if (error && /page_count|file_size_bytes|has_text_layer|chapters/i.test(error.message || "")) {
    delete payload.page_count;
    delete payload.file_size_bytes;
    delete payload.has_text_layer;
    delete payload.chapters;
    ({ error } = await db.from("books").insert(payload));
  }
  /* Graceful fallback if DB hasn't run the source/license column migration yet. */
  if (error && /source_name|source_url|license_note/i.test(error.message || "")) {
    delete payload.source_name;
    delete payload.source_url;
    delete payload.license_note;
    ({ error } = await db.from("books").insert(payload));
  }

  if (error) {
    if (uploadedRefs.length) {
      await deleteStorageRefs(uploadedRefs).catch(() => {});
    }
    return `Could not save ${title}: ${error.message}`;
  }
  return "";
}

bookForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  bookError.textContent = "";

  const title = document.getElementById("bookTitle").value.trim();
  const standard = document.getElementById("bookStandard").value;
  const note = document.getElementById("bookNote").value.trim();
  const tagsField = document.getElementById("bookTags");
  const tagsInput = tagsField ? tagsField.value.trim() : "";
  const sourceNameField = document.getElementById("bookSourceName");
  const sourceUrlField = document.getElementById("bookSourceUrl");
  const licenseNoteField = document.getElementById("bookLicenseNote");
  const sourceName = sourceNameField ? sourceNameField.value.trim() : "";
  const rawSourceUrl = sourceUrlField ? sourceUrlField.value.trim() : "";
  const sourceUrl = rawSourceUrl ? safeUrl(rawSourceUrl) : null;
  if (rawSourceUrl && !sourceUrl) {
    bookError.textContent = "Official source URL must be a full https:// web address.";
    return;
  }
  const licenseNote = licenseNoteField ? licenseNoteField.value.trim() : "";
  const cover = document.getElementById("bookCover").value;
  const files = Array.from(bookFileInput.files || []);
  const isBatch = files.length > 1;

  if (!files.length && !sourceUrl) {
    bookError.textContent =
      "Add a PDF or EPUB file, or an official source URL to make a link-only book.";
    return;
  }

  if (!standard || (!isBatch && !title)) {
    bookError.textContent = isBatch
      ? "Please select a standard for the batch."
      : "Please add a title and a standard.";
    return;
  }

  const jobs = files.length
    ? files.map((file) => ({ file, title: isBatch ? titleFromFileName(file.name) : title }))
    : [{ file: null, title }];

  bookSubmit.disabled = true;
  bookSubmit.textContent = isBatch ? `Uploading 1/${jobs.length}…` : "Saving…";
  if (isBatch && batchProgress) batchProgress.classList.remove("hidden");

  const failed = [];
  const failedJobs = [];
  const skipped = [];
  const batchTitles = new Set();
  for (let i = 0; i < jobs.length; i += 1) {
    const job = jobs[i];
    if (isBatch) {
      if (batchProgress) batchProgress.textContent = `Uploading ${i + 1} of ${jobs.length}: ${job.title}`;
      bookSubmit.textContent = `Uploading ${i + 1}/${jobs.length}…`;
    }

    /* Skip a book that is already on the shelf for this standard. */
    const titleKey = job.title.trim().toLowerCase();
    const isDuplicate =
      batchTitles.has(titleKey) ||
      adminBooks.some(
        (book) =>
          String(book.title || "").trim().toLowerCase() === titleKey &&
          normalizeStandard(book.standard) === normalizeStandard(standard)
      );
    if (isDuplicate) {
      skipped.push(`${job.title} is already on the shelf for ${standard} and was skipped.`);
      if (batchProgress) {
        const line = document.createElement("div");
        line.textContent = `Skipped duplicate: ${job.title} (${standard})`;
        batchProgress.appendChild(line);
      }
      continue;
    }
    batchTitles.add(titleKey);

    /* Tags are optional. If the librarian left the box empty, the AI makes them. */
    let tags = tagsInput;
    if (!tags) {
      bookSubmit.textContent = "Making tags…";
      tags = await generateBookTags(job.title, standard);
    }

    const failedText = await uploadOneBook({
      title: job.title,
      standard,
      note,
      tags,
      sourceName,
      sourceUrl,
      licenseNote,
      cover,
      file: job.file,
    });
    if (failedText) {
      failed.push(failedText);
      failedJobs.push(job);
    }
  }

  bookSubmit.disabled = false;
  bookSubmit.textContent = "Add to shelf";
  if (batchProgress) batchProgress.classList.add("hidden");

  const messages = [...skipped, ...failed];
  if (messages.length) {
    bookError.textContent = messages.join(" ");
  }

  if (failed.length) {
    /* Keep only the failed files, so a retry does not add the saved books again. */
    const keepFiles = failedJobs.filter((job) => job.file).map((job) => job.file);
    if (keepFiles.length && typeof DataTransfer === "function") {
      const transfer = new DataTransfer();
      keepFiles.forEach((file) => transfer.items.add(file));
      bookFileInput.files = transfer.files;
      if (failedJobs.length === 1) {
        document.getElementById("bookTitle").value = failedJobs[0].title;
      }
    }
  } else {
    bookForm.reset();
  }

  /* If this upload fulfills a student request, mark the request done. */
  if (activeRequestId && failed.length === 0) {
    const { error: fulfillError } = await db
      .from("requests")
      .update({ status: "fulfilled" })
      .eq("id", activeRequestId);
    if (!fulfillError) {
      activeRequestId = null;
      await loadRequests();
    }
  }

  await Promise.all([loadBooks(), refreshStorageUsage()]);
  notifyStatsChanged();
});

/* ---------- In-page Edit Modal (replaces chained window.prompt() calls) ---------- */
const adminEditModal = document.getElementById("adminEditModal");
const adminEditBackdrop = document.getElementById("adminEditBackdrop");
const adminEditTitle = document.getElementById("adminEditTitle");
const adminEditFields = document.getElementById("adminEditFields");
const adminEditForm = document.getElementById("adminEditForm");
const adminEditError = document.getElementById("adminEditError");
const adminEditClose = document.getElementById("adminEditClose");
const adminEditCancel = document.getElementById("adminEditCancel");
const adminEditSave = document.getElementById("adminEditSave");
let adminEditSubmitHandler = null;
let adminEditLastFocus = null;

const ADMIN_STANDARDS = [
  "Standard 6",
  "Standard 7",
  "Standard 8",
  "Standard 9",
  "Standard 10",
  "Standard 11",
  "Standard 12",
  "College — Year 1",
  "College — Year 2",
  "College — Year 3",
];

function makeModalField({ id, label, type = "text", value = "", placeholder = "", required = false, options = null }) {
  const wrap = el("div", "field");
  const lab = el("label", "", label);
  lab.htmlFor = id;
  let input;
  if (type === "select" && Array.isArray(options)) {
    input = document.createElement("select");
    options.forEach((optItem) => {
      const opt = document.createElement("option");
      opt.value = typeof optItem === "string" ? optItem : optItem.value;
      opt.textContent = typeof optItem === "string" ? optItem : optItem.label;
      if (opt.value === String(value || "")) opt.selected = true;
      input.append(opt);
    });
  } else if (type === "textarea") {
    input = document.createElement("textarea");
    input.rows = 12;
    input.className = "admin-json-textarea";
    input.value = String(value ?? "");
    if (placeholder) input.placeholder = placeholder;
  } else {
    input = document.createElement("input");
    input.type = type;
    input.value = String(value ?? "");
    if (placeholder) input.placeholder = placeholder;
  }
  input.id = id;
  input.name = id;
  if (required) input.required = true;
  wrap.append(lab, input);
  return wrap;
}

function openAdminEditModal(heading, fieldNodes, onSubmit) {
  if (!adminEditModal || !adminEditFields) return;
  adminEditLastFocus = document.activeElement;
  if (adminEditTitle) adminEditTitle.textContent = heading;
  if (adminEditError) adminEditError.textContent = "";
  adminEditFields.replaceChildren(...fieldNodes);
  adminEditSubmitHandler = onSubmit;
  adminEditModal.classList.remove("hidden");
  adminEditModal.removeAttribute("inert");
  if (adminEditBackdrop) adminEditBackdrop.classList.remove("hidden");
  const firstInput = adminEditFields.querySelector("input, select, textarea");
  if (firstInput) setTimeout(() => firstInput.focus(), 30);
}

function closeAdminEditModal() {
  if (!adminEditModal || adminEditModal.classList.contains("hidden")) return;
  adminEditModal.classList.add("hidden");
  adminEditModal.setAttribute("inert", "");
  if (adminEditBackdrop) adminEditBackdrop.classList.add("hidden");
  adminEditSubmitHandler = null;
  if (adminEditError) adminEditError.textContent = "";
  if (adminEditLastFocus && document.contains(adminEditLastFocus)) adminEditLastFocus.focus();
}

if (adminEditClose) adminEditClose.addEventListener("click", closeAdminEditModal);
if (adminEditCancel) adminEditCancel.addEventListener("click", closeAdminEditModal);
if (adminEditBackdrop) adminEditBackdrop.addEventListener("click", closeAdminEditModal);
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && adminEditModal && !adminEditModal.classList.contains("hidden")) {
    closeAdminEditModal();
  }
});

if (adminEditForm) {
  adminEditForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!adminEditSubmitHandler) return;
    if (adminEditError) adminEditError.textContent = "";
    if (adminEditSave) {
      adminEditSave.disabled = true;
      adminEditSave.textContent = "Saving…";
    }
    try {
      const ok = await adminEditSubmitHandler();
      if (ok) closeAdminEditModal();
    } finally {
      if (adminEditSave) {
        adminEditSave.disabled = false;
        adminEditSave.textContent = "Save changes";
      }
    }
  });
}

function editBookInline(bookId) {
  const book = adminBooks.find((item) => item.id === bookId);
  if (!book) return;

  openAdminEditModal(
    "Edit book",
    [
      makeModalField({ id: "editBookTitle", label: "Book title", value: book.title, required: true }),
      makeModalField({ id: "editBookStandard", label: "Standard", type: "select", value: book.standard, options: ADMIN_STANDARDS, required: true }),
      makeModalField({ id: "editBookNote", label: "Subject / short description", value: book.note || "" }),
      makeModalField({ id: "editBookTags", label: "Topic tags (comma-separated)", value: book.tags || "" }),
      makeModalField({ id: "editBookSourceName", label: "Source / publisher (optional)", value: book.source_name || "" }),
      makeModalField({ id: "editBookSourceUrl", label: "Official source URL (optional, https://...)", type: "url", value: book.source_url || "" }),
      makeModalField({ id: "editBookLicense", label: "Permission / license note (optional)", value: book.license_note || "" }),
    ],
    async () => {
      const title = document.getElementById("editBookTitle").value.trim();
      const standard = document.getElementById("editBookStandard").value;
      const note = document.getElementById("editBookNote").value.trim();
      const tags = document.getElementById("editBookTags").value.trim();
      const sourceName = document.getElementById("editBookSourceName").value.trim();
      const rawSourceUrl = document.getElementById("editBookSourceUrl").value.trim();
      const license = document.getElementById("editBookLicense").value.trim();

      if (!title || !standard) {
        if (adminEditError) adminEditError.textContent = "Title and standard are required.";
        return false;
      }
      const validatedSourceUrl = rawSourceUrl ? safeUrl(rawSourceUrl) : null;
      if (rawSourceUrl && !validatedSourceUrl) {
        if (adminEditError) adminEditError.textContent = "Official source URL must be a full https:// web address.";
        return false;
      }

      const updates = {
        title,
        standard,
        note: note || null,
        tags: tags || null,
        source_name: sourceName || null,
        source_url: validatedSourceUrl,
        license_note: license || null,
      };
      let { error } = await db.from("books").update(updates).eq("id", bookId);
      if (error && /source_name|source_url|license_note/i.test(error.message || "")) {
        delete updates.source_name;
        delete updates.source_url;
        delete updates.license_note;
        ({ error } = await db.from("books").update(updates).eq("id", bookId));
      }
      if (error) {
        if (adminEditError) adminEditError.textContent = `Could not update: ${error.message}`;
        return false;
      }
      Object.assign(book, updates);
      renderAdminBooks();
      notifyStatsChanged();
      return true;
    }
  );
}

bookAdminList.addEventListener("click", (event) => {
  const editButton = event.target.closest("[data-edit]");
  if (!editButton) return;
  editBookInline(editButton.dataset.edit);
});

bookAdminList.addEventListener("click", async (event) => {
  const scanBtn = event.target.closest("[data-scan-pdf]");
  if (!scanBtn) return;
  const book = adminBooks.find((item) => item.id === scanBtn.dataset.scanPdf);
  if (!book || !book.file_url) return;
  const href = safeBookUrl(book.file_url);
  if (!href) return;

  scanBtn.disabled = true;
  scanBtn.textContent = "Scanning…";
  bookError.textContent = "";
  try {
    const res = await fetch(href);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const buf = await res.arrayBuffer();
    const { meta } = await inspectPdfData(buf, buf.byteLength, false);
    const { error } = await db.from("books").update(meta).eq("id", book.id);
    if (error) {
      throw new Error(
        /page_count|chapters/i.test(error.message || "")
          ? "Run sql/books_chapters_meta.sql in Supabase SQL Editor first."
          : error.message
      );
    }
    Object.assign(book, meta);
    renderAdminBooks();
    bookError.textContent =
      `Scanned "${book.title}": ${meta.page_count || "?"} pages, ${formatBytes(meta.file_size_bytes || 0)}, ` +
      `${meta.chapters.length} chapter bookmark${meta.chapters.length === 1 ? "" : "s"}` +
      (meta.has_text_layer ? " (selectable text)." : " (looks like a scanned-image PDF).");
  } catch (err) {
    scanBtn.disabled = false;
    scanBtn.textContent = "Scan TOC";
    bookError.textContent = `Could not scan PDF: ${err.message}`;
  }
});

function editLinkInline(linkId) {
  const link = adminLinks.find((item) => item.id === linkId);
  if (!link) return;

  openAdminEditModal(
    "Edit link or game",
    [
      makeModalField({ id: "editLinkTitle", label: "Link name", value: link.title, required: true }),
      makeModalField({ id: "editLinkUrl", label: "Web address (URL)", type: "url", value: link.url, required: true }),
      makeModalField({ id: "editLinkTag", label: "Short label", value: link.tag || "" }),
      makeModalField({ id: "editLinkDesc", label: "Short description", value: link.description || "" }),
      makeModalField({
        id: "editLinkCategory",
        label: "Category",
        type: "select",
        value: link.category === "game" ? "game" : "study",
        options: [
          { value: "study", label: "Study and code" },
          { value: "game", label: "Games for a fresh mind" },
        ],
      }),
    ],
    async () => {
      const title = document.getElementById("editLinkTitle").value.trim();
      let url = document.getElementById("editLinkUrl").value.trim();
      const tag = document.getElementById("editLinkTag").value.trim();
      const description = document.getElementById("editLinkDesc").value.trim();
      const category = document.getElementById("editLinkCategory").value;

      if (!title || !url) {
        if (adminEditError) adminEditError.textContent = "Name and URL are required.";
        return false;
      }
      if (!/^https?:\/\//i.test(url)) url = `https://${url}`;
      try {
        const parsed = new URL(url);
        if (!/^https?:$/.test(parsed.protocol)) throw new Error("bad");
        url = parsed.href;
      } catch {
        if (adminEditError) adminEditError.textContent = "Please write a full https:// web address.";
        return false;
      }

      const updates = {
        title,
        url,
        tag: tag || null,
        description: description || null,
        category: category === "game" ? "game" : "study",
      };
      const { error } = await db.from("links").update(updates).eq("id", linkId);
      if (error) {
        if (adminEditError) adminEditError.textContent = `Could not update: ${error.message}`;
        return false;
      }
      Object.assign(link, updates);
      linkHealth.delete(linkId);
      renderAdminLinks();
      return true;
    }
  );
}

linkAdminList.addEventListener("click", (event) => {
  const editButton = event.target.closest("[data-edit-link]");
  if (!editButton) return;
  editLinkInline(editButton.dataset.editLink);
});

bookAdminList.addEventListener("click", async (event) => {
  const button = event.target.closest("[data-delete]");
  if (!button) return;

  button.disabled = true;

  /* Remove the book file too, so the free space is not wasted. */
  const { data: book, error: readError } = await db
    .from("books")
    .select("file_url, cover_url")
    .eq("id", button.dataset.delete)
    .maybeSingle();

  if (readError) {
    button.disabled = false;
    bookError.textContent = `Could not remove the book: ${readError.message}`;
    return;
  }

  /* Remove book files from Supabase Storage too, so the free 1 GB is not wasted. */
  const fileRefs = [book?.file_url, book?.cover_url]
    .map(storageRefFromUrl)
    .filter(Boolean);
  if (fileRefs.length) {
    try {
      await deleteStorageRefs(fileRefs, true);
    } catch (error) {
      button.disabled = false;
      bookError.textContent =
        `Could not delete the book file: ${error.message}. The book was not removed.`;
      return;
    }
  }

  const { error } = await db.from("books").delete().eq("id", button.dataset.delete);

  if (error) {
    button.disabled = false;
    bookError.textContent = `Could not remove the book: ${error.message}`;
    return;
  }
  await Promise.all([loadBooks(), refreshStorageUsage()]);
  notifyStatsChanged();
});

/* ---------- Live site banner & featured book (public.site_settings) ---------- */
const siteSettingsForm = document.getElementById("siteSettingsForm");
const announcementEnabledInput = document.getElementById("announcementEnabled");
const announcementTextInput = document.getElementById("announcementText");
const announcementUrlInput = document.getElementById("announcementUrl");
const featuredBookSelect = document.getElementById("featuredBookSelect");
const siteSettingsSave = document.getElementById("siteSettingsSave");
const siteSettingsStatus = document.getElementById("siteSettingsStatus");

function populateFeaturedBookOptions(selectedId) {
  if (!featuredBookSelect) return;
  const currentVal = selectedId !== undefined ? String(selectedId || "") : featuredBookSelect.value;
  const autoOpt = el("option", "", "Auto (newest book)");
  autoOpt.value = "";
  const opts = adminBooks.map((book) => {
    const opt = el("option", "", `${book.title} (${book.standard})`);
    opt.value = String(book.id || "");
    return opt;
  });
  featuredBookSelect.replaceChildren(autoOpt, ...opts);
  featuredBookSelect.value = currentVal;
}

async function loadSiteSettings() {
  if (!db || !siteSettingsForm) return;
  populateFeaturedBookOptions();
  const { data, error } = await db.from("site_settings").select("key, value");
  if (error) {
    if (siteSettingsStatus) {
      siteSettingsStatus.textContent =
        "Run sql/site_settings.sql in Supabase SQL Editor to enable live banner & featured book controls.";
    }
    return;
  }
  const byKey = new Map((data || []).map((row) => [row.key, row.value || {}]));
  const ann = byKey.get("announcement") || {};
  const feat = byKey.get("featured_book") || {};
  if (announcementEnabledInput) announcementEnabledInput.checked = Boolean(ann.enabled);
  if (announcementTextInput) announcementTextInput.value = String(ann.text || "");
  if (announcementUrlInput) announcementUrlInput.value = String(ann.url || "");
  populateFeaturedBookOptions(feat.book_id || "");
  if (siteSettingsStatus) siteSettingsStatus.textContent = "Live settings loaded.";
}

if (siteSettingsForm) {
  siteSettingsForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!db) return;
    const rawUrl = announcementUrlInput ? announcementUrlInput.value.trim() : "";
    const validUrl = rawUrl ? safeUrl(rawUrl) : "";
    if (rawUrl && !validUrl) {
      if (siteSettingsStatus) siteSettingsStatus.textContent = "Banner link must be a valid https:// URL.";
      return;
    }
    if (siteSettingsSave) siteSettingsSave.disabled = true;
    if (siteSettingsStatus) siteSettingsStatus.textContent = "Saving…";

    const annPayload = {
      key: "announcement",
      value: {
        enabled: Boolean(announcementEnabledInput && announcementEnabledInput.checked),
        text: (announcementTextInput ? announcementTextInput.value : "").trim().slice(0, 160),
        url: validUrl || "",
      },
      updated_at: new Date().toISOString(),
    };
    const featPayload = {
      key: "featured_book",
      value: { book_id: (featuredBookSelect ? featuredBookSelect.value : "") || null },
      updated_at: new Date().toISOString(),
    };

    const [r1, r2] = await Promise.all([
      db.from("site_settings").upsert(annPayload),
      db.from("site_settings").upsert(featPayload),
    ]);
    if (siteSettingsSave) siteSettingsSave.disabled = false;
    const err = r1.error || r2.error;
    if (err) {
      if (siteSettingsStatus) siteSettingsStatus.textContent = `Could not save: ${err.message}`;
      return;
    }
    if (siteSettingsStatus) siteSettingsStatus.textContent = "Saved! Open student tabs update instantly via Realtime.";
  });
}

/* ---------- AI Question Banks & Sample Papers manager ---------- */
function adminBankKey(standard, subject, title, prefix = "") {
  const core = [standard, subject, title]
    .map((s) => String(s || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim())
    .join("|");
  return (prefix ? `${prefix}|${core}` : core).slice(0, 300);
}

function bankRowKind(key) {
  const k = String(key || "");
  if (k.startsWith("papers|")) return "paper";
  if (k.startsWith("rev|")) return "rev";
  return "bank";
}

function countBankQuestions(row) {
  const b = row && row.bank;
  if (!b || typeof b !== "object") return 0;
  if (Array.isArray(b.questions)) return b.questions.length;
  if (Array.isArray(b.sections)) {
    return b.sections.reduce(
      (sum, sec) => sum + (sec && Array.isArray(sec.questions) ? sec.questions.length : 0),
      0
    );
  }
  if (Array.isArray(b.keyDefinitions)) return b.keyDefinitions.length;
  return 0;
}

function renderAdminBanks() {
  if (!bankAdminList) return;
  if (!adminBanks.length) {
    bankAdminList.replaceChildren(
      el("p", "admin-empty", "No saved AI question banks yet. Click \"Create banks for all books\" above or use Ask AI on the site.")
    );
    return;
  }
  const query = (adminBanksSearch ? adminBanksSearch.value : "").trim().toLowerCase();
  const typeFilter = adminBanksType ? adminBanksType.value : "";
  const rows = adminBanks.filter((row) => {
    const kind = bankRowKind(row.book_key);
    if (typeFilter === "paper" && kind !== "paper") return false;
    if (typeFilter === "rev" && kind !== "rev") return false;
    if (typeFilter === "bank" && kind !== "bank") return false;
    if (!query) return true;
    return [row.book_title, row.standard, row.subject, row.book_key].some((v) =>
      String(v || "").toLowerCase().includes(query)
    );
  });

  if (!rows.length) {
    bankAdminList.replaceChildren(el("p", "admin-empty", "No saved banks match this search."));
    return;
  }

  const nodes = rows.map((row) => {
    const kind = bankRowKind(row.book_key);
    const wrap = el("div", "book-admin-row");
    wrap.append(el("span", "link-type", kind === "paper" ? "Paper" : kind === "rev" ? "Rev" : "Bank"));

    const textWrap = el("div", "book-admin-text");
    textWrap.append(el("strong", "", row.book_title || "Untitled"));
    const qCount = countBankQuestions(row);
    const unitLabel = kind === "rev" ? `${qCount} def${qCount === 1 ? "" : "s"}` : `${qCount} Q${qCount === 1 ? "" : "s"}`;
    const meta = [row.standard, row.subject, unitLabel]
      .filter(Boolean)
      .join(" · ");
    textWrap.append(el("span", "", meta));
    wrap.append(textWrap);

    const editBtn = el("button", "link-button", "Edit");
    editBtn.type = "button";
    editBtn.dataset.editBank = String(row.book_key || "");

    const regenBtn = el("button", "link-button", "Regen");
    regenBtn.type = "button";
    regenBtn.dataset.regenBank = String(row.book_key || "");

    const delBtn = el("button", "link-button", "Delete");
    delBtn.type = "button";
    delBtn.dataset.deleteBank = String(row.book_key || "");

    wrap.append(editBtn, regenBtn, delBtn);
    return wrap;
  });

  bankAdminList.replaceChildren(...nodes);
}

async function loadQuestionBanks() {
  if (!db || !bankAdminList) return;
  const { data, error } = await db
    .from("question_banks")
    .select("book_key, book_title, subject, standard, bank, created_at")
    .order("created_at", { ascending: false });

  if (error) {
    adminBanks = [];
    bankAdminList.replaceChildren(
      el(
        "p",
        "admin-empty",
        `Could not load question banks: ${error.message}. Run sql/question_bank.sql in Supabase SQL Editor.`
      )
    );
    return;
  }
  adminBanks = data || [];
  renderAdminBanks();
}

if (adminBanksSearch) adminBanksSearch.addEventListener("input", renderAdminBanks);
if (adminBanksType) adminBanksType.addEventListener("change", renderAdminBanks);

if (bankAdminList) {
  bankAdminList.addEventListener("click", async (event) => {
    const editBtn = event.target.closest("[data-edit-bank]");
    if (editBtn) {
      const key = editBtn.dataset.editBank;
      const row = adminBanks.find((item) => item.book_key === key);
      if (!row) return;
      openAdminEditModal(
        `Edit ${String(key).startsWith("papers|") ? "sample paper" : "question bank"}: ${row.book_title}`,
        [
          makeModalField({
            id: "editBankJson",
            label: "Questions JSON (fix any wrong answer or question carefully)",
            type: "textarea",
            value: JSON.stringify(row.bank || {}, null, 2),
            required: true,
          }),
        ],
        async () => {
          const raw = document.getElementById("editBankJson").value;
          let parsed;
          try {
            parsed = JSON.parse(raw);
          } catch (err) {
            if (adminEditError) adminEditError.textContent = `Invalid JSON: ${err.message}`;
            return false;
          }
          if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
            if (adminEditError) adminEditError.textContent = "Root value must be a JSON object.";
            return false;
          }
          const { error } = await db
            .from("question_banks")
            .update({ bank: parsed })
            .eq("book_key", key);
          if (error) {
            if (adminEditError) adminEditError.textContent = `Could not save: ${error.message}`;
            return false;
          }
          row.bank = parsed;
          renderAdminBanks();
          return true;
        }
      );
      return;
    }

    const regenBtn = event.target.closest("[data-regen-bank]");
    if (regenBtn) {
      const key = regenBtn.dataset.regenBank;
      const row = adminBanks.find((item) => item.book_key === key);
      if (!row) return;
      const kind = bankRowKind(key);
      const ok = window.confirm(
        `Regenerate "${row.book_title}" (${row.standard}) with Gemini? This replaces the saved ${kind === "paper" ? "sample paper" : kind === "rev" ? "revision sheet" : "question bank"}.`
      );
      if (!ok) return;
      regenBtn.disabled = true;
      regenBtn.textContent = "…";
      try {
        const { data, error } = await db.functions.invoke("study-tutor", {
          body: {
            action: kind === "paper" ? "past_papers" : kind === "rev" ? "revision_notes" : "question_bank",
            bookTitle: row.book_title,
            subject: row.subject || "",
            standard: row.standard || "",
            regenerate: true,
          },
        });
        if (error || (data && data.error)) {
          throw new Error((data && data.error) || (error && error.message) || "Failed");
        }
        await loadQuestionBanks();
        if (batchBanksStatus) batchBanksStatus.textContent = `Regenerated "${row.book_title}".`;
      } catch (err) {
        regenBtn.disabled = false;
        regenBtn.textContent = "Regen";
        if (batchBanksStatus) batchBanksStatus.textContent = `Regenerate failed: ${err.message}`;
      }
      return;
    }

    const delBtn = event.target.closest("[data-delete-bank]");
    if (delBtn) {
      const key = delBtn.dataset.deleteBank;
      const row = adminBanks.find((item) => item.book_key === key);
      if (!row) return;
      const ok = window.confirm(
        `Delete the saved AI bank for "${row.book_title}" (${row.standard})? This cannot be undone.`
      );
      if (!ok) return;
      delBtn.disabled = true;
      const { error } = await db.from("question_banks").delete().eq("book_key", key);
      if (error) {
        delBtn.disabled = false;
        if (batchBanksStatus) batchBanksStatus.textContent = `Delete failed: ${error.message}`;
        return;
      }
      await loadQuestionBanks();
      if (batchBanksStatus) batchBanksStatus.textContent = `Deleted bank for "${row.book_title}".`;
    }
  });
}

if (batchBanksBtn) {
  batchBanksBtn.addEventListener("click", async () => {
    if (!db || !adminBooks.length) {
      if (batchBanksStatus) batchBanksStatus.textContent = "No books loaded yet.";
      return;
    }
    const existingKeys = new Set(adminBanks.map((row) => row.book_key));
    const missing = adminBooks.filter((book) => {
      const k = adminBankKey(book.standard, book.note || "", book.title);
      return !existingKeys.has(k);
    });
    if (!missing.length) {
      if (batchBanksStatus) batchBanksStatus.textContent = "Every book on the shelf already has a saved question bank!";
      return;
    }
    const ok = window.confirm(
      `Create AI question banks for ${missing.length} book${missing.length === 1 ? "" : "s"} without one yet? This calls Gemini once per book (up to 60/min librarian limit).`
    );
    if (!ok) return;

    batchBanksBtn.disabled = true;
    let created = 0;
    let failed = 0;

    for (let i = 0; i < missing.length; i += 1) {
      const book = missing[i];
      if (batchBanksStatus) {
        batchBanksStatus.textContent = `Creating ${i + 1} of ${missing.length}: ${book.title} (${book.standard})…`;
      }
      try {
        const { data, error } = await db.functions.invoke("study-tutor", {
          body: {
            action: "question_bank",
            bookTitle: book.title,
            subject: book.note || "",
            standard: book.standard || "",
          },
        });
        if (error || (data && data.error) || !data || !data.bank) {
          failed += 1;
        } else {
          created += 1;
        }
      } catch (err) {
        failed += 1;
      }
      if (i < missing.length - 1) {
        await new Promise((resolve) => setTimeout(resolve, 1200));
      }
    }

    batchBanksBtn.disabled = false;
    await loadQuestionBanks();
    if (batchBanksStatus) {
      batchBanksStatus.textContent =
        `Done! Created ${created} bank${created === 1 ? "" : "s"}` +
        (failed ? `, ${failed} failed (try again shortly).` : ".");
    }
  });
}
