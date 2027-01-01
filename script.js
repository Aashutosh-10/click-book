const form = document.getElementById("bookForm");
const success = document.getElementById("formSuccess");
const successText = document.getElementById("successText");
const shelfGrid = document.getElementById("shelfGrid");
const shelfNote = document.getElementById("shelfNote");
const shelfSearch = document.getElementById("shelfSearch");
const shelfFilter = document.getElementById("shelfFilter");
const shelfSubject = document.getElementById("shelfSubject");
const shelfSort = document.getElementById("shelfSort");
const submitButton = form.querySelector("button[type=submit]");
const turnstileBox = document.getElementById("turnstileBox");
const turnstileHint = document.getElementById("turnstileHint");
const captchaError = form.querySelector('[data-error-for="captcha"]');
let turnstileToken = "";
let turnstileWidgetId = null;
let turnstileAttempts = 0;
const BOOKS_CACHE_NAME = "click-book-books-v2";
let booksLoaded = !document.getElementById("shelfGrid");
let linksLoaded = false;
let shelfBaseNote = "";
const menuToggle = document.getElementById("menuToggle");
const mainNav = document.getElementById("mainNav");
const yourStandard = document.getElementById("yourStandard");
const formStandard = document.getElementById("standard");
const standardBarNote = document.getElementById("standardBarNote");
const linkStandardNote = document.getElementById("linkStandardNote");
let allLinks = [];
let currentTheme = "classic";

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

/* ---------- Your standard: one picker for the shelf, the form and Learn and play ---------- */
const STANDARD_KEY = "clickbook-standard";
const STANDARDS = yourStandard
  ? [...yourStandard.options].map((option) => option.value).filter(Boolean)
  : [];
let chosenStandard = "";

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

try {
  const saved = localStorage.getItem(STANDARD_KEY);
  if (saved && STANDARDS.includes(saved)) chosenStandard = saved;
} catch (error) {
  /* ignore blocked storage */
}

/* ---------- Style switcher ---------- */
const themeButtons = document.querySelectorAll("[data-theme]");
const THEMES = ["classic", "genz", "alpha", "futuristic"];

/* Words for each style. data-copy on an element picks its line. */
const COPY = {
  heroEyebrow: {
    classic: "Est. for learners",
    genz: "fr fr · zero rupees",
    alpha: "✨ free books for you!",
  },
  heroTitle: {
    classic: "Every student deserves<br /><em>their own copy.</em>",
    genz: "every student deserves<br /><em>their own copy</em> fr",
    alpha: "Every student gets<br /><em>their own book!</em> 🎉",
  },
  heroLede: {
    classic:
      "All-in-one free student library: pick your class, read textbooks right inside the site, study with AI, and explore curated links — no accounts, no fees. Can't find something? Request it below.",
    genz: "all-in-one free library, no cap. pick your class, read PDFs right here, save for exams, hit up the AI tutor. missing a book? request it below. 📚🔥",
    alpha:
      "Your free book library! 🎒 Pick your class, read books right here, play brain games and ask AI. Can't find a book? Ask below! ✨",
  },
  ctaPrimary: {
    classic: "Browse the shelf",
    genz: "open the shelf 📚",
    alpha: "See my books! 📚",
  },
  ctaGhost: {
    classic: "Missing a book? Request it",
    genz: "missing a book? request it",
    alpha: "Can't find one? Ask!",
  },
  howTitle: {
    classic: "Three ways to study free.",
    genz: "shelf first. request only if missing.",
    alpha: "3 fun ways to learn 🪄",
  },
  howLede: {
    classic: "No fees, no accounts — everything starts on the shelf.",
    genz: "no fees, no signup — all your books + links live in one spot.",
    alpha: "No fees. No sign-up. Just read and play! 🌈",
  },
  step1Title: {
    classic: "Pick your standard",
    genz: "pick your class once",
    alpha: "Pick your class 👋",
  },
  step2Title: {
    classic: "Read, save & ask AI",
    genz: "read, save + ask AI",
    alpha: "Read & ask AI 💡",
  },
  step3Title: {
    classic: "Request missing books",
    genz: "missing one? drop a request",
    alpha: "Ask for missing books! 📕",
  },
  requestTitle: {
    classic: "Can't find a book or resource? Request it.",
    genz: "missing a book? drop a request 🔥",
    alpha: "Can't find a book? Ask here! 🙋",
  },
  requestLede: {
    classic:
      "Most books and links are already on the shelf above. If a book or resource you need is missing, send this short form — no account needed.",
    genz: "check the shelf above first — if something you need is genuinely missing, drop the details here and we'll look for it. 💜",
    alpha:
      "Look at the shelf above first! ✏️ If your book isn't there yet, ask our librarian here. 🎒",
  },
  shelfTitle: {
    classic: "Books on offer",
    genz: "books on deck 📚",
    alpha: "Books to pick! 📚",
  },
  shelfLede: {
    classic: "A selection from the current collection.",
    genz: "fresh drops from the desk. tap one, read one.",
    alpha: "Pick one and start reading! 🌟",
  },
  learnEyebrow: {
    classic: "Beyond the shelf",
    genz: "side quests · free",
    alpha: "✨ learn and play",
  },
  learnTitle: {
    classic: "Learn and play",
    genz: "free stuff to learn + play 🧠",
    alpha: "Fun links for your brain! 🧠✨",
  },
  learnLede: {
    classic: "Free links for study, coding and a curious mind. Pick your class once at the top of the page: the shelf, the form and these links change with it.",
    genz: "links that actually slap. pick your class at the top once and everything here changes to match you, no cap.",
    alpha: "Tap a card to learn something new or play a smart game! Pick your class at the top first. 🎈",
  },
  quote: {
    classic: "“A book in a student’s hands is the quietest form of help there is.”",
    genz: "“a book in your hands = free glow up, fr.”",
    alpha: "“A book in your hands makes you super smart!” 🌟",
  },
  quoteBy: {
    classic: "The Click Book desk",
    genz: "the click book desk, no cap",
    alpha: "The Click Book desk 💙",
  },
  footerTag: {
    classic: "A free book service for students.",
    genz: "free books, zero cap 💜",
    alpha: "Free books, happy reading! 🌈",
  },
};

function applyCopy(theme) {
  document.querySelectorAll("[data-copy]").forEach((el) => {
    const lines = COPY[el.dataset.copy];
    /* Themes without their own words use the Classic words. */
    const text = lines && (lines[theme] || lines.classic);
    if (text) el.innerHTML = text;
  });
  updateLinkHeadings();
}

/* Link headings name the selected standard. */
const LINK_HEADINGS = {
  study: {
    classic: (s) => `Study links for ${s}`,
    genz: (s) => `📚 study links for ${s}`,
    alpha: (s) => `📚 Learn for ${s}!`,
  },
  game: {
    classic: (s) => `Short games for ${s}`,
    genz: (s) => `🎮 short break games for ${s}`,
    alpha: (s) => `🎮 Short games for ${s}!`,
  },
};

function updateLinkHeadings() {
  if (!chosenStandard) return;
  Object.entries(LINK_HEADINGS).forEach(([category, lines]) => {
    const title = document.querySelector(`[data-link-title="${category}"]`);
    const line = lines[currentTheme] || lines.classic;
    if (title && line) title.textContent = line(chosenStandard);
  });
}

