(() => {
  "use strict";

  // Cards sit in a two-column grid on desktop; one card is ~150-170px tall plus a 14px gap.
  // 8 cards = 4 rows ≈ 700px, which fits one laptop screen under the filters.
  // On phones the grid collapses to one column, so the same 8 cards are about two screens.
  const PAGE_SIZE = 8;

  const photo = document.querySelector("#profile-photo");
  const fallback = document.querySelector("#avatar-fallback");
  photo.addEventListener("load", () => {
    photo.hidden = false;
    fallback.hidden = true;
  });
  photo.addEventListener("error", () => {
    photo.hidden = true;
    fallback.hidden = false;
  });
  photo.src = photo.dataset.src;

  const escape = value => String(value ?? "").replace(/[&<>"']/g, character => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  }[character]));

  function sourceUrl(value) {
    try {
      const url = new URL(value);
      return ["https:", "http:"].includes(url.protocol) ? escape(url.href) : "#";
    } catch {
      return "#";
    }
  }

  function getTags(entry) {
    if (!Array.isArray(entry.tags)) return [];
    return [...new Set(entry.tags.filter(tag => typeof tag === "string").map(tag => tag.trim()).filter(Boolean))];
  }

  function parseDate(value) {
    if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
    const date = new Date(`${value}T12:00:00`);
    return Number.isNaN(date.getTime()) ? null : date;
  }

  // Newest first; entries without a valid date go last, keeping file order otherwise.
  const articles = (window.articles || [])
    .map((entry, index) => ({ entry, index, date: parseDate(entry.addedOn) }))
    .sort((a, b) => (b.date?.getTime() ?? -Infinity) - (a.date?.getTime() ?? -Infinity) || a.index - b.index)
    .map(({ entry, date }) => ({ ...entry, date }));
  const tags = [...new Set(articles.flatMap(getTags))].sort((a, b) => a.localeCompare(b, "en"));

  const selectedTags = new Set();
  let query = "";
  let page = 0;

  function matchesFilters(entry) {
    const text = [entry.title, entry.site, entry.author, entry.series, entry.note].filter(Boolean).join(" ").toLowerCase();
    return (!query || text.includes(query))
      && (!selectedTags.size || [...selectedTags].some(tag => getTags(entry).includes(tag)));
  }

  function monthLabel(date) {
    return date ? date.toLocaleDateString("en", { year: "numeric", month: "long" }) : "Undated";
  }

  function renderCard(entry) {
    const added = entry.date
      ? `<time datetime="${escape(entry.addedOn)}">${escape(entry.date.toLocaleDateString("en", { month: "short", day: "numeric" }))}</time>`
      : "";
    const meta = [entry.author, entry.series].filter(Boolean).map(escape).join(" · ");
    return `<li class="article-card">
      <div class="article-top"><span class="article-site">${escape(entry.site || "")}</span>${added}</div>
      <h4><a href="${sourceUrl(entry.url)}" target="_blank" rel="noopener noreferrer">${escape(entry.title)} <span aria-hidden="true">↗</span></a></h4>
      ${meta ? `<p class="entry-meta">${meta}</p>` : ""}
      ${entry.note ? `<p class="article-note">${escape(entry.note)}</p>` : ""}
      <div class="entry-tags">${getTags(entry).map(tag => `<span class="tag">${escape(tag)}</span>`).join("")}</div>
    </li>`;
  }

  const listRoot = document.querySelector("#article-list");
  const pager = document.querySelector("#articles-pagination");
  const previous = pager.querySelector('[data-direction="previous"]');
  const next = pager.querySelector('[data-direction="next"]');

  function render() {
    const visible = articles.filter(matchesFilters);
    const pageCount = Math.ceil(visible.length / PAGE_SIZE);
    page = Math.min(page, Math.max(pageCount - 1, 0));
    const pageItems = visible.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE);

    const groups = [];
    for (const entry of pageItems) {
      const label = monthLabel(entry.date);
      if (groups.at(-1)?.label !== label) groups.push({ label, items: [] });
      groups.at(-1).items.push(entry);
    }
    listRoot.innerHTML = groups.map(group => `<div class="article-group"><h3 class="article-month">${escape(group.label)}</h3><ul class="article-list">${group.items.map(renderCard).join("")}</ul></div>`).join("");

    document.querySelector("#articles-count").textContent = visible.length;
    document.querySelector("#articles-empty").hidden = visible.length > 0;
    pager.hidden = pageCount <= 1;
    pager.querySelector(".page-status").textContent = pageCount ? `${page + 1} / ${pageCount}` : "";
    previous.disabled = page === 0;
    next.disabled = page >= pageCount - 1;
    document.querySelector("#filter-status").textContent = `${visible.length} articles shown${query ? `. Search: ${query}` : ""}${selectedTags.size ? `. Tags: ${[...selectedTags].join(", ")}` : ""}`;
  }

  pager.addEventListener("click", event => {
    const button = event.target.closest("button[data-direction]");
    if (!button || button.disabled) return;
    page += button.dataset.direction === "next" ? 1 : -1;
    render();
    if (button.disabled) (button === next ? previous : next).focus({ preventScroll: true });
    const section = document.querySelector("#articles");
    if (section.getBoundingClientRect().top < 0) section.scrollIntoView({ block: "start" });
  });

  document.querySelector("#article-search").addEventListener("input", event => {
    query = event.target.value.trim().toLowerCase();
    page = 0;
    render();
  });

  const picker = document.querySelector("#tag-picker");
  const input = document.querySelector("#tag-search");
  const dropdown = document.querySelector("#tag-dropdown");
  const options = document.querySelector("#tag-options");
  const toggle = document.querySelector("#toggle-tags");
  const clear = document.querySelector("#clear-tags");
  let activeIndex = -1;
  let matchingTags = [];
  let suppressFocusOpen = false;

  function renderOptions() {
    matchingTags = tags.filter(tag => tag.toLowerCase().includes(input.value.trim().toLowerCase()));
    if (activeIndex >= matchingTags.length) activeIndex = matchingTags.length - 1;
    options.innerHTML = matchingTags.map((tag, index) => `<li id="tag-option-${index}" class="tag-option${index === activeIndex ? " is-active" : ""}" role="option" aria-selected="${selectedTags.has(tag)}" data-index="${index}"><span class="option-check" aria-hidden="true"><svg viewBox="0 0 16 16"><path d="m3.5 8 3 3 6-6"/></svg></span><span>${escape(tag)}</span></li>`).join("");
    document.querySelector("#no-tags").hidden = matchingTags.length > 0;
    input.removeAttribute("aria-activedescendant");
    if (!dropdown.hidden && activeIndex >= 0) {
      input.setAttribute("aria-activedescendant", `tag-option-${activeIndex}`);
      options.children[activeIndex]?.scrollIntoView({ block: "nearest" });
    }
  }

  function setOpen(open) {
    dropdown.hidden = !open;
    input.setAttribute("aria-expanded", String(open));
    toggle.setAttribute("aria-expanded", String(open));
    toggle.setAttribute("aria-label", open ? "Hide tags" : "Show tags");
    activeIndex = -1;
    renderOptions();
  }

  function updateSelection() {
    document.querySelector("#selected-tags").innerHTML = [...selectedTags].map(tag => `<span class="selected-tag"><span>${escape(tag)}</span><button type="button" data-tag="${escape(tag)}" aria-label="Remove ${escape(tag)}">×</button></span>`).join("");
    clear.hidden = !selectedTags.size;
    document.querySelector("#tag-hint").hidden = !selectedTags.size;
    input.placeholder = selectedTags.size ? "Add tags…" : "Search or select tags…";
    page = 0;
    renderOptions();
    render();
  }

  function toggleTag(tag) {
    if (selectedTags.has(tag)) selectedTags.delete(tag);
    else selectedTags.add(tag);
    input.value = "";
    activeIndex = -1;
    updateSelection();
  }

  function restoreInputFocus(open) {
    suppressFocusOpen = true;
    input.focus({ preventScroll: true });
    suppressFocusOpen = false;
    setOpen(open);
  }

  input.addEventListener("focus", () => {
    if (!suppressFocusOpen) setOpen(true);
  });
  input.addEventListener("click", () => { if (dropdown.hidden) setOpen(true); });
  input.addEventListener("input", () => setOpen(true));
  input.addEventListener("keydown", event => {
    if (event.isComposing) return;
    if (["ArrowDown", "ArrowUp"].includes(event.key)) {
      event.preventDefault();
      if (dropdown.hidden) setOpen(true);
      if (matchingTags.length) {
        activeIndex = event.key === "ArrowDown" ? (activeIndex + 1) % matchingTags.length : (activeIndex <= 0 ? matchingTags.length : activeIndex) - 1;
        renderOptions();
      }
    } else if (event.key === "Enter" && !dropdown.hidden) {
      event.preventDefault();
      if (activeIndex >= 0) toggleTag(matchingTags[activeIndex]);
      else if (matchingTags.length === 1) toggleTag(matchingTags[0]);
    } else if (event.key === "Escape") {
      event.preventDefault();
      setOpen(false);
    } else if (event.key === "Backspace" && !input.value && selectedTags.size) {
      selectedTags.delete([...selectedTags].at(-1));
      updateSelection();
    }
  });
  options.addEventListener("pointerdown", event => event.preventDefault());
  options.addEventListener("click", event => {
    const option = event.target.closest("[data-index]");
    if (option) {
      toggleTag(matchingTags[Number(option.dataset.index)]);
      input.focus();
    }
  });
  document.querySelector("#selected-tags").addEventListener("click", event => {
    const button = event.target.closest("button[data-tag]");
    if (button) {
      const wasOpen = !dropdown.hidden;
      selectedTags.delete(button.dataset.tag);
      updateSelection();
      restoreInputFocus(wasOpen);
    }
  });
  clear.addEventListener("click", () => {
    const wasOpen = !dropdown.hidden;
    selectedTags.clear();
    input.value = "";
    updateSelection();
    restoreInputFocus(wasOpen);
  });
  toggle.addEventListener("click", () => {
    const open = dropdown.hidden;
    input.focus();
    setOpen(open);
  });
  document.querySelector("#tag-field").addEventListener("click", event => {
    if (event.target.id === "tag-field") {
      input.focus();
      setOpen(true);
    }
  });
  document.addEventListener("pointerdown", event => {
    if (!picker.contains(event.target)) setOpen(false);
  });
  picker.addEventListener("focusout", event => {
    if (!picker.contains(event.relatedTarget)) setOpen(false);
  });

  document.querySelector("#stat-articles").textContent = articles.length;
  document.querySelector("#stat-tags").textContent = tags.length;
  render();
})();
