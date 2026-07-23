(function () {
  "use strict";

  const STORAGE_KEY = "phraseFlip.phrases.v1";
  const FILTER_KEY = "phraseFlip.studyFilter.v1";

  /* ---------- data load / persist ---------- */

  function loadPhrases() {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      try { return JSON.parse(raw); } catch (e) { /* fall through */ }
    }
    const seeded = DEFAULT_PHRASES.map((p, i) => ({
      id: "seed-" + i,
      phrase: p.phrase,
      meaning: p.meaning,
      examples: p.examples.slice(0, 3),
      mastered: false,
    }));
    savePhrases(seeded);
    return seeded;
  }

  function savePhrases(list) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
  }

  let phrases = loadPhrases();

  function persist() { savePhrases(phrases); }

  function makeId() {
    return "p-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 7);
  }

  /* ---------- study state ---------- */

  let studyFilter = localStorage.getItem(FILTER_KEY) || "unmastered";
  let queue = [];
  let queueIndex = 0;
  let isFlipped = false;

  function buildQueue() {
    const source = studyFilter === "unmastered" ? phrases.filter((p) => !p.mastered) : phrases.slice();
    queue = shuffle(source.map((p) => p.id));
    queueIndex = 0;
  }

  function shuffle(arr) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }

  function currentPhrase() {
    if (!queue.length) return null;
    const id = queue[queueIndex % queue.length];
    return phrases.find((p) => p.id === id) || null;
  }

  /* ---------- DOM refs ---------- */

  const studyScreen = document.getElementById("studyScreen");
  const listScreen = document.getElementById("listScreen");
  const editScreen = document.getElementById("editScreen");

  const card = document.getElementById("card");
  const cardStage = document.getElementById("cardStage");
  const frontPhrase = document.getElementById("frontPhrase");
  const backPhrase = document.getElementById("backPhrase");
  const backMeaning = document.getElementById("backMeaning");
  const backExamples = document.getElementById("backExamples");
  const masterBtn = document.getElementById("masterBtn");
  const masteredBadge = document.getElementById("masteredBadge");
  const progressText = document.getElementById("progressText");
  const progressFill = document.getElementById("progressFill");
  const emptyMsg = document.getElementById("emptyMsg");

  const phraseList = document.getElementById("phraseList");
  const searchInput = document.getElementById("searchInput");

  const editForm = document.getElementById("editForm");
  const editTitle = document.getElementById("editTitle");
  const inputPhrase = document.getElementById("inputPhrase");
  const inputMeaning = document.getElementById("inputMeaning");
  const inputEx1 = document.getElementById("inputEx1");
  const inputEx2 = document.getElementById("inputEx2");
  const inputEx3 = document.getElementById("inputEx3");
  const deleteEditBtn = document.getElementById("deleteEditBtn");

  let editingId = null; // null = adding new

  /* ---------- screen switching ---------- */

  function showScreen(el) {
    [studyScreen, listScreen, editScreen].forEach((s) => s.classList.remove("active"));
    el.classList.add("active");
  }

  /* ---------- study rendering ---------- */

  function renderCard(animate) {
    const p = currentPhrase();
    isFlipped = false;
    card.classList.remove("flipped");
    masterBtn.classList.remove("show");

    if (!p) {
      cardStage.hidden = true;
      emptyMsg.hidden = false;
      progressText.textContent = "0 / 0";
      progressFill.style.width = "0%";
      return;
    }
    cardStage.hidden = false;
    emptyMsg.hidden = true;

    frontPhrase.textContent = p.phrase;
    backPhrase.textContent = p.phrase;
    backMeaning.textContent = p.meaning;
    backExamples.innerHTML = "";
    (p.examples || []).filter(Boolean).forEach((ex, i) => {
      const div = document.createElement("div");
      div.className = "example-item";
      div.innerHTML = '<span class="num">' + (i + 1) + ".</span>" + escapeHtml(ex);
      backExamples.appendChild(div);
    });
    masteredBadge.classList.toggle("show", !!p.mastered);
    masterBtn.textContent = p.mastered ? "習得済み ✓" : "覚えた ✓";
    masterBtn.classList.toggle("is-mastered", !!p.mastered);

    updateProgress();

    if (animate) {
      card.classList.remove("next-anim");
      void card.offsetWidth;
      card.classList.add("next-anim");
    }
  }

  function updateProgress() {
    if (!queue.length) return;
    const pos = (queueIndex % queue.length) + 1;
    progressText.textContent = pos + " / " + queue.length;
    progressFill.style.width = Math.round((pos / queue.length) * 100) + "%";
  }

  function escapeHtml(s) {
    const d = document.createElement("div");
    d.textContent = s;
    return d.innerHTML;
  }

  function goNext(animate) {
    if (!queue.length) return;
    queueIndex = (queueIndex + 1) % queue.length;
    renderCard(animate);
  }

  function flipCard() {
    if (!queue.length) return;
    isFlipped = !isFlipped;
    card.classList.toggle("flipped", isFlipped);
    masterBtn.classList.toggle("show", isFlipped);
  }

  card.addEventListener("click", () => {
    if (!currentPhrase()) return;
    if (!isFlipped) {
      flipCard();
    } else {
      flipCard();
      setTimeout(() => goNext(true), 220);
    }
  });

  masterBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    const p = currentPhrase();
    if (!p) return;
    p.mastered = !p.mastered;
    persist();
    if (studyFilter === "unmastered" && p.mastered) {
      const wasLast = queue.length <= 1;
      buildQueue();
      queueIndex = wasLast ? 0 : Math.min(queueIndex, Math.max(queue.length - 1, 0));
      renderCard(false);
    } else {
      masteredBadge.classList.toggle("show", p.mastered);
      masterBtn.textContent = p.mastered ? "習得済み ✓" : "覚えた ✓";
      masterBtn.classList.toggle("is-mastered", p.mastered);
    }
  });

  document.querySelectorAll("[data-filter]").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll("[data-filter]").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      studyFilter = btn.dataset.filter;
      localStorage.setItem(FILTER_KEY, studyFilter);
      buildQueue();
      renderCard(false);
    });
  });

  /* ---------- list screen ---------- */

  let listFilter = "all";
  let searchTerm = "";

  function renderList() {
    let items = phrases.slice();
    if (listFilter === "mastered") items = items.filter((p) => p.mastered);
    if (listFilter === "unmastered") items = items.filter((p) => !p.mastered);
    if (searchTerm) {
      const t = searchTerm.toLowerCase();
      items = items.filter((p) => p.phrase.toLowerCase().includes(t) || p.meaning.toLowerCase().includes(t));
    }

    phraseList.innerHTML = "";
    if (!items.length) {
      const li = document.createElement("li");
      li.className = "list-empty";
      li.textContent = "フレーズがありません。";
      phraseList.appendChild(li);
      return;
    }

    items.forEach((p) => {
      const li = document.createElement("li");
      li.className = "phrase-row" + (p.mastered ? " mastered" : "");
      li.innerHTML =
        '<div class="check">' + (p.mastered ? "✓" : "") + "</div>" +
        '<div class="info"><div class="p-phrase"></div><div class="p-meaning"></div></div>' +
        '<div class="edit-arrow">›</div>';
      li.querySelector(".p-phrase").textContent = p.phrase;
      li.querySelector(".p-meaning").textContent = p.meaning;

      li.querySelector(".check").addEventListener("click", (e) => {
        e.stopPropagation();
        p.mastered = !p.mastered;
        persist();
        renderList();
      });
      li.addEventListener("click", () => openEdit(p.id));
      phraseList.appendChild(li);
    });
  }

  document.querySelectorAll("[data-listfilter]").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll("[data-listfilter]").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      listFilter = btn.dataset.listfilter;
      renderList();
    });
  });

  searchInput.addEventListener("input", () => {
    searchTerm = searchInput.value.trim();
    renderList();
  });

  /* ---------- add / edit form ---------- */

  function openAdd() {
    editingId = null;
    editTitle.textContent = "フレーズを追加";
    deleteEditBtn.hidden = true;
    inputPhrase.value = "";
    inputMeaning.value = "";
    inputEx1.value = "";
    inputEx2.value = "";
    inputEx3.value = "";
    showScreen(editScreen);
    setTimeout(() => inputPhrase.focus(), 200);
  }

  function openEdit(id) {
    const p = phrases.find((x) => x.id === id);
    if (!p) return;
    editingId = id;
    editTitle.textContent = "フレーズを編集";
    deleteEditBtn.hidden = false;
    inputPhrase.value = p.phrase;
    inputMeaning.value = p.meaning;
    inputEx1.value = (p.examples && p.examples[0]) || "";
    inputEx2.value = (p.examples && p.examples[1]) || "";
    inputEx3.value = (p.examples && p.examples[2]) || "";
    showScreen(editScreen);
  }

  editForm.addEventListener("submit", (e) => {
    e.preventDefault();
    const phraseVal = inputPhrase.value.trim();
    const meaningVal = inputMeaning.value.trim();
    if (!phraseVal || !meaningVal) return;
    const examples = [inputEx1.value.trim(), inputEx2.value.trim(), inputEx3.value.trim()].filter(Boolean);

    if (editingId) {
      const p = phrases.find((x) => x.id === editingId);
      if (p) {
        p.phrase = phraseVal;
        p.meaning = meaningVal;
        p.examples = examples;
      }
    } else {
      phrases.push({ id: makeId(), phrase: phraseVal, meaning: meaningVal, examples, mastered: false });
    }
    persist();
    buildQueue();
    renderCard(false);
    renderList();
    showScreen(listScreen);
  });

  deleteEditBtn.addEventListener("click", () => {
    if (!editingId) return;
    if (!confirm("このフレーズを削除しますか?")) return;
    phrases = phrases.filter((x) => x.id !== editingId);
    persist();
    buildQueue();
    renderCard(false);
    renderList();
    showScreen(listScreen);
  });

  document.getElementById("cancelEditBtn").addEventListener("click", () => {
    showScreen(editingId ? listScreen : studyScreen);
  });

  /* ---------- nav buttons ---------- */

  document.getElementById("openListBtn").addEventListener("click", () => {
    renderList();
    showScreen(listScreen);
  });
  document.getElementById("closeListBtn").addEventListener("click", () => {
    buildQueue();
    renderCard(false);
    showScreen(studyScreen);
  });
  document.getElementById("openAddBtn").addEventListener("click", openAdd);
  document.getElementById("openAddBtn2").addEventListener("click", openAdd);

  /* ---------- init ---------- */

  document.querySelector('[data-filter="' + studyFilter + '"]').classList.add("active");
  document.querySelectorAll("[data-filter]").forEach((b) => {
    if (b.dataset.filter !== studyFilter) b.classList.remove("active");
  });

  buildQueue();
  renderCard(false);

  if ("serviceWorker" in navigator) {
    window.addEventListener("load", () => {
      navigator.serviceWorker.register("sw.js").catch(() => {});
    });
  }
})();
