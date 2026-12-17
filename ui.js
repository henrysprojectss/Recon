import { mountHome } from "./landing.js";
import {
  requestAccess,
  getNetwork,
  signTransaction,
} from "@stellar/freighter-api";
import {
  createIcons,
  LayoutDashboard,
  ArrowLeftRight,
  Plus,
  ArrowUpRight,
  Wallet,
  Clock,
  Download,
  Upload,
  X,
  LogOut,
  RefreshCw,
  ChevronDown,
  Check,
  Users,
  FolderClock,
  Bell,
  CircleHelp,
  LifeBuoy,
} from "lucide";
const icons = {
  LayoutDashboard,
  ArrowLeftRight,
  Plus,
  ArrowUpRight,
  Wallet,
  Clock,
  Download,
  Upload,
  X,
  LogOut,
  RefreshCw,
  ChevronDown,
  Check,
  Users,
  FolderClock,
  Bell,
  CircleHelp,
  LifeBuoy,
};
const $ = (s) => document.querySelector(s),
  main = $("main"),
  modal = $("dialog");
const icon = (x) => `<i data-lucide="${x}"></i>`;
const draw = () => createIcons({ icons });
const esc = (x) =>
  String(x)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
const money = (n) =>
  n == null
    ? "Unavailable"
    : n.toLocaleString("en-US", { style: "currency", currency: "USD" });
