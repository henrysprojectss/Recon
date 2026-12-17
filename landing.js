const steps = [
  [
    "Upload your CSV",
    "Start with the sample or bring a file of up to 100 recipients. RECON checks each wallet, amount and reference before you sign.",
    "CSV validated",
    "12 recipients",
    "5,500 USDC",
    0,
  ],
  [
    "Approve the first batch",
    "Review the next five payments in Varial. Your wallet signs the transaction. Your private key stays in your wallet.",
    "First batch confirmed",
    "5 of 12 paid",
    "2,000 USDC",
    5,
  ],
  [
    "Resume after an interruption",
    "Reopen the file with the same references. RECON skips confirmed payments and holds uncertain ones while it checks Stellar.",
    "Ready to resume",
    "7 left to pay",
    "3,500 USDC",
    5,
  ],
  [
    "Verify the receipts",
    "Compare each recorded transfer with Stellar’s transaction history. Download a report or open a receipt to inspect the batch.",
    "Payroll complete",
    "12 of 12 paid",
    "5,500 USDC",
    12,
  ],
];
const facts = [
  ["upload", 12, "Recipients in the sample CSV"],
  ["check", 5, "Paid before the interruption"],
  ["refresh-cw", 7, "Paid after reconnecting"],
  ["arrow-left-right", 0, "Extra transfers on retry"],
];
const safeguards = [
  [
    "wallet",
    "Your signature",
    "Review each batch in Varial on Stellar Testnet. The demo runs without a wallet.",
  ],
  [
    "layout-dashboard",
    "Stable references",
    "Keep the same reference when retrying. A different reference can pay someone again.",
  ],
  [
    "clock",
    "Pending payments",
    "A missing response leaves a payment on hold until its outcome can be checked.",
  ],
  [
    "arrow-up-right",
    "Traceable receipts",
    "Compare recipients, amounts and the USDC issuer with public Stellar operations.",
  ],
];
const links = [
  ["overview", "Overview"],
  ["workflow", "How it works"],
  ["limits", "Payment safety"],
  ["csv-guide", "CSV guide"],
];
const evidence = [
  [
    "First five payments",
    "736b17f8b98874e39fa4f5d6ec3e0cceb3276474910c8bbd9317c477dc546e5f",
  ],
  [
    "Remaining seven payments",
    "598ae1dba442cc0644b3015c4625cb9a9dfaf8d8d00582430f6ae94010f99d63",
  ],
];
function preview(i) {
  const [, , label, count, amount, done] = steps[i];
  return `<div class="proof-card" data-stage="${i}"><div>December payroll <span>0${i + 1} / 04</span></div><h3>${label}</h3><div class="slots">${Array.from({ length: 12 }, (_, j) => `<i class="${j < done ? "paid" : ""}" style="--j:${j}"></i>`).join("")}</div><div>${count}<b>${amount}</b></div></div>`;
}
export function mountHome({ main, logo, btn, icon, draw, csvHelp }) {
  const nav = links
    .map(([id, label]) => `<a href="#${id}">${label}</a>`)
    .join("");
  const ctas =
    btn("demo", "Try demo") +
    btn("connect", "Connect Varial " + icon("arrow-up-right"), "ghost");
  const ticker = [
    "Stellar Testnet",
    "CSV import",
    "USDC payments",
    "Varial wallet",
    "Duplicate checks",
    "Batch recovery",
    "Payment receipts",
    "Payroll reports",
  ];
  const repeated = (html) =>
    `<div class="track"><div>${html}</div><div aria-hidden="true">${html}</div></div>`;
  main.innerHTML = `<div class="home" id="top">
 <header><a href="#top" aria-label="RECON home">${logo}</a><div id="home-links">${nav}</div>${btn("demo", "Try demo")}<button id="mobile-nav" aria-label="Menu" aria-controls="home-links" aria-expanded="false"><i></i><i></i></button></header>
 <div class="orbit">
 <div class="planet"></div>
 <aside aria-label="Sample payroll progress"><small><i></i> Sample payroll <span>USDC</span></small>
 ${[0, 1, 2].map((i) => `<div style="--j:${i}">${icon(facts[i][0])}<div>${steps[i][2]}<em>${steps[i][3]} · ${steps[i][4]}</em></div></div>`).join("")}</aside>
 <h1><span>Payroll, right where</span><span>you left off.</span></h1>
 <footer><p>Send USDC on Stellar. If payroll stops halfway, check who’s been paid and resume with only the remaining recipients.</p><div class="actions">${ctas}</div></footer>
 </div>
 <div class="ticker">${repeated(ticker.map((t) => `<span>${t}</span>`).join(""))}</div>
 <div id="overview" class="inset"><div class="intro"><small>${icon("refresh-cw")} Payroll recovery</small><div><h2 class="lit">Five payments went through. Then your connection dropped. Who still needs to be paid?</h2><p>Upload the same payroll again. RECON finds the confirmed payments, holds any uncertain ones and prepares the rest for your approval.</p></div></div>
 <div class="numbers">${facts.map(([symbol, n, t]) => `<div>${icon(symbol)}<b data-count="${n}">${n}</b><p>${t}</p></div>`).join("")}</div><small>Example from the interactive demo · Simulated funds</small></div>
 <div class="paper">
 <div class="banner" aria-hidden="true">${repeated("One payroll <i>Two batches</i> One record ")}</div>
 <div id="workflow" class="inset"><small>${icon("layout-dashboard")} How it works</small>
 <h2>From spreadsheet<br>to final receipt.</h2>
 <div class="split"><div class="art"><canvas aria-hidden="true"></canvas>${preview(0)}</div>
 <div class="steps">${steps.map(([title, body], i) => `<details name="workflow" ${i === 0 ? "open" : ""}><summary>${title}</summary><p>${body}</p></details>`).join("")}</div></div></div></div>
 <div id="limits" class="inset"><small>${icon("wallet")} Payment safety</small>
 <div class="split"><h2>How RECON checks<br>each payment.</h2><p>Each reference belongs to a sender. RECON compares it with the payment history saved here. Payments made outside this installation won’t appear in that history.</p></div>
 <div class="safety">${safeguards.map(([symbol, title, body]) => `<div>${icon(symbol)}<h3>${title}</h3><p>${body}</p></div>`).join("")}</div>
 <div id="evidence"><small>${icon("arrow-up-right")} Stellar Testnet</small><h2>Inspect a real test run.</h2><p>12 recipients received 0.01 test USDC each. Open the public records for each batch below.</p>
 ${evidence.map(([title, hash], i) => `<a href="https://horizon-testnet.stellar.org/transactions/${hash}/operations" target="_blank" rel="noopener"><small>0${i + 1}</small>${title}<span>View on Stellar ${icon("arrow-up-right")}</span></a>`).join("")}</div></div>
 <div id="csv-guide" class="inset paper"><small>${icon("download")} CSV guide</small><div class="split"><h2>Prepare your<br>spreadsheet.</h2><div><p>Save a comma-separated file with 1–100 recipients. Use these four columns in order.</p>${csvHelp}<a href="/RECON-template.csv" download>Download blank template ↓</a></div></div></div>
 <div class="finale inset"><canvas aria-hidden="true"></canvas><h2>Interrupt a payroll.<br>See what happens next.</h2><div class="actions">${ctas}</div><p>No signup needed for the demo. Use fictional data only.</p></div>
 <footer class="inset"><div>${logo}<p>USDC payroll on Stellar Testnet</p></div><div>${nav}</div><div><a href="#evidence">Testnet evidence ↗</a><a href="#top">Back to top ↑</a></div></footer>
 <div class="signature" aria-hidden="true">RECON</div></div>`;
  draw();
  const home = main.querySelector(".home"),
    menu = home.querySelector("#mobile-nav");
  const toggle = (open) => menu.setAttribute("aria-expanded", String(open));
  menu.onclick = () => toggle(menu.getAttribute("aria-expanded") !== "true");
  home.addEventListener("click", (e) => {
    if (!menu.contains(e.target)) toggle(false);
  });
  home.onkeydown = (e) => {
    if (e.key === "Escape") {
      toggle(false);
      menu.focus();
    }
  };
  const panels = [...home.querySelectorAll(".steps details")];
  panels.forEach((panel, i) => {
    panel.ontoggle = () => {
      if (!panel.open) return;
      panels.forEach((p) => {
        if (p !== panel) p.open = false;
      });
      home.querySelector(".proof-card").outerHTML = preview(i);
    };
  });
  return animate(home);
}

