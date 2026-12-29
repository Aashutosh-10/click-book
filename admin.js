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
const statPendingReqs = document.getElementById("stat-pending-reqs");
const statTotalBooks = document.getElementById("stat-total-books");
const statTotalLinks = document.getElementById("stat-total-links");
const statStorageTop = document.getElementById("stat-storage-top");
const adminBooksSearch = document.getElementById("admin-books-search");
const adminBooksStd = document.getElementById("admin-books-std");
const adminLinksSearch = document.getElementById("admin-links-search");
const adminLinksStd = document.getElementById("admin-links-std");
const checkLinksBtn = document.getElementById("check-links-btn");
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
    .replaceAll('"', "&quot;");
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
    requestsList.innerHTML = `<p class="admin-empty">Could not load requests: ${escapeHtml(error.message)}</p>`;
    await refreshStatsBar();
    return;
  }

  await refreshStatsBar();

  if (!data.length) {
    requestsList.innerHTML = '<p class="admin-empty">No requests yet.</p>';
    return;
  }

  requestsList.innerHTML = `
    <div class="table-wrap">
      <table class="request-table">
        <thead>
          <tr>
            <th>Date</th><th>Student</th><th>Contact</th><th>Standard</th>
            <th>Purpose</th><th>Book asked</th><th>Status</th><th>Action</th>
          </tr>
        </thead>
        <tbody>
          ${data
            .map(
              (row) => `<tr>
                <td>${formatDate(row.created_at)}</td>
                <td>${escapeHtml(row.name)}</td>
                <td>${row.contact ? escapeHtml(row.contact) : "—"}</td>
                <td>${escapeHtml(row.standard)}</td>
                <td>${escapeHtml(row.purpose)}</td>
                <td>${row.book_title ? escapeHtml(row.book_title) : "—"}</td>
                <td><span class="status">${escapeHtml(row.status)}</span></td>
                <td>
                  ${row.status !== "fulfilled" ? `<button type="button" class="link-button" data-fulfill-request="${escapeHtml(row.id)}" data-title="${escapeHtml(row.book_title || "")}" data-standard="${escapeHtml(row.standard)}">Fulfill</button> ` : ""}
                  <button type="button" class="link-button" data-delete-request="${escapeHtml(row.id)}">Delete</button>
                </td>
              </tr>`
            )
            .join("")}
        </tbody>
      </table>
    </div>
    <p class="admin-count">${data.length} request${data.length === 1 ? "" : "s"}</p>`;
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
    requestsList.insertAdjacentHTML(
      "beforeend",
      `<p class="admin-empty">Could not delete the request: ${escapeHtml(error.message)}</p>`
    );
    return;
  }
  await loadRequests();
});

function renderAdminBooks() {
  if (!adminBooks.length) {
    bookAdminList.innerHTML = '<p class="admin-empty">No books added yet.</p>';
    return;
  }

  const query = (adminBooksSearch ? adminBooksSearch.value : "").trim().toLowerCase();
  const standard = adminBooksStd ? adminBooksStd.value : "";
  const rows = adminBooks.filter((book) => {
    if (standard && normalizeStandard(book.standard) !== normalizeStandard(standard)) return false;
    if (!query) return true;
    return [book.title, book.note, book.tags].some((value) =>
      String(value || "").toLowerCase().includes(query)
    );
  });

  if (!rows.length) {
    bookAdminList.innerHTML = '<p class="admin-empty">No books match this search.</p>';
    return;
  }

  bookAdminList.innerHTML = rows
    .map(
      (book) => `<div class="book-admin-row" data-id="${book.id}">
        <span class="swatch ${escapeHtml(book.cover_color || "cover-1")}"></span>
        <div class="book-admin-text">
          <strong>${escapeHtml(book.title)}</strong>
          <span>${escapeHtml(book.standard)}${book.note ? " · " + escapeHtml(book.note) : ""}</span>
        </div>
        ${book.file_url ? `<a href="${book.file_url}" target="_blank" rel="noopener">File</a>` : ""}
        <button type="button" class="link-button" data-edit="${book.id}">Edit</button>
        <button type="button" class="link-button" data-delete="${book.id}">Remove</button>
      </div>`
    )
    .join("");
}