const total = (rows) => rows.reduce((n, r) => n + r.cents, 0) / 100;
const date = (n) =>
  new Date(n).toLocaleString("en-GB", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
const btn = (action, label, style = "") =>
  `<button class="${style}" data-action="${action}">${label}</button>`;
const logo = '<strong><span class="rings"></span>RECON</strong>';
let token = sessionStorage.token,
  state,
  tab = "Dashboard",
  period = 7,
  review = [],
  draft,
  busy = false,
  timer,
  filter = "",
  status = "",
  day = "";
const demo = () => token?.startsWith("demo-");
const key = () => "draft:" + state.sender;
async function api(action, data = {}) {
  const res = await fetch("/api/" + action, {
    method: "POST",
    headers: { authorization: token || "", "content-type": "application/json" },
    body: JSON.stringify(data),
  });
  const json = await res.json();
  if (json.error) throw Error(json.error);
  return json;
}
function notice(msg) {
  const out = $("output");
  out.textContent = msg;
  out.hidden = false;
  clearTimeout(timer);
  timer = setTimeout(() => (out.hidden = true), 6500);
}
function dialog(title, content) {
  modal.innerHTML = `<header><h2>${title}</h2>${btn("close", icon("x"))}</header>${content}`;
  modal.showModal();
  modal.scrollTop = 0;
  draw();
}
function graph(paid) {
  const length = period === 1 ? 12 : period,
    step = period === 1 ? 7200000 : 86400000;
  const start = new Date();
  start.setHours(0, 0, 0, 0);
  const points = Array.from({ length }, (_, i) => {
    const time = start.getTime() + (period === 1 ? i : i - length + 1) * step;
    const rows = paid.filter((r) => r.time >= time && r.time < time + step);
    return {
      label:
        period === 1
          ? String(i * 2).padStart(2, "0") + ":00"
          : new Date(time).toLocaleDateString("en-GB", {
              day: "numeric",
              month: "short",
            }),
      value: total(rows),
      count: rows.length,
    };
  });
  const max = Math.max(0.01, ...points.map((p) => p.value)) * 1.15;
  const xy = points.map((p, i) => [
    (i * 700) / (length - 1),
    188 - (180 * p.value) / max,
  ]);
  const line = xy
    .map(([x, y], i) => (i ? "L" + x + "," + y : "M0," + y))
    .join(" ");
  return `<section class="graph"><header><div><small>MONEY DISTRIBUTED</small><h1>${money(points.reduce((a, p) => a + p.value, 0))} <em>USDC</em></h1></div><select id="period">${[1, 7, 30, 90].map((n) => `<option value="${n}" ${period === n ? "selected" : ""}>${n === 1 ? "Today" : "Last " + n + " days"}</option>`).join("")}</select></header>
 <div class="plot"><svg viewBox="0 0 700 200" preserveAspectRatio="none"><defs><linearGradient id="fill" x2="0" y2="1"><stop stop-color="#b7a2ff" stop-opacity=".48"/><stop offset="1" stop-color="#ac92ff" stop-opacity=".04"/></linearGradient></defs><path d="${line} L700,198 L0,198Z" fill="url(#fill)"/><path d="${line}" fill="none" stroke="#dbd2ff" stroke-width="2"/></svg>
 ${points.map((p, i) => `<div tabindex="0" class="point" style="left:${(i * 100) / (length - 1)}%;width:${100 / length}%"><b>${p.label} · ${money(p.value)} · ${p.count} paid</b>${i % Math.ceil(length / 7) === 0 ? "<em>" + p.label + "</em>" : ""}</div>`).join("")}</div></section>`;
}
function table(rows, mode = false) {
  return `<div class="scroll"><table><thead><tr><th>Recipient</th><th>Reference</th><th>Amount</th><th>Status</th></tr></thead><tbody>${rows.map((r) => `<tr ${r.hash ? 'data-action="receipt:' + r.ref + '" tabindex="0"' : ""}><td>${esc(r.name)}<em>${mode ? esc(r.wallet.slice(0, 6) + "…" + r.wallet.slice(-6)) : date(r.time)}</em></td><td>${esc(r.ref)}</td><td>${money(r.cents / 100)}</td><td><span class="${r.status}">${r.status}</span></td></tr>`).join("")}</tbody></table>${!rows.length ? "<p>No payments to show.</p>" : ""}</div>`;
}
function dashboard() {
  const paid = state.history.filter((r) => r.status === "Confirmed");
  const rows = draft ? review : state.history;
  const done = rows.filter((r) => r.status === "Confirmed").length,
    pct = rows.length ? (100 * done) / rows.length : 0;
  const card = (label, value, symbol) =>
    `<section class="balance"><small>${icon(symbol)} ${label}</small><h2>${money(value)}</h2><em>USDC</em></section>`;
  return `<div class="grid"><div>${graph(paid)}<div class="lower"><section><header>Recent payments${btn("Transactions", "View all ↗")}</header>${table(state.history.slice(0, 5))}</section><div class="cards">${card("Available", state.balance, "wallet")}${card("Outstanding", total(rows.filter((r) => r.status !== "Confirmed")), "clock")}</div></div></div>
 <section class="side"><header>Payroll completion</header><p>${esc(draft?.payroll || "No active payroll")}</p><div class="gauge" style="--pct:${pct * 1.8}deg"><h1>${pct.toFixed(1)}%</h1>${done} of ${rows.length} paid</div>
 ${draft && done < rows.length ? btn("resume", "Resume payroll", "primary full") : ""}
 ${draft ? btn("verify", "Verify payroll", "full verify") : ""}
 ${demo() && draft && done > 0 && done < rows.length ? btn("interrupt", "Simulate interruption", "full verify") : ""} 
 ${rows.some((r) => r.status === "Pending") ? "<p>Checking Stellar every 15 seconds. Unsigned batches usually unlock after four minutes. Keep your original CSV.</p>" : ""}
 <header>Live transactions <i class="dot"></i></header>
 ${
   state.history
     .slice(0, 7)
     .map((r) =>
       btn(
         "receipt:" + r.ref,
         `${icon("arrow-up-right")}<div>${esc(r.name)}<em>${r.status} · ${date(r.time)}</em></div><b>${money(r.cents / 100)}</b>`,
         "feed",
       ),
     )
     .join("") || "<p>Payments will appear here as you send them.</p>"
 }</section></div>`;
}
function transactions() {
  const blocked = state.history.filter((r) =>
    state.blocks.some((b) => b.ref === r.ref),
  );
  const filtered = state.history.filter(
    (r) =>
      (!status || r.status === status) &&
      (!filter || r.payroll === filter) &&
      (!day || new Date(r.time).toLocaleDateString("sv-SE") === day),
  );
  const select = (id, items, value) =>
    `<select id="${id}"><option value="">All ${id}</option>${items.map((x) => `<option ${x === value ? "selected" : ""}>${esc(x)}</option>`).join("")}</select>`;
  return `<details><summary>Duplicates Prevented <b>${money(total(blocked))} · ${state.blocks.length} attempts</b></summary>${
    blocked.length
      ? `<div class="scroll"><table><thead><tr><th>Recipient · Receipt</th><th>Unique value</th><th>Attempts</th><th>Blocked at · local time</th></tr></thead><tbody>${blocked
          .map((r) => {
            const hits = state.blocks.filter((b) => b.ref === r.ref);
            return `<tr><td>${btn("receipt:" + r.ref, esc(r.name) + " · " + esc(r.ref) + " ↗", "link")}</td><td>${money(r.cents / 100)}</td><td>${hits.length}</td><td>${hits.map((b) => "<time>" + esc(new Date(b.time).toLocaleString()) + "</time>").join("")}</td></tr>`;
          })
          .join("")}</tbody></table></div>`
      : "<p>No blocked attempts recorded.</p>"
  }</details>
 <section><input id="search" type="search" aria-label="Search transactions" placeholder="Search name, wallet, payroll or reference"><header class="filters">${select("payrolls", [...new Set(state.history.map((r) => r.payroll))], filter)}${select("statuses", ["Pending", "Confirmed"], status)}<input id="day" type="date" value="${day}">${btn("report", icon("download") + " Full report")}</header>${table(filtered)}</section>`;
}
function mountMenus(root = main) {
  for (const select of root.querySelectorAll("select")) {
    const wrap = document.createElement("div");
    wrap.className = "picker";
    select.before(wrap);
    select.hidden = true;
    const trigger = document.createElement("button");
    trigger.id = select.id + "-trigger";
    trigger.setAttribute("aria-haspopup", "listbox");
    trigger.setAttribute("aria-expanded", "false");
    trigger.innerHTML =
      esc(select.selectedOptions[0].textContent) + icon("chevron-down");
    const list = document.createElement("div");
    list.role = "listbox";
    list.id = select.id + "-options";
    list.setAttribute("aria-labelledby", trigger.id);
    trigger.setAttribute("aria-controls", list.id);
    list.hidden = true;
    wrap.append(trigger, list);
    const options = [...select.options].map((option) => {
      const item = document.createElement("button");
      item.role = "option";
      item.setAttribute("aria-selected", String(option.selected));
      item.innerHTML =
        esc(option.textContent) + (option.selected ? icon("check") : "");
      item.onclick = () => {
        select.value = option.value;
        if (root === modal) {
          trigger.innerHTML = esc(option.textContent) + icon("chevron-down");
          options.forEach((el, i) => {
            el.setAttribute(
              "aria-selected",
              String(i === select.selectedIndex),
            );
            el.innerHTML =
              esc(select.options[i].textContent) +
              (i === select.selectedIndex ? icon("check") : "");
          });
          toggle(false);
          draw();
        }
        select.dispatchEvent(new Event("change", { bubbles: true }));
        document.getElementById(trigger.id)?.focus();
      };
      list.append(item);
      return item;
    });
    function toggle(open) {
      list.hidden = !open;
      trigger.setAttribute("aria-expanded", String(open));
      if (open) options[select.selectedIndex].focus();
    }
    trigger.onclick = () => toggle(list.hidden);
    wrap.onfocusout = (e) => {
      if (!wrap.contains(e.relatedTarget)) toggle(false);
    };
    wrap.onkeydown = (e) => {
      if (e.key === "Escape") {
        if (!list.hidden) e.preventDefault();
        toggle(false);
        trigger.focus();
        return;
      }
      if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(e.key)) return;
      e.preventDefault();
      if (list.hidden) return toggle(true);
      const i = options.indexOf(document.activeElement);
      options[
        e.key === "Home"
          ? 0
          : e.key === "End"
            ? options.length - 1
            : (i + (e.key === "ArrowDown" ? 1 : -1) + options.length) %
              options.length
      ].focus();
    };
  }
}
function avatar() {
  const image = localStorage.getItem("avatar:" + state.sender);
  return image?.startsWith("data:image/")
    ? '<img src="' + esc(image) + '" alt="">'
    : '<img src="/avatar.svg" alt="">';
}
function profile() {
  dialog(
    "Profile",
    `<div class="identity">${avatar()}<div>${demo() ? "Demo user" : "Stellar testnet"}<em>${demo() ? "Simulated funds" : state.sender}</em></div></div><label>Choose a profile picture<input type="file" id="photo" accept="image/jpeg,image/png,image/webp"></label><p>Saved on this browser only.</p>${btn("exit", icon("log-out") + " Exit")}`,
  );
}

