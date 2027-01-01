/* =====================================================================
   Click Book — Dynamic App Layer
   - 4 genuinely distinct app shells (Classic masthead + table, Gen Z zine
     carousel + bottom pill dock, Gen Alpha XP quest hub, Futuristic OS
     sidebar rail + Bento command deck)
   - Live Supabase Realtime (books, links, site_settings) + toast notices
   - Admin-controlled live announcement banner & Featured Book of the Week
   - Student progress tracker (localStorage XP, level, streak, badges, recent)
   - Shareable URLs (?standard, ?book, ?q, ?theme) + Copy link button
   - Ctrl+K / Cmd+K Command Palette
   ===================================================================== */
(() => {
  const api = window.ClickBookApp;
  if (!api) return;

  const liveBanner = document.getElementById("liveBanner");
  const liveToast = document.getElementById("liveToast");
  const shellTopMount = document.getElementById("shellTopMount");
  const shellRailMount = document.getElementById("shellRailMount");
  const shellDockMount = document.getElementById("shellDockMount");
  const cmdTrigger = document.getElementById("cmdTrigger");
  const cmdPalette = document.getElementById("cmdPalette");
  const cmdBackdrop = document.getElementById("cmdPaletteBackdrop");
  const cmdInput = document.getElementById("cmdInput");
  const cmdClose = document.getElementById("cmdClose");
  const cmdResults = document.getElementById("cmdResults");

  const PROGRESS_KEY = "clickbook-progress-v1";
  const ssrState = window.__CLICKBOOK_INITIAL__ || null;
  let siteAnnouncement = (ssrState && ssrState.settings && ssrState.settings.announcement) || null;
  let featuredBookId =
    (ssrState && ssrState.settings && ssrState.settings.featured_book && ssrState.settings.featured_book.book_id) ||
    null;
  let classicView = "cards"; // "cards" | "table"
  let deepLinkHandled = false;
  let toastTimer = null;

  /* ---------- Helpers ---------- */
  function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = String(text);
    return node;
  }

  function showToast(message) {
    if (!liveToast) return;
    liveToast.textContent = message;
    liveToast.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      liveToast.hidden = true;
    }, 4200);
  }

  function todayKey() {
    return new Date().toISOString().slice(0, 10);
  }

  /* ---------- Student progress tracker (localStorage) ---------- */
  function loadProgress() {
    const fallback = {
      xp: 0,
      streak: 0,
      lastDay: "",
      reads: 0,
      aiAsks: 0,
      saves: 0,
      recentBooks: [],
    };
    try {
      const parsed = JSON.parse(localStorage.getItem(PROGRESS_KEY) || "null");
      if (!parsed || typeof parsed !== "object") return fallback;
      return {
        ...fallback,
        ...parsed,
        recentBooks: Array.isArray(parsed.recentBooks) ? parsed.recentBooks.slice(0, 5) : [],
      };
    } catch {
      return fallback;
    }
  }

  let progress = loadProgress();

  function saveProgress() {
    try {
      localStorage.setItem(PROGRESS_KEY, JSON.stringify(progress));
    } catch {
      /* ignore blocked storage */
    }
  }

  function bumpStreak() {
    const today = todayKey();
    if (progress.lastDay === today) return;
    const yesterday = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
    progress.streak = progress.lastDay === yesterday ? (progress.streak || 0) + 1 : 1;
    progress.lastDay = today;
  }

  function awardXp(points, label, recentBook) {
    bumpStreak();
    progress.xp = (progress.xp || 0) + points;
    if (label === "read") progress.reads = (progress.reads || 0) + 1;
    if (label === "ai") progress.aiAsks = (progress.aiAsks || 0) + 1;
    if (label === "save") progress.saves = (progress.saves || 0) + 1;
    if (recentBook && recentBook.id) {
      const entry = {
        id: String(recentBook.id),
        title: String(recentBook.title || "Untitled"),
        standard: String(recentBook.standard || ""),
      };
      progress.recentBooks = [
        entry,
        ...progress.recentBooks.filter((item) => item.id !== entry.id),
      ].slice(0, 5);
    }
    saveProgress();
    renderShell();
  }

  function levelInfo() {
    const xp = progress.xp || 0;
    const level = Math.floor(xp / 100) + 1;
    const pct = xp % 100;
    return { xp, level, pct };
  }

  function getBadges() {
    return [
      { label: "📖 First Read", unlocked: (progress.reads || 0) >= 1 },
      { label: "🔥 3-Day Streak", unlocked: (progress.streak || 0) >= 3 },
      { label: "🧠 Curious Mind", unlocked: (progress.aiAsks || 0) >= 1 },
      { label: "⭐ Bookworm", unlocked: (progress.xp || 0) >= 100 },
    ];
  }

  /* ---------- Featured book picker ---------- */
  function getFeaturedBook() {
    const books = api.getBooks();
    if (!books.length) return null;
    if (featuredBookId) {
      const exact = books.find((b) => String(b.id) === String(featuredBookId));
      if (exact) return exact;
    }
    const std = api.getStandard();
    if (std) {
      const target = api.normalizeStandard(std);
      const match = books.find((b) => api.normalizeStandard(b.standard) === target);
      if (match) return match;
    }
    return books[0];
  }

  function openBookByObject(book) {
    if (!book) return;
    const fileUrl = book.file_url ? api.safeBookUrl(book.file_url) : null;
    if (fileUrl && /\.pdf(?:[?#]|$)/i.test(fileUrl)) {
      api.openBookReader({ ...book, file_url: fileUrl }, document.activeElement);
      return;
    }
    const ext = fileUrl || (book.source_url ? api.safeUrl(book.source_url) : null);
    if (ext) window.open(ext, "_blank", "noopener,noreferrer");
  }

  /* ---------- Live announcement banner ---------- */
  function renderBanner() {
    if (!liveBanner) return;
    const ann = siteAnnouncement;
    if (!ann || !ann.enabled || !ann.text) {
      liveBanner.hidden = true;
      liveBanner.replaceChildren();
      return;
    }
    const nodes = [el("span", "", `📣 ${ann.text}`)];
    const href = ann.url ? api.safeUrl(ann.url) : null;
    if (href) {
      const link = el("a", "", "Learn more ↗");
      link.href = href;
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      nodes.push(link);
    }
    liveBanner.replaceChildren(...nodes);
    liveBanner.hidden = false;
  }

  async function loadSiteSettings() {
    const db = api.getDb();
    if (!db) return;
    const { data, error } = await db.from("site_settings").select("key, value");
    if (error || !data) return;
    data.forEach((row) => {
      if (row.key === "announcement") siteAnnouncement = row.value || null;
      if (row.key === "featured_book") featuredBookId = (row.value && row.value.book_id) || null;
    });
    renderBanner();
    renderShell();
  }

  /* ---------- Continue Reading strip ---------- */
  function buildContinueStrip() {
    if (!progress.recentBooks.length) return null;
    const books = api.getBooks();
    const wrap = el("div", "continue-strip");
    wrap.append(el("strong", "", "Continue reading:"));
    progress.recentBooks.slice(0, 3).forEach((recent) => {
      const btn = el("button", "continue-pill", recent.title);
      btn.type = "button";
      btn.addEventListener("click", () => {
        const match = books.find((b) => String(b.id) === recent.id);
        if (match) openBookByObject(match);
        else showToast("Book no longer on the shelf.");
      });
      wrap.append(btn);
    });
    return wrap;
  }

  /* ---------- Classic: Broadsheet masthead + Catalog Index table ---------- */
  function mountClassicShell() {
    const masthead = el("div", "classic-masthead");
    const meta = el("div", "classic-masthead-meta");
    const formattedDate = new Date().toLocaleDateString(undefined, {
      weekday: "long",
      day: "numeric",
      month: "long",
      year: "numeric",
    });
    meta.append(
      el("span", "", formattedDate),
      el("span", "", "Free Student Reading Room"),
      el("span", "", `${api.getBooks().length} Volumes Catalogued`)
    );
    masthead.append(
      meta,
      el("h2", "classic-masthead-title", "The Click Book Gazette & Reading Room"),
      el("p", "classic-masthead-sub", "An open, no-fee archival desk for Indian school and college learners.")
    );
    const feat = getFeaturedBook();
    if (feat) {
      const featBar = el("div", "classic-featured-bar");
      featBar.append(
        el("span", "", `Featured volume: ${feat.title} (${feat.standard})`)
      );
      const readBtn = el("button", "continue-pill", "Open volume");
      readBtn.type = "button";
      readBtn.addEventListener("click", () => openBookByObject(feat));
      featBar.append(readBtn);
      masthead.append(featBar);
    }
    const cont = buildContinueStrip();
    if (cont) {
      cont.style.maxWidth = "1120px";
      cont.style.margin = "0.85rem auto 0";
      masthead.append(cont);
    }
    shellTopMount.replaceChildren(masthead);
    syncClassicCatalogToggle();
  }

  function syncClassicCatalogToggle() {
    const shelfGrid = document.getElementById("shelfGrid");
    if (!shelfGrid) return;
    let toggle = document.getElementById("classicViewToggle");
    let tableWrap = document.getElementById("classicCatalogTable");

    if (api.getTheme() !== "classic") {
      if (toggle) toggle.remove();
      if (tableWrap) tableWrap.remove();
      shelfGrid.hidden = false;
      return;
    }

    if (!toggle) {
      toggle = el("div", "classic-view-toggle");
      toggle.id = "classicViewToggle";
      const cardsBtn = el("button", "", "Catalog cards");
      cardsBtn.type = "button";
      const tableBtn = el("button", "", "Index table");
      tableBtn.type = "button";
      cardsBtn.addEventListener("click", () => {
        classicView = "cards";
        syncClassicCatalogToggle();
      });
      tableBtn.addEventListener("click", () => {
        classicView = "table";
        syncClassicCatalogToggle();
      });
      toggle.append(cardsBtn, tableBtn);
      shelfGrid.parentNode.insertBefore(toggle, shelfGrid);
    }

    const [cardsBtn, tableBtn] = toggle.querySelectorAll("button");
    cardsBtn.classList.toggle("active", classicView === "cards");
    tableBtn.classList.toggle("active", classicView === "table");

    if (classicView === "cards") {
      shelfGrid.hidden = false;
      if (tableWrap) tableWrap.remove();
      return;
    }

    shelfGrid.hidden = true;
    if (!tableWrap) {
      tableWrap = el("div", "catalog-table-wrap");
      tableWrap.id = "classicCatalogTable";
      shelfGrid.parentNode.insertBefore(tableWrap, shelfGrid.nextSibling);
    }
    const std = api.getStandard();
    const target = api.normalizeStandard(std);
    const books = api.getBooks().filter(
      (b) => !std || api.normalizeStandard(b.standard) === target
    );
    const table = el("table", "catalog-table");
    const thead = document.createElement("thead");
    const hrow = document.createElement("tr");
    ["Title", "Standard", "Subject / Note", "Source", "Action"].forEach((h) =>
      hrow.append(el("th", "", h))
    );
    thead.append(hrow);
    const tbody = document.createElement("tbody");
    if (!books.length) {
      const tr = document.createElement("tr");
      const td = el("td", "", "No catalogued volumes for this filter yet.");
      td.colSpan = 5;
      tr.append(td);
      tbody.append(tr);
    } else {
      books.forEach((book) => {
        const tr = document.createElement("tr");
        tr.append(
          el("td", "", book.title || "Untitled"),
          el("td", "", book.standard || "—"),
          el("td", "", book.note || "—"),
          el("td", "", book.source_name || book.license_note || "Click Book shelf")
        );
        const actionTd = document.createElement("td");
        const openBtn = el("button", "", "Open");
        openBtn.type = "button";
        openBtn.addEventListener("click", () => openBookByObject(book));
        actionTd.append(openBtn);
        tr.append(actionTd);
        tbody.append(tr);
      });
    }
    table.append(thead, tbody);
    tableWrap.replaceChildren(table);
  }

  /* ---------- Gen Z: Fresh Drops Carousel + Floating Bottom Pill Dock ---------- */
  function mountGenZShell() {
    const books = api.getBooks().slice(0, 8);
    const wrap = el("div", "genz-drops");
    const head = el("div", "genz-drops-head");
    head.append(
      el("span", "", "🔥 Fresh Drops on the Shelf"),
      el("span", "", `${api.getBooks().length} books live`)
    );
    wrap.append(head);

    const carousel = el("div", "genz-carousel");
    if (books.length) {
      books.forEach((book) => {
        const card = el("div", "genz-drop-card");
        card.append(
          el("span", "genz-drop-tag", book.standard || "DROP"),
          el("strong", "", book.title || "Untitled"),
          el("small", "", book.note || book.source_name || "Tap to open free")
        );
        const btn = el("button", "genz-drop-btn", "Open drop ↗");
        btn.type = "button";
        btn.addEventListener("click", () => openBookByObject(book));
        card.append(btn);
        carousel.append(card);
      });
    } else {
      const card = el("div", "genz-drop-card");
      card.append(
        el("span", "genz-drop-tag", "LOADING"),
        el("strong", "", "Loading fresh drops…")
      );
      carousel.append(card);
    }
    wrap.append(carousel);
    const cont = buildContinueStrip();
    if (cont) wrap.append(cont);
    shellTopMount.replaceChildren(wrap);

    const dock = el("nav", "genz-dock");
    dock.setAttribute("aria-label", "Quick dock");
    const mkLink = (href, label) => {
      const a = el("a", "", label);
      a.href = href;
      return a;
    };
    const aiBtn = el("button", "", "✨ AI");
    aiBtn.type = "button";
    aiBtn.addEventListener("click", () => {
      const feat = getFeaturedBook();
      api.openAiDrawer(
        feat ? feat.title : "Click Book Study Helper",
        feat ? `${feat.standard}${feat.note ? " · " + feat.note : ""}` : "General study"
      );
    });
    const searchBtn = el("button", "", "🔍 Find");
    searchBtn.type = "button";
    searchBtn.addEventListener("click", openCmdPalette);
    dock.append(
      mkLink("#top", "Home"),
      mkLink("#shelf", "Drops"),
      aiBtn,
      mkLink("#explore", "Links"),
      searchBtn
    );
    shellDockMount.replaceChildren(dock);
  }

  /* ---------- Gen Alpha: Gamified XP Hub + Quest Launcher Tiles ---------- */
  function mountGenAlphaShell() {
    const { xp, level, pct } = levelInfo();
    const hub = el("div", "alpha-quest-hub");

    const xpBar = el("div", "alpha-xp-bar");
    xpBar.append(el("span", "alpha-level-pill", `Level ${level} · ${xp} XP`));
    xpBar.append(el("span", "", `🔥 ${progress.streak || 0}-day streak`));

    const track = el("div", "alpha-progress-track");
    const fill = el("div", "alpha-progress-fill");
    fill.style.width = `${pct}%`;
    track.append(fill);
    xpBar.append(track);

    const badgesWrap = el("div", "alpha-badges");
    getBadges().forEach((b) => {
      badgesWrap.append(el("span", b.unlocked ? "alpha-badge" : "alpha-badge locked", b.label));
    });
    xpBar.append(badgesWrap);
    hub.append(xpBar);

    const grid = el("div", "alpha-quest-grid");
    const mkTile = (emoji, label, handler) => {
      const btn = el("button", "alpha-quest-tile");
      btn.type = "button";
      btn.append(el("span", "emoji", emoji), el("span", "", label));
      btn.addEventListener("click", handler);
      return btn;
    };
    grid.append(
      mkTile("📚", "Read a Book (+10 XP)", () => {
        document.getElementById("shelf")?.scrollIntoView({ behavior: "smooth" });
      }),
      mkTile("🎮", "Brain Games", () => {
        document.getElementById("explore")?.scrollIntoView({ behavior: "smooth" });
      }),
      mkTile("🤖", "Ask AI Buddy (+15 XP)", () => {
        const feat = getFeaturedBook();
        api.openAiDrawer(
          feat ? feat.title : "Fun Study Helper",
          feat ? `${feat.standard}${feat.note ? " · " + feat.note : ""}` : "Study help"
        );
      }),
      mkTile("🔍", "Quick Find!", openCmdPalette)
    );
    hub.append(grid);
    const cont = buildContinueStrip();
    if (cont) hub.append(cont);
    shellTopMount.replaceChildren(hub);
  }

  /* ---------- Futuristic: Left OS Sidebar Rail + Bento HUD ---------- */
  function mountFuturisticShell() {
    const rail = el("aside", "os-rail");
    rail.setAttribute("aria-label", "Command OS navigation");
    const brand = el("div", "os-rail-brand");
    brand.append(el("span", "", "CLICK BOOK OS"), el("span", "os-status-dot"));
    rail.append(brand);

    const nav = el("div", "os-rail-nav");
    const mkNav = (href, label) => {
      const a = el("a", "", label);
      a.href = href;
      return a;
    };
    const cmdBtn = el("button", "", "⌘  Command Search");
    cmdBtn.type = "button";
    cmdBtn.addEventListener("click", openCmdPalette);
    const aiBtn = el("button", "", "✦  Launch AI Tutor");
    aiBtn.type = "button";
    aiBtn.addEventListener("click", () => {
      const feat = getFeaturedBook();
      api.openAiDrawer(
        feat ? feat.title : "Click Book AI",
        feat ? `${feat.standard}${feat.note ? " · " + feat.note : ""}` : "General study"
      );
    });
    nav.append(
      cmdBtn,
      mkNav("#top", "◈  Overview"),
      mkNav("#shelf", "▤  Library Shelf"),
      mkNav("#explore", "◎  Learn & Play"),
      aiBtn,
      mkNav("#request", "＋  Request Book"),
      mkNav("#privacy", "⛨  Privacy & Safety"),
      mkNav("admin.html", "⚙  Librarian Desk")
    );
    rail.append(nav);

    const foot = el("div", "os-rail-foot");
    foot.append(
      el("span", "", `Realtime: Connected`),
      el("span", "", `Level ${levelInfo().level} · ${levelInfo().xp} XP`)
    );
    rail.append(foot);
    shellRailMount.replaceChildren(rail);

    const bento = el("div", "os-bento");
    const feat = getFeaturedBook();

    const featCard = el("div", "os-bento-card");
    featCard.append(
      el("span", "os-bento-label", "FEATURED VOLUME"),
      el("strong", "", feat ? feat.title : "Loading catalog…"),
      el("p", "", feat ? `${feat.standard}${feat.note ? " · " + feat.note : ""}` : "Syncing with Supabase…")
    );
    if (feat) {
      const acts = el("div", "os-bento-actions");
      const openBtn = el("button", "os-bento-btn", "Open Reader");
      openBtn.type = "button";
      openBtn.addEventListener("click", () => openBookByObject(feat));
      const askBtn = el("button", "os-bento-btn", "Ask AI");
      askBtn.type = "button";
      askBtn.addEventListener("click", () =>
        api.openAiDrawer(feat.title, `${feat.standard}${feat.note ? " · " + feat.note : ""}`)
      );
      acts.append(openBtn, askBtn);
      featCard.append(acts);
    }

    const telemetry = el("div", "os-bento-card violet");
    telemetry.append(
      el("span", "os-bento-label", "LIVE TELEMETRY"),
      el("strong", "", `${api.getBooks().length} Books · ${api.getLinks().length} Links`),
      el("p", "", `Standard filter: ${api.getStandard() || "All classes"}`)
    );

    const quick = el("div", "os-bento-card");
    quick.append(
      el("span", "os-bento-label", "STUDENT PROGRESS"),
      el("strong", "", `Lvl ${levelInfo().level} · ${progress.streak || 0}d Streak`),
      el("p", "", `${levelInfo().xp} XP earned on this device`)
    );
    const qActs = el("div", "os-bento-actions");
    const kBtn = el("button", "os-bento-btn", "Search (Ctrl+K)");
    kBtn.type = "button";
    kBtn.addEventListener("click", openCmdPalette);
    qActs.append(kBtn);
    quick.append(qActs);

    bento.append(featCard, telemetry, quick);
    shellTopMount.replaceChildren(bento);
  }

  /* ---------- Mount active shell ---------- */
  function renderShell() {
    if (!shellTopMount || !shellRailMount || !shellDockMount) return;
    shellTopMount.replaceChildren();
    shellRailMount.replaceChildren();
    shellDockMount.replaceChildren();

    const theme = api.getTheme();
    if (theme === "classic") mountClassicShell();
    else if (theme === "genz") mountGenZShell();
    else if (theme === "alpha") mountGenAlphaShell();
    else mountFuturisticShell();

    if (theme !== "classic") syncClassicCatalogToggle();
    injectCopyLinkButtons();
  }

  /* ---------- Add "Copy link" button to every real book card ---------- */
  function injectCopyLinkButtons() {
    document.querySelectorAll("#shelfGrid .book[data-book-id]").forEach((card) => {
      const bookId = card.dataset.bookId;
      if (!bookId || card.querySelector(".copy-link-btn")) return;
      const row = card.querySelector(".book-actions-row");
      if (!row) return;
      const btn = el("button", "copy-link-btn", "🔗 Share");
      btn.type = "button";
      btn.setAttribute("aria-label", "Copy direct link to this book");
      btn.addEventListener("click", async () => {
        const shareUrl =
          ssrState && ssrState.ssr
            ? `${window.location.origin}/book/${encodeURIComponent(bookId)}`
            : `${window.location.origin}${window.location.pathname}?book=${encodeURIComponent(bookId)}`;
        try {
          await navigator.clipboard.writeText(shareUrl);
          btn.textContent = "✓ Copied";
          showToast("Book link copied! Share it with classmates.");
          setTimeout(() => (btn.textContent = "🔗 Share"), 2200);
        } catch {
          window.prompt("Copy this book link:", shareUrl);
        }
      });
      row.append(btn);
    });
  }

  /* ---------- Shareable URL params (?standard, ?book, ?q, ?theme) ---------- */
  function applyUrlParamsOnLoad() {
    const params = new URLSearchParams(window.location.search);
    const t = params.get("theme");
    if (t && ["classic", "genz", "alpha", "futuristic"].includes(t)) {
      api.setTheme(t);
    }
    const std = params.get("standard") || (ssrState && ssrState.preselectedStandard) || "";
    if (std) {
      const target = api.normalizeStandard(std);
      const match = api.getStandards().find((s) => api.normalizeStandard(s) === target);
      if (match) api.applyStandard(match);
    }
    const q = params.get("q");
    const searchInput = document.getElementById("shelfSearch");
    if (q && searchInput) {
      searchInput.value = q;
      searchInput.dispatchEvent(new Event("input"));
    }
  }

  function tryOpenDeepLinkedBook() {
    if (deepLinkHandled) return;
    const bookId = new URLSearchParams(window.location.search).get("book");
    if (!bookId) return;
    const books = api.getBooks();
    if (!books.length) return;
    const found = books.find((b) => String(b.id) === String(bookId));
    if (found) {
      deepLinkHandled = true;
      openBookByObject(found);
    }
  }

  /* ---------- Command Palette (Ctrl+K / Cmd+K + Arrow/Enter nav + Question Bank search) ---------- */
  let cmdLastFocus = null;
  let cmdItems = [];
  let cmdActiveIndex = 0;
  let cachedBankRows = null;
  let bankSearchLoading = false;

  async function ensureBankIndexLoaded() {
    if (cachedBankRows !== null || bankSearchLoading) return;
    const db = api.getDb();
    if (!db) return;
    bankSearchLoading = true;
    try {
      const { data, error } = await db
        .from("question_banks")
        .select("book_key, book_title, subject, standard, bank")
        .limit(80);
      cachedBankRows = !error && Array.isArray(data) ? data : [];
    } catch {
      cachedBankRows = [];
    } finally {
      bankSearchLoading = false;
      if (cmdPalette && !cmdPalette.classList.contains("hidden") && cmdInput && cmdInput.value.trim().length >= 2) {
        renderCmdResults(cmdInput.value);
      }
    }
  }

  function updateCmdActive() {
    if (!cmdResults) return;
    const nodes = [...cmdResults.querySelectorAll(".cmd-item")];
    nodes.forEach((btn, idx) => {
      const active = idx === cmdActiveIndex;
      btn.classList.toggle("is-active", active);
      btn.setAttribute("aria-selected", String(active));
      if (active) btn.scrollIntoView({ block: "nearest" });
    });
  }

  function renderCmdResults(rawQuery) {
    if (!cmdResults) return;
    const q = String(rawQuery || "").trim().toLowerCase();
    const items = [];

    api.getBooks().forEach((b) => {
      const text = `${b.title} ${b.standard} ${b.note || ""} ${b.tags || ""}`.toLowerCase();
      if (!q || text.includes(q)) {
        items.push({
          title: `📖 ${b.title}`,
          meta: b.standard,
          run: () => openBookByObject(b),
        });
      }
    });

    api.getLinks().forEach((l) => {
      const text = `${l.title} ${l.tag || ""} ${l.description || ""}`.toLowerCase();
      if (!q || text.includes(q)) {
        items.push({
          title: `🔗 ${l.title}`,
          meta: l.category === "game" ? "Game" : "Study",
          run: () => {
            const href = api.safeUrl(l.url);
            if (href) window.open(href, "_blank", "noopener,noreferrer");
          },
        });
      }
    });

    if (q.length >= 2 && Array.isArray(cachedBankRows)) {
      let qMatches = 0;
      for (const row of cachedBankRows) {
        if (qMatches >= 6) break;
        const b = row && row.bank;
        if (!b || typeof b !== "object") continue;
        const pool = Array.isArray(b.questions)
          ? b.questions
          : Array.isArray(b.sections)
            ? b.sections.flatMap((s) => (s && Array.isArray(s.questions) ? s.questions : []))
            : [];
        for (const item of pool) {
          if (qMatches >= 6) break;
          const qText = String(item && item.question ? item.question : "");
          if (qText && qText.toLowerCase().includes(q)) {
            qMatches += 1;
            const label = qText.length > 72 ? `${qText.slice(0, 72)}…` : qText;
            const meta = [row.book_title, row.standard].filter(Boolean).join(" · ");
            const isPaper = String(row.book_key || "").startsWith("papers|");
            items.push({
              title: `❓ ${label}`,
              meta: meta || "Q&A bank",
              run: () =>
                api.openAiDrawer(
                  row.book_title || "Study book",
                  [row.standard, row.subject].filter(Boolean).join(" · "),
                  { autoAction: isPaper ? "past_papers" : "question_bank" }
                ),
            });
          }
        }
      }
    }

    const actions = [
      { title: "🎨 Switch mode: Classic", meta: "Broadsheet", run: () => api.setTheme("classic") },
      { title: "🔥 Switch mode: Gen Z", meta: "Zine Dock", run: () => api.setTheme("genz") },
      { title: "🌈 Switch mode: Gen Alpha", meta: "Quest Hub", run: () => api.setTheme("alpha") },
      { title: "🚀 Switch mode: Futuristic", meta: "OS Dashboard", run: () => api.setTheme("futuristic") },
      { title: "＋ Request a book", meta: "Jump", run: () => document.getElementById("request")?.scrollIntoView({ behavior: "smooth" }) },
      { title: "⛨ Privacy & copyright", meta: "Jump", run: () => document.getElementById("privacy")?.scrollIntoView({ behavior: "smooth" }) },
    ];
    actions.forEach((a) => {
      if (!q || a.title.toLowerCase().includes(q) || a.meta.toLowerCase().includes(q)) items.push(a);
    });

    const slice = items.slice(0, 14);
    cmdItems = slice;
    cmdActiveIndex = 0;
    if (!slice.length) {
      cmdResults.replaceChildren(el("p", "cmd-empty", "No matching books, links or actions."));
      return;
    }
    const buttons = slice.map((item, idx) => {
      const btn = el("button", "cmd-item");
      btn.type = "button";
      btn.setAttribute("role", "option");
      btn.append(el("span", "", item.title), el("small", "", item.meta));
      btn.addEventListener("mouseenter", () => {
        cmdActiveIndex = idx;
        updateCmdActive();
      });
      btn.addEventListener("click", () => {
        closeCmdPalette();
        item.run();
      });
      return btn;
    });
    cmdResults.replaceChildren(...buttons);
    updateCmdActive();
  }

  function openCmdPalette() {
    if (!cmdPalette || !cmdBackdrop) return;
    cmdLastFocus = document.activeElement;
    cmdPalette.classList.remove("hidden");
    cmdPalette.removeAttribute("inert");
    cmdBackdrop.classList.remove("hidden");
    if (cmdInput) {
      cmdInput.value = "";
      renderCmdResults("");
      setTimeout(() => cmdInput.focus(), 30);
    }
    ensureBankIndexLoaded();
  }

  function closeCmdPalette() {
    if (!cmdPalette || cmdPalette.classList.contains("hidden")) return;
    cmdPalette.classList.add("hidden");
    cmdPalette.setAttribute("inert", "");
    if (cmdBackdrop) cmdBackdrop.classList.add("hidden");
    if (cmdLastFocus && document.contains(cmdLastFocus)) cmdLastFocus.focus();
  }

  if (cmdTrigger) cmdTrigger.addEventListener("click", openCmdPalette);
  if (cmdClose) cmdClose.addEventListener("click", closeCmdPalette);
  if (cmdBackdrop) cmdBackdrop.addEventListener("click", closeCmdPalette);
  if (cmdInput) cmdInput.addEventListener("input", () => renderCmdResults(cmdInput.value));
  document.addEventListener("keydown", (event) => {
    const paletteOpen = cmdPalette && !cmdPalette.classList.contains("hidden");
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
      event.preventDefault();
      if (paletteOpen) closeCmdPalette();
      else openCmdPalette();
    } else if (paletteOpen && event.key === "Escape") {
      closeCmdPalette();
    } else if (paletteOpen && event.key === "ArrowDown" && cmdItems.length) {
      event.preventDefault();
      cmdActiveIndex = (cmdActiveIndex + 1) % cmdItems.length;
      updateCmdActive();
    } else if (paletteOpen && event.key === "ArrowUp" && cmdItems.length) {
      event.preventDefault();
      cmdActiveIndex = (cmdActiveIndex - 1 + cmdItems.length) % cmdItems.length;
      updateCmdActive();
    } else if (paletteOpen && event.key === "Enter" && cmdItems[cmdActiveIndex]) {
      event.preventDefault();
      const chosen = cmdItems[cmdActiveIndex];
      closeCmdPalette();
      chosen.run();
    }
  });

  /* ---------- Supabase Realtime (live shelf, links, announcements) ---------- */
  function startRealtime() {
    const db = api.getDb();
    if (!db || typeof db.channel !== "function") return;
    try {
      db.channel("click-book-live")
        .on("postgres_changes", { event: "*", schema: "public", table: "books" }, () => {
          api.loadBooks();
          api.updateLiveStats();
          showToast("Live update: the book shelf just changed!");
        })
        .on("postgres_changes", { event: "*", schema: "public", table: "links" }, () => {
          api.loadLinks();
          showToast("Live update: Learn & play links updated!");
        })
        .on("postgres_changes", { event: "*", schema: "public", table: "site_settings" }, () => {
          loadSiteSettings();
          showToast("Live update: library announcement updated!");
        })
        .subscribe();
    } catch {
      /* Realtime is optional; site works normally without it */
    }
  }

  /* ---------- Event wiring ---------- */
  document.addEventListener("clickbook:theme", () => renderShell());
  document.addEventListener("clickbook:books", () => {
    renderShell();
    tryOpenDeepLinkedBook();
  });
  document.addEventListener("clickbook:links", () => renderShell());
  document.addEventListener("clickbook:action", (event) => {
    const detail = event.detail || {};
    if (detail.action === "read_book") awardXp(10, "read", detail.book);
    if (detail.action === "ask_ai") awardXp(15, "ai");
  });

  document.addEventListener("click", (event) => {
    const saveBtn = event.target.closest(".save-btn");
    if (saveBtn && !saveBtn.classList.contains("save-offline-btn")) {
      setTimeout(() => {
        if (saveBtn.classList.contains("is-saved")) awardXp(5, "save");
      }, 20);
    }
  });

  applyUrlParamsOnLoad();
  renderBanner();
  renderShell();
  loadSiteSettings();
  startRealtime();
})();