async function loadBooks() {
  const { data, error } = await db
    .from("books")
    .select("id, title, standard, note, cover_color, file_url, cover_url, tags")
    .order("created_at", { ascending: false });

  if (error) {
    adminBooks = [];
    bookAdminList.innerHTML = `<p class="admin-empty">Could not load books: ${escapeHtml(error.message)}</p>`;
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
    linkAdminList.innerHTML = '<p class="admin-empty">No links added yet.</p>';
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
    linkAdminList.innerHTML = '<p class="admin-empty">No links match this search.</p>';
    return;
  }

  linkAdminList.innerHTML = rows
    .map((link) => {
      const href = /^https?:\/\//i.test(link.url) ? escapeHtml(link.url) : "#";
      const standards = linkStandards(link);
      const standardsText = standards.length ? standards.join(", ") : "All standards";
      const health = linkHealth.get(link.id);
      const healthTag =
        health === true
          ? '<span class="health-tag ok">OK</span>'
          : health === false
            ? '<span class="health-tag bad">Broken</span>'
            : "";
      return `<div class="book-admin-row">
        <span class="link-type">${link.category === "game" ? "Game" : "Study"}</span>
        <div class="book-admin-text">
          <strong>${escapeHtml(link.title)}</strong>
          <span>${escapeHtml(link.url)}${link.tag ? " · " + escapeHtml(link.tag) : ""} · ${escapeHtml(standardsText)}</span>
        </div>
        ${healthTag}
        <a href="${href}" target="_blank" rel="noopener noreferrer">Open</a>
        <button type="button" class="link-button" data-edit-link="${escapeHtml(link.id)}">Edit</button>
        <button type="button" class="link-button" data-delete-link="${escapeHtml(link.id)}">Delete</button>
      </div>`;
    })
    .join("");
}

