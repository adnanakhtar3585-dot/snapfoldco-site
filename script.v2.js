// SnapFoldCo — front-end behaviour. Tracking: one GA4 lead event only (see form handler).
// 1) Before/After toggle (index hero #compare + field #compare-2)
// 2) FAQ accordion (index preview + faq page)
// 3) Reveal-on-scroll (respects prefers-reduced-motion)
// 4) Audit form: validates, then POSTs on-site to the Apps Script receiver
//    (Google Sheet + email notification). On failure it shows a mailto
//    fallback. Bots get a fake success and nothing is sent.
(function () {
  "use strict";

  var reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  // ---- 1) Before / After toggle (hero #compare + #compare-2) ----
  // 10 Dec 2026: replaces the drag slider. The side-by-side reflow fixed
  // panel-edge clipping, but live QA found the centred drag handle itself
  // covered the first letter of "reception" at 50% — a handle over text
  // can never be fully readable. Both views are now full-width panels
  // switched by the segmented Before / After buttons in the same
  // .compare-wrap (data-view="before"|"after"); the inactive panel is
  // hidden with the [hidden] attribute, so nothing can overlap or clip
  // the text at any width. Arrow keys on a toggle button switch views
  // (Left = Before, Right = After); aria-pressed tracks the active view.
  function initToggle(compare) {
    var wrap = compare.closest(".compare-wrap");
    if (!wrap) return;
    var buttons = wrap.querySelectorAll("[data-view]");
    var panels = compare.querySelectorAll(".compare-layer");
    if (!buttons.length || !panels.length) return;
    function show(view) {
      panels.forEach(function (panel) {
        panel.hidden = !panel.classList.contains("compare-" + view);
      });
      buttons.forEach(function (btn) {
        var active = btn.getAttribute("data-view") === view;
        btn.classList.toggle("active", active);
        btn.setAttribute("aria-pressed", active ? "true" : "false");
      });
    }
    buttons.forEach(function (btn) {
      btn.addEventListener("click", function () { show(btn.getAttribute("data-view")); });
    });
    wrap.addEventListener("keydown", function (e) {
      if (!e.target || !e.target.hasAttribute || !e.target.hasAttribute("data-view")) return;
      if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
      var view = e.key === "ArrowLeft" ? "before" : "after";
      show(view);
      var btn = wrap.querySelector('[data-view="' + view + '"]');
      if (btn) btn.focus();
      e.preventDefault();
    });
    // Sync panels with the active button in the markup (default: After).
    var initial = wrap.querySelector("[data-view].active");
    show(initial ? initial.getAttribute("data-view") : "after");
  }
  var heroCompare = document.getElementById("compare");
  if (heroCompare) initToggle(heroCompare);
  var fieldCompare = document.getElementById("compare-2");
  if (fieldCompare) initToggle(fieldCompare);

  // ---- 2) FAQ accordion ----
  var accItems = document.querySelectorAll(".acc-item");
  accItems.forEach(function (item) {
    var btn = item.querySelector(".acc-btn");
    var panel = item.querySelector(".acc-panel");
    if (!btn || !panel) return;
    // Open state from markup (first item carries .open).
    function openItem() {
      item.classList.add("open");
      btn.setAttribute("aria-expanded", "true");
      panel.style.maxHeight = panel.scrollHeight + "px";
    }
    function closeItem() {
      item.classList.remove("open");
      btn.setAttribute("aria-expanded", "false");
      panel.style.maxHeight = "0px";
    }
    if (item.classList.contains("open")) openItem();
    btn.addEventListener("click", function () {
      if (item.classList.contains("open")) {
        closeItem();
      } else {
        // One open at a time within the same list.
        var list = item.closest(".faq-list");
        if (list) {
          list.querySelectorAll(".acc-item.open").forEach(function (other) {
            if (other !== item) {
              other.classList.remove("open");
              var ob = other.querySelector(".acc-btn");
              var op = other.querySelector(".acc-panel");
              if (ob) ob.setAttribute("aria-expanded", "false");
              if (op) op.style.maxHeight = "0px";
            }
          });
        }
        openItem();
      }
    });
    window.addEventListener("resize", function () {
      if (item.classList.contains("open")) panel.style.maxHeight = panel.scrollHeight + "px";
    });
  });

  // ---- 3) Reveal on scroll ----
  var revealEls = document.querySelectorAll(".reveal");
  if (reduceMotion || !("IntersectionObserver" in window)) {
    revealEls.forEach(function (el) { el.classList.add("in"); });
  } else {
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) {
          entry.target.classList.add("in");
          io.unobserve(entry.target);
        }
      });
    }, { threshold: 0.12, rootMargin: "0px 0px -40px 0px" });
    revealEls.forEach(function (el) { io.observe(el); });
  }

  // ---- 4) Free audit form ----
  var form = document.getElementById("audit-form");
  if (!form) return;

  var fields = {
    business: document.getElementById("f-business"),
    maps: document.getElementById("f-maps"),
    city: document.getElementById("f-city"),
    email: document.getElementById("f-email"),
    issue: document.getElementById("f-issue")
  };
  var errBox = document.getElementById("form-error");
  var confirmBox = document.getElementById("form-confirm");
  var formOpenedAt = Date.now();
  var summary = {
    business: document.getElementById("sum-business"),
    maps: document.getElementById("sum-maps"),
    email: document.getElementById("sum-email"),
    issue: document.getElementById("sum-issue")
  };

  function validEmail(v) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(v);
  }
  function validMaps(v) {
    return /^https?:\/\//i.test(v) && /(google\.com\/maps|maps\.app\.goo\.gl|goo\.gl\/maps|maps\.google)/i.test(v);
  }

  form.addEventListener("submit", function (e) {
    e.preventDefault();
    var business = fields.business.value.trim();
    var maps = fields.maps.value.trim();
    var city = fields.city ? fields.city.value.trim() : "";
    var email = fields.email.value.trim();
    var issue = fields.issue.value.trim();

    var problems = [];
    if (!business) problems.push("Please enter your business name.");
    if (!maps && !city) {
      problems.push("Please paste your Google Maps link, or add your city and state so we can find the listing.");
    } else if (maps && !validMaps(maps)) {
      problems.push("That doesn't look like a Google Maps link — paste the link from your Google Business Profile / Maps listing.");
    }
    if (!email) {
      problems.push("Please enter your email so we can send the audit.");
    } else if (!validEmail(email)) {
      problems.push("That email address doesn't look right — please check it.");
    }

    if (problems.length) {
      errBox.textContent = problems.join(" ");
      errBox.classList.add("show");
      confirmBox.classList.remove("show");
      errBox.scrollIntoView({ behavior: "smooth", block: "center" });
      return;
    }
    errBox.classList.remove("show");

    var honeypot = document.getElementById("f-website");
    var tooFast = Date.now() - formOpenedAt < 2500;

    // Fill in the confirmation summary.
    summary.business.textContent = business;
    summary.maps.textContent = maps || (business + ", " + city);
    summary.email.textContent = email;
    summary.issue.textContent = issue || "—";

    function showSuccess() {
      confirmBox.classList.add("show");
      confirmBox.scrollIntoView({ behavior: "smooth", block: "center" });
      var btn = form.querySelector("button[type=submit]");
      btn.textContent = "Request received ✓";
      btn.disabled = true;
    }
    function showFailure() {
      errBox.innerHTML = "Something went wrong sending your request — please email us directly at <a href=\"mailto:contact@xarish.com?subject=" + encodeURIComponent("Free GBP audit — " + business) + "\">contact@xarish.com</a>.";
      errBox.classList.add("show");
      errBox.scrollIntoView({ behavior: "smooth", block: "center" });
    }

    // Bots (honeypot filled or inhumanly fast) get a fake success — nothing is sent.
    if ((honeypot && honeypot.value) || tooFast) { showSuccess(); return; }

    // Save locally as a backup record on this device.
    try {
      var stored = JSON.parse(localStorage.getItem("snapfoldco-audit-requests") || "[]");
      stored.push({ business: business, maps: maps, email: email, issue: issue, at: new Date().toISOString() });
      localStorage.setItem("snapfoldco-audit-requests", JSON.stringify(stored));
    } catch (err) { /* localStorage unavailable — continue anyway */ }

    var submitBtn = form.querySelector("button[type=submit]");
    submitBtn.disabled = true;
    submitBtn.textContent = "Sending…";
    // GA4 lead event fires on VALID submit, before the network request:
    // previously it waited for the no-cors fetch to resolve, so a slow/
    // hung request or a tab close lost the lead in GA4 (form_submit=1,
    // generate_lead=0, Dec 2026). Beacon transport survives navigation.
    // Sheet + email remain the true delivery record.
    if (!form.dataset.leadFired && typeof gtag === "function") {
      form.dataset.leadFired = "1";
      gtag("event", "generate_lead", { form_name: "free_audit", page_location: location.href, transport_type: "beacon" });
    }
    // Direct POST to the Apps Script receiver. mode "no-cors" because Apps
    // Script does not send CORS headers: the response is opaque, so a
    // resolved fetch means the request was accepted for delivery.
    // (A Pages Function would give a readable response, but direct upload
    // serves functions/ as static files — it is not built as a worker.)
    fetch("https://script.google.com/macros/s/AKfycbwzK3MhOwnJstsobV9UCpUJ8-6Xy1YJhVL44j2jR8vL34wvVGePCWlTsDsKdUSbFw-Q/exec", {
      method: "POST",
      mode: "no-cors",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({ business: business, maps: maps || (business + ", " + city), email: email, issue: issue, website: "" })
    }).then(function () {
      showSuccess();
    }).catch(function () {
      submitBtn.disabled = false;
      submitBtn.textContent = "Get my free audit";
      showFailure();
    });
  });
})();