function setTheme(name) {
  const theme = THEMES.includes(name) ? name : "classic";
  currentTheme = theme;
  document.body.classList.remove(...THEMES.map((t) => `theme-${t}`));
  document.body.classList.add(`theme-${theme}`);
  themeButtons.forEach((btn) => {
    btn.setAttribute("aria-pressed", String(btn.dataset.theme === theme));
  });
  applyCopy(theme);
  try {
    localStorage.setItem("clickbook-theme", theme);
  } catch (error) {
    /* storage can be blocked; the choice still applies for this visit */
  }
  document.dispatchEvent(new CustomEvent("clickbook:theme", { detail: { theme } }));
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
function getAllowedFileOrigins() {
  const origins = new Set();
  if (typeof window !== "undefined" && window.location && window.location.origin) {
    origins.add(window.location.origin.toLowerCase());
  }
  try {
    if (config.supabaseUrl) origins.add(new URL(config.supabaseUrl).origin.toLowerCase());
  } catch (error) {
    /* ignore invalid URL */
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

/* ---------- Report a broken link or concern ---------- */
function contactEmailAddress() {
  const email = typeof config.contactEmail === "string" ? config.contactEmail.trim() : "";
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : "";
}

/* Opens a pre-filled mail to the contact email, or jumps to the privacy section if unset. */
function makeReportLink({ title, url, kind }) {
  const link = document.createElement("a");
  link.className = "report-link";
  const label = kind === "book" ? "⚑ Report a concern" : "⚑ Report broken link";
  link.textContent = label;
  const itemTitle = String(title || "Untitled").trim();
  link.setAttribute("aria-label", `${label.replace("⚑ ", "")}: ${itemTitle}`);
  const email = contactEmailAddress();
  if (email) {
    const subject = `Click Book report: ${itemTitle}`;
    const lines = [`Item: ${itemTitle}`];
    if (url) lines.push(kind === "book" ? `File: ${url}` : `Link: ${url}`);
    if (kind === "book") {
      lines.push(`Page: ${window.location.origin}${window.location.pathname}#shelf`);
    }
    lines.push("", "What is wrong? ");
    link.href = `mailto:${email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(
      lines.join("\n")
    )}`;
  } else {
    link.href = "#privacy";
  }
  return link;
}

/* ---------- Bookmarks ("Saved for Exams", client-side localStorage) ---------- */
const SAVED_BOOKS_KEY = "clickbook-saved-books";
const SAVED_LINKS_KEY = "clickbook-saved-links";
const savedOnlyToggle = document.getElementById("savedOnlyToggle");
const savedLinksToggle = document.getElementById("savedLinksToggle");
let savedOnly = false;
let savedLinksOnly = false;

function readSavedSet(key) {
  try {
    const parsed = JSON.parse(localStorage.getItem(key) || "[]");
    return new Set(Array.isArray(parsed) ? parsed.filter(Boolean).map(String) : []);
  } catch (error) {
    return new Set();
  }
}

function writeSavedSet(key, set) {
  try {
    localStorage.setItem(key, JSON.stringify([...set]));
  } catch (error) {
    /* ignore blocked storage */
  }
}

const savedBooks = readSavedSet(SAVED_BOOKS_KEY);
const savedLinks = readSavedSet(SAVED_LINKS_KEY);

function updateSavedCount() {
  if (!savedOnlyToggle) return;
  savedOnlyToggle.textContent = `Saved for exams (${savedBooks.size})`;
  savedOnlyToggle.setAttribute("aria-pressed", String(savedOnly));
  savedOnlyToggle.classList.toggle("active", savedOnly);
}

function updateSavedLinksCount() {
  if (!savedLinksToggle) return;
  savedLinksToggle.textContent = `Saved links (${savedLinks.size})`;
  savedLinksToggle.setAttribute("aria-pressed", String(savedLinksOnly));
  savedLinksToggle.classList.toggle("active", savedLinksOnly);
}

function bookSaveKey(book) {
  if (book && book.id) return String(book.id);
  return `sample:${String((book && book.title) || "").trim().toLowerCase()}`;
}

function makeSaveButton(key, storageSet, storageKey, labelSaved, labelUnsaved) {
  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "save-btn";
  const apply = () => {
    const isSaved = storageSet.has(key);
    btn.classList.toggle("is-saved", isSaved);
    btn.setAttribute("aria-pressed", String(isSaved));
    btn.textContent = isSaved ? labelSaved : labelUnsaved;
  };
  apply();
  btn.addEventListener("click", (event) => {
    event.preventDefault();
    event.stopPropagation();
    if (storageSet.has(key)) storageSet.delete(key);
    else storageSet.add(key);
    writeSavedSet(storageKey, storageSet);
    apply();
    if (storageKey === SAVED_BOOKS_KEY) {
      updateSavedCount();
      if (savedOnly) applyShelfSearch();
    } else if (storageKey === SAVED_LINKS_KEY) {
      updateSavedLinksCount();
      if (savedLinksOnly) renderLinks(allLinks, chosenStandard);
    }
  });
  return btn;
}

if (savedOnlyToggle) {
  updateSavedCount();
  savedOnlyToggle.addEventListener("click", () => {
    savedOnly = !savedOnly;
    updateSavedCount();
    applyShelfSearch();
  });
}

if (savedLinksToggle) {
  updateSavedLinksCount();
  savedLinksToggle.addEventListener("click", () => {
    savedLinksOnly = !savedLinksOnly;
    updateSavedLinksCount();
    renderLinks(allLinks, chosenStandard);
  });
}

function coverClass(book, index) {
  if (book.cover_color) return book.cover_color;
  return `cover-${(index % 4) + 1}`;
}

/* Sample shelf cards written in the page. They show when the desk has no book yet for that standard. */
const sampleShelves = {};
document.querySelectorAll("#shelfGrid .book[data-standard]").forEach((card) => {
  const std = card.dataset.standard;
  if (!sampleShelves[std]) sampleShelves[std] = [];
  sampleShelves[std].push(card.outerHTML);
});
const allSampleShelves = Object.values(sampleShelves).flat();

let allBooks = [];

/* Fallback cover: a clean book icon for EPUB books, and for a missing or broken cover image. */
function makeCoverFallback(book) {
  const wrap = document.createElement("div");
  wrap.className = "book-cover-fallback";

  const icon = document.createElement("span");
  icon.className = "book-cover-icon";
  icon.setAttribute("aria-hidden", "true");
  icon.innerHTML =
    '<svg viewBox="0 0 24 24" width="34" height="34" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">' +
    '<path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15H6.5A2.5 2.5 0 0 0 4 20.5Z"/>' +
    '<path d="M4 20.5A2.5 2.5 0 0 0 6.5 23H20v-5"/>' +
    '<path d="M8.5 7.5h7M8.5 11h5"/></svg>';

  const title = document.createElement("span");
  title.textContent = book.title;
  const standard = document.createElement("small");
  standard.textContent = book.standard;

  wrap.append(icon, title, standard);
  return wrap;
}

function renderBooks(books, noteText) {
  shelfGrid.innerHTML = "";
  books.forEach((book, index) => {
    const card = document.createElement("article");
    card.className = "book";
    card.dataset.bookId = String(book.id || "");
  card.dataset.saveKey = bookSaveKey(book);
    if (book.tags) card.dataset.tags = String(book.tags).toLowerCase();
    /* Tags and metadata drive the resource-type filter chips. */
    card.dataset.meta = [
      book.tags,
      book.note,
      book.source_name,
      book.license_note,
      book.source_url ? "official source" : "",
    ]
      .filter(Boolean)
      .join(" ")
      .toLowerCase();
    const cover = document.createElement("div");
    cover.className = `book-cover ${coverClass(book, index)}`;
    const coverUrl = book.cover_url ? safeBookUrl(book.cover_url) : null;

    if (coverUrl) {
      cover.classList.add("has-image");
      const img = document.createElement("img");
      img.className = "book-cover-img";
      img.src = coverUrl;
      img.alt = `Cover of ${book.title}`;
      img.loading = "lazy";
      img.decoding = "async";
      img.addEventListener("error", () => {
        cover.classList.remove("has-image");
        cover.replaceChildren(makeCoverFallback(book));
      });
      cover.append(img);
    } else {
      cover.append(makeCoverFallback(book));
    }

    const heading = document.createElement("h3");
    heading.textContent = book.title;

    const note = document.createElement("p");
    /* Show the class and the subject line, for example "Standard 10 · Geography". */
    note.textContent = [book.standard, book.note].filter(Boolean).join(" · ");

    card.append(cover, heading, note);

    /* Optional PDF metadata strip (page count, file size, chapter count, scanned notice). */
    const metaBadges = [];
    if (book.page_count) metaBadges.push(`${book.page_count} pages`);
    if (book.file_size_bytes) {
      const mb = book.file_size_bytes / (1024 * 1024);
      metaBadges.push(mb >= 1 ? `${mb.toFixed(1)} MB` : `${Math.max(1, Math.round(book.file_size_bytes / 1024))} KB`);
    }
    if (Array.isArray(book.chapters) && book.chapters.length) {
      metaBadges.push(`${book.chapters.length} ch`);
    }
    if (book.has_text_layer === false) metaBadges.push("Scanned PDF");
    if (metaBadges.length) {
      const metaEl = document.createElement("p");
      metaEl.className = "book-meta-line";
      metaEl.textContent = metaBadges.join(" · ");
      card.append(metaEl);
    }

    /* Optional permission/source badge (e.g. "Original Notes", "CC-BY 4.0", "OpenStax"). */
    const badgeParts = [book.source_name, book.license_note].filter(Boolean);
    if (badgeParts.length) {
      const sourceHref = book.source_url ? safeUrl(book.source_url) : null;
      const badge = document.createElement(sourceHref ? "a" : "span");
      badge.className = "book-source-badge";
      badge.textContent = badgeParts.join(" · ");
      if (sourceHref) {
        badge.href = sourceHref;
        badge.target = "_blank";
        badge.rel = "noopener noreferrer";
      }
      card.append(badge);
    }

    const fileHref = book.file_url ? safeBookUrl(book.file_url) : null;
    const officialHref = !fileHref && book.source_url ? safeUrl(book.source_url) : null;
    const actions = document.createElement("div");
    actions.className = "book-actions-row";
    actions.append(
      makeAskAiButton(),
      makeSaveButton(bookSaveKey(book), savedBooks, SAVED_BOOKS_KEY, "★ Saved", "☆ Save")
    );
    if (fileHref && /\.pdf(?:[?#]|$)/i.test(fileHref) && "caches" in window) {
      actions.append(makeSaveOfflineButton(fileHref, book.title));
    }
    actions.append(makeReportLink({ title: book.title, url: fileHref, kind: "book" }));
    card.append(actions);

    if (fileHref) {
      const link = document.createElement("a");
      link.className = "book-link";
      link.href = fileHref;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      link.textContent = "Open book";
      if (/\.pdf(?:[?#]|$)/i.test(fileHref) || /\.epub(?:[?#]|$)/i.test(fileHref)) {
        link.addEventListener("click", (event) => {
          if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
          event.preventDefault();
          openBookReader({ ...book, file_url: fileHref }, link);
        });
      }
      card.append(link);
    } else if (officialHref) {
      const link = document.createElement("a");
      link.className = "book-link";
      link.href = officialHref;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      link.textContent = "Open official source ↗";
      card.append(link);
    }

    shelfGrid.append(card);
  });

  shelfBaseNote = noteText;
  shelfNote.textContent = noteText;
  document.dispatchEvent(new CustomEvent("clickbook:books", { detail: { books: allBooks } }));
}

/* Dynamic Subject dropdown populated from loaded books. */
function populateSubjectOptions() {
  if (!shelfSubject) return;
  const current = shelfSubject.value;
  const seen = new Set();
  const subjects = [];
  allBooks.forEach((book) => {
    const raw = String(book.note || "").trim();
    if (!raw) return;
    const key = raw.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      subjects.push(raw);
    }
  });
  subjects.sort((a, b) => a.localeCompare(b));
  const defaultOpt = document.createElement("option");
  defaultOpt.value = "";
  defaultOpt.textContent = "Any subject";
  const opts = subjects.map((subj) => {
    const opt = document.createElement("option");
    opt.value = subj.toLowerCase();
    opt.textContent = subj;
    return opt;
  });
  shelfSubject.replaceChildren(defaultOpt, ...opts);
  if (seen.has(current)) shelfSubject.value = current;
}

function sortBooksList(books) {
  const mode = shelfSort ? shelfSort.value : "newest";
  const copy = [...books];
  if (mode === "title") {
    copy.sort((a, b) => String(a.title || "").localeCompare(String(b.title || "")));
  } else if (mode === "standard") {
    const rank = (s) => {
      const idx = STANDARDS.indexOf(s);
      return idx === -1 ? 999 : idx;
    };
    copy.sort((a, b) => rank(a.standard) - rank(b.standard) || String(a.title || "").localeCompare(String(b.title || "")));
  }
  return copy;
}

function renderShelfBase(standard) {
  if (db && !booksLoaded) {
    shelfGrid.innerHTML = "";
    const loading = document.createElement("p");
    loading.className = "shelf-empty shelf-loading";
    loading.textContent = "Loading books for your class…";
    shelfGrid.append(loading);
    shelfBaseNote = "Loading the shelf…";
    shelfNote.textContent = shelfBaseNote;
    return;
  }

  const subjectVal = shelfSubject ? shelfSubject.value.trim().toLowerCase() : "";

  if (!standard) {
    if (allBooks.length) {
      const list = sortBooksList(
        allBooks.filter((book) => !subjectVal || String(book.note || "").trim().toLowerCase() === subjectVal)
      );
      if (list.length) {
        renderBooks(
          list,
          subjectVal
            ? `Showing ${list.length} book${list.length === 1 ? "" : "s"} for that subject.`
            : "These books come from the librarian desk. Pick your standard to see only your class."
        );
      } else {
        shelfGrid.innerHTML = "";
        const empty = document.createElement("p");
        empty.className = "shelf-empty";
        empty.textContent = "No books match that subject yet.";
        shelfGrid.append(empty);
        shelfBaseNote = "No books match that subject yet.";
        shelfNote.textContent = shelfBaseNote;
      }
    } else {
      shelfGrid.innerHTML = allSampleShelves.join("");
      shelfBaseNote = "Showing the sample shelf. Pick your standard to see books for your class.";
      shelfNote.textContent = shelfBaseNote;
    }
    return;
  }

  const target = normalizeStandard(standard);
  const mine = sortBooksList(
    allBooks.filter(
      (book) =>
        normalizeStandard(book.standard) === target &&
        (!subjectVal || String(book.note || "").trim().toLowerCase() === subjectVal)
    )
  );
  if (mine.length) {
    renderBooks(
      mine,
      subjectVal
        ? `Showing ${mine.length} book${mine.length === 1 ? "" : "s"} for ${standard}.`
        : `Showing books for ${standard}.`
    );
    return;
  }

  if (subjectVal) {
    const empty = document.createElement("p");
    empty.className = "shelf-empty";
    empty.textContent = `No books match that subject for ${standard} yet.`;
    shelfGrid.innerHTML = "";
    shelfGrid.append(empty);
    shelfBaseNote = `No books match that subject for ${standard}.`;
    shelfNote.textContent = shelfBaseNote;
    return;
  }

  if (sampleShelves[standard]) {
    shelfGrid.innerHTML = sampleShelves[standard].join("");
    shelfBaseNote = `Showing sample books for ${standard}. Real books will appear here when the librarian adds them.`;
    shelfNote.textContent = shelfBaseNote;
    return;
  }

  const empty = document.createElement("p");
  empty.className = "shelf-empty";
  empty.textContent =
    `No books for ${standard} yet. Send a request below and the librarian desk will add your book.`;
  shelfGrid.innerHTML = "";
  shelfGrid.append(empty);
  shelfBaseNote = "Books are added by the librarian desk.";
  shelfNote.textContent = shelfBaseNote;
}

/* Resource-type filter chips: Textbook, Notes, Practical/Lab, Question Bank, Official Link. */
const shelfTypeChips = document.getElementById("shelfTypeChips");
let shelfType = "";

function bookMatchesType(meta, type) {
  if (!type) return true;
  const text = String(meta || "").toLowerCase();
  if (type === "textbook") return /textbook|text book/.test(text);
  if (type === "notes") return /note/.test(text);
  if (type === "practical/lab") return /practical|\blab\b/.test(text);
  if (type === "question bank") return /question\s*bank|question|pyq/.test(text);
  if (type === "official link") return /official|\blink\b|source/.test(text);
  return true;
}

if (shelfTypeChips) {
  const chipButtons = [...shelfTypeChips.querySelectorAll("[data-shelf-type]")];
  chipButtons.forEach((chip) => {
    chip.addEventListener("click", () => {
      shelfType = chip.dataset.shelfType || "";
      chipButtons.forEach((item) => {
        const active = item === chip;
        item.classList.toggle("active", active);
        item.setAttribute("aria-pressed", String(active));
      });
      applyShelfSearch();
    });
  });
}

/* Live search, saved-only and type filters: hide book cards that do not match. */
function applyShelfSearch() {
  const raw = shelfSearch ? shelfSearch.value.trim() : "";
  const query = raw.toLowerCase();
  const cards = [...shelfGrid.querySelectorAll(".book")];
  let shown = 0;

  cards.forEach((card) => {
    const haystack = `${card.textContent} ${card.dataset.tags || ""}`.toLowerCase();
    const matchesQuery = !query || haystack.includes(query);
    const matchesType = bookMatchesType(card.dataset.meta || haystack, shelfType);
    const saveKey = card.dataset.saveKey || `sample:${(card.querySelector("h3")?.textContent || "").trim().toLowerCase()}`;
    const matchesSaved = !savedOnly || savedBooks.has(saveKey);
    const match = matchesQuery && matchesSaved && matchesType;
    card.hidden = !match;
    if (match) shown += 1;
  });

  let empty = document.getElementById("shelfNoResults");
  if ((query || savedOnly || shelfType) && cards.length && shown === 0) {
    if (!empty) {
      empty = document.createElement("p");
      empty.id = "shelfNoResults";
      empty.className = "shelf-empty";
      shelfGrid.append(empty);
    }
    if (query) {
      empty.textContent = "";
      empty.append(document.createTextNode("No books found — "));
      const reqLink = document.createElement("a");
      reqLink.href = "#request";
      reqLink.textContent = "request it below!";
      empty.append(reqLink);
    } else if (savedOnly && !shelfType) {
      empty.textContent = "No saved books yet. Tap ☆ Save on any book to pin it for exams!";
    } else {
      empty.textContent = "No books of this type yet.";
    }
    if (shelfNote) {
      shelfNote.textContent = query
        ? `No books match “${raw}”.`
        : savedOnly && !shelfType
          ? "Showing saved books only."
          : "Showing books for the selected filters only.";
    }
  } else {
    if (empty) empty.remove();
    if (shelfNote && shelfBaseNote) {
      if (query) shelfNote.textContent = `Showing ${shown} match${shown === 1 ? "" : "es"} for “${raw}”.`;
      else if (savedOnly && shelfType) shelfNote.textContent = `Showing saved books (${shown}).`;
      else if (savedOnly) shelfNote.textContent = "Showing saved books only.";
      else if (shelfType) shelfNote.textContent = `Showing ${shown} book${shown === 1 ? "" : "s"} for the selected type.`;
      else shelfNote.textContent = shelfBaseNote;
    }
  }
}

/* Sample shelf cards get Ask AI and Save buttons too. */
function addAskAiButtons() {
  shelfGrid.querySelectorAll(".book").forEach((card) => {
    const title = (card.querySelector("h3")?.textContent || "").trim();
    if (!card.dataset.saveKey) card.dataset.saveKey = `sample:${title.toLowerCase()}`;
    if (!card.dataset.meta) card.dataset.meta = (card.textContent || "").toLowerCase();
    if (!card.querySelector(".book-ai")) {
      const actions = document.createElement("div");
      actions.className = "book-actions-row";
      actions.append(
        makeAskAiButton(),
        makeSaveButton(card.dataset.saveKey, savedBooks, SAVED_BOOKS_KEY, "★ Saved", "☆ Save"),
        makeReportLink({ title, url: null, kind: "book" })
      );
      card.append(actions);
    }
  });
}

function renderShelf(standard) {
  renderShelfBase(standard);
  addAskAiButtons();
  applyShelfSearch();
}

async function loadBooks() {
  if (!db) {
    booksLoaded = true;
    renderShelf(chosenStandard);
    return;
  }

  let { data, error } = await db
    .from("books")
    .select(
      "id, title, standard, note, cover_color, file_url, cover_url, tags, source_name, source_url, license_note, page_count, file_size_bytes, has_text_layer, chapters"
    )
    .order("created_at", { ascending: false });

  if (error) {
    ({ data, error } = await db
      .from("books")
      .select(
        "id, title, standard, note, cover_color, file_url, cover_url, tags, source_name, source_url, license_note"
      )
      .order("created_at", { ascending: false }));
  }

  /* Fallback if source/license columns haven't been added to the live database yet. */
  if (error) {
    ({ data, error } = await db
      .from("books")
      .select("id, title, standard, note, cover_color, file_url, cover_url, tags")
      .order("created_at", { ascending: false }));
  }

  booksLoaded = true;
  if (error) {
    renderShelf(shelfFilter ? shelfFilter.value : chosenStandard);
    shelfNote.textContent = "The shelf could not load right now.";
    return;
  }

  allBooks = data || [];
  populateSubjectOptions();
  renderShelf(shelfFilter ? shelfFilter.value : chosenStandard);
  document.dispatchEvent(new CustomEvent("clickbook:books", { detail: { books: allBooks } }));
}

renderShelf(chosenStandard);
loadBooks();

/* ---------- Learn and play links ---------- */
const studyGrid = document.getElementById("studyGrid");
const gameGrid = document.getElementById("gameGrid");

function hideLinkGroups() {
  [studyGrid, gameGrid].forEach((grid) => {
    if (grid) grid.hidden = true;
  });
  document.querySelectorAll("[data-link-title]").forEach((title) => {
    title.hidden = true;
  });
}

function renderLinks(links, standard) {
  const grids = { study: studyGrid, game: gameGrid };
  const groups = { study: [], game: [] };

  if (!standard) {
    hideLinkGroups();
    if (linkStandardNote) {
      linkStandardNote.textContent =
        "Pick your standard at the top of the page to see study links and games for your class.";
    }
    return;
  }

  if (db && !linksLoaded) {
    hideLinkGroups();
    if (linkStandardNote) {
      linkStandardNote.textContent = `Loading study links and games for ${standard}…`;
    }
    return;
  }

  links.forEach((link) => {
    const href = safeUrl(link.url);
    if (!href || !groups[link.category]) return;
    /* A link can cover many standards. No standards means every standard. */
    const linkStandards =
      Array.isArray(link.standards) && link.standards.length
        ? link.standards.filter(Boolean)
        : link.standard
          ? [link.standard]
          : [];
    const target = normalizeStandard(standard);
    if (
      linkStandards.length &&
      !linkStandards.some((item) => normalizeStandard(item) === target)
    ) {
      return;
    }
    const saveKey = link.id ? String(link.id) : `url:${href}`;
    if (savedLinksOnly && !savedLinks.has(saveKey)) return;
    groups[link.category].push({ ...link, href, saveKey });
  });

  updateLinkHeadings();

  Object.entries(grids).forEach(([category, grid]) => {
    if (!grid) return;
    const title = document.querySelector(`[data-link-title="${category}"]`);
    grid.innerHTML = "";

    groups[category].forEach((link) => {
      const item = document.createElement("div");
      item.className = "link-item";

      const card = document.createElement("div");
      card.className = "link-card";

      const topRow = document.createElement("div");
      topRow.className = "link-card-top";
      const tag = document.createElement("span");
      tag.className = "link-tag";
      tag.textContent = link.tag || (category === "study" ? "Study" : "Game");
      const saveBtn = makeSaveButton(link.saveKey, savedLinks, SAVED_LINKS_KEY, "★", "☆");
      saveBtn.classList.add("link-save-btn");
      saveBtn.setAttribute("aria-label", `Save ${link.title}`);
      topRow.append(tag, saveBtn);

      const anchor = document.createElement("a");
      anchor.className = "link-card-anchor";
      anchor.href = link.href;
      anchor.target = "_blank";
      anchor.rel = "noopener noreferrer";

      const name = document.createElement("strong");
      name.textContent = link.title;

      const about = document.createElement("span");
      about.textContent = link.description || "";

      anchor.append(name, about);
      card.append(topRow, anchor);
      item.append(card, makeReportLink({ title: link.title, url: link.href, kind: "link" }));
      grid.append(item);
    });

    const empty = groups[category].length === 0;
    grid.hidden = empty;
    if (title) title.hidden = empty;
  });

  if (linkStandardNote) {
    if (groups.study.length || groups.game.length) {
      linkStandardNote.textContent = savedLinksOnly
        ? `Showing saved links for ${standard} only.`
        : `Showing links for ${standard}. Games are optional: take a short break if you want one.`;
    } else if (savedLinksOnly) {
      linkStandardNote.textContent =
        "No saved links yet. Tap ☆ on any study link or game to save it here.";
    } else {
      linkStandardNote.textContent =
        `No links for ${standard} yet. The librarian can add them from the desk.`;
    }
  }
}

async function loadLinks() {
  if (!db) {
    linksLoaded = true;
    renderLinks([], chosenStandard);
    return;
  }

  const { data, error } = await db
    .from("links")
    .select("id, title, url, tag, description, category, standard, standards")
    .order("created_at", { ascending: true });

  linksLoaded = true;
  if (error || !data) {
    /* If the table is not ready, the sample cards in the page stay for Standard 6 only. */
    if (chosenStandard === "Standard 6") {
      [studyGrid, gameGrid].forEach((grid) => {
        if (grid) grid.hidden = false;
      });
      document.querySelectorAll("[data-link-title]").forEach((title) => {
        title.hidden = false;
      });
      updateLinkHeadings();
      if (linkStandardNote) {
        linkStandardNote.textContent =
          "Links could not load right now. Showing sample links for Standard 6.";
      }
      return;
    }
    hideLinkGroups();
    if (linkStandardNote) {
      linkStandardNote.textContent = chosenStandard
        ? "Links could not load right now. Please try again later."
        : "Pick your standard at the top of the page to see study links and games for your class.";
    }
    return;
  }
  allLinks = data;
  renderLinks(allLinks, chosenStandard);
  document.dispatchEvent(new CustomEvent("clickbook:links", { detail: { links: allLinks } }));
}

loadLinks();

/* ---------- Live hero stats ---------- */
/* The counts come from the public_stats() database function.
   It returns numbers only: anon users cannot read the requests table. */
async function updateLiveStats() {
  if (!db) return;
  try {
    const { data, error } = await db.rpc("public_stats");
    if (error || !data) return;
    const booksStat = document.getElementById("stat-books-count");
    const reqStat = document.getElementById("stat-requests-count");
    if (booksStat && data.book_count !== null) booksStat.textContent = `${data.book_count}`;
    if (reqStat && data.request_count !== null) {
      /* Show "0" without a plus when there are no requests yet. */
      reqStat.textContent = data.request_count > 0 ? `${data.request_count}+` : "0";
    }
  } catch (error) {
    /* keep the dash if the count fails */
  }
}

updateLiveStats();

/* Refresh the stats at once, and tell other open tabs (like the desk) to refresh. */
const statsChannel =
  typeof BroadcastChannel === "function" ? new BroadcastChannel("click-book-stats") : null;

function refreshStatsEverywhere() {
  updateLiveStats();
  if (statsChannel) statsChannel.postMessage("refresh");
  try {
    localStorage.setItem("click-book-stats", String(Date.now()));
  } catch (error) {
    /* ignore blocked storage */
  }
}

if (statsChannel) statsChannel.onmessage = () => updateLiveStats();
window.addEventListener("storage", (event) => {
  if (event.key === "click-book-stats") updateLiveStats();
});
document.addEventListener("visibilitychange", () => {
  if (!document.hidden) updateLiveStats();
});

/* ---------- Request form ---------- */
const messages = {
  name: "Please write your full name.",
  standard: "Please select your standard.",
  purpose: "Please select a purpose.",
  contact: "Please write an email address or phone number so we can reply.",
};

function setError(field, message) {
  const box = form.querySelector(`[data-error-for="${field}"]`);
  const wrap = box.closest(".field, .captcha-field");
  wrap.classList.toggle("invalid", Boolean(message));
  box.textContent = message || "";
  return !message;
}

function validate(field) {
  const value = document.getElementById(field).value.trim();
  return setError(field, value ? "" : messages[field]);
}

/* ---------- Cloudflare Turnstile (CAPTCHA) ---------- */
function setCaptchaError(message) {
  if (!captchaError) return;
  captchaError.textContent = message || "";
  const wrap = captchaError.closest(".field");
  if (wrap) wrap.classList.toggle("invalid", Boolean(message));
}

function resetCaptcha() {
  turnstileToken = "";
  if (window.turnstile && turnstileWidgetId !== null) {
    try {
      window.turnstile.reset(turnstileWidgetId);
    } catch (error) {
      /* widget may not be ready */
    }
  }
}

function renderTurnstile() {
  if (!turnstileBox) return;
  const siteKey = config.turnstileSiteKey || "";
  if (!siteKey || siteKey === "YOUR_TURNSTILE_SITE_KEY") {
    if (turnstileHint) turnstileHint.hidden = true;
    setCaptchaError("The security check is not set up yet. Please try again later.");
    return;
  }
  if (!window.turnstile || typeof window.turnstile.render !== "function") {
    /* Script is still loading; show a gentle hint if slow or blocked. */
    turnstileAttempts += 1;
    if (turnstileHint && turnstileAttempts >= 20) {
      turnstileHint.textContent =
        "Security check is slow or blocked. Disable ad-blockers for this site or reload the page.";
    }
    if (turnstileAttempts < 60) setTimeout(renderTurnstile, 300);
    return;
  }
  if (turnstileHint) turnstileHint.hidden = true;
  turnstileWidgetId = window.turnstile.render(turnstileBox, {
    sitekey: siteKey,
    theme: "auto",
    callback: (token) => {
      turnstileToken = token;
      setCaptchaError("");
      if (turnstileHint) turnstileHint.hidden = true;
    },
    "expired-callback": () => {
      turnstileToken = "";
      setCaptchaError("The security check expired. Please check the box again.");
    },
    "error-callback": () => {
      turnstileToken = "";
      setCaptchaError("The security check failed. Please try again.");
    },
  });
}

renderTurnstile();

["name", "standard", "purpose", "contact"].forEach((field) => {
  const input = document.getElementById(field);
  input.addEventListener("blur", () => validate(field));
  input.addEventListener("input", () => {
    if (input.value.trim()) setError(field, "");
  });
});

function showSuccess(name, standard, purpose, book, contact, saved) {
  const bookLine = book
    ? `We will look for “${book}”.`
    : "We will match the required book for your standard.";

  successText.textContent =
    `Thank you, ${name}. Your request for ${standard} (${purpose.toLowerCase()}) is noted. ` +
    bookLine +
    (saved
      ? ` The librarian desk will reply to ${contact} within two working days.`
      : " Demo mode: this request was not sent because the backend is not connected yet.");

  success.hidden = false;
  form.scrollIntoView({ behavior: "smooth", block: "center" });
}

form.addEventListener("submit", async (event) => {
  event.preventDefault();

  const fields = ["name", "standard", "purpose", "contact"];
  const valid = fields.map(validate).every(Boolean);

  if (!valid) {
    form.querySelector(".invalid input, .invalid select")?.focus();
    return;
  }

  if (!turnstileToken) {
    setCaptchaError("Please complete the security check before sending.");
    return;
  }

  const name = document.getElementById("name").value.trim();
  const standard = document.getElementById("standard").value;
  const purpose = document.getElementById("purpose").value;
  const contact = document.getElementById("contact").value.trim();
  if (contact.length < 5 || contact.length > 120) {
    setError("contact", "Please write a valid email address or phone number.");
    document.getElementById("contact").focus();
    return;
  }
  const book = document.getElementById("book").value.trim();

  submitButton.disabled = true;
  submitButton.textContent = "Sending…";

  let saved = false;

  if (db) {
    /* Submit through the `request-book` Edge Function so Turnstile is verified server-side. */
    const { data, error } = await db.functions.invoke("request-book", {
      body: {
        name,
        standard,
        purpose,
        contact,
        book_title: book || null,
        turnstileToken,
      },
    });

    if (error || !data || data.ok !== true) {
      let msg = "Please try again in a moment.";
      if (data && typeof data.error === "string") msg = data.error;
      else if (error && error.message) msg = error.message;
      successText.textContent = `We could not save your request. ${msg}`;
      success.hidden = false;
      submitButton.disabled = false;
      submitButton.textContent = "Submit request";
      resetCaptcha();
      return;
    }
    saved = true;
  }

  form.reset();
  form.querySelectorAll(".error").forEach((box) => (box.textContent = ""));
  submitButton.disabled = false;
  submitButton.textContent = "Submit request";
  resetCaptcha();
  /* The form reset clears the select; keep the class the student picked. */
  if (formStandard && chosenStandard) formStandard.value = chosenStandard;
  showSuccess(name, standard, purpose, book, contact, saved);
  if (saved) refreshStatsEverywhere();
});

/* ---------- One standard picker for the whole page ---------- */
function applyStandard(standard) {
  chosenStandard = standard || "";
  if (yourStandard && yourStandard.value !== chosenStandard) yourStandard.value = chosenStandard;
  if (formStandard && chosenStandard && formStandard.value !== chosenStandard) {
    formStandard.value = chosenStandard;
  }
  try {
    if (chosenStandard) localStorage.setItem(STANDARD_KEY, chosenStandard);
    else localStorage.removeItem(STANDARD_KEY);
  } catch (error) {
    /* ignore blocked storage */
  }
  if (standardBarNote) {
    standardBarNote.textContent = chosenStandard
      ? `Showing ${chosenStandard} only: books, request form and Learn & play.`
      : "Pick your class once. The shelf, the request form and Learn & play will show only your class.";
  }
  if (shelfFilter) shelfFilter.value = chosenStandard;
  renderShelf(chosenStandard);
  renderLinks(allLinks, chosenStandard);
}

if (shelfSearch) {
  shelfSearch.addEventListener("input", applyShelfSearch);
}

if (shelfFilter) {
  shelfFilter.addEventListener("change", () => {
    if (shelfFilter.value) applyStandard(shelfFilter.value);
    else renderShelf("");
  });
}

if (shelfSubject) {
  shelfSubject.addEventListener("change", () => {
    renderShelf(shelfFilter ? shelfFilter.value : chosenStandard);
  });
}

if (shelfSort) {
  shelfSort.addEventListener("change", () => {
    renderShelf(shelfFilter ? shelfFilter.value : chosenStandard);
  });
}

if (yourStandard) {
  yourStandard.addEventListener("change", () => applyStandard(yourStandard.value));
}

if (formStandard) {
  formStandard.addEventListener("change", () => {
    if (formStandard.value) applyStandard(formStandard.value);
  });
}

if (yourStandard) yourStandard.value = chosenStandard;
applyStandard(chosenStandard);

/* ---------- Book reader modal (PDF) ---------- */
const readerModal = document.getElementById("reader-modal");
const readerTitle = document.getElementById("reader-title");
const readerDownload = document.getElementById("reader-download");
const readerDirect = document.getElementById("reader-direct");
const readerFallbackBar = document.getElementById("readerFallbackBar");
const readerIframe = document.getElementById("reader-iframe");
const readerEpubView = document.getElementById("reader-epub-view");
const readerEpubTitle = document.getElementById("reader-epub-title");
const readerEpubMeta = document.getElementById("reader-epub-meta");
const readerEpubDownload = document.getElementById("reader-epub-download");
const readerClose = document.getElementById("close-reader");
const readerTocToggle = document.getElementById("reader-toc-toggle");
const readerTocPanel = document.getElementById("readerTocPanel");
let readerLastFocus = null;
let activeReaderBook = null;
let activeReaderUrl = "";
if (readerModal) readerModal.setAttribute("inert", "");

function renderReaderToc(book, url) {
  if (!readerTocPanel || !readerTocToggle) return;
  const chapters = book && Array.isArray(book.chapters)
    ? book.chapters.filter((ch) => ch && ch.title && Number(ch.page) >= 1)
    : [];
  if (!chapters.length) {
    readerTocToggle.hidden = true;
    readerTocToggle.setAttribute("aria-expanded", "false");
    readerTocPanel.hidden = true;
    readerTocPanel.replaceChildren();
    return;
  }
  readerTocToggle.hidden = false;
  readerTocToggle.setAttribute("aria-expanded", "false");
  readerTocToggle.textContent = `📑 Chapters (${chapters.length})`;
  readerTocPanel.hidden = true;

  const heading = document.createElement("div");
  heading.className = "reader-toc-head";
  heading.textContent = "Jump to chapter";
  const items = chapters.map((ch) => {
    const row = document.createElement("div");
    row.className = "reader-toc-row";
    const jumpBtn = document.createElement("button");
    jumpBtn.type = "button";
    jumpBtn.className = "reader-toc-jump";
    jumpBtn.textContent = `${ch.title}`;
    const pg = document.createElement("small");
    pg.textContent = `p. ${ch.page}`;
    jumpBtn.append(pg);
    jumpBtn.addEventListener("click", () => {
      if (readerIframe && url) {
        readerIframe.src = `${url}#page=${Number(ch.page)}`;
      }
      if (window.innerWidth <= 760) {
        readerTocPanel.hidden = true;
        readerTocToggle.setAttribute("aria-expanded", "false");
      }
    });

    const aiBtn = document.createElement("button");
    aiBtn.type = "button";
    aiBtn.className = "reader-toc-ai";
    aiBtn.title = `Ask AI about ${ch.title}`;
    aiBtn.textContent = "✨";
    aiBtn.addEventListener("click", () => {
      const meta = [book.standard, book.note].filter(Boolean).join(" · ");
      openAiDrawer(book.title, meta, { chapter: String(ch.title).trim(), autoAction: "question_bank" });
    });

    row.append(jumpBtn, aiBtn);
    return row;
  });

  readerTocPanel.replaceChildren(heading, ...items);
}

if (readerTocToggle && readerTocPanel) {
  readerTocToggle.addEventListener("click", () => {
    const show = readerTocPanel.hidden;
    readerTocPanel.hidden = !show;
    readerTocToggle.setAttribute("aria-expanded", String(show));
  });
}

document.querySelectorAll("[data-reader-ai]").forEach((btn) => {
  btn.addEventListener("click", () => {
    if (!activeReaderBook) return;
    const action = btn.dataset.readerAi;
    const meta = [activeReaderBook.standard, activeReaderBook.note].filter(Boolean).join(" · ");
    openAiDrawer(activeReaderBook.title, meta, { autoAction: action });
  });
});

function openBookReader(book, opener) {
  if (!readerModal || !book) return;
  const url = safeBookUrl(book.file_url);
  if (!url) {
    if (shelfNote) shelfNote.textContent = "This book link is not from an approved source.";
    return;
  }
  activeReaderBook = book;
  activeReaderUrl = url;
  const isEpub = /\.epub(?:[?#]|$)/i.test(url);
  readerLastFocus = opener || document.activeElement;
  readerTitle.textContent = `${book.title} (${book.standard})`;
  readerDownload.href = url;
  readerDownload.textContent = isEpub ? "Download EPUB ↗" : "Download PDF ↗";
  if (readerDirect) readerDirect.href = url;

  if (isEpub) {
    if (readerIframe) {
      readerIframe.src = "";
      readerIframe.hidden = true;
    }
    if (readerFallbackBar) readerFallbackBar.hidden = true;
    if (readerTocToggle) readerTocToggle.hidden = true;
    if (readerTocPanel) readerTocPanel.hidden = true;
    if (readerEpubView) readerEpubView.hidden = false;
    if (readerEpubTitle) readerEpubTitle.textContent = book.title;
    if (readerEpubMeta) {
      readerEpubMeta.textContent =
        `${book.standard}${book.note ? " · " + book.note : ""} — Download or open this EPUB in your preferred e-reader app (Google Play Books, Apple Books, ReadEra, or Lithium).`;
    }
    if (readerEpubDownload) readerEpubDownload.href = url;
  } else {
    renderReaderToc(book, url);
    if (readerEpubView) readerEpubView.hidden = true;
    if (readerFallbackBar) readerFallbackBar.hidden = false;
    if (readerIframe) {
      readerIframe.hidden = false;
      readerIframe.src = url;
    }
  }

  readerModal.classList.remove("hidden");
  readerModal.removeAttribute("inert");
  document.body.classList.add("reader-open");
  setTimeout(() => readerClose && readerClose.focus(), 50);
  document.dispatchEvent(new CustomEvent("clickbook:action", { detail: { action: "read_book", book } }));
}

function closeReader() {
  if (!readerModal || readerModal.classList.contains("hidden")) return;
  if (readerModal.contains(document.activeElement)) {
    if (readerLastFocus && document.contains(readerLastFocus)) readerLastFocus.focus();
    else document.activeElement.blur();
  }
  readerModal.classList.add("hidden");
  readerModal.setAttribute("inert", "");
  readerIframe.src = "";
  readerDownload.href = "#";
  document.body.classList.remove("reader-open");
  readerLastFocus = null;
}

if (readerClose) readerClose.addEventListener("click", closeReader);
if (readerModal) {
  readerModal.addEventListener("click", (event) => {
    if (event.target === readerModal) closeReader();
  });
}
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && readerModal && !readerModal.classList.contains("hidden")) {
    closeReader();
  }
});

/* ---------- AI study companion drawer ---------- */
const aiDrawer = document.getElementById("ai-tutor-drawer");
const aiBackdrop = document.getElementById("ai-drawer-backdrop");
const aiBookTitle = document.getElementById("ai-book-title");
const aiBookMeta = document.getElementById("ai-book-meta");
const aiChatFeed = document.getElementById("ai-chat-feed");
const aiChatForm = document.getElementById("ai-chat-form");
const aiUserInput = document.getElementById("ai-user-input");
const aiClose = document.getElementById("close-ai-drawer");
const aiClearChat = document.getElementById("clear-ai-chat");
const aiLangSelect = document.getElementById("aiLangSelect");
const aiBookSelect = document.getElementById("aiBookSelect");
const aiSmartChip = document.getElementById("aiSmartChip");
const aiSecondChip = document.getElementById("aiSecondChip");
const aiChapterPill = document.getElementById("aiChapterPill");
const aiChapterText = document.getElementById("aiChapterText");
const aiChapterClear = document.getElementById("aiChapterClear");
const aiMissedChip = document.getElementById("aiMissedChip");
const printSheetMount = document.getElementById("printSheetMount");
const AI_LANG_KEY = "clickbook-ai-lang";
const MISSED_QS_KEY = "clickbook-missed-questions";
let aiBusy = false;
let aiLastFocus = null;
let aiLang = "en";
let aiChapter = "";
let aiBook = { title: "", meta: "", standard: "", subject: "" };
if (aiDrawer) aiDrawer.setAttribute("inert", "");
let aiHistory = [];

try {
  const savedLang = localStorage.getItem(AI_LANG_KEY);
  if (savedLang && ["en", "hinglish", "hi", "mr"].includes(savedLang)) aiLang = savedLang;
} catch {
  /* ignore */
}
if (aiLangSelect) {
  aiLangSelect.value = aiLang;
  aiLangSelect.addEventListener("change", () => {
    aiLang = aiLangSelect.value || "en";
    try { localStorage.setItem(AI_LANG_KEY, aiLang); } catch { /* ignore */ }
  });
}

function updateChapterPill() {
  if (!aiChapterPill || !aiChapterText) return;
  if (aiChapter) {
    aiChapterText.textContent = `Ch: ${aiChapter}`;
    aiChapterPill.hidden = false;
  } else {
    aiChapterText.textContent = "";
    aiChapterPill.hidden = true;
  }
}

if (aiChapterClear) {
  aiChapterClear.addEventListener("click", () => {
    aiChapter = "";
    updateChapterPill();
  });
}

/* Classify book subject so Geography/History/Languages never get "Key Formulas" or numericals. */
function getSubjectKind(title, subject) {
  const txt = `${title || ""} ${subject || ""}`.toLowerCase();
  if (/geograph|history|civics|political|sociolog|psychology/.test(txt)) return "social";
  if (/english|hindi|marathi|sanskrit|kumarbharati|aksharbharati|lokbharati|literature|grammar|urdu|gujarati|tamil/.test(txt)) {
    return "language";
  }
  if (/math|algebra|geometry|calculus|physic|chemistr|science|biology|computer|coding|java|sql|python|stat|account|econom/.test(txt)) {
    return "stem";
  }
  return "general";
}

function updateSmartChip() {
  const kind = getSubjectKind(aiBook.title, aiBook.subject);
  if (aiSmartChip) {
    if (kind === "social") {
      aiSmartChip.textContent = "🗺️ Key Concepts & Maps";
      aiSmartChip.dataset.prompt =
        "Summarize the most important concepts, definitions, map/diagram topics, and reasoning points for this subject for board exams. Do NOT include numerical calculations or math formulas.";
    } else if (kind === "language") {
      aiSmartChip.textContent = "✍️ Grammar & Writing";
      aiSmartChip.dataset.prompt =
        "Summarize the most important grammar rules, writing-skill formats, and literary concepts for this subject for board exams. Do NOT include numerical problems or math formulas.";
    } else if (kind === "stem") {
      aiSmartChip.textContent = "📐 Key Formulas";
      aiSmartChip.dataset.prompt =
        "Summarize the most important formulas, laws, and theorems for this subject for board exams.";
    } else {
      aiSmartChip.textContent = "📝 Key Points";
      aiSmartChip.dataset.prompt =
        "Summarize the most important concepts, definitions, and exam tips for this subject.";
    }
  }
  if (aiSecondChip) {
    if (kind === "social") {
      aiSecondChip.textContent = "⚖️ Distinguish / Compare";
      aiSecondChip.dataset.prompt =
        "Give 3 important 'Distinguish between' or 'Give geographical/historical reasons' exam questions with crisp point-wise answers for this subject. Do NOT include numericals.";
    } else if (kind === "language") {
      aiSecondChip.textContent = "📄 Writing Format";
      aiSecondChip.dataset.prompt =
        "Show the clean board-exam format and a short template for the most important writing skill (letter, speech, report, or essay) in this subject.";
    } else if (kind === "stem") {
      aiSecondChip.textContent = "🧮 Solved Example";
      aiSecondChip.dataset.prompt =
        "Show 2 important board-exam solved problems/examples step-by-step with formula, substitution, units, and final answer.";
    } else {
      aiSecondChip.textContent = "💡 Explain Simply";
      aiSecondChip.dataset.prompt =
        "Explain one difficult topic from this subject in simple steps with an easy example.";
    }
  }
}

function populateAiBookSelect(selectedTitle, selectedStandard) {
  if (!aiBookSelect) return;
  const defaultOpt = document.createElement("option");
  defaultOpt.value = "";
  defaultOpt.textContent = "Pick a book (or general study)";
  const stdFilter = chosenStandard ? normalizeStandard(chosenStandard) : "";
  const sorted = [...allBooks].sort((a, b) => {
    const aMatch = stdFilter && normalizeStandard(a.standard) === stdFilter ? 0 : 1;
    const bMatch = stdFilter && normalizeStandard(b.standard) === stdFilter ? 0 : 1;
    return aMatch - bMatch || String(a.standard || "").localeCompare(String(b.standard || "")) || String(a.title || "").localeCompare(String(b.title || ""));
  });
  let selectedVal = "";
  const opts = sorted.map((b) => {
    const opt = document.createElement("option");
    opt.value = String(b.id || "");
    opt.textContent = `${b.title} (${b.standard})`;
    if (
      selectedTitle &&
      b.title === selectedTitle &&
      (!selectedStandard || normalizeStandard(b.standard) === normalizeStandard(selectedStandard))
    ) {
      selectedVal = opt.value;
    }
    return opt;
  });
  aiBookSelect.replaceChildren(defaultOpt, ...opts);
  aiBookSelect.value = selectedVal;
}

if (aiBookSelect) {
  aiBookSelect.addEventListener("change", () => {
    const id = aiBookSelect.value;
    if (!id) {
      openAiDrawer("Click Book AI", chosenStandard ? `${chosenStandard} · General study` : "General study");
      return;
    }
    const book = allBooks.find((b) => String(b.id) === String(id));
    if (book) {
      openAiDrawer(book.title, [book.standard, book.note].filter(Boolean).join(" · "));
    }
  });
}

function makeAskAiButton() {
  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "book-ai";
  btn.textContent = "Ask AI ✨";
  return btn;
}

function escapeHtml(text) {
  return String(text)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");
}

/* Light formatting: bold, code and line breaks. No raw HTML from the AI. */
/* Light formatting: math, bold, code and line breaks. No raw HTML from the AI.
   Formulas are set aside first so their line breaks and symbols stay intact. */
function formatAiText(text) {
  const formulas = [];
  const stash = (match) => {
    const token = `\u0000M${formulas.length}\u0000`;
    formulas.push(match);
    return token;
  };

  let safe = escapeHtml(text);
  safe = safe.replace(/\$\$([\s\S]+?)\$\$/g, stash);
  safe = safe.replace(/\\\[([\s\S]+?)\\\]/g, stash);
  safe = safe.replace(/\\\(([\s\S]+?)\\\)/g, stash);
  /* Only treat $...$ as math when it looks like a formula, not a price. */
  safe = safe.replace(/(^|[^\\$])\$([^$\n]+?)\$/g, (match, before, body) => {
    if (!/[\\^_{}]/.test(body)) return match;
    return before + stash(match.slice(before.length));
  });

  safe = safe
    .replace(/```([\s\S]*?)```/g, (_, code) => `<code>${code.trim()}</code>`)
    .replace(/`([^`\n]+)`/g, "<code>$1</code>")
    .replace(/\*\*([^*\n]+)\*\*/g, "<strong>$1</strong>")
    .replace(/^#{1,6}\s*/gm, "")
    .replace(/\n/g, "<br>");

  return safe.replace(/\u0000M(\d+)\u0000/g, (_, i) => formulas[Number(i)] || "");
}

/* Draw the math with KaTeX, when the KaTeX files have loaded. */
function renderAiMath(el) {
  if (!el || typeof window.renderMathInElement !== "function") return;
  try {
    window.renderMathInElement(el, {
      delimiters: [
        { left: "$$", right: "$$", display: true },
        { left: "\\[", right: "\\]", display: true },
        { left: "\\(", right: "\\)", display: false },
        { left: "$", right: "$", display: false },
      ],
      throwOnError: false,
      ignoredTags: ["script", "noscript", "style", "textarea", "pre", "code"],
    });
  } catch (error) {
    /* keep the plain text if the math cannot be drawn */
  }
}

function addAiMessage(role, text, extraClass, showFollowups = false) {
  const msg = document.createElement("div");
  msg.className = `ai-msg ${role}${extraClass ? " " + extraClass : ""}`;
  if (role === "bot") {
    msg.innerHTML = formatAiText(text);
    renderAiMath(msg);
    if (showFollowups) {
      const actions = document.createElement("div");
      actions.className = "ai-msg-actions";
      const copyBtn = document.createElement("button");
      copyBtn.type = "button";
      copyBtn.className = "ai-followup-btn";
      copyBtn.textContent = "Copy";
      copyBtn.addEventListener("click", async () => {
        try {
          await navigator.clipboard.writeText(text);
          copyBtn.textContent = "✓ Copied";
          setTimeout(() => { copyBtn.textContent = "Copy"; }, 1600);
        } catch {
          copyBtn.textContent = "Failed";
        }
      });
      actions.append(copyBtn);
      [
        ["Simplify", "Explain your last answer even more simply, like for a younger student, with bullet points."],
        ["Example", "Give one clear exam-friendly example for your last answer."],
        ["Practice Q", "Ask me 1 exam-style practice question based on your last answer (hide the answer until I reply)."],
      ].forEach(([label, prompt]) => {
        const b = document.createElement("button");
        b.type = "button";
        b.className = "ai-followup-btn";
        b.textContent = label;
        b.addEventListener("click", () => sendAiQuestion(prompt));
        actions.append(b);
      });
      msg.append(actions);
    }
  } else msg.textContent = text;
  aiChatFeed.append(msg);
  aiChatFeed.scrollTop = aiChatFeed.scrollHeight;
  return msg;
}

function openAiDrawer(bookTitle, bookMeta, opts = {}) {
  if (!aiDrawer) return;
  const meta = bookMeta || "Click Book shelf";
  /* Parse lines like "Standard 10 · Algebra and geometry". */
  const match = meta.match(/^((?:Standard \d+)|(?:College — Year \d+))(?:\s*·\s*(.*))?$/);
  aiBook = {
    title: bookTitle || "your book",
    meta,
    standard: match ? match[1] : "",
    subject: match && match[2] ? match[2] : "",
  };
  aiChapter = opts && opts.chapter ? String(opts.chapter).trim().slice(0, 120) : "";
  updateChapterPill();
  updateMissedChip();
  updateSmartChip();
  populateAiBookSelect(aiBook.title, aiBook.standard);
  aiBookTitle.textContent = aiBook.title;
  aiBookMeta.textContent = aiBook.meta;
  aiHistory = [];
  aiChatFeed.innerHTML = "";
  const isGeneral = !aiBook.subject && /^click book (ai|study helper)$/i.test(aiBook.title);
  const introScope = isGeneral
    ? "any subject (pick your book from the dropdown above for tailored Q&A banks, revision sheets & past papers)"
    : aiChapter
      ? `chapter “${aiChapter}” of “${aiBook.title}”`
      : `the subject of “${aiBook.title}”`;
  addAiMessage(
    "bot",
    isGeneral
      ? `Hi! I am Click Book AI. Pick a book from the dropdown above, or ask any study question here.`
      : `Hi! I am Click Book AI. Ask me a question about ${introScope} (${aiBook.meta}). I do not have the book text, so I answer from general knowledge.`
  );
  aiLastFocus = document.activeElement;
  aiDrawer.classList.remove("hidden");
  aiDrawer.removeAttribute("inert");
  aiDrawer.setAttribute("aria-hidden", "false");
  if (aiBackdrop) {
    aiBackdrop.classList.remove("hidden");
    aiBackdrop.setAttribute("aria-hidden", "false");
  }
  document.body.classList.add("ai-open");
  setTimeout(() => aiUserInput && aiUserInput.focus(), 50);
  document.dispatchEvent(new CustomEvent("clickbook:action", { detail: { action: "ask_ai", title: aiBook.title } }));

  if (opts && opts.autoAction === "question_bank") setTimeout(() => loadQuestionBank(), 80);
  else if (opts && opts.autoAction === "revision_notes") setTimeout(() => loadRevisionSheet(), 80);
  else if (opts && opts.autoAction === "past_papers") setTimeout(() => loadPastPapers(), 80);
}

function closeAiDrawer() {
  if (!aiDrawer || aiDrawer.classList.contains("hidden")) return;
  if (aiDrawer.contains(document.activeElement)) {
    if (aiLastFocus && document.contains(aiLastFocus)) aiLastFocus.focus();
    else document.activeElement.blur();
  }
  aiDrawer.classList.add("hidden");
  aiDrawer.setAttribute("aria-hidden", "true");
  aiDrawer.setAttribute("inert", "");
  if (aiBackdrop) {
    aiBackdrop.classList.add("hidden");
    aiBackdrop.setAttribute("aria-hidden", "true");
  }
  document.body.classList.remove("ai-open");
  aiLastFocus = null;
}

if (shelfGrid) {
  shelfGrid.addEventListener("click", (event) => {
    const btn = event.target.closest(".book-ai");
    if (!btn) return;
    const card = btn.closest(".book");
    const title = card ? (card.querySelector("h3")?.textContent || "").trim() : "";
    const meta = card ? (card.querySelector("p")?.textContent || "").trim() : "";
    openAiDrawer(title, meta);
  });
}

if (aiClose) aiClose.addEventListener("click", closeAiDrawer);
if (aiClearChat) {
  aiClearChat.addEventListener("click", () => {
    aiHistory = [];
    if (aiChatFeed) aiChatFeed.innerHTML = "";
    addAiMessage("bot", `Chat cleared! Ask a new question about “${aiBook.title}”.`);
    if (aiUserInput) aiUserInput.focus();
  });
}
if (aiBackdrop) aiBackdrop.addEventListener("click", closeAiDrawer);
document.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && aiDrawer && !aiDrawer.classList.contains("hidden")) {
    closeAiDrawer();
  }
});

/* The AI call goes through the Supabase Edge Function "study-tutor".
   The AI key stays on the server and never reaches this page. */
async function sendAiQuestion(question) {
  const text = question.trim();
  if (!text || aiBusy) return;
  aiBusy = true;
  const askButton = aiChatForm ? aiChatForm.querySelector("button") : null;
  if (askButton) askButton.disabled = true;

  addAiMessage("user", text);
  const pending = addAiMessage("bot", "Thinking…", "pending");

  try {
    if (!db) throw new Error("Backend is not connected");
    const { data, error } = await db.functions.invoke("study-tutor", {
      body: {
        bookTitle: aiBook.title,
        subject: aiBook.subject,
        standard: aiBook.standard || aiBook.meta,
        lang: aiLang,
        chapter: aiChapter,
        question: text,
        history: aiHistory.slice(-6),
      },
    });

    if (error) {
      let friendly = "AI tutor is currently unavailable. Try again in a moment!";
      const status = error.context && error.context.status;
      if (status === 429) friendly = "Too many questions right now. Please wait a minute and try again.";
      else if (status === 503) friendly = "The AI helper is busy or not set up yet. Please try again shortly.";
      throw new Error(friendly);
    }
    const reply = data && typeof data.reply === "string" ? data.reply.trim() : "";
    if (!reply) throw new Error("Empty reply from the tutor");

    pending.remove();
    addAiMessage("bot", reply, "", true);
    aiHistory.push({ role: "user", content: text });
    aiHistory.push({ role: "assistant", content: reply });
  } catch (error) {
    pending.remove();
    const message =
      error && error.message && /Too many|not set up|busy|unavailable/i.test(error.message)
        ? error.message
        : "AI tutor is currently offline. Try again in a moment!";
    addAiMessage("bot", message, "error");
  } finally {
    aiBusy = false;
    if (askButton) askButton.disabled = false;
    if (aiUserInput) aiUserInput.focus();
  }
}

if (aiChatForm) {
  aiChatForm.addEventListener("submit", (event) => {
    event.preventDefault();
    const value = aiUserInput ? aiUserInput.value : "";
    if (!value.trim()) return;
    if (aiUserInput) aiUserInput.value = "";
    sendAiQuestion(value);
  });
}

/* Shared "Important Questions" bank & "Past Papers" helper.
   Questions show first with a "Show answer" toggle (aria-expanded), plus a
   5-question self-scored Practice Quiz saved on the device in localStorage. */
const QUIZ_SCORES_KEY = "clickbook-quiz-scores";

function quizBookScoreKey() {
  return [aiBook.standard || aiBook.meta || "", aiBook.subject || "", aiBook.title || ""]
    .map((s) => String(s).toLowerCase().trim())
    .join("|");
}

function readQuizScores() {
  try {
    const parsed = JSON.parse(localStorage.getItem(QUIZ_SCORES_KEY) || "{}");
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
  } catch (error) {
    return {};
  }
}

function saveQuizScore(score, total) {
  const key = quizBookScoreKey();
  const scores = readQuizScores();
  const prev = scores[key] || {};
  const best = Math.max(Number(prev.best || 0), score);
  const entry = { score, total, best, updatedAt: new Date().toISOString() };
  scores[key] = entry;
  try {
    localStorage.setItem(QUIZ_SCORES_KEY, JSON.stringify(scores));
  } catch (error) {
    /* ignore blocked storage */
  }
  return entry;
}

function getQuizBestText() {
  const entry = readQuizScores()[quizBookScoreKey()];
  if (!entry || !entry.total) return "";
  return `Best: ${entry.best}/${entry.total}`;
}

/* ---------- "Needs Revision" missed-question queue (localStorage) ---------- */
function readMissedQuestions() {
  try {
    const parsed = JSON.parse(localStorage.getItem(MISSED_QS_KEY) || "[]");
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeMissedQuestions(list) {
  try {
    localStorage.setItem(MISSED_QS_KEY, JSON.stringify(list.slice(0, 80)));
  } catch {
    /* ignore */
  }
  updateMissedChip();
}

function addMissedQuestion(item) {
  if (!item || !item.question || !item.answer) return;
  const qNorm = String(item.question).trim().toLowerCase();
  const list = readMissedQuestions();
  if (list.some((x) => String(x.question || "").trim().toLowerCase() === qNorm)) return;
  list.unshift({
    question: String(item.question).trim(),
    answer: String(item.answer).trim(),
    marks: String(item.marks || "").trim(),
    importance: String(item.importance || "Practice").trim(),
    bookTitle: aiBook.title || "",
    standard: aiBook.standard || "",
    savedAt: new Date().toISOString(),
  });
  writeMissedQuestions(list);
}

function removeMissedQuestion(questionText) {
  const qNorm = String(questionText || "").trim().toLowerCase();
  const list = readMissedQuestions().filter(
    (x) => String(x.question || "").trim().toLowerCase() !== qNorm
  );
  writeMissedQuestions(list);
}

function updateMissedChip() {
  if (!aiMissedChip) return;
  const count = readMissedQuestions().length;
  aiMissedChip.hidden = count === 0;
  aiMissedChip.textContent = `🔁 Missed (${count})`;
}

/* ---------- Print / Save study sheet as PDF ---------- */
function printStudyCard(cardEl, titleText) {
  if (!cardEl || !printSheetMount) return;
  const clone = cardEl.cloneNode(true);
  /* Reveal all answers cleanly in printed study sheet */
  clone.querySelectorAll(".qb-answer").forEach((ans) => { ans.hidden = false; });
  clone.querySelectorAll(".qb-controls, .qb-toggle, .qb-related").forEach((el) => el.remove());
  const header = document.createElement("div");
  header.className = "print-sheet-header";
  const h1 = document.createElement("h1");
  h1.textContent = titleText || `${aiBook.title} — Study Sheet`;
  const sub = document.createElement("p");
  sub.textContent = [aiBook.title, aiBook.meta, aiChapter ? `Chapter: ${aiChapter}` : "", "Click Book (click-book.onrender.com)"].filter(Boolean).join(" · ");
  header.append(h1, sub);
  printSheetMount.replaceChildren(header, clone);
  document.body.classList.add("is-printing-sheet");
  const cleanup = () => {
    document.body.classList.remove("is-printing-sheet");
    printSheetMount.replaceChildren();
    window.removeEventListener("afterprint", cleanup);
  };
  window.addEventListener("afterprint", cleanup);
  window.print();
}

/* ---------- Related books in the same standard (internal cross-links) ---------- */
function buildRelatedBooksStrip() {
  const target = normalizeStandard(aiBook.standard);
  if (!target || !allBooks.length) return null;
  const related = allBooks
    .filter((b) => normalizeStandard(b.standard) === target && b.title !== aiBook.title)
    .slice(0, 3);
  if (!related.length) return null;

  const box = document.createElement("div");
  box.className = "qb-related";
  const label = document.createElement("p");
  label.className = "qb-section-title";
  label.textContent = `More for ${aiBook.standard}`;
  const row = document.createElement("div");
  row.className = "qb-controls";
  related.forEach((b) => {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "qb-action-btn";
    btn.textContent = `📖 ${b.title}`;
    btn.addEventListener("click", () => {
      const meta = [b.standard, b.note].filter(Boolean).join(" · ");
      openAiDrawer(b.title, meta);
    });
    row.append(btn);
  });
  box.append(label, row);
  return box;
}

function buildRevealQuestionItem(item, index) {
  const row = document.createElement("div");
  row.className = "qb-item";

  const top = document.createElement("div");
  top.className = "qb-q-head";

  const qText = document.createElement("p");
  qText.className = "qb-question";
  qText.innerHTML = `<strong>${index + 1}.</strong> ${formatAiText(String(item.question || "").trim())}`;
  renderAiMath(qText);
  top.append(qText);

  const meta = document.createElement("div");
  meta.className = "qb-meta";
  if (item.marks) {
    const m = document.createElement("span");
    m.className = "qb-badge";
    m.textContent = `${item.marks} marks`;
    meta.append(m);
  }
  if (item.importance) {
    const imp = document.createElement("span");
    const impStr = String(item.importance).trim();
    imp.className = `qb-badge ${/very/i.test(impStr) ? "is-hot" : ""}`;
    imp.textContent = impStr;
    meta.append(imp);
  }

  const toggle = document.createElement("button");
  toggle.type = "button";
  toggle.className = "qb-toggle";
  toggle.setAttribute("aria-expanded", "false");
  toggle.textContent = "Show answer";
  meta.append(toggle);

  const answer = document.createElement("div");
  answer.className = "qb-answer";
  answer.hidden = true;
  answer.innerHTML = formatAiText(String(item.answer || "").trim());
  renderAiMath(answer);

  toggle.addEventListener("click", () => {
    const open = answer.hidden;
    answer.hidden = !open;
    toggle.setAttribute("aria-expanded", String(open));
    toggle.textContent = open ? "Hide answer" : "Show answer";
  });

  row.append(top, meta, answer);
  return { row, answer, toggle };
}

function renderPracticeQuiz(questions, sourceLabel, opts = {}) {
  const isMissedMode = Boolean(opts && opts.missedMode);
  const pool = questions.filter((q) => q && q.question && q.answer);
  if (!pool.length) return;
  const shuffled = [...pool].sort(() => Math.random() - 0.5);
  const picked = shuffled.slice(0, Math.min(5, shuffled.length));

  const card = document.createElement("div");
  card.className = "ai-msg bot qb-card qb-quiz";
  let idx = 0;
  let score = 0;

  const draw = () => {
    card.replaceChildren();
    const head = document.createElement("div");
    head.className = "qb-head";
    const title = document.createElement("strong");
    title.textContent = idx < picked.length
      ? `${isMissedMode ? "Missed Review" : "Practice Quiz"} · Q${idx + 1} of ${picked.length}`
      : `Quiz complete: ${score} / ${picked.length}`;
    head.append(title);
    card.append(head);

    if (idx >= picked.length) {
      const saved = isMissedMode ? null : saveQuizScore(score, picked.length);
      const summary = document.createElement("p");
      summary.className = "qb-quiz-summary";
      summary.textContent = isMissedMode
        ? `Reviewed ${picked.length} missed question${picked.length === 1 ? "" : "s"} (${score} cleared!).`
        : `You scored ${score} out of ${picked.length} (${saved.best}/${saved.total} best saved on this device).`;
      const actions = document.createElement("div");
      actions.className = "qb-controls";
      const remainingMissed = readMissedQuestions();
      if (!isMissedMode) {
        const retry = document.createElement("button");
        retry.type = "button";
        retry.className = "qb-action-btn";
        retry.textContent = "↻ Try another 5 Qs";
        retry.addEventListener("click", () => renderPracticeQuiz(questions, sourceLabel));
        actions.append(retry);
      }
      if (remainingMissed.length) {
        const missedBtn = document.createElement("button");
        missedBtn.type = "button";
        missedBtn.className = "qb-action-btn";
        missedBtn.textContent = `🔁 Retry missed (${remainingMissed.length})`;
        missedBtn.addEventListener("click", () =>
          renderPracticeQuiz(remainingMissed, "Missed queue", { missedMode: true })
        );
        actions.append(missedBtn);
      }
      const disc = document.createElement("p");
      disc.className = "qb-disclaimer";
      disc.textContent = "AI practice questions. Check answers with your textbook.";
      card.append(summary, actions, disc);
      aiChatFeed.scrollTop = aiChatFeed.scrollHeight;
      return;
    }

    const item = picked[idx];
    const qText = document.createElement("p");
    qText.className = "qb-question";
    qText.innerHTML = formatAiText(String(item.question).trim());
    renderAiMath(qText);

    const answer = document.createElement("div");
    answer.className = "qb-answer";
    answer.hidden = true;
    answer.innerHTML = formatAiText(String(item.answer).trim());
    renderAiMath(answer);

    const revealBtn = document.createElement("button");
    revealBtn.type = "button";
    revealBtn.className = "qb-toggle";
    revealBtn.setAttribute("aria-expanded", "false");
    revealBtn.textContent = "Show answer";

    const gradeRow = document.createElement("div");
    gradeRow.className = "qb-controls";
    gradeRow.hidden = true;

    const gotIt = document.createElement("button");
    gotIt.type = "button";
    gotIt.className = "qb-action-btn is-good";
    gotIt.textContent = "✓ Got it";
    gotIt.addEventListener("click", () => {
      score += 1;
      if (isMissedMode) removeMissedQuestion(item.question);
      idx += 1;
      draw();
    });

    const review = document.createElement("button");
    review.type = "button";
    review.className = "qb-action-btn";
    review.textContent = "↺ Review again";
    review.addEventListener("click", () => {
      addMissedQuestion(item);
      idx += 1;
      draw();
    });

    gradeRow.append(gotIt, review);

    revealBtn.addEventListener("click", () => {
      answer.hidden = false;
      revealBtn.hidden = true;
      revealBtn.setAttribute("aria-expanded", "true");
      gradeRow.hidden = false;
      aiChatFeed.scrollTop = aiChatFeed.scrollHeight;
    });

    const disc = document.createElement("p");
    disc.className = "qb-disclaimer";
    disc.textContent = "AI practice questions. Check answers with your textbook.";

    card.append(qText, revealBtn, answer, gradeRow, disc);
    aiChatFeed.scrollTop = aiChatFeed.scrollHeight;
  };

  aiChatFeed.append(card);
  draw();
}

function renderQuestionBankCard(list, headingText, cached) {
  const card = document.createElement("div");
  card.className = "ai-msg bot qb-card";

  const head = document.createElement("div");
  head.className = "qb-head";
  const title = document.createElement("strong");
  title.textContent = headingText;
  head.append(title);
  const sub = document.createElement("span");
  sub.className = "qb-sub";
  const bestText = getQuizBestText();
  sub.textContent = [
    `${list.length} Qs`,
    cached ? "Saved bank" : "Freshly created",
    bestText,
  ].filter(Boolean).join(" · ");
  head.append(sub);

  const controls = document.createElement("div");
  controls.className = "qb-controls";

  const quizBtn = document.createElement("button");
  quizBtn.type = "button";
  quizBtn.className = "qb-action-btn";
  quizBtn.textContent = `🎯 Practice quiz (${Math.min(5, list.length)} Qs)`;
  quizBtn.addEventListener("click", () => renderPracticeQuiz(list, headingText));

  const toggleAllBtn = document.createElement("button");
  toggleAllBtn.type = "button";
  toggleAllBtn.className = "qb-action-btn";
  toggleAllBtn.textContent = "Show all answers";
  let allShown = false;

  const printBtn = document.createElement("button");
  printBtn.type = "button";
  printBtn.className = "qb-action-btn";
  printBtn.textContent = "🖨️ Print / PDF";
  printBtn.addEventListener("click", () => printStudyCard(card, headingText));

  controls.append(quizBtn, toggleAllBtn, printBtn);

  const listWrap = document.createElement("div");
  listWrap.className = "qb-list";
  const built = list.map((item, i) => {
    const builtItem = buildRevealQuestionItem(item, i);
    listWrap.append(builtItem.row);
    return builtItem;
  });

  toggleAllBtn.addEventListener("click", () => {
    allShown = !allShown;
    built.forEach(({ answer, toggle }) => {
      answer.hidden = !allShown;
      toggle.setAttribute("aria-expanded", String(allShown));
      toggle.textContent = allShown ? "Hide answer" : "Show answer";
    });
    toggleAllBtn.textContent = allShown ? "Hide all answers" : "Show all answers";
  });

  const disclaimer = document.createElement("p");
  disclaimer.className = "qb-disclaimer";
  disclaimer.textContent = "AI practice questions. Check answers with your textbook.";

  card.append(head, controls, listWrap);
  const rel = buildRelatedBooksStrip();
  if (rel) card.append(rel);
  card.append(disclaimer);
  aiChatFeed.append(card);
  aiChatFeed.scrollTop = aiChatFeed.scrollHeight;
}

function renderRevisionSheetCard(sheet, cached) {
  const card = document.createElement("div");
  card.className = "ai-msg bot qb-card";
  const head = document.createElement("div");
  head.className = "qb-head";
  const title = document.createElement("strong");
  title.textContent = sheet.title || "Quick Revision Sheet";
  const sub = document.createElement("span");
  sub.className = "qb-sub";
  sub.textContent = cached ? "Saved revision sheet" : "Freshly created";
  head.append(title, sub);
  card.append(head);

  const controls = document.createElement("div");
  controls.className = "qb-controls";
  const printBtn = document.createElement("button");
  printBtn.type = "button";
  printBtn.className = "qb-action-btn";
  printBtn.textContent = "🖨️ Print / Save PDF";
  printBtn.addEventListener("click", () => printStudyCard(card, sheet.title || "Revision Sheet"));
  controls.append(printBtn);
  card.append(controls);

  if (sheet.summary) {
    const p = document.createElement("p");
    p.className = "qb-question";
    p.innerHTML = formatAiText(sheet.summary);
    renderAiMath(p);
    card.append(p);
  }

  const addList = (label, items) => {
    if (!Array.isArray(items) || !items.length) return;
    const h = document.createElement("p");
    h.className = "qb-section-title";
    h.textContent = label;
    const ul = document.createElement("ul");
    ul.className = "qb-rev-list";
    items.forEach((txt) => {
      const li = document.createElement("li");
      li.innerHTML = formatAiText(String(txt));
      renderAiMath(li);
      ul.append(li);
    });
    card.append(h, ul);
  };

  addList("Key Definitions", sheet.keyDefinitions);
  addList("Key Formulas & Rules", sheet.formulas);
  addList("Common Exam Mistakes", sheet.commonMistakes);
  addList("Memory Tips", sheet.memoryTips);

  const rel = buildRelatedBooksStrip();
  if (rel) card.append(rel);

  const disc = document.createElement("p");
  disc.className = "qb-disclaimer";
  disc.textContent = sheet.note || "AI practice revision sheet. Check with your textbook.";
  card.append(disc);
  aiChatFeed.append(card);
  aiChatFeed.scrollTop = aiChatFeed.scrollHeight;
}

function renderPastPapersCard(paper, officialLinks, cached, aiError) {
  const card = document.createElement("div");
  card.className = "ai-msg bot qb-card";

  const head = document.createElement("div");
  head.className = "qb-head";
  const title = document.createElement("strong");
  title.textContent = (paper && paper.title) || "Official Past Papers & Sample Paper";
  head.append(title);
  if (paper && (paper.duration || paper.totalMarks)) {
    const sub = document.createElement("span");
    sub.className = "qb-sub";
    sub.textContent = [paper.duration, paper.totalMarks, cached ? "Saved paper" : "Freshly created"]
      .filter(Boolean)
      .join(" · ");
    head.append(sub);
  }
  card.append(head);

  const links = Array.isArray(officialLinks) ? officialLinks : [];
  if (links.length) {
    const linksBox = document.createElement("div");
    linksBox.className = "qb-paper-links";
    const lh = document.createElement("p");
    lh.className = "qb-section-title";
    lh.textContent = "Official free papers & portals";
    linksBox.append(lh);
    links.forEach((item) => {
      const href = safeUrl(item && item.url);
      if (!href) return;
      const a = document.createElement("a");
      a.className = "qb-official-link";
      a.href = href;
      a.target = "_blank";
      a.rel = "noopener noreferrer";
      a.textContent = `${item.title || href} ↗`;
      linksBox.append(a);
    });
    card.append(linksBox);
  }

  const sections = paper && Array.isArray(paper.sections) ? paper.sections : [];
  const allQuestions = [];
  sections.forEach((sec) => {
    const secQs = Array.isArray(sec.questions) ? sec.questions : [];
    if (!secQs.length) return;
    const secTitle = document.createElement("p");
    secTitle.className = "qb-section-title";
    secTitle.textContent = [sec.name, sec.instructions].filter(Boolean).join(" — ");
    card.append(secTitle);
    const wrap = document.createElement("div");
    wrap.className = "qb-list";
    secQs.forEach((q) => {
      const built = buildRevealQuestionItem(q, allQuestions.length);
      allQuestions.push(q);
      wrap.append(built.row);
    });
    card.append(wrap);
  });

  if (aiError && !allQuestions.length) {
    const errNote = document.createElement("p");
    errNote.className = "qb-sub";
    errNote.textContent = aiError;
    card.append(errNote);
  }

  if (allQuestions.length) {
    const controls = document.createElement("div");
    controls.className = "qb-controls";
    const quizBtn = document.createElement("button");
    quizBtn.type = "button";
    quizBtn.className = "qb-action-btn";
    quizBtn.textContent = `🎯 Practice quiz (${Math.min(5, allQuestions.length)} Qs)`;
    quizBtn.addEventListener("click", () => renderPracticeQuiz(allQuestions, "Sample paper"));
    const printBtn = document.createElement("button");
    printBtn.type = "button";
    printBtn.className = "qb-action-btn";
    printBtn.textContent = "🖨️ Print / PDF";
    printBtn.addEventListener("click", () => printStudyCard(card, (paper && paper.title) || "Practice Sample Paper"));
    controls.append(quizBtn, printBtn);
    card.append(controls);
  }

  const rel = buildRelatedBooksStrip();
  if (rel) card.append(rel);

  const disclaimer = document.createElement("p");
  disclaimer.className = "qb-disclaimer";
  disclaimer.textContent = "AI practice questions. Check answers with your textbook.";
  card.append(disclaimer);

  aiChatFeed.append(card);
  aiChatFeed.scrollTop = aiChatFeed.scrollHeight;
}

let aiRevLoading = false;
async function loadRevisionSheet() {
  if (!aiDrawer || aiRevLoading) return;
  aiRevLoading = true;
  const chip = aiDrawer.querySelector('.ai-chip[data-action="revision-notes"]');
  if (chip) chip.disabled = true;
  addAiMessage("user", aiChapter ? `⚡ Quick Revision (${aiChapter})` : "⚡ Quick Revision");
  const pending = addAiMessage("bot", "Building 1-page revision sheet…", "pending");
  try {
    if (!db) throw new Error("Backend is not connected");
    const { data, error } = await db.functions.invoke("study-tutor", {
      body: {
        action: "revision_notes",
        bookTitle: aiBook.title,
        subject: aiBook.subject,
        standard: aiBook.standard || aiBook.meta,
        lang: aiLang,
        chapter: aiChapter,
      },
    });
    if (error || !data || !data.sheet) {
      throw new Error((data && data.error) || "Revision sheet helper is temporarily unavailable.");
    }
    pending.remove();
    renderRevisionSheetCard(data.sheet, Boolean(data.cached));
  } catch (error) {
    pending.remove();
    addAiMessage("bot", error.message || "Could not create the revision sheet.", "error");
  } finally {
    aiRevLoading = false;
    if (chip) chip.disabled = false;
    if (aiUserInput) aiUserInput.focus();
  }
}

let aiBankLoading = false;
async function loadQuestionBank() {
  if (!aiDrawer || aiBankLoading) return;
  aiBankLoading = true;
  const chip = aiDrawer.querySelector('.ai-chip[data-action="question-bank"]');
  if (chip) chip.disabled = true;
  addAiMessage("user", "⭐ Important Questions");
  const pending = addAiMessage("bot", "Finding important questions…", "pending");
  try {
    if (!db) throw new Error("Backend is not connected");
    const { data, error } = await db.functions.invoke("study-tutor", {
      body: {
        action: "question_bank",
        bookTitle: aiBook.title,
        subject: aiBook.subject,
        standard: aiBook.standard || aiBook.meta,
        lang: aiLang,
        chapter: aiChapter,
      },
    });
    if (error) {
      let friendly = "AI tutor is currently unavailable. Try again in a moment!";
      const status = error.context && error.context.status;
      if (status === 429) friendly = "Too many requests right now. Please wait a minute and try again.";
      else if (status === 503) friendly = "The AI helper is busy or not set up yet. Please try again shortly.";
      throw new Error(friendly);
    }
    const list = data && data.bank && Array.isArray(data.bank.questions) ? data.bank.questions : [];
    if (!list.length) throw new Error("Empty question bank");

    pending.remove();
    renderQuestionBankCard(list, "Important questions for this book", Boolean(data.cached));
    aiHistory.push({ role: "user", content: "List the important questions with answers." });
    aiHistory.push({ role: "assistant", content: `Shown ${list.length} important practice questions for ${aiBook.title}.` });
  } catch (error) {
    pending.remove();
    const message =
      error && error.message && /Too many|not set up|busy|unavailable/i.test(error.message)
        ? error.message
        : "AI tutor is currently offline. Try again in a moment!";
    addAiMessage("bot", message, "error");
  } finally {
    aiBankLoading = false;
    if (chip) chip.disabled = false;
    if (aiUserInput) aiUserInput.focus();
  }
}

let aiPapersLoading = false;
async function loadPastPapers() {
  if (!aiDrawer || aiPapersLoading) return;
  aiPapersLoading = true;
  const chip = aiDrawer.querySelector('.ai-chip[data-action="past-papers"]');
  if (chip) chip.disabled = true;
  addAiMessage("user", "📄 Past Papers");
  const pending = addAiMessage("bot", "Loading official papers & practice sample paper…", "pending");
  try {
    if (!db) throw new Error("Backend is not connected");
    const { data, error } = await db.functions.invoke("study-tutor", {
      body: {
        action: "past_papers",
        bookTitle: aiBook.title,
        subject: aiBook.subject,
        standard: aiBook.standard || aiBook.meta,
        lang: aiLang,
        chapter: aiChapter,
      },
    });
    if (error) {
      let friendly = "Past papers helper is currently unavailable. Try again in a moment!";
      const status = error.context && error.context.status;
      if (status === 429) friendly = "Too many requests right now. Please wait a minute and try again.";
      else if (status === 503) friendly = "The AI helper is busy or not set up yet. Please try again shortly.";
      throw new Error(friendly);
    }
    const paper = data && data.paper ? data.paper : null;
    const officialLinks = data && Array.isArray(data.officialLinks)
      ? data.officialLinks
      : (paper && Array.isArray(paper.officialLinks) ? paper.officialLinks : []);
    if (!paper && !officialLinks.length) throw new Error("Empty past papers response");

    pending.remove();
    renderPastPapersCard(paper, officialLinks, Boolean(data && data.cached), data && data.aiError ? String(data.aiError) : "");
    aiHistory.push({ role: "user", content: "Show official past papers and a practice sample paper." });
    aiHistory.push({ role: "assistant", content: `Shown official paper links and AI practice sample paper for ${aiBook.title}.` });
  } catch (error) {
    pending.remove();
    const message =
      error && error.message && /Too many|not set up|busy|unavailable/i.test(error.message)
        ? error.message
        : "Past papers helper is currently offline. Try again in a moment!";
    addAiMessage("bot", message, "error");
  } finally {
    aiPapersLoading = false;
    if (chip) chip.disabled = false;
    if (aiUserInput) aiUserInput.focus();
  }
}

document.querySelectorAll(".ai-chip").forEach((chip) => {
  chip.addEventListener("click", () => {
    if (chip.dataset.action === "question-bank") return loadQuestionBank();
    if (chip.dataset.action === "revision-notes") return loadRevisionSheet();
    if (chip.dataset.action === "past-papers") return loadPastPapers();
    if (chip.dataset.action === "check-answer") {
      if (aiUserInput) {
        aiUserInput.value = "Check my answer (out of 3 marks) — Question:  | My answer: ";
        aiUserInput.focus();
      }
      return;
    }
    if (chip.dataset.action === "missed-quiz") {
      const missed = readMissedQuestions();
      if (missed.length) renderPracticeQuiz(missed, "Missed queue", { missedMode: true });
      return;
    }
    sendAiQuestion(chip.dataset.prompt || chip.textContent);
  });
});
updateMissedChip();

/* ---------- Mobile navigation toggle ---------- */
if (menuToggle && mainNav) {
  const closeNav = () => {
    mainNav.classList.remove("is-open");
    menuToggle.setAttribute("aria-expanded", "false");
  };
  menuToggle.addEventListener("click", () => {
    const open = mainNav.classList.toggle("is-open");
    menuToggle.setAttribute("aria-expanded", String(open));
  });
  mainNav.querySelectorAll("a").forEach((link) => {
    link.addEventListener("click", closeNav);
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") closeNav();
  });
}

/* ---------- Explicit "Save offline" button for PDF book cards ---------- */
function makeSaveOfflineButton(url, title) {
  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "save-btn save-offline-btn";
  btn.textContent = "↓ Save offline";
  btn.setAttribute("aria-label", `Save ${title} for offline reading`);

  const markSaved = () => {
    btn.classList.add("is-saved");
    btn.textContent = "✓ Offline";
    btn.disabled = false;
  };

  caches
    .open(BOOKS_CACHE_NAME)
    .then((cache) => cache.match(url))
    .then((match) => {
      if (match) markSaved();
    })
    .catch(() => {});

  btn.addEventListener("click", async () => {
    btn.disabled = true;
    btn.textContent = "Saving…";
    try {
      const cache = await caches.open(BOOKS_CACHE_NAME);
      const res = await fetch(url);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      await cache.put(url, res);
      markSaved();
      refreshOfflineCacheInfo();
    } catch (error) {
      btn.disabled = false;
      btn.textContent = "Retry offline";
    }
  });
  return btn;
}

/* ---------- Offline service worker & cache management ---------- */
const offlineCacheInfo = document.getElementById("offlineCacheInfo");
const clearOfflineBtn = document.getElementById("clearOfflineBtn");

function formatCacheBytes(bytes) {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  if (bytes >= 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${bytes} B`;
}

async function refreshOfflineCacheInfo() {
  if (!offlineCacheInfo) return;
  if (!("caches" in window)) {
    offlineCacheInfo.textContent = "Offline book saving is not supported in this browser.";
    if (clearOfflineBtn) clearOfflineBtn.hidden = true;
    return;
  }
  try {
    const cache = await caches.open(BOOKS_CACHE_NAME);
    const requests = await cache.keys();
    if (!requests.length) {
      offlineCacheInfo.textContent = "No offline books saved on this device yet.";
      if (clearOfflineBtn) clearOfflineBtn.hidden = true;
      return;
    }
    let totalBytes = 0;
    let unknownSize = false;
    for (const req of requests) {
      const res = await cache.match(req);
      if (!res) continue;
      const len = Number(res.headers.get("content-length") || "0");
      if (len > 0) totalBytes += len;
      else unknownSize = true;
    }
    const sizeText =
      totalBytes > 0 ? ` (${formatCacheBytes(totalBytes)}${unknownSize ? "+" : ""})` : "";
    offlineCacheInfo.textContent =
      `${requests.length} offline book${requests.length === 1 ? "" : "s"} saved on this device${sizeText}.`;
    if (clearOfflineBtn) clearOfflineBtn.hidden = false;
  } catch (error) {
    offlineCacheInfo.textContent = "Offline cache status unavailable.";
  }
}

if (clearOfflineBtn) {
  clearOfflineBtn.addEventListener("click", async () => {
    clearOfflineBtn.disabled = true;
    try {
      if (navigator.serviceWorker && navigator.serviceWorker.controller) {
        await new Promise((resolve) => {
          const channel = new MessageChannel();
          channel.port1.onmessage = () => resolve();
          navigator.serviceWorker.controller.postMessage(
            { type: "CLEAR_OFFLINE_BOOKS" },
            [channel.port2]
          );
          setTimeout(resolve, 1500);
        });
      }
      if ("caches" in window) await caches.delete(BOOKS_CACHE_NAME);
    } finally {
      clearOfflineBtn.disabled = false;
      refreshOfflineCacheInfo();
    }
  });
}

/* Optional privacy/copyright email from config.js */
const privacyContact = document.getElementById("privacyContact");
if (privacyContact && config.contactEmail && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(config.contactEmail)) {
  const emailLink = document.createElement("a");
  emailLink.href = `mailto:${config.contactEmail}`;
  emailLink.textContent = config.contactEmail;
  privacyContact.textContent =
    "Notice a broken link, want your request removed, or need a book taken down? Email ";
  privacyContact.append(emailLink, document.createTextNode(" and we will act quickly."));
}

if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker
      .register("/sw.js")
      .then(() => refreshOfflineCacheInfo())
      .catch(() => {
        /* offline mode is optional; the page still works without it */
        refreshOfflineCacheInfo();
      });
  });
} else {
  refreshOfflineCacheInfo();
}

/* Expose read/navigation hooks cleanly for app-dynamic.js (4 app shells, Realtime, Ctrl+K, URLs). */
window.ClickBookApp = {
  getDb: () => db,
  getBooks: () => allBooks,
  getLinks: () => allLinks,
  getStandard: () => chosenStandard,
  getTheme: () => currentTheme,
  getStandards: () => STANDARDS,
  setTheme,
  applyStandard,
  loadBooks,
  loadLinks,
  updateLiveStats,
  openBookReader,
  openAiDrawer,
  safeUrl,
  safeBookUrl,
  normalizeStandard,
};