function animate(home) {
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  const lit = home.querySelector(".lit");
  lit.innerHTML = lit.textContent
    .split(" ")
    .map((w) => "<span>" + w + "</span>")
    .join(" ");
  const header = home.querySelector("header"),
    papers = [...home.querySelectorAll(".paper")];
  const planet = home.querySelector(".planet");
  let raf;
  function scroll() {
    raf = 0;
    const y = header.offsetHeight / 2;
    header.classList.toggle(
      "light",
      papers.some((el) => {
        const r = el.getBoundingClientRect();
        return r.top <= y && r.bottom > y;
      }),
    );
    if (motion.matches) return;
    planet.style.translate = "0 " + Math.min(100, scrollY * 0.13) + "px";
    const pct =
      (innerHeight * 0.87 - lit.getBoundingClientRect().top) /
      (innerHeight * 0.5);
    [...lit.children].forEach(
      (el, i) =>
        (el.style.opacity = Math.min(
          1,
          Math.max(0.23, (pct - i / lit.children.length) * 6),
        )),
    );
  }
  function onScroll() {
    if (!raf) raf = requestAnimationFrame(scroll);
  }
  window.addEventListener("scroll", onScroll, { passive: true });
  window.addEventListener("resize", onScroll);
  scroll();
  const observer = new IntersectionObserver(
    (entries) => {
      for (const { target, isIntersecting } of entries) {
        if (!isIntersecting) continue;
        target.classList.add("seen");
        observer.unobserve(target);
        if (!target.dataset.count || motion.matches) continue;
        const start = performance.now();
        function tick(now) {
          const pct = Math.min(1, Math.max(0, (now - start) / 1000));
          target.textContent = Math.round(
            +target.dataset.count * (1 - (1 - pct) ** 3),
          );
          if (pct < 1 && home.isConnected) requestAnimationFrame(tick);
        }
        requestAnimationFrame(tick);
      }
    },
    { threshold: 0.08 },
  );
  home
    .querySelectorAll(
      "[data-count],.inset h2:not(.lit),.safety>div,.art,.steps details,#evidence a",
    )
    .forEach((el, i) => {
      el.classList.add("reveal");
      el.style.setProperty("--delay", (i % 4) * 50 + "ms");
      observer.observe(el);
    });
  const stops = [...home.querySelectorAll("canvas")].map((c) =>
    fibers(c, motion),
  );
  return () => {
    window.removeEventListener("scroll", onScroll);
    window.removeEventListener("resize", onScroll);
    cancelAnimationFrame(raf);
    observer.disconnect();
    stops.forEach((stop) => stop());
  };
}