async function loadLinks() {
  const { data, error } = await db
    .from("links")
    .select("id, title, url, tag, description, category, standard, standards")
    .order("created_at", { ascending: false });

  if (error) {
    adminLinks = [];
    linkAdminList.innerHTML = `<p class="admin-empty">Could not load links: ${escapeHtml(error.message)}</p>`;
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
/* The free Supabase plan gives 1 GB for book files. Keep 100 MB free. */
const STORAGE_LIMIT_BYTES = 1024 * 1024 * 1024;
const STORAGE_SAFE_BYTES = 900 * 1024 * 1024;

function formatBytes(bytes) {
  if (bytes >= 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  if (bytes >= 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${bytes} B`;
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

async function listStorageFiles() {
  const { data, error } = await db.storage.from("book-files").list("", { limit: 1000 });
  if (error) throw new Error(error.message);
  return data || [];
}

async function refreshStorageUsage() {
  if (!storageUsage) return;
  try {
    const files = await listStorageFiles();
    const used = files.reduce((sum, file) => sum + (file.metadata?.size || 0), 0);
    const percent = Math.min(100, Math.round((used / STORAGE_LIMIT_BYTES) * 100));
    storageUsage.textContent =
      `Storage: ${formatBytes(used)} of 1 GB used (${percent}%), ` +
      `${files.length} file${files.length === 1 ? "" : "s"}.` +
      (used >= STORAGE_SAFE_BYTES ? " Space is almost full. Remove old books or clean unused files." : "");
    storageUsage.classList.toggle("storage-warn", used >= STORAGE_SAFE_BYTES);
    if (statStorageTop) statStorageTop.textContent = `${formatBytes(used)} / 1 GB`;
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
    };

    const day = new Date().toISOString().slice(0, 10);
    const withFile = books.data.filter((book) => book.file_url);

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
      parts.push(`${missing.length} book file${missing.length === 1 ? "" : "s"} could not be downloaded: ${missing.join(", ")}.`);
    }
    backupStatus.textContent =
      `Saved ${fileName}: ${requests.data.length} requests, ${books.data.length} books ` +
      `(${backup.files.length} file${backup.files.length === 1 ? "" : "s"} inside), ` +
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

async function uploadRestoredFile(blob, originalName, index) {
  const safeName = String(originalName || "book.pdf").replace(/[^a-zA-Z0-9._-]/g, "-");
  const path = `${Date.now()}-${index}-${safeName}`;
  const { error } = await db.storage
    .from("book-files")
    .upload(path, blob, { cacheControl: "3600", upsert: false });
  if (error) throw new Error(error.message);
  const { data } = db.storage.from("book-files").getPublicUrl(path);
  return data.publicUrl;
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
    const fileByBook = new Map(backupFiles.map((item) => [item.book_id, item]));
    const errors = [];

    /* Requests: add only rows that are not there yet. */
    backupStatus.textContent = "Checking requests…";
    const existingRequests = await db
      .from("requests")
      .select("id, name, standard, purpose, book_title, created_at");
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
      let uploadedFile = false;
      const fileInfo = book.id ? fileByBook.get(book.id) : null;
      const entry = zip && fileInfo && fileInfo.zip_path ? zip.file(fileInfo.zip_path) : null;

      if (entry) {
        try {
          const blob = await entry.async("blob");
          const originalName = String(fileInfo.zip_path).split("/").pop();
          fileUrl = await uploadRestoredFile(blob, originalName, i + 1);
          uploadedFile = true;
        } catch (error) {
          errors.push(`file for ${book.title || "untitled"}: ${error.message}`);
        }
      }

      const payload = {
        title: book.title,
        standard: book.standard,
        note: book.note ?? null,
        cover_color: book.cover_color || "cover-1",
        file_url: fileUrl,
        cover_url: book.cover_url ?? null,
        tags: book.tags ?? null,
      };
      if (book.id) payload.id = book.id;
      if (book.created_at) payload.created_at = book.created_at;

      const { error } = await db.from("books").insert(payload);
      if (error) {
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

/* Page 1 of a PDF becomes a small WebP cover: max width 300px, quality 0.7. */
async function makePdfCoverBlob(file) {
  if (!window.pdfjsLib || typeof window.pdfjsLib.getDocument !== "function") {
    throw new Error("The PDF tool did not load. Check your internet connection.");
  }
  const pdf = await window.pdfjsLib.getDocument({ data: await file.arrayBuffer() }).promise;
  try {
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
    if (!blob || blob.type !== "image/webp") {
      throw new Error("This browser cannot make WebP images.");
    }
    return blob;
  } finally {
    pdf.destroy();
  }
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

/* Upload and save one book. Returns an error text, or empty string on success. */
async function uploadOneBook({ title, standard, note, tags, cover, file }) {
  let fileUrl = null;
  let coverUrl = null;

  if (file) {
    /* Stop before the free 1 GB of file space is full. */
    try {
      const files = await listStorageFiles();
      const used = files.reduce((sum, item) => sum + (item.metadata?.size || 0), 0);
      if (used + file.size > STORAGE_SAFE_BYTES) {
        return (
          `Not enough free space. The book files use ${formatBytes(used)} of 1 GB. ` +
          "Remove old books or press Clean unused files, then try again."
        );
      }
    } catch (error) {
      return `Could not check the free space: ${error.message}`;
    }

    const isPdf = file.type === "application/pdf" || /\.pdf$/i.test(file.name);

    /* Make the cover from page 1. If it fails, the book still goes up. */
    let coverBlob = null;
    if (isPdf) {
      try {
        coverBlob = await makePdfCoverBlob(file);
      } catch (error) {
        console.warn("Cover image skipped:", error);
      }
    }

    const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "-");
    const stamp = Date.now();
    const path = `${stamp}-${safeName}`;
    const { error: uploadError } = await db.storage
      .from("book-files")
      .upload(path, file, {
        cacheControl: "3600",
        upsert: false,
        contentType: file.type || (isPdf ? "application/pdf" : "application/epub+zip"),
      });

    if (uploadError) return `Upload failed for ${file.name}: ${uploadError.message}`;

    const { data: publicUrl } = db.storage.from("book-files").getPublicUrl(path);
    fileUrl = publicUrl.publicUrl;

    if (coverBlob) {
      const coverPath = `${stamp}-cover.webp`;
      const { error: coverUploadError } = await db.storage
        .from("book-files")
        .upload(coverPath, coverBlob, {
          cacheControl: "3600",
          upsert: false,
          contentType: "image/webp",
        });

      if (coverUploadError) {
        console.warn("Cover upload skipped:", coverUploadError.message);
      } else {
        const { data: coverData } = db.storage.from("book-files").getPublicUrl(coverPath);
        coverUrl = coverData.publicUrl;
      }
    }
  }

  const { error } = await db.from("books").insert({
    title,
    standard,
    note: note || null,
    cover_color: cover,
    file_url: fileUrl,
    cover_url: coverUrl,
    tags: tags || null,
  });

  return error ? `Could not save ${title}: ${error.message}` : "";
}

bookForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  bookError.textContent = "";

  const title = document.getElementById("bookTitle").value.trim();
  const standard = document.getElementById("bookStandard").value;
  const note = document.getElementById("bookNote").value.trim();
  const tagsField = document.getElementById("bookTags");
  const tagsInput = tagsField ? tagsField.value.trim() : "";
  const cover = document.getElementById("bookCover").value;
  const files = Array.from(bookFileInput.files || []);
  const isBatch = files.length > 1;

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

/* ---------- Inline edit (no new file upload) ---------- */
async function editBookInline(bookId) {
  const book = adminBooks.find((item) => item.id === bookId);
  if (!book) return;

  const newTitle = window.prompt("Edit book title:", book.title);
  if (newTitle === null) return;
  const newNote = window.prompt("Edit short description:", book.note || "");
  if (newNote === null) return;
  const newTags = window.prompt("Edit topic tags (comma-separated):", book.tags || "");
  if (newTags === null) return;

  const title = newTitle.trim();
  if (!title) {
    bookError.textContent = "The book title cannot be empty.";
    return;
  }

  const updates = { title, note: newNote.trim() || null, tags: newTags.trim() || null };
  const { error } = await db.from("books").update(updates).eq("id", bookId);
  if (error) {
    bookError.textContent = `Could not update the book: ${error.message}`;
    return;
  }
  Object.assign(book, updates);
  renderAdminBooks();
  notifyStatsChanged();
}

bookAdminList.addEventListener("click", (event) => {
  const editButton = event.target.closest("[data-edit]");
  if (!editButton) return;
  editBookInline(editButton.dataset.edit);
});

async function editLinkInline(linkId) {
  const link = adminLinks.find((item) => item.id === linkId);
  if (!link) return;

  const newTitle = window.prompt("Edit link name:", link.title);
  if (newTitle === null) return;
  const newUrl = window.prompt("Edit URL:", link.url);
  if (newUrl === null) return;
  const newTag = window.prompt("Edit short label:", link.tag || "");
  if (newTag === null) return;

  const title = newTitle.trim();
  let url = newUrl.trim();
  if (!title || !url) {
    linkError.textContent = "The link needs a name and a URL.";
    return;
  }
  if (!/^https?:\/\//i.test(url)) url = `https://${url}`;
  try {
    const parsed = new URL(url);
    if (!/^https?:$/.test(parsed.protocol)) throw new Error("bad");
    url = parsed.href;
  } catch (error) {
    linkError.textContent = "Please write a full web address, like https://example.com.";
    return;
  }

  const updates = { title, url, tag: newTag.trim() || null };
  const { error } = await db.from("links").update(updates).eq("id", linkId);
  if (error) {
    linkError.textContent = `Could not update the link: ${error.message}`;
    return;
  }
  Object.assign(link, updates);
  linkHealth.delete(linkId);
  renderAdminLinks();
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

  const filePaths = [
    storagePathFromUrl(book?.file_url),
    storagePathFromUrl(book?.cover_url),
  ].filter(Boolean);
  if (filePaths.length) {
    const { error: fileError } = await db.storage.from("book-files").remove(filePaths);
    if (fileError) {
      button.disabled = false;
      bookError.textContent =
        `Could not delete the book file: ${fileError.message}. The book was not removed.`;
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
