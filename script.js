const form = document.getElementById("bookForm");
const success = document.getElementById("formSuccess");
const successText = document.getElementById("successText");
const shelfGrid = document.getElementById("shelfGrid");
const shelfNote = document.getElementById("shelfNote");
const submitButton = form.querySelector("button[type=submit]");

document.getElementById("year").textContent = new Date().getFullYear();

/* ---------- Backend (Supabase) ---------- */
const config = window.CLICK_BOOK_CONFIG || {};
const isConfigured = Boolean(
  config.supabaseUrl &&
  config.supabaseAnonKey &&
  window.supabase &&
  typeof window.supabase.createClient === "function"
);

const db = isConfigured
  ? window.supabase.createClient(config.supabaseUrl, config.supabaseAnonKey)
  : null;

/* ---------- Style switcher ---------- */
const themeButtons = document.querySelectorAll("[data-theme]");
const THEMES = ["classic", "genz", "alpha"];

function setTheme(name) {
  const theme = THEMES.includes(name) ? name : "classic";
  document.body.classList.remove(...THEMES.map((t) => `theme-${t}`));
  document.body.classList.add(`theme-${theme}`);
  themeButtons.forEach((btn) => {
    btn.setAttribute("aria-pressed", String(btn.dataset.theme === theme));
  });
  try {
    localStorage.setItem("clickbook-theme", theme);
  } catch (error) {
    /* storage can be blocked; the choice still applies for this visit */
  }
}

themeButtons.forEach((btn) => {
  btn.addEventListener("click", () => setTheme(btn.dataset.theme));
});

let savedTheme = "genz";
try {
  savedTheme = localStorage.getItem("clickbook-theme") || "genz";
} catch (error) {
  /* ignore blocked storage */
}
setTheme(savedTheme);

/* ---------- Shelf ---------- */
function coverClass(book, index) {
  if (book.cover_color) return book.cover_color;
  return `cover-${(index % 4) + 1}`;
}

function renderBooks(books) {
  if (!books.length) return;

  shelfGrid.innerHTML = "";
  books.forEach((book, index) => {
    const card = document.createElement("article");
    card.className = "book";

    const cover = document.createElement("div");
    cover.className = `book-cover ${coverClass(book, index)}`;
    const title = document.createElement("span");
    title.textContent = book.title;
    const standard = document.createElement("small");
    standard.textContent = book.standard;
    cover.append(title, standard);

    const heading = document.createElement("h3");
    heading.textContent = book.title;

    const note = document.createElement("p");
    note.textContent = book.note || book.standard;

    card.append(cover, heading, note);

    if (book.file_url) {
      const link = document.createElement("a");
      link.className = "book-link";
      link.href = book.file_url;
      link.target = "_blank";
      link.rel = "noopener";
      link.textContent = "Open book";
      card.append(link);
    }

    shelfGrid.append(card);
  });

  shelfNote.textContent = "These books come from the librarian desk.";
}

async function loadBooks() {
  if (!db) return;

  const { data, error } = await db
    .from("books")
    .select("id, title, standard, note, cover_color, file_url")
    .order("created_at", { ascending: false })
    .limit(12);

  if (error) {
    shelfNote.textContent = "The shelf could not load right now.";
    return;
  }
  if (data && data.length) renderBooks(data);
}

loadBooks();

/* ---------- Request form ---------- */
const messages = {
  name: "Please write your full name.",
  standard: "Please select your standard.",
  purpose: "Please select a purpose.",
};

function setError(field, message) {
  const input = document.getElementById(field);
  const box = form.querySelector(`[data-error-for="${field}"]`);
  const wrap = input.closest(".field");
  wrap.classList.toggle("invalid", Boolean(message));
  box.textContent = message || "";
  return !message;
}

function validate(field) {
  const value = document.getElementById(field).value.trim();
  return setError(field, value ? "" : messages[field]);
}

["name", "standard", "purpose"].forEach((field) => {
  const input = document.getElementById(field);
  input.addEventListener("blur", () => validate(field));
  input.addEventListener("input", () => {
    if (input.value.trim()) setError(field, "");
  });
});

function showSuccess(name, standard, purpose, book, saved) {
  const bookLine = book
    ? `We will look for “${book}”.`
    : "We will match the required book for your standard.";

  successText.textContent =
    `Thank you, ${name}. Your request for ${standard} (${purpose.toLowerCase()}) is noted. ` +
    bookLine +
    (saved
      ? " The librarian desk will reply at the collection point within two working days."
      : " Demo mode: this request was not sent because the backend is not connected yet.");

  success.hidden = false;
  form.scrollIntoView({ behavior: "smooth", block: "center" });
}

form.addEventListener("submit", async (event) => {
  event.preventDefault();

  const fields = ["name", "standard", "purpose"];
  const valid = fields.map(validate).every(Boolean);

  if (!valid) {
    form.querySelector(".invalid input, .invalid select")?.focus();
    return;
  }

  const name = document.getElementById("name").value.trim();
  const standard = document.getElementById("standard").value;
  const purpose = document.getElementById("purpose").value;
  const book = document.getElementById("book").value.trim();

  submitButton.disabled = true;
  submitButton.textContent = "Sending…";

  let saved = false;

  if (db) {
    const { error } = await db.from("requests").insert({
      name,
      standard,
      purpose,
      book_title: book || null,
    });

    if (error) {
      successText.textContent =
        `We could not save your request. ${error.message}`;
      success.hidden = false;
      submitButton.disabled = false;
      submitButton.textContent = "Submit request";
      return;
    }
    saved = true;
  }

  form.reset();
  form.querySelectorAll(".error").forEach((box) => (box.textContent = ""));
  submitButton.disabled = false;
  submitButton.textContent = "Submit request";
  showSuccess(name, standard, purpose, book, saved);
});