let mappingSource,
  people = [];
const alertKey = () => "read:" + state.sender;
const runs = () => state.runs || [];
const contacts = () => state.contacts || [];
const unread = () =>
  runs().filter(
    (r) => r.latest?.time > Number(localStorage.getItem(alertKey()) || 0),
  ).length;
function changesPanel(diff) {
  if (!diff) return "";
  const count = (kind) => diff.changes.filter((x) => x.kind === kind).length;
  const info = (r) =>
    r
      ? `<b>${money(r.cents / 100)} · ${esc(r.name)}</b><em>${esc(r.wallet)}</em>`
      : "—";
  return `<details class="comparison" ${diff.changes.length ? "open" : ""}><summary>Compared with ${esc(diff.payroll)} · ${diff.id.slice(0, 7)}</summary>
 <p>${diff.unchanged} unchanged · ${count("Changed")} changed · ${count("Added")} added · ${count("Removed")} removed</p>
 ${diff.changes.length ? "<small>Matched by reference. Removing a row does not reverse an earlier payment.</small>" : ""}
 ${diff.changes.map((c) => `<div class="change"><strong>${c.kind} · ${esc(c.ref)}</strong><div><small>Previous</small>${info(c.before)}</div><div><small>Current</small>${info(c.after)}</div></div>`).join("")}</details>`;
}
function warningPanel(flags, warnings) {
  if (!flags.length && !warnings.length) return "";
  return `<div class="caution"><b>Check these payments before sending</b>
 ${warnings.length ? "<p>Same wallet and amount in this file, a pending transfer or the past 24 hours.</p>" : ""}
 ${warnings.map((w) => `<p>${esc(w.ref)} matches ${esc(w.original)} · ${esc(w.status)} ${w.time ? date(w.time) : ""}</p>`).join("")}
 ${flags.map((f) => `<p>${esc(f.ref)} · ${esc(f.reason)} ${f.median ? money(f.median / 100) : ""}${f.refs ? " · " + esc(f.refs.join(", ")) : ""}</p>`).join("")}
 <label><input type="checkbox" id="ack"> I reviewed the flagged details and intend these payments.</label></div>`;
}
function recovery() {
  const open = runs().filter((r) => r.status !== "Complete");
  const scenarios = [
    [
      "drop",
      "refresh-cw",
      "Connection lost",
      "Stop after five payments and recover seven.",
    ],
    [
      "duplicate",
      "upload",
      "Duplicate upload",
      "Retry a completed file and inspect the blocked rows.",
    ],
    [
      "reject",
      "wallet",
      "Approval declined",
      "Review an unsigned payroll and try again.",
    ],
  ];
  const guidance = {
    Conflict: "Compare the original references before making changes.",
    Pending:
      "Wait for confirmation. Review the pending receipt before retrying.",
    "In progress": "Review only the remaining payments.",
    Ready: "Review this file before signing.",
  };
  const rows = open
    .map(
      (r) =>
        `<div class="case"><div><small>${r.status} · ${r.id.slice(0, 7)}</small><h3>${esc(r.payroll)}</h3><em>${r.paid} of ${r.count} paid · ${r.pending} pending</em></div><p>${guidance[r.status]}<em>${r.status === "Conflict" ? "Check original details" : money(r.remaining / 100) + " unreserved"}</em></p><footer>${btn("run:" + r.id, "Timeline")}${r.status === "Pending" ? btn("refresh", "Check status", "primary") : btn("continue:" + r.id, "Review", "primary")}</footer></div>`,
    )
    .join("");
  return `<section><header>Payrolls to review <small>${open.length} open</small></header>
 ${rows || '<div class="clear-state">' + icon("check") + "<h3>No open payrolls</h3><p>Interrupted runs and unresolved payments will appear here.</p></div>"}</section>
 ${demo() ? `<section class="scenarios"><header>Failure simulator <small>Demo only</small></header><p>Each scenario uses a separate simulated account. Return to your original demo at any time.</p><div>${scenarios.map(([id, symbol, title, description]) => btn("scenario:" + id, `${icon(symbol)}<b>${title}</b><em>${description}</em>`)).join("")}</div></section>` : "<p>To practice failures without signing transactions, exit and choose Try demo.</p>"}`;
}
async function simulate(scenario) {
  if (!demo() || !["drop", "duplicate", "reject"].includes(scenario)) return;
  token = "demo-" + crypto.randomUUID();
  tab = "Dashboard";
  await refresh();
  const data = { csv: state.sample, payroll: "Practice payroll" };
  const first = await api("review", data);
  const item = { ...data, id: first.id };
  localStorage.setItem(key(), JSON.stringify(item));
  if (scenario === "reject") {
    await api("reject", { id: item.id });
    await refresh();
    return dialog(
      "Approval declined",
      "<small>Simulation · no wallet request</small><p>All 12 payments remain unpaid. Review the same file before trying again.</p>" +
        btn("retry", "Review again", "primary"),
    );
  }
  const refs = first.rows.map((r) => r.ref);
  await api("prepare", {
    ...data,
    testInterruption: true,
    expected: refs.slice(0, 5),
  });
  if (scenario === "drop") {
    await refresh();
    return action("interrupt");
  }
  await api("prepare", { ...data, expected: refs.slice(5) });
  await refresh();
  return inspect(item);
}