// Mobile navigation (hamburger). Present on all pages; no-op where absent.
(function () {
  var toggle = document.querySelector(".nav-toggle");
  var panel = document.getElementById("mobile-nav");
  if (!toggle || !panel) return;
  function setOpen(open) {
    toggle.setAttribute("aria-expanded", open ? "true" : "false");
    toggle.setAttribute("aria-label", open ? "Close menu" : "Open menu");
    toggle.classList.toggle("open", open);
    panel.hidden = !open;
  }
  toggle.addEventListener("click", function () { setOpen(panel.hidden); });
  panel.addEventListener("click", function (e) {
    if (e.target.closest("a")) setOpen(false);
  });
  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape") setOpen(false);
  });
})();

// Mailto clicks = lead intent (contact page has no form). Tracked as
// cta_click, NOT generate_lead, so lead counts stay honest.
document.addEventListener("click", function (e) {
  var a = e.target.closest && e.target.closest('a[href^="mailto:contact@xarish.com"]');
  if (a && typeof gtag === "function") {
    gtag("event", "cta_click", { cta_name: "mailto_contact", page_location: location.href, transport_type: "beacon" });
  }
});

// Lead follow-up demo (homepage #lf-form, 31 Dec 2026). Real free-audit
// lead capture via the same Apps Script receiver as #audit-form; previews
// personalise the three steps. generate_lead fires on valid submit with
// beacon transport (same fix as free_audit, Dec 2026).
(function () {
  var form = document.getElementById("lf-form");
  if (!form) return;
  var openedAt = Date.now();
  form.addEventListener("submit", function (e) {
    e.preventDefault();
    var business = document.getElementById("lf-business").value.trim();
    var email = document.getElementById("lf-email").value.trim();
    var city = document.getElementById("lf-city").value.trim();
    var issue = document.getElementById("lf-issue").value.trim();
    var err = document.getElementById("lf-error");
    var problems = [];
    if (!business) problems.push("Please enter your practice name.");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) problems.push("Please enter a valid email so we can send your audit.");
    if (problems.length) { err.textContent = problems.join(" "); err.classList.add("show"); return; }
    err.classList.remove("show");
    document.getElementById("lf-step1").textContent = "“Thanks for contacting " + business + " — we have your request and will reply within 1 business day.” Sent instantly to " + email + ".";
    document.getElementById("lf-step2").textContent = "Owner alert: new audit request from " + business + (city ? " (" + city + ")" : "") + " — " + (issue || "no message added") + ".";
    document.getElementById("lf-step3").textContent = "If there is no reply: Day 1 check-in, Day 3 helpful reminder, Day 7 final note — stopping the moment " + business + " answers.";
    var honeypot = document.getElementById("lf-website");
    if ((honeypot && honeypot.value) || Date.now() - openedAt < 2500) return;
    if (!form.dataset.leadFired && typeof gtag === "function") {
      form.dataset.leadFired = "1";
      gtag("event", "generate_lead", { form_name: "lead_followup_demo", page_location: location.href, transport_type: "beacon" });
    }
    var btn = form.querySelector("button[type=submit]");
    btn.disabled = true; btn.textContent = "Sending…";
    fetch("https://script.google.com/macros/s/AKfycbwzK3MhOwnJstsobV9UCpUJ8-6Xy1YJhVL44j2jR8vL34wvVGePCWlTsDsKdUSbFw-Q/exec", {
      method: "POST", mode: "no-cors",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({ business: business, maps: city ? business + ", " + city : business, email: email, issue: "[lead-followup demo] " + issue, website: "" })
    }).then(function () {
      btn.textContent = "Request received ✓";
    }).catch(function () {
      btn.disabled = false; btn.textContent = "Send test request";
      err.innerHTML = "Something went wrong — please email <a href=\"mailto:contact@xarish.com\">contact@xarish.com</a>.";
      err.classList.add("show");
    });
  });
})();