// Light travelling along parallel optical strands, drawn only while visible.
function fibers(canvas, motion) {
  const ctx = canvas.getContext("2d"),
    wide = canvas.parentElement.classList.contains("finale");
  let seed = 142,
    frame,
    visible = false,
    last = -100;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const strands = Array.from({ length: wide ? 380 : 190 }, () => [
    random(),
    random(),
    random(),
    random(),
  ]);
  function paint(t) {
    if (!visible) return;
    if (!motion.matches) frame = requestAnimationFrame(paint);
    if (t - last < 40 && !motion.matches) return;
    last = t;
    const w = canvas.width,
      h = canvas.height;
    ctx.clearRect(0, 0, w, h);
    ctx.globalCompositeOperation = "lighter";
    for (const [a, b, c, d] of strands) {
      const x = wide ? w * (0.68 + (a - 0.5) * 1.6) : a * w;
      const y = wide ? h * (b * 0.84) : b * h;
      const dx = wide ? (x - w * 0.68) * 0.45 : (x - w * 0.5) * 0.1;
      const dy = wide ? (y + h * 0.13) * 0.75 : h * 0.5;
      const p = (c + t * 0.00006 * (0.3 + d)) % 1;
      const px = x + dx * p,
        py = y + dy * p;
      const radius = ((0.6 + d ** 4 * 5) * w) / (wide ? 1600 : 900);
      ctx.beginPath();
      ctx.moveTo(x - dx, y - dy);
      ctx.lineTo(px, py);
      ctx.strokeStyle = "rgba(138,116,255," + (0.025 + d * 0.12) + ")";
      ctx.lineWidth = radius * 0.48;
      ctx.stroke();
      const color = "rgba(169,150,255," + (1 - p) * (0.25 + d * 0.73) + ")";
      ctx.fillStyle = color;
      ctx.beginPath();
      ctx.arc(px, py, radius, 0, Math.PI * 2);
      ctx.fill();
      if (d > 0.65) {
        const g = ctx.createRadialGradient(px, py, 0, px, py, radius * 5);
        g.addColorStop(0, color);
        g.addColorStop(1, "transparent");
        ctx.fillStyle = g;
        ctx.fillRect(
          px - radius * 5,
          py - radius * 5,
          radius * 10,
          radius * 10,
        );
      }
    }
  }
  const resize = new ResizeObserver(() => {
    canvas.width = Math.min(1900, canvas.clientWidth * 1.6);
    canvas.height = Math.min(1200, canvas.clientHeight * 1.6);
    last = -100;
    cancelAnimationFrame(frame);
    paint(performance.now());
  });
  resize.observe(canvas);
  const io = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    cancelAnimationFrame(frame);
    paint(performance.now());
  });
  io.observe(canvas);
  return () => {
    cancelAnimationFrame(frame);
    io.disconnect();
    resize.disconnect();
  };
}