function payrolls() {
  return `<section><header>Payroll history <small>${runs().length} saved</small></header><p>Open a payroll to see its timeline, check receipts or resume payments.</p>
 ${
   runs()
     .map((r) =>
       btn(
         "run:" + r.id,
         `<div>${esc(r.payroll)}<em>${date(r.created)} · ${r.id.slice(0, 7)} · ${r.paid}/${r.count} paid</em></div><div>${money(r.cents / 100)}<em>${r.status}</em></div>${icon("chevron-down")}`,
         "run-row",
       ),
     )
     .join("") || "<p>Review your first CSV to save a payroll.</p>"
 }</section>`;
}
async function timeline(id) {
  const item = await api("run", { id });
  dialog(
    esc(item.payroll),
    `
 <small>${item.status} · ${item.id.slice(0, 7)}</small>
 <div class="metrics"><div>Total<b>${money(item.cents / 100)}</b></div><div>Confirmed<b>${item.paid} / ${item.count}</b></div></div>
 ${item.legacy ? "<p>Reconstructed from recorded payments with this label. Unsubmitted rows may be missing. Reupload the original CSV before resuming.</p>" : ""}
 <footer>${btn("open:" + id, "Open dashboard", "primary")}${btn("audit:" + id, "Verify payroll")}${btn("compare:" + id, "Compare CSV")}</footer>
 <h3>Timeline</h3><div class="timeline">${item.events.map((e) => `<div><small>${new Date(e.time).toLocaleString()}</small>${e.ref ? btn("receipt:" + e.ref, esc(e.message) + " ↗", "link") : esc(e.message)}</div>`).join("")}</div>`,
  );
}
function recipients() {
  return `<section><header>Address book ${btn("addPerson", "Add recipient")}</header><p>Select saved recipients to prepare a new payroll.</p>
 ${
   contacts()
     .map(
       (r, i) =>
         `<div class="person"><label><input type="checkbox" value="${i}"><div>${esc(r.name)}<em>${esc(r.wallet)}</em></div></label>${btn("edit:" + i, "Edit")}${btn("remove:" + i, "Remove")}</div>`,
     )
     .join("") ||
   "<p>Save recipients from a payroll review or add a Stellar address here.</p>"
 }
 ${contacts().length ? btn("compose", "Create payroll from selection", "primary") : ""}</section>`;
}
function contactForm(person) {
  dialog(
    person ? "Edit recipient" : "Add recipient",
    `<label>Recipient name<input id="person" value="${esc(person?.name || "")}" maxlength="80"></label><label>Stellar wallet<input id="address" value="${esc(person?.wallet || "")}" placeholder="G…" ${person ? "readonly" : ""}></label><p>To change a wallet, add a new address. Existing payment records stay unchanged.</p>${btn("store", "Save recipient", "primary")}`,
  );
}
function compose() {
  people = [...main.querySelectorAll(".person input:checked")].map(
    (el) => contacts()[+el.value],
  );
  if (!people.length || people.length > 100)
    throw Error("Choose 1–100 recipients.");
  dialog(
    "New payroll",
    `<label>Payroll name<input id="group" placeholder="Payroll name"></label><p>Use fresh references for new obligations. Keep original references for retries.</p>${people.map((r) => `<div class="entry"><b>${esc(r.name)}</b><em>${esc(r.wallet)}</em><div><input class="reference" placeholder="Reference" aria-label="Reference"><input class="amount" inputmode="decimal" placeholder="USDC" aria-label="USDC amount"></div></div>`).join("")}${btn("composeReview", "Review payments", "primary")}`,
  );
}
async function importFile(data) {
  const { columns, example } = await api("map", { csv: data.csv });
  if (
    columns.map((x) => x.toLowerCase()).join(",") ===
    "name,wallet,reference,amount"
  )
    return inspect(data);
  mappingSource = data;
  const fields = ["Name", "Wallet", "Reference", "Amount"];
  const matches = [
    /name|recipient|employee|beneficiary/i,
    /wallet|address|account/i,
    /reference|ref|id$/i,
    /amount|pay|usdc|salary/i,
  ];
  dialog(
    "Match CSV columns",
    `<p>Choose the source column for each field. Other columns are ignored.</p>
 ${fields.map((field, i) => `<label>${field}<select id="map-${i}" class="mapping"><option value="">Choose column</option>${columns.map((c, j) => `<option value="${j}" ${columns.findIndex((c) => matches[i].test(c)) === j ? "selected" : ""}>${esc(c)} · ${esc(example[j].slice(0, 20))}</option>`).join("")}</select></label>`).join("")}
 ${btn("map", "Check payments", "primary full")}`,
  );
  mountMenus(modal);
}
function notifications() {
  dialog(
    "Notifications",
    `<p>Latest update for each payroll on this account.</p>${
      runs()
        .map((r) =>
          btn(
            "run:" + r.id,
            `<div>${esc(r.payroll)} · ${r.status}<em>${esc(r.latest?.message || "Saved")}</em></div><small>${date(r.latest?.time || r.created)}</small>`,
            "run-row",
          ),
        )
        .join("") || "<p>No updates yet.</p>"
    }`,
  );
  localStorage.setItem(alertKey(), String(Date.now()));
  main.querySelector(".unread")?.classList.remove("unread");
}
function help() {
  dialog(
    "Help centre",
    [
      [
        "How can I compare two files?",
        "Open Payrolls, select the original and choose Compare CSV. References match rows even when the order changes. A removed row stays in the original payroll. Review the correct version before signing.",
      ],
      [
        "What gets flagged?",
        "RECON highlights different names using one wallet, changed details and payments at least three times the median for files of three or more rows. These checks are warnings. Paid references cannot be reused.",
      ],
      [
        "How do I practice recovery?",
        "In demo mode, open Recovery. Choose connection loss, a repeated upload or declined approval. Return to demo restores your previous simulated workspace.",
      ],
      [
        "Can someone check a payment without a wallet?",
        "Download a confirmed receipt from Transactions. The testnet QR opens public Stellar records for the whole batch. Share only with someone who should see the name, reference and addresses.",
      ],
      [
        "How do I import a payroll?",
        "Choose New payroll and upload a comma-separated CSV with 1–100 people. Match the four fields if your columns have different names.",
      ],
      [
        "Which reference should I use?",
        "Use a unique code such as DEC-001. Keep it unchanged for retries. Use a new code for a new payment. Changing a reference can pay someone again.",
      ],
      [
        "What does wallet health mean?",
        "On testnet, RECON checks that each unpaid wallet can receive the total USDC due to it. A trustline is permission to hold that issuer’s token. Demo wallets are simulated.",
      ],
      [
        "How do I recover a payment?",
        "Open Payrolls and choose the original payroll. Open its dashboard and resume. Keep your original CSV. If a payment is pending, wait for the Stellar check. Never change its reference to bypass a hold.",
      ],
      [
        "Why is a payment still pending?",
        "After a cancellation, leave the dashboard open for about four minutes. If the result stays uncertain, check the original hash on Stellar and keep the payment on hold.",
      ],
      [
        "How do I get a PDF?",
        "Open a completed payroll and select Verify payroll. Download the certificate after every payment matches. The PDF contains names and wallet addresses. Store it privately.",
      ],
      [
        "How do I connect a wallet?",
        "Use Varial on Stellar Testnet with test XLM for fees and test USDC for payments. Exit from Profile to reconnect. Never enter wallet secrets into RECON.",
      ],
    ]
      .map(([q, a]) => `<details><summary>${q}</summary><p>${a}</p></details>`)
      .join(""),
  );
}
async function feature(a) {
  const [cmd, id] = a.split(":");
  if (cmd === "scenario") return simulate(id);
  if (cmd === "original" && demo()) {
    token = localStorage.demo;
    tab = "Dashboard";
    return refresh();
  }
  if (cmd === "compare") {
    const original = await api("run", { id });
    upload(original);
    return;
  }
  if (cmd === "continue") {
    const item = await api("run", { id });
    return inspect({ csv: item.csv, payroll: item.payroll });
  }
  if (cmd === "run") return timeline(id);
  if (cmd === "alerts") return notifications();
  if (cmd === "help") return help();
  if (cmd === "open" || cmd === "audit") {
    const item = await api("run", { id });
    const data = { csv: item.csv, payroll: item.payroll, id };
    if (cmd === "audit") return verifyPayroll(data);
    localStorage.setItem(key(), JSON.stringify(data));
    tab = "Dashboard";
    modal.close();
    return refresh();
  }
  if (cmd === "map") {
    const mapping = [...modal.querySelectorAll(".mapping")].map((el) =>
      el.value === "" ? -1 : Number(el.value),
    );
    const { csv } = await api("map", { csv: mappingSource.csv, mapping });
    return inspect({
      payroll: mappingSource.payroll,
      baseline: mappingSource.baseline,
      csv,
    });
  }
  if (cmd === "certificate" || cmd === "share") {
    const response = await fetch(
      cmd === "share" ? "/api/receipt" : "/api/certificate",
      {
        method: "POST",
        headers: { authorization: token, "content-type": "application/json" },
        body: JSON.stringify(cmd === "share" ? { ref: id } : { id }),
      },
    );
    if (!response.ok) throw Error((await response.json()).error);
    const a = document.createElement("a");
    a.download = cmd === "share" ? "RECON-receipt.pdf" : "RECON-audit.pdf";
    a.href = URL.createObjectURL(await response.blob());
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 30000);
    return;
  }
  if (cmd === "addPerson" || cmd === "edit")
    return contactForm(contacts()[Number(id)]);
  if (cmd === "store") {
    await api("contact", {
      name: $("#person").value,
      wallet: $("#address").value.trim(),
    });
    modal.close();
    return refresh();
  }
  if (cmd === "remove")
    return dialog(
      "Remove recipient?",
      `<p>Remove ${esc(contacts()[id].name)} from your address book? Past payments will stay in history.</p>${btn("forget:" + id, "Remove recipient", "primary")}`,
    );
  if (cmd === "forget") {
    await api("contact", { wallet: contacts()[id].wallet, remove: true });
    modal.close();
    return refresh();
  }
  if (cmd === "compose") return compose();
  if (cmd === "composeReview") {
    const csv =
      "name,wallet,reference,amount\n" +
      people
        .map((r, i) =>
          [
            r.name,
            r.wallet,
            modal.querySelectorAll(".reference")[i].value,
            modal.querySelectorAll(".amount")[i].value,
          ]
            .map((x) => '"' + x.replaceAll('"', '""') + '"')
            .join(","),
        )
        .join("\n");
    return inspect({ csv, payroll: $("#group").value.trim() });
  }
  if (cmd === "saveContacts") {
    await api("saveContacts", { csv: draft.csv });
    const button = modal.querySelector("[data-action=saveContacts]");
    button.textContent = "Recipients saved";
    button.disabled = true;
  }
}

