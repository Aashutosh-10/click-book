const config = window.CLICK_BOOK_CONFIG || {};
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
const deskEmail = document.getElementById("deskEmail");
const backupBtn = document.getElementById("backupBtn");
const backupStatus = document.getElementById("backupStatus");
const linkAdminList = document.getElementById("linkAdminList");
const linkForm = document.getElementById("linkForm");
const linkError = document.getElementById("linkError");
const linkSubmit = document.getElementById("linkSubmit");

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
async function loadRequests() {
  const { data, error } = await db
    .from("requests")
    .select("id, name, standard, purpose, book_title, status, created_at")
    .order("created_at", { ascending: false })
    .limit(100);

  if (error) {
    requestsList.innerHTML = `<p class="admin-empty">Could not load requests: ${escapeHtml(error.message)}</p>`;
    return;
  }

  if (!data.length) {
    requestsList.innerHTML = '<p class="admin-empty">No requests yet.</p>';
    return;
  }

  requestsList.innerHTML = `
    <div class="table-wrap">
      <table class="request-table">
        <thead>
          <tr>
            <th>Date</th><th>Student</th><th>Standard</th>
            <th>Purpose</th><th>Book asked</th><th>Status</th><th>Action</th>
          </tr>
        </thead>
        <tbody>
          ${data
            .map(
              (row) => `<tr>
                <td>${formatDate(row.created_at)}</td>
                <td>${escapeHtml(row.name)}</td>
                <td>${escapeHtml(row.standard)}</td>
                <td>${escapeHtml(row.purpose)}</td>
                <td>${row.book_title ? escapeHtml(row.book_title) : "—"}</td>
                <td><span class="status">${escapeHtml(row.status)}</span></td>
                <td><button type="button" class="link-button" data-delete-request="${escapeHtml(row.id)}">Delete</button></td>
              </tr>`
            )
            .join("")}
        </tbody>
      </table>
    </div>
    <p class="admin-count">${data.length} request${data.length === 1 ? "" : "s"}</p>`;
}

requestsList.addEventListener("click", async (event) => {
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

async function loadBooks() {
  const { data, error } = await db
    .from("books")
    .select("id, title, standard, note, cover_color, file_url")
    .order("created_at", { ascending: false });

  if (error) {
    bookAdminList.innerHTML = `<p class="admin-empty">Could not load books: ${escapeHtml(error.message)}</p>`;
    return;
  }

  if (!data.length) {
    bookAdminList.innerHTML = '<p class="admin-empty">No books added yet.</p>';
    return;
  }

  bookAdminList.innerHTML = data
    .map(
      (book) => `<div class="book-admin-row" data-id="${book.id}">
        <span class="swatch ${escapeHtml(book.cover_color || "cover-1")}"></span>
        <div class="book-admin-text">
          <strong>${escapeHtml(book.title)}</strong>
          <span>${escapeHtml(book.standard)}${book.note ? " · " + escapeHtml(book.note) : ""}</span>
        </div>
        ${book.file_url ? `<a href="${book.file_url}" target="_blank" rel="noopener">File</a>` : ""}
        <button type="button" class="link-button" data-delete="${book.id}">Remove</button>
      </div>`
    )
    .join("");
}

async function loadLinks() {
  const { data, error } = await db
    .from("links")
    .select("id, title, url, tag, description, category")
    .order("created_at", { ascending: false });

  if (error) {
    linkAdminList.innerHTML = `<p class="admin-empty">Could not load links: ${escapeHtml(error.message)}</p>`;
    return;
  }

  if (!data.length) {
    linkAdminList.innerHTML = '<p class="admin-empty">No links added yet.</p>';
    return;
  }

  linkAdminList.innerHTML = data
    .map((link) => {
      const href = /^https?:\/\//i.test(link.url) ? escapeHtml(link.url) : "#";
      return `<div class="book-admin-row">
        <span class="link-type">${link.category === "game" ? "Game" : "Study"}</span>
        <div class="book-admin-text">
          <strong>${escapeHtml(link.title)}</strong>
          <span>${escapeHtml(link.url)}${link.tag ? " · " + escapeHtml(link.tag) : ""}</span>
        </div>
        <a href="${href}" target="_blank" rel="noopener noreferrer">Open</a>
        <button type="button" class="link-button" data-delete-link="${escapeHtml(link.id)}">Delete</button>
      </div>`;
    })
    .join("");
}

async function openDesk(session) {
  loginPanel.hidden = true;
  deskPanel.hidden = false;
  logoutBtn.hidden = false;
  deskEmail.textContent = session.user.email;
  await Promise.all([loadRequests(), loadBooks(), loadLinks()]);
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

/* ---------- Add a link or game ---------- */
linkForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  linkError.textContent = "";

  const title = document.getElementById("linkTitle").value.trim();
  let url = document.getElementById("linkUrl").value.trim();
  const tag = document.getElementById("linkTag").value.trim();
  const description = document.getElementById("linkDescription").value.trim();
  const category = document.getElementById("linkCategory").value;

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
bookForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  bookError.textContent = "";

  const title = document.getElementById("bookTitle").value.trim();
  const standard = document.getElementById("bookStandard").value;
  const note = document.getElementById("bookNote").value.trim();
  const cover = document.getElementById("bookCover").value;
  const file = document.getElementById("bookFile").files[0];

  if (!title || !standard) {
    bookError.textContent = "Please add a title and a standard.";
    return;
  }

  bookSubmit.disabled = true;
  bookSubmit.textContent = "Saving…";

  let fileUrl = null;

  if (file) {
    const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "-");
    const path = `${Date.now()}-${safeName}`;
    const { error: uploadError } = await db.storage
      .from("book-files")
      .upload(path, file, { cacheControl: "3600", upsert: false });

    if (uploadError) {
      bookError.textContent = `Upload failed: ${uploadError.message}`;
      bookSubmit.disabled = false;
      bookSubmit.textContent = "Add to shelf";
      return;
    }

    const { data: publicUrl } = db.storage.from("book-files").getPublicUrl(path);
    fileUrl = publicUrl.publicUrl;
  }

  const { error } = await db.from("books").insert({
    title,
    standard,
    note: note || null,
    cover_color: cover,
    file_url: fileUrl,
  });

  bookSubmit.disabled = false;
  bookSubmit.textContent = "Add to shelf";

  if (error) {
    bookError.textContent = `Could not save the book: ${error.message}`;
    return;
  }

  bookForm.reset();
  await loadBooks();
});

bookAdminList.addEventListener("click", async (event) => {
  const button = event.target.closest("[data-delete]");
  if (!button) return;

  button.disabled = true;
  const { error } = await db.from("books").delete().eq("id", button.dataset.delete);

  if (error) {
    button.disabled = false;
    bookError.textContent = `Could not remove the book: ${error.message}`;
    return;
  }
  await loadBooks();
});
