const form = document.getElementById("bookForm");
const success = document.getElementById("formSuccess");
const successText = document.getElementById("successText");
const shelfGrid = document.getElementById("shelfGrid");
const shelfNote = document.getElementById("shelfNote");
const submitButton = form.querySelector("button[type=submit]");
const learnStandard = document.getElementById("learnStandard");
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

/* ---------- Style switcher ---------- */
const themeButtons = document.querySelectorAll("[data-theme]");
const THEMES = ["classic", "genz", "alpha"];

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
      "Click Book gives the required textbook to students at no cost. Give us three simple details — your name, your standard and the purpose — and the book is yours to study.",
    genz: "no cap — the textbook your class needs, for ₹0. drop your name, your standard and why you need it. we hook you up. 📚🔥",
    alpha:
      "Free books for school! 🎒 Tell us your name, your class and what the book is for. We bring the book to you. ✨",
  },
  ctaPrimary: {
    classic: "Request your book",
    genz: "get your book 🚀",
    alpha: "Get my book 🎈",
  },
  ctaGhost: {
    classic: "Read how it works",
    genz: "how it works →",
    alpha: "How does it work? 🤔",
  },
  howTitle: {
    classic: "Three steps. One book.",
    genz: "three steps. one book. no cap.",
    alpha: "3 easy steps 🪄",
  },
  howLede: {
    classic: "No fees, no accounts, no long forms.",
    genz: "no fees, no signup, no long forms. dead simple.",
    alpha: "No fees. No sign-up. No long forms! 🌈",
  },
  step1Title: {
    classic: "Tell us who you are",
    genz: "drop your name",
    alpha: "Say your name 👋",
  },
  step2Title: {
    classic: "Name the purpose",
    genz: "say the reason",
    alpha: "Pick the reason 💡",
  },
  step3Title: {
    classic: "Receive the book",
    genz: "get the book, ez",
    alpha: "Get your book! 📕",
  },
  requestTitle: {
    classic: "Ask for your book",
    genz: "ask for the book 🔥",
    alpha: "Ask for your book! 🙋",
  },
  requestLede: {
    classic:
      "Fill in the three details below. Our librarian desk checks your standard against the shelf and replies with the book title and the collection point.",
    genz: "3 quick details, that's it. the librarian desk checks the shelf for your standard and hits you back with the book + pickup spot. 💜",
    alpha:
      "Fill in three little things. ✏️ Our librarian finds your book and tells you where to pick it up. 🎒",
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
    classic: "Free links for study, coding and a curious mind. Pick your standard to see links for your class.",
    genz: "links that actually slap. pick your standard and level up your brain between books, no cap.",
    alpha: "Tap a card to learn something new or play a smart game! Pick your class first. 🎈",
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
    if (lines && lines[theme]) el.innerHTML = lines[theme];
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
  const standard = learnStandard && learnStandard.value ? learnStandard.value : "your class";
  Object.entries(LINK_HEADINGS).forEach(([category, lines]) => {
    const title = document.querySelector(`[data-link-title="${category}"]`);
    if (title) title.textContent = lines[currentTheme](standard);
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
function safeUrl(value) {
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:" ? url.href : null;
  } catch (error) {
    return null;
  }
}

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

/* ---------- Learn and play links ---------- */
const studyGrid = document.getElementById("studyGrid");
const gameGrid = document.getElementById("gameGrid");

function renderLinks(links, standard) {
  const grids = { study: studyGrid, game: gameGrid };
  const groups = { study: [], game: [] };

  links.forEach((link) => {
    const href = safeUrl(link.url);
    if (!href || !groups[link.category]) return;
    /* Links with no standard are for every standard. */
    const linkStandard = link.standard || "";
    if (linkStandard && linkStandard !== standard) return;
    groups[link.category].push({ ...link, href });
  });

  Object.entries(grids).forEach(([category, grid]) => {
    if (!grid) return;
    const title = document.querySelector(`[data-link-title="${category}"]`);
    grid.innerHTML = "";

    groups[category].forEach((link) => {
      const card = document.createElement("a");
      card.className = "link-card";
      card.href = link.href;
      card.target = "_blank";
      card.rel = "noopener noreferrer";

      const tag = document.createElement("span");
      tag.className = "link-tag";
      tag.textContent = link.tag || (category === "study" ? "Study" : "Game");

      const name = document.createElement("strong");
      name.textContent = link.title;

      const about = document.createElement("span");
      about.textContent = link.description || "";

      card.append(tag, name, about);
      grid.append(card);
    });

    const empty = groups[category].length === 0;
    grid.hidden = empty;
    if (title) title.hidden = empty;
  });
}

async function loadLinks() {
  if (!db) return;

  const { data, error } = await db
    .from("links")
    .select("id, title, url, tag, description, category, standard")
    .order("created_at", { ascending: true });

  /* If the table is not ready, the cards written in the page stay. */
  if (error || !data) return;
  allLinks = data;
  renderLinks(allLinks, learnStandard ? learnStandard.value : "");
}

if (learnStandard) {
  learnStandard.addEventListener("change", () => {
    updateLinkHeadings();
    renderLinks(allLinks, learnStandard.value);
  });
}

loadLinks();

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
