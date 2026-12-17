/* Site behaviour. No dependencies, no inline handlers (CSP-safe). */
(function () {
  "use strict";
  document.documentElement.classList.add("js");
  var reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

  document.addEventListener("DOMContentLoaded", function () {
    initHeader(); initNav(); initReveals(); initCounters();
    initMarquee(); initTabs(); initHours(); initForms();
    var y = document.querySelector("[data-year]");
    if (y) y.textContent = String(new Date().getFullYear());
  });

  function initHeader() {
    var header = document.querySelector("[data-header]");
    if (!header) return;
    var onScroll = function () { header.classList.toggle("is-scrolled", window.scrollY > 12); };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
  }

  function initNav() {
    var toggle = document.querySelector("[data-nav-toggle]");
    var nav = document.querySelector("[data-nav]");
    if (!toggle || !nav) return;
    var setOpen = function (open) {
      toggle.setAttribute("aria-expanded", String(open));
      nav.classList.toggle("is-open", open);
    };
    toggle.addEventListener("click", function () { setOpen(toggle.getAttribute("aria-expanded") !== "true"); });
    nav.addEventListener("click", function (e) { if (e.target.closest("a")) setOpen(false); });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && toggle.getAttribute("aria-expanded") === "true") { setOpen(false); toggle.focus(); }
    });
  }

  /* Scroll-triggered reveals, staggered 100ms within each parent */
  function initReveals() {
    var items = document.querySelectorAll(".reveal");
    var groups = new Map();
    items.forEach(function (el) {
      var p = el.parentElement, n = groups.get(p) || 0;
      el.style.setProperty("--i", String(n));
      groups.set(p, n + 1);
    });
    if (reduceMotion.matches || !("IntersectionObserver" in window)) {
      items.forEach(function (el) { el.classList.add("is-in"); });
      return;
    }
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        entry.target.classList.add("is-in");
        io.unobserve(entry.target);
      });
    }, { rootMargin: "0px 0px -8% 0px", threshold: 0.1 });
    items.forEach(function (el) { io.observe(el); });
  }

  /* Count-up numbers: 0 -> data-count when scrolled into view.
     Real value stays in the HTML for screen readers and no-JS. */
  function initCounters() {
    var els = document.querySelectorAll("[data-count]");
    if (!els.length || reduceMotion.matches || !("IntersectionObserver" in window)) return;
    var format = function (el, v) {
      var d = parseInt(el.dataset.decimals || "0", 10);
      return (el.dataset.prefix || "") +
        v.toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d, useGrouping: !("nogroup" in el.dataset) }) +
        (el.dataset.suffix || "");
    };
    var run = function (el) {
      var target = parseFloat(el.dataset.count), duration = 1800, start = null;
      var step = function (t) {
        if (start === null) start = t;
        var p = Math.min((t - start) / duration, 1);
        el.textContent = format(el, target * (1 - Math.pow(1 - p, 4)));
        if (p < 1) requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    };
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) { run(entry.target); io.unobserve(entry.target); }
      });
    }, { threshold: 0.6 });
    els.forEach(function (el) {
      var sr = document.createElement("span");
      sr.className = "visually-hidden";
      sr.textContent = format(el, parseFloat(el.dataset.count));
      el.after(sr);
      el.setAttribute("aria-hidden", "true");
      el.textContent = format(el, 0);
      io.observe(el);
    });
  }

  /* WCAG 2.2.2: moving content must be pausable */
  function initMarquee() {
    document.querySelectorAll("[data-marquee-toggle]").forEach(function (btn) {
      var wrap = btn.closest(".marquee");
      btn.addEventListener("click", function () {
        var paused = wrap.classList.toggle("is-paused");
        btn.setAttribute("aria-pressed", String(paused));
        btn.textContent = paused ? "Play" : "Pause";
      });
    });
  }

  /* Accessible tabs (arrow keys, Home/End) */
  function initTabs() {
    document.querySelectorAll("[data-tabs]").forEach(function (root) {
      var tabs = Array.prototype.slice.call(root.querySelectorAll('[role="tab"]'));
      var select = function (tab, focus) {
        tabs.forEach(function (t) {
          var on = t === tab;
          t.setAttribute("aria-selected", String(on));
          t.tabIndex = on ? 0 : -1;
          document.getElementById(t.getAttribute("aria-controls")).hidden = !on;
        });
        if (focus) tab.focus();
      };
      tabs.forEach(function (t, i) {
        t.addEventListener("click", function () { select(t, false); });
        t.addEventListener("keydown", function (e) {
          var n = null;
          if (e.key === "ArrowRight") n = tabs[(i + 1) % tabs.length];
          if (e.key === "ArrowLeft") n = tabs[(i - 1 + tabs.length) % tabs.length];
          if (e.key === "Home") n = tabs[0];
          if (e.key === "End") n = tabs[tabs.length - 1];
          if (n) { e.preventDefault(); select(n, true); }
        });
      });
    });
  }

  /* Live open/closed in Central Time. Hours live in data-hours on the element:
     JSON array indexed Sun..Sat, each null or ["HH:MM","HH:MM"]. */
  function initHours() {
    var els = document.querySelectorAll("[data-hours]");
    if (!els.length) return;
    var parts;
    try {
      parts = new Intl.DateTimeFormat("en-US", { timeZone: "America/Chicago", weekday: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23" })
        .formatToParts(new Date()).reduce(function (o, p) { o[p.type] = p.value; return o; }, {});
    } catch (e) { return; }
    var day = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].indexOf(parts.weekday);
    var now = parseInt(parts.hour, 10) * 60 + parseInt(parts.minute, 10);
    var toMin = function (s) { var a = String(s).split(":"); return parseInt(a[0], 10) * 60 + parseInt(a[1], 10); };
    var fmt = function (s) {
      var m = toMin(s), h = Math.floor(m / 60), mm = m % 60;
      return ((h + 11) % 12 + 1) + (mm ? ":" + (mm < 10 ? "0" : "") + mm : "") + (h < 12 ? " AM" : " PM");
    };
    els.forEach(function (el) {
      var hours;
      try { hours = JSON.parse(el.getAttribute("data-hours")); } catch (e) { return; }
      if (!Array.isArray(hours) || hours.length !== 7) return;
      var today = hours[day], text, open = false;
      if (today && now >= toMin(today[0]) && now < toMin(today[1])) {
        open = true; text = "Open now · until " + fmt(today[1]);
      } else if (today && now < toMin(today[0])) {
        text = "Closed · opens " + fmt(today[0]) + " today";
      } else {
        for (var i = 1; i <= 7; i++) {
          var d = (day + i) % 7;
          if (hours[d]) { text = "Closed · opens " + (i === 1 ? "tomorrow" : ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"][d]) + " " + fmt(hours[d][0]); break; }
        }
      }
      var label = el.querySelector("[data-status-text]");
      if (label && text) label.textContent = text;
      el.classList.add(open ? "is-open" : "is-closed");
      document.querySelectorAll('[data-day~="' + day + '"]').forEach(function (row) {
        row.classList.add("is-today"); row.setAttribute("aria-current", "date");
      });
    });
  }

  /* Client-side validation (UX only; the real endpoint must validate again) */
  function initForms() {
    var emailRe = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
    var telRe = /^[0-9()+.\-\s]{10,20}$/;
    document.querySelectorAll("[data-form]").forEach(function (form) {
      var status = form.querySelector("[data-form-status]");
      var fields = Array.prototype.slice.call(form.querySelectorAll("input, select, textarea"))
        .filter(function (f) { return f.name && f.name !== "website" && f.type !== "hidden"; });
      var message = function (f) {
        var v = (f.type === "radio" || f.type === "checkbox") ? null : f.value.trim();
        if (f.type === "radio") {
          var group = form.querySelectorAll('input[name="' + f.name + '"]');
          var any = Array.prototype.some.call(group, function (r) { return r.checked; });
          return f.required && !any ? (f.dataset.msg || "Please choose one.") : "";
        }
        if (f.required && !v) return f.dataset.msg || "This field is required.";
        if (!v) return "";
        if (f.maxLength > 0 && v.length > f.maxLength) return "Please keep this under " + f.maxLength + " characters.";
        if (f.type === "email" && !emailRe.test(v)) return "Please enter an email like name@example.com.";
        if (f.type === "tel" && !telRe.test(v)) return "Please enter a 10-digit phone number.";
        if (f.dataset.min && v.length < parseInt(f.dataset.min, 10)) return "Please add a little more detail (at least " + f.dataset.min + " characters).";
        if (f.type === "date") {
          var picked = new Date(v + "T12:00:00"), soon = new Date();
          soon.setHours(0, 0, 0, 0);
          soon.setDate(soon.getDate() + parseInt(f.dataset.leadDays || "0", 10));
          if (isNaN(picked.getTime())) return "Please pick a valid date.";
          if (picked < soon) return f.dataset.leadMsg || "Please pick a later date.";
        }
        return "";
      };
      var check = function (f) {
        var msg = message(f);
        var err = document.getElementById((f.type === "radio" ? f.name : f.id) + "-err");
        if (f.type === "radio") {
          form.querySelectorAll('input[name="' + f.name + '"]').forEach(function (r) { r.setAttribute("aria-invalid", msg ? "true" : "false"); });
        } else {
          f.setAttribute("aria-invalid", msg ? "true" : "false");
        }
        if (err) err.textContent = msg;
        return !msg;
      };
      fields.forEach(function (f) {
        f.addEventListener(f.type === "radio" ? "change" : "blur", function () { if (f.value || f.type === "radio") check(f); });
      });
      form.addEventListener("submit", function (e) {
        e.preventDefault();
        var hp = form.elements.website;
        if (hp && hp.value) return; // honeypot
        var firstBad = null, seen = {};
        fields.forEach(function (f) {
          if (f.type === "radio") { if (seen[f.name]) return; seen[f.name] = true; }
          if (!check(f) && !firstBad) firstBad = f;
        });
        if (firstBad) { firstBad.focus(); if (status) status.textContent = "Please fix the highlighted fields."; return; }
        if (status) status.textContent = form.dataset.success || "Thanks! This is a demo, so nothing was sent.";
        form.reset();
      });
    });
  }
})();
