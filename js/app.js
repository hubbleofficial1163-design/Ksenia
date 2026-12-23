(function () {
  "use strict";

  const USE_PASSWORD = true;
  const PASSWORD = "ksenia";

  const $ = (s) => document.querySelector(s);
  const $$ = (s) => Array.from(document.querySelectorAll(s));

  // ===== GATE =====
  if (USE_PASSWORD) {
    const saved = sessionStorage.getItem("ks_passed");
    if (saved === "1") {
      showApp();
    } else {
      $("#gate-btn").addEventListener("click", tryPass);
      $("#gate-input").addEventListener("keydown", (e) => {
        if (e.key === "Enter") tryPass();
      });
    }
    function tryPass() {
      const v = $("#gate-input").value.trim().toLowerCase();
      if (v === PASSWORD.toLowerCase()) {
        sessionStorage.setItem("ks_passed", "1");
        showApp();
      } else {
        $("#gate-err").textContent = "Неверное слово.";
      }
    }
  } else {
    showApp();
  }

  function showApp() {
    $("#gate").classList.add("hidden");
    $("#app").classList.remove("hidden");
    init();
  }

  // ===== DATA =====
  let DATA = null;
  let ALL = [];
  let FILTER = "all";
  let QUERY = "";
  let CAL_YEAR = null;
  let CAL_MONTH = null;

  async function init() {
    try {
      const r = await fetch("data.json", { cache: "force-cache" });
      DATA = await r.json();
    } catch (e) {
      $("#feed").innerHTML = '<div class="feed-empty">Не удалось загрузить data.json.</div>';
      return;
    }
    ALL = DATA.messages || [];

    if (DATA.stats && DATA.stats.first && DATA.stats.last) {
      const a = new Date(DATA.stats.first), b = new Date(DATA.stats.last);
      $("#hero-sub").textContent =
        monthYear(a) + " — " + monthYear(b);
    }

    buildCalendar();
    bindToolbar();
    render();
    observeLazy();
  }

  function monthYear(d) {
    return d.toLocaleDateString("ru-RU", { month: "long", year: "numeric" });
  }

  // ===== CALENDAR =====
  function buildCalendar() {
    const yearsSet = new Set();
    ALL.forEach((m) => {
      const d = new Date(m.ts);
      yearsSet.add(d.getFullYear());
    });
    const years = Array.from(yearsSet).sort();
    if (!years.length) return;
    CAL_YEAR = years[years.length - 1];

    const yearsBox = $("#cal-years");
    yearsBox.innerHTML = "";
    years.forEach((y) => {
      const b = document.createElement("button");
      b.className = "cal-year" + (y === CAL_YEAR ? " active" : "");
      b.textContent = y;
      b.addEventListener("click", () => {
        CAL_YEAR = y;
        CAL_MONTH = null;
        renderCalendarMonths();
        renderYearsActive();
        render();
        observeLazy();
      });
      yearsBox.appendChild(b);
    });

    renderCalendarMonths();
  }

  function renderYearsActive() {
    $$(".cal-year").forEach((b) => {
      b.classList.toggle("active", b.textContent === String(CAL_YEAR));
    });
  }

  function renderCalendarMonths() {
    const monthsBox = $("#cal-months");
    monthsBox.innerHTML = "";

    const present = new Set();
    ALL.forEach((m) => {
      const d = new Date(m.ts);
      if (d.getFullYear() === CAL_YEAR) present.add(d.getMonth());
    });

    const names = ["янв","фев","мар","апр","май","июн","июл","авг","сен","окт","ноя","дек"];
    for (let i = 0; i < 12; i++) {
      const b = document.createElement("button");
      b.className = "cal-month" + (CAL_MONTH === i ? " active" : "");
      b.textContent = names[i];
      if (!present.has(i)) {
        b.disabled = true;
        b.style.opacity = "0.25";
        b.style.cursor = "default";
      } else {
        b.addEventListener("click", () => {
          if (CAL_MONTH === i) {
            CAL_MONTH = null;
          } else {
            CAL_MONTH = i;
          }
          renderCalendarMonths();
          render();
          observeLazy();
        });
      }
      monthsBox.appendChild(b);
    }
  }

  // ===== TOOLBAR =====
  function bindToolbar() {
    $$(".chip").forEach((c) => {
      c.addEventListener("click", () => {
        $$(".chip").forEach((x) => x.classList.remove("active"));
        c.classList.add("active");
        FILTER = c.dataset.filter;
        render();
        observeLazy();
      });
    });
    let t = null;
    $("#search").addEventListener("input", (e) => {
      clearTimeout(t);
      t = setTimeout(() => {
        QUERY = e.target.value.trim().toLowerCase();
        render();
        observeLazy();
      }, 180);
    });
    $("#random-btn").addEventListener("click", randomPost);
    $("#to-top").addEventListener("click", () => window.scrollTo({ top: 0, behavior: "smooth" }));
    $("#to-bottom").addEventListener("click", () => window.scrollTo({ top: document.body.scrollHeight, behavior: "smooth" }));
  }

  function randomPost() {
    const posts = $$(".post");
    if (!posts.length) return;
    const p = posts[Math.floor(Math.random() * posts.length)];
    p.scrollIntoView({ behavior: "smooth", block: "start" });
    p.animate([{ background: "rgba(178,92,255,.18)" }, { background: "transparent" }], { duration: 1200 });
  }

  // ===== FILTER =====
  function passesFilter(m) {
    if (QUERY) {
      const hay = (m.text || "").toLowerCase();
      if (!hay.includes(QUERY)) return false;
    }
    if (CAL_YEAR !== null) {
      const d = new Date(m.ts);
      if (d.getFullYear() !== CAL_YEAR) return false;
      if (CAL_MONTH !== null && d.getMonth() !== CAL_MONTH) return false;
    }
    if (FILTER === "all") return true;
    const types = (m.media || []).map((x) => x.type);
    if (FILTER === "photo") return types.includes("photo") || types.includes("sticker");
    if (FILTER === "video") return types.includes("video") || types.includes("round");
    if (FILTER === "voice") return types.includes("voice");
    return true;
  }

  // ===== RENDER =====
  function render() {
    const feed = $("#feed");
    feed.innerHTML = "";
    const list = ALL.filter(passesFilter);
    if (!list.length) {
      feed.innerHTML = '<div class="feed-empty">Ничего не найдено.</div>';
      return;
    }
    list.forEach((m) => feed.appendChild(renderPost(m)));
  }

  function renderPost(m) {
    const el = document.createElement("article");
    el.className = "post";
    el.id = "p-" + m.id;

    const d = new Date(m.ts);
    const dateStr = d.toLocaleDateString("ru-RU", { day: "numeric", month: "long", year: "numeric" });
    const timeStr = d.toLocaleTimeString("ru-RU", { hour: "2-digit", minute: "2-digit" });

    const head = document.createElement("div");
    head.className = "post-head";
    head.innerHTML = `<span class="post-date">${dateStr}<span class="post-time"> · ${timeStr}</span></span>`;
    if (m.author) {
      const a = document.createElement("span");
      a.className = "post-author";
      a.textContent = m.author;
      head.appendChild(a);
    }
    el.appendChild(head);

    if (m.media && m.media.length) {
      const mediaWrap = document.createElement("div");
      mediaWrap.className = "post-media";
      renderMediaList(mediaWrap, m.media);
      el.appendChild(mediaWrap);
    }

    if (m.text) {
      const p = document.createElement("p");
      p.className = "post-text";
      p.textContent = m.text;
      el.appendChild(p);
    }

    if (m.reactions && m.reactions.length) {
      const rx = document.createElement("div");
      rx.className = "reactions";
      m.reactions.forEach((r) => {
        const span = document.createElement("span");
        span.className = "reaction";
        span.innerHTML = `${r.emoji} <b>${r.count}</b>`;
        rx.appendChild(span);
      });
      el.appendChild(rx);
    }

    return el;
  }

  // ===== MEDIA =====
  function renderMediaList(container, media) {
    if (media.length === 1) {
      const md = media[0];
      if (md.type === "photo" || md.type === "sticker") container.appendChild(renderSinglePhoto(md));
      else if (md.type === "video") container.appendChild(renderSingleVideo(md));
      else if (md.type === "round") container.appendChild(renderRound(md));
      else if (md.type === "voice") container.appendChild(renderVoice(md));
      return;
    }

    const photos = media.filter(x => x.type === "photo" || x.type === "sticker");
    const others = media.filter(x => x.type !== "photo" && x.type !== "sticker");

    if (photos.length) {
      const cols = photos.length === 2 ? 2 : 3;
      const grid = document.createElement("div");
      grid.className = "album cols-" + cols;
      const shown = photos.slice(0, cols * 3);
      shown.forEach((md, i) => {
        const cell = document.createElement("div");
        cell.className = "cell";
        const img = document.createElement("img");
        img.loading = "lazy";
        img.decoding = "async";
        img.alt = "";
        img.dataset.src = md.thumb || md.src;
        img.src = "data:image/svg+xml;utf8," + encodeURIComponent(
          '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 1"><rect width="1" height="1" fill="#0f0a15"/></svg>'
        );
        img.addEventListener("click", () => openLightbox({ type: "photo", src: md.src }));
        cell.appendChild(img);
        if (i === shown.length - 1 && photos.length > shown.length) {
          const more = document.createElement("div");
          more.className = "more";
          more.textContent = "+" + (photos.length - shown.length);
          cell.appendChild(more);
        }
        grid.appendChild(cell);
      });
      container.appendChild(grid);
    }

    others.forEach(md => {
      if (md.type === "video") container.appendChild(renderSingleVideo(md));
      else if (md.type === "round") container.appendChild(renderRound(md));
      else if (md.type === "voice") container.appendChild(renderVoice(md));
    });
  }

  function renderSinglePhoto(md) {
    const img = document.createElement("img");
    img.className = "media-photo lazy";
    img.loading = "lazy";
    img.decoding = "async";
    img.alt = "";
    img.dataset.src = md.thumb || md.src;
    img.src = "data:image/svg+xml;utf8," + encodeURIComponent(
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 300 200"><rect width="300" height="200" fill="#0f0a15"/></svg>'
    );
    img.addEventListener("click", () => openLightbox({ type: "photo", src: md.src }));
    return img;
  }

  function renderSingleVideo(md) {
    const wrap = document.createElement("div");
    wrap.className = "video-wrap";
    const v = document.createElement("video");
    v.className = "media-video";
    v.controls = true;
    v.preload = "none";
    v.playsInline = true;
    v.dataset.src = md.src;
    if (md.thumb) v.poster = md.thumb;
    wrap.appendChild(v);
    if (md.duration) {
      const dur = document.createElement("span");
      dur.className = "video-dur";
      dur.textContent = md.duration;
      wrap.appendChild(dur);
    }
    return wrap;
  }

  function renderRound(md) {
    const wrap = document.createElement("div");
    wrap.className = "round-wrap";
    const img = document.createElement("img");
    img.loading = "lazy";
    img.decoding = "async";
    img.dataset.src = md.thumb || md.src;
    img.src = "data:image/svg+xml;utf8," + encodeURIComponent(
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 140 140"><circle cx="70" cy="70" r="70" fill="#000"/></svg>'
    );
    const play = document.createElement("div");
    play.className = "play-ico";
    play.textContent = "▶";
    wrap.appendChild(img);
    wrap.appendChild(play);
    wrap.addEventListener("click", () => openLightbox({ type: "video", src: md.src }));
    return wrap;
  }

  function renderVoice(md) {
    const wrap = document.createElement("div");
    wrap.className = "voice-wrap";
    const a = document.createElement("audio");
    a.controls = true;
    a.preload = "none";
    a.dataset.src = md.src;
    wrap.appendChild(a);
    if (md.duration) {
      const d = document.createElement("span");
      d.className = "voice-dur";
      d.textContent = md.duration;
      wrap.appendChild(d);
    }
    return wrap;
  }

  // ===== LAZY =====
  function observeLazy() {
    if (!("IntersectionObserver" in window)) {
      $$("[data-src]").forEach(loadEl);
      return;
    }
    const io = new IntersectionObserver((entries) => {
      entries.forEach((e) => {
        if (e.isIntersecting) {
          loadEl(e.target);
          io.unobserve(e.target);
        }
      });
    }, { rootMargin: "300px 0px" });
    $$("[data-src]").forEach((el) => io.observe(el));
  }

  function loadEl(el) {
    const src = el.dataset.src;
    if (!src) return;
    if (el.tagName === "IMG") {
      el.src = src;
      el.classList.remove("lazy");
      el.classList.add("loaded");
      el.removeAttribute("data-src");
    } else if (el.tagName === "VIDEO" || el.tagName === "AUDIO") {
      el.src = src;
      el.removeAttribute("data-src");
    }
  }

  // ===== LIGHTBOX =====
  let lbIndex = -1;
  let lbItems = [];

  function openLightbox(item) {
    lbItems = collectMedia();
    lbIndex = lbItems.findIndex((x) => x.src === item.src);
    if (lbIndex < 0) lbIndex = 0;
    showLightbox();
    $("#lightbox").classList.remove("hidden");
  }

  function collectMedia() {
    const out = [];
    ALL.forEach((m) => {
      (m.media || []).forEach((md) => {
        if (md.type === "photo" || md.type === "video" || md.type === "round") {
          out.push({ type: md.type === "round" ? "video" : md.type, src: md.src });
        }
      });
    });
    return out;
  }

  function showLightbox() {
    const item = lbItems[lbIndex];
    if (!item) return;
    const content = $("#lb-content");
    content.innerHTML = "";
    if (item.type === "photo") {
      const img = document.createElement("img");
      img.src = item.src;
      img.alt = "";
      content.appendChild(img);
    } else {
      const v = document.createElement("video");
      v.src = item.src;
      v.controls = true;
      v.autoplay = true;
      v.playsInline = true;
      content.appendChild(v);
    }
  }

  document.addEventListener("DOMContentLoaded", () => {
    const close = $("#lb-close");
    const prev = $("#lb-prev");
    const next = $("#lb-next");
    const lb = $("#lightbox");
    if (close) close.addEventListener("click", () => {
      lb.classList.add("hidden");
      $("#lb-content").innerHTML = "";
    });
    if (prev) prev.addEventListener("click", () => {
      lbIndex = (lbIndex - 1 + lbItems.length) % lbItems.length;
      showLightbox();
    });
    if (next) next.addEventListener("click", () => {
      lbIndex = (lbIndex + 1) % lbItems.length;
      showLightbox();
    });
    if (lb) lb.addEventListener("click", (e) => {
      if (e.target.id === "lightbox") {
        lb.classList.add("hidden");
        $("#lb-content").innerHTML = "";
      }
    });
  });

})();