function render() {
  if (unmountHome) {
    unmountHome();
    unmountHome = null;
    window.scrollTo(0, 0);
    history.replaceState(null, "", location.pathname + location.search);
  }
  main.innerHTML = `<header>${logo}<small>${demo() ? "Demo · simulated funds" : "Stellar testnet · " + state.sender.slice(0, 6) + "…"}</small>${demo() ? (token !== localStorage.demo ? btn("original", "Return to demo") : btn("reset", "Fresh demo")) : ""}${btn("refresh", icon("refresh-cw"))}<button aria-label="Notifications" data-action="alerts" class="${unread() ? "unread" : ""}">${icon("bell")}</button><button aria-label="Help centre" data-action="help">${icon("circle-help")}</button><button class="avatar" aria-label="Profile" data-action="profile">${avatar()}</button></header>
 <div class="shell"><nav>${btn("Dashboard", icon("layout-dashboard") + "<span>Dashboard</span>", tab === "Dashboard" ? "active" : "")}${btn("Payrolls", icon("folder-clock") + "<span>Payrolls</span>", tab === "Payrolls" ? "active" : "")}${btn("Recipients", icon("users") + "<span>Recipients</span>", tab === "Recipients" ? "active" : "")}${btn("Recovery", icon("life-buoy") + "<span>Recovery</span>", tab === "Recovery" ? "active" : "")}${btn("Transactions", icon("arrow-left-right") + "<span>Transactions</span>", tab === "Transactions" ? "active" : "")}</nav>
 <article><header><h2>${tab}</h2>${btn("new", icon("plus") + " New payroll", "primary")}</header>${state.warning ? "<p>" + esc(state.warning) + "</p>" : ""}${tab === "Dashboard" ? dashboard() : tab === "Payrolls" ? payrolls() : tab === "Recipients" ? recipients() : tab === "Recovery" ? recovery() : transactions()}</article></div>`;
  main
    .querySelectorAll("nav button")
    .forEach((b) => (b.ariaLabel = b.dataset.action));
  mountMenus();
  draw();
}
async function refresh() {
  state = await api("state");
  // Keep the server's newest-first batch order, then sort references naturally.
  const batches = Map.groupBy(state.history, (row) => row.hash);
  const refs = new Intl.Collator("en", { numeric: true });
  state.history = [...batches.values()].flatMap((batch) =>
    batch.sort((a, b) => refs.compare(a.ref, b.ref)),
  );
  sessionStorage.token = token;
  draft = JSON.parse(localStorage.getItem(key()) || "null");
  review = [];
  if (draft) {
    const snapshot = await api("review", { ...draft, silent: true });
    review = snapshot.rows;
    draft.id = snapshot.id;
  }
  render();
}
const csvHelp = `<div class="scroll"><table><thead><tr><th>name</th><th>wallet</th><th>reference</th><th>amount</th></tr></thead><tbody><tr><td>Amara Obi</td><td>GABC…XYZ</td><td>DEC-001</td><td>250.50</td></tr></tbody></table></div><p>Use a full 56-character Stellar G address. The example is shortened. Give each payment a unique reference and keep it unchanged on retries. Enter positive USDC amounts with up to two decimals and no currency symbol.</p>`;
function upload(original = null) {
  dialog(
    original ? "Compare a revised CSV" : "New payroll",
    `${original ? "<p>Comparing with " + esc(original.payroll) + " · " + original.id.slice(0, 7) + "</p>" : ""}<label>Payroll name<input id="name" maxlength="60" value="${esc(original?.payroll || "December payroll")}"></label><label id="drop">${icon("upload")} Drop your CSV here or choose a file<input type="file" accept=".csv" id="file"></label><p>Up to 100 recipients. Match custom column names after uploading.</p>${csvHelp}<footer><a href="/RECON-template.csv" download>Blank CSV ↓</a>${demo() ? "" : '<a download href="/testnet.csv">12 test wallets · 0.12 USDC ↓</a>'}${demo() ? btn("sample", icon("download") + " Sample CSV") : ""}${demo() ? btn("use", "Use sample payroll", "primary") : ""}</footer>`,
  );
  $("#file").dataset.baseline = original?.id || "";
  $("#drop").ondragover = (e) => e.preventDefault();
  $("#drop").ondrop = (e) => {
    e.preventDefault();
    run(() => read(e.dataTransfer.files[0]));
  };
}
async function read(file) {
  if (!file || file.size > 120000) throw Error("Choose a CSV under 120 KB");
  await importFile({
    payroll: $("#name").value.trim(),
    csv: await file.text(),
    baseline: $("#file").dataset.baseline || undefined,
  });
}
async function inspect(data) {
  if (!data.payroll || data.payroll.length > 60)
    throw Error("Enter a payroll name up to 60 characters.");
  let report;
  try {
    report = await api("review", data);
  } catch (e) {
    if (!e.message.startsWith("Row ")) throw e;
    return dialog(
      "Check your CSV",
      "<p>Fix the following fields and upload the corrected file.</p>" +
        e.message
          .split(" · ")
          .map((line) => "<p>" + esc(line) + "</p>")
          .join("") +
        btn("new", "Choose another file", "primary"),
    );
  }
  const { rows, count, id, health, warnings, flags, comparison } = report;
  const ready = rows.filter((r) => r.status === "Ready"),
    batch = ready.slice(0, count);
  const invalid = rows.some((r) => ["Pending", "Conflict"].includes(r.status));
  const failures = health.filter((h) => !h.ok);
  const budget = state.balance == null || total(ready) > state.balance + 1e-8;
  if (!invalid) {
    const saved = {
      csv: data.csv,
      payroll: data.payroll,
      id,
      baseline: comparison?.id,
    };
    draft = {
      ...saved,
      expected: batch.map((r) => r.ref),
      ack: warnings,
      flagAck: flags,
      baseline: comparison?.id,
    };
    localStorage.setItem(key(), JSON.stringify(saved));
    review = rows;
  }
  const blocked = invalid || failures.length || budget;
  dialog(
    "Review · " + esc(data.payroll),
    `
 <p>${ready.length} ready · ${rows.filter((r) => r.status === "Confirmed").length} already paid · ${money(total(ready))} outstanding</p>
 ${changesPanel(comparison)}
 ${health.length ? `<div class="health"><b>${health.length - failures.length} of ${health.length} wallets ready</b><em>${demo() ? "Simulated checks" : "Stellar Testnet · USDC trustlines and limits"}</em>${failures.map((h) => "<p>" + esc(h.refs.join(", ")) + " · " + esc(h.issue) + "</p>").join("")}${budget ? "<p>Check the available USDC balance before continuing.</p>" : ""}</div>` : ""}
 ${table(rows, true)}
 ${!invalid ? btn("saveContacts", "Save recipients", "link") : ""}
 ${warningPanel(flags, warnings)}
 ${invalid ? "<p>Pending rows are locked. Compare conflicts with the original receipts before continuing.</p>" : !count ? "<p>All payments confirmed. Nothing left to send.</p>" : blocked ? "<p>Resolve the health check before approving.</p>" : `${count > 5 && ready.length === rows.length ? '<label class="test-option"><input id="split" type="checkbox"><span>Test interruption<em>Send only the first 5, then simulate a disconnect. Resume separately to pay the rest.</em></span></label>' : ""}<p id="batch-info">Next batch · ${money(total(batch))} USDC · ${demo() ? "simulation only" : "fee shown before signing"}</p>${btn("send", (demo() ? "Simulate " : "Approve ") + count + " payments", "primary full")}`}`,
  );
  const send = modal.querySelector("[data-action=send]");
  const split = modal.querySelector("#split");
  if (split && send)
    split.onchange = () => {
      const selected = split.checked ? ready.slice(0, 5) : ready;
      send.textContent =
        (demo() ? "Simulate " : "Approve ") + selected.length + " payments";
      $("#batch-info").textContent =
        money(total(selected)) +
        " USDC · " +
        (demo() ? "simulation only" : "Stellar Testnet") +
        (split.checked ? " · " + (count - 5) + " left for later" : "");
    };
  if (send && (warnings.length || flags.length)) {
    send.disabled = true;
    $("#ack").onchange = (e) => (send.disabled = !e.target.checked);
  }
}
const networkPassphrase = "Test SDF Network ; September 2015";
async function sign(xdr, address) {
  if ((await getNetwork()).networkPassphrase !== networkPassphrase)
    throw Error("Switch Varial to Stellar Testnet.");
  const result = await signTransaction(xdr, { address, networkPassphrase });
  if (!result.signedTxXdr)
    throw Error("Signing cancelled. Refresh to check pending payments.");
  return result.signedTxXdr;
}
function download(csv) {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
  a.download = "RECON.csv";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
async function verifyPayroll(selected = draft) {
  dialog(
    "Checking payroll",
    '<p role="status">' +
      (demo()
        ? "Checking the simulated records…"
        : "Reading transactions and payment operations from Stellar Testnet…") +
      "</p>",
  );
  const { rows, matched } = await api("verify", {
    csv: selected.csv,
    id: selected.id,
  });
  if (!modal.open) return;
  const confirmed = rows.filter((r) => r.result === "Matched");
  const hashes = [...new Set(rows.map((r) => r.hash).filter(Boolean))];
  dialog(
    demo()
      ? "Simulation report"
      : matched === rows.length
        ? "Payroll verified"
        : "Verification incomplete",
    `
 <small>${demo() ? "Local demo records only · No blockchain lookup" : "Stellar Testnet · Live operation check"}</small>
 ${matched === rows.length && selected.id ? btn("certificate:" + selected.id, "Download audit PDF", "primary full") : ""}
 <h1 class="result">${matched} of ${rows.length} matched</h1>
 <div class="metrics"><div>Expected<b>${money(total(rows))}</b></div><div>Matched<b>${money(total(confirmed))}</b></div><div>Unverified<b>${money(total(rows) - total(confirmed))}</b></div></div>
 <p>${matched === rows.length ? "Each recipient and amount matches the recorded batch." : "Unverified amounts are not proof of nonpayment. Check the receipts before retrying."}</p>
 ${demo() ? "" : hashes.map((hash, i) => `<a class="proof" href="https://horizon-testnet.stellar.org/transactions/${hash}/operations" target="_blank" rel="noopener">Batch ${i + 1} evidence ↗</a>`).join("")}
 ${table(
   rows.map((r) => ({ ...r, status: r.result })),
   true,
 )}`,
  );
}
function confirmBatch(tx) {
  return new Promise((resolve) => {
    dialog(
      "Authorize testnet payments",
      `<p>Review ${tx.count} payments in Varial. Network fee up to ${tx.fee} test XLM.</p><p>If you cancel, RECON keeps these references locked until Stellar confirms the signing window closed. This usually takes about four minutes.</p><footer><button id="cancel">Cancel</button><button class="primary" id="authorize">Continue to Varial</button></footer>`,
    );
    const finish = (value) => {
      modal.removeEventListener("cancel", cancel);
      modal.close();
      resolve(value);
    };
    function cancel() {
      finish(false);
    }
    modal.addEventListener("cancel", cancel, { once: true });
    modal.querySelector("header button").onclick = cancel;
    $("#cancel").onclick = cancel;
    $("#authorize").onclick = () => finish(true);
  });
}
async function action(a) {
  if (a === "verify") return verifyPayroll();
  if (a === "interrupt" && draft) {
    if (demo()) await api("interrupt", { id: draft.id });
    const done = review.filter((r) => r.status === "Confirmed").length;
    main.innerHTML = `<div class="offline">${logo}<small>CONNECTION LOSS · SIMULATION</small><h1>Payroll interrupted</h1><p>${done} of ${review.length} payments confirmed. Reconnect to recover the saved payroll and check who still needs to be paid.</p>${btn("recover", "Reconnect", "primary")}</div>`;
    draft = null;
    review = [];
    state = null;
    return;
  }
  if (a === "recover") {
    await refresh();
    return;
  }
  if (a === "retry") {
    modal.close();
    return inspect(draft);
  }

  if (a === "profile") return profile();
  if (a === "reset") {
    token = localStorage.demo = "demo-" + crypto.randomUUID();
    tab = "Dashboard";
    return refresh();
  }
  if (a === "demo") {
    token = localStorage.demo ??= "demo-" + crypto.randomUUID();
    return refresh();
  }
  if (a === "connect") {
    const { address } = await requestAccess();
    if (!address) throw Error("Install or unlock Varial and allow access.");
    const { xdr } = await api("challenge", { address });
    token = (await api("login", { signed: await sign(xdr, address) })).token;
    return refresh();
  }
  if (a === "exit") {
    await api("logout").catch(() => {});
    sessionStorage.removeItem("token");
    location.reload();
    return;
  }
  if (a === "refresh" || a === "close") {
    modal.close();
    return refresh();
  }
  if (
    [
      "Dashboard",
      "Transactions",
      "Recipients",
      "Payrolls",
      "Recovery",
    ].includes(a)
  ) {
    tab = a;
    return refresh();
  }
  if (a === "new") return upload();
  if (a === "use")
    return inspect({
      csv: state.sample,
      payroll: $("#name").value.trim(),
      baseline: $("#file").dataset.baseline || undefined,
    });
  if (a === "sample") return download(state.sample);
  if (a === "resume") return inspect(draft);
  if (a === "send") {
    if ((draft.ack?.length || draft.flagAck?.length) && !$("#ack")?.checked)
      throw Error("Review possible duplicates first.");
    const testInterruption = modal.querySelector("#split")?.checked === true;
    const expected = testInterruption
      ? draft.expected.slice(0, 5)
      : draft.expected;
    const tx = await api("prepare", { ...draft, expected, testInterruption });
    modal.close();
    if (tx.xdr) {
      if (await confirmBatch(tx)) {
        try {
          await api("submit", { signed: await sign(tx.xdr, state.sender) });
        } finally {
          await refresh();
        }
      }
    }
    tab = "Dashboard";
    await refresh();
    if (
      testInterruption &&
      expected.every((ref) =>
        review.some((r) => r.ref === ref && r.status === "Confirmed"),
      )
    )
      return action("interrupt");
    if (review.length && review.every((r) => r.status === "Confirmed")) {
      const earlier = review.length - tx.count;
      dialog(
        "Payroll complete",
        `<small>${demo() ? "SIMULATION" : "STELLAR TESTNET"} · ${esc(draft.payroll)}</small><h1 class="result">${money(total(review))} USDC</h1><p>${review.length} of ${review.length} recipients paid. Nothing outstanding.</p><div class="metrics"><div>Previously paid<b>${earlier}</b></div><div>Just paid<b>${tx.count}</b></div><div>Remaining<b>0</b></div></div><footer>${btn("retry", "Review same CSV")}${btn("verify", "Verify payroll", "primary")}</footer>`,
      );
      return;
    }
    notice(
      review.some((r) => r.status === "Pending")
        ? "Pending verification. Refresh before retrying."
        : !expected.every((ref) =>
              review.some((r) => r.ref === ref && r.status === "Confirmed"),
            )
          ? "Payment not confirmed. Review before retrying."
          : tx.count + " payments confirmed" + (demo() ? " in simulation" : ""),
    );
  }
  if (a.startsWith("receipt:")) {
    const r = state.history.find((x) => x.ref === a.slice(8));
    if (!r) return;
    dialog(
      "Payment receipt",
      `<h1>${money(r.cents / 100)} USDC</h1><p>${demo() ? "Simulation" : "Stellar testnet"} · ${r.status} · ${date(r.time)}</p><p>${esc(r.payroll)} · ${r.ref}</p>${esc(r.name)}<p>${r.wallet}</p>Batch ID<p>${r.hash}</p>${demo() ? "" : `<a target="_blank" rel="noopener" href="https://stellar.expert/explorer/testnet/tx/${r.hash}">View on Stellar Expert ↗</a>`}${r.status === "Confirmed" ? "<p>The receipt includes this recipient’s name, reference and wallet. " + (demo() ? "Demo receipts are simulated." : "The public batch link also shows other transfers.") + "</p>" + btn("share:" + r.ref, "Download receipt PDF", "primary") : ""}`,
    );
  }
  if (a !== "report") return feature(a);
  if (a === "report")
    download(
      [
        "network,name,wallet,reference,amount,payroll,status,time,batch,blocked_attempts",
        ...state.history.map((r) =>
          [
            demo() ? "simulation" : "testnet",
            r.name,
            r.wallet,
            r.ref,
            (r.cents / 100).toFixed(2),
            r.payroll,
            r.status,
            new Date(r.time).toISOString(),
            r.hash,
            state.blocks.filter((b) => b.ref === r.ref).length,
          ]
            .map(
              (x) =>
                '"' +
                String(x)
                  .replace(/^\s*[=+@-]/, "'$&")
                  .replaceAll('"', '""') +
                '"',
            )
            .join(","),
        ),
      ].join("\n"),
    );
}
async function run(fn) {
  if (busy) return;
  busy = true;
  document.body.classList.add("busy");
  const progress = setTimeout(() => {
    const bar = document.createElement("div");
    bar.className = "progress";
    bar.role = "status";
    bar.ariaLabel = "Working";
    (modal.open ? modal : document.body).append(bar);
  }, 180);
  try {
    await fn();
  } catch (e) {
    notice(e.message);
    if (modal.open) modal.append($("output"));
  } finally {
    clearTimeout(progress);
    $(".progress")?.remove();
    busy = false;
    document.body.classList.remove("busy");
  }
}
modal.onclose = () => document.body.append($("output"));
document.onclick = (e) => {
  const a = e.target.closest("[data-action]")?.dataset.action;
  if (a) run(() => action(a));
};
document.onkeydown = (e) => {
  if (e.key === "Enter" && e.target.matches("tr")) e.target.click();
};
document.oninput = (e) => {
  if (e.target.id !== "search") return;
  const term = e.target.value.trim().toLowerCase();
  for (const row of main.querySelectorAll("article section tbody tr")) {
    const payment = state.history.find(
      (r) => r.ref === row.cells[1].textContent,
    );
    row.hidden = ![
      payment.name,
      payment.ref,
      payment.wallet,
      payment.payroll,
      payment.hash,
    ]
      .join(" ")
      .toLowerCase()
      .includes(term);
  }
};
document.onchange = (e) => {
  const { id, value, files } = e.target;
  if (id === "photo" && files[0])
    return run(async () => {
      const file = files[0];
      if (!/^image\/(png|jpeg|webp)$/.test(file.type) || file.size > 500000)
        throw Error("Choose a PNG, JPG or WebP under 500 KB.");
      const reader = new FileReader();
      const image = await new Promise((resolve, reject) => {
        reader.onload = () => resolve(reader.result);
        reader.onerror = () => reject(reader.error);
        reader.readAsDataURL(file);
      });
      localStorage.setItem("avatar:" + state.sender, image);
      render();
      profile();
    });
  if (id === "file") return run(() => read(files[0]));
  if (id === "period") period = +value;
  if (id === "payrolls") filter = value;
  if (id === "statuses") status = value;
  if (id === "day") day = value;
  if (["period", "payrolls", "statuses", "day"].includes(id)) render();
};
let unmountHome = mountHome({ main, btn, logo, draw, icon, csvHelp });
if (token)
  run(async () => {
    try {
      await refresh();
    } catch (e) {
      sessionStorage.removeItem("token");
      throw e;
    }
  });
setInterval(() => {
  if (
    state &&
    !modal.open &&
    !busy &&
    !document.hidden &&
    state.history.some((r) => r.status === "Pending")
  )
    run(refresh);
}, 15000);
