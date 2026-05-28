const STAGES = [
  "Not Called",
  "Called Once",
  "Called Twice",
  "Called Three Times",
  "Do Not Call Again",
  "Prospect",
];

const STORAGE_KEY = "ria-lead-crm-progress-v5";
const PAGE_SIZE = 250;
const NOTE_SAVE_DELAY = 350;

const state = {
  leads: [],
  progress: {},
  activeStage: 0,
  activeLeadId: null,
  query: "",
};

const els = {
  tabs: [...document.querySelectorAll(".stage-tab")],
  counts: STAGES.map((_, index) => document.getElementById(`count-${index}`)),
  searchInput: document.getElementById("searchInput"),
  previousLead: document.getElementById("previousLead"),
  nextLead: document.getElementById("nextLead"),
  positionLabel: document.getElementById("positionLabel"),
  stageLabel: document.getElementById("stageLabel"),
  fullName: document.getElementById("fullName"),
  leadId: document.getElementById("leadId"),
  phone: document.getElementById("phone"),
  email: document.getElementById("email"),
  address: document.getElementById("address"),
  income: document.getElementById("income"),
  netWorth: document.getElementById("netWorth"),
  notes: document.getElementById("notes"),
  moveBack: document.getElementById("moveBack"),
  advanceLead: document.getElementById("advanceLead"),
  doNotCall: document.getElementById("doNotCall"),
  leadList: document.getElementById("leadList"),
  listTitle: document.getElementById("listTitle"),
  filteredCount: document.getElementById("filteredCount"),
  exportProgress: document.getElementById("exportProgress"),
  resetProgress: document.getElementById("resetProgress"),
  printLead: document.getElementById("printLead"),
};

let noteSaveTimer = null;

function normalize(value) {
  return String(value || "").toLowerCase();
}

function loadProgress() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}");
    state.progress = typeof saved === "object" && saved ? saved : {};
  } catch {
    state.progress = {};
  }
}

function leadRecord(lead) {
  const saved = state.progress[lead.id];
  if (typeof saved === "number") return { stage: saved, notes: "" };
  if (saved && typeof saved === "object") {
    return {
      stage: Number(saved.stage || 0),
      notes: String(saved.notes || ""),
    };
  }
  return { stage: 0, notes: "" };
}

function saveLeadRecord(lead, record) {
  const stage = Math.max(0, Math.min(STAGES.length - 1, Number(record.stage || 0)));
  const notes = String(record.notes || "");

  if (stage === 0 && !notes.trim()) {
    delete state.progress[lead.id];
  } else {
    state.progress[lead.id] = { stage, notes };
  }
  saveProgress();
}

function saveProgress() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(state.progress));
}

function getStage(lead) {
  return leadRecord(lead).stage;
}

function getNotes(lead) {
  return leadRecord(lead).notes;
}

function setStage(lead, stage) {
  const nextStage = Math.max(0, Math.min(STAGES.length - 1, stage));
  saveLeadRecord(lead, { ...leadRecord(lead), stage: nextStage });
}

function setNotes(lead, notes) {
  const record = leadRecord(lead);
  saveLeadRecord(lead, {
    notes,
    stage: notes.trim() ? 5 : record.stage,
  });
}

function filteredLeads() {
  const query = normalize(state.query).trim();
  return state.leads.filter((lead) => {
    if (getStage(lead) !== state.activeStage) return false;
    if (!query) return true;

    return [
      lead.fullName,
      lead.phone,
      lead.email,
      lead.address,
      lead.city,
      lead.state,
      lead.county,
    ].some((value) => normalize(value).includes(query));
  });
}

function updateCounts() {
  const counts = STAGES.map(() => 0);
  state.leads.forEach((lead) => {
    counts[getStage(lead)] += 1;
  });
  counts.forEach((count, index) => {
    els.counts[index].textContent = count.toLocaleString();
  });
}

function currentFilteredIndex(list) {
  return list.findIndex((lead) => lead.id === state.activeLeadId);
}

function selectFirstIfNeeded(list) {
  if (!list.length) {
    state.activeLeadId = null;
    return;
  }
  if (!list.some((lead) => lead.id === state.activeLeadId)) {
    state.activeLeadId = list[0].id;
  }
}

function renderLead(lead, list) {
  const index = currentFilteredIndex(list);
  els.positionLabel.textContent = lead ? `${index + 1} of ${list.length}` : "0 of 0";
  els.previousLead.disabled = !lead || index <= 0;
  els.nextLead.disabled = !lead || index >= list.length - 1;
  els.moveBack.disabled = !lead || state.activeStage === 0;
  els.advanceLead.disabled = !lead || state.activeStage >= 3;
  els.doNotCall.disabled = !lead || state.activeStage === 4;

  if (!lead) {
    els.stageLabel.textContent = STAGES[state.activeStage];
    els.fullName.textContent = "No leads in this folder";
    els.leadId.textContent = "";
    els.phone.textContent = "";
    els.phone.removeAttribute("href");
    els.email.textContent = "";
    els.email.removeAttribute("href");
    els.address.textContent = "";
    els.income.textContent = "";
    els.netWorth.textContent = "";
    els.notes.value = "";
    els.notes.disabled = true;
    els.advanceLead.textContent = "No Next Folder";
    els.doNotCall.disabled = true;
    return;
  }

  els.stageLabel.textContent = STAGES[state.activeStage];
  els.fullName.textContent = lead.fullName || "Unnamed Lead";
  els.leadId.textContent = `Lead #${lead.id}`;
  els.phone.textContent = lead.phoneDisplay || lead.phone || "No phone";
  els.phone.href = lead.phone ? `tel:${lead.phone}` : "#";
  els.email.textContent = lead.email || "No email";
  els.email.href = lead.email ? `mailto:${lead.email}` : "#";
  els.address.textContent = lead.address || "No address";
  els.income.textContent = lead.income || "Not listed";
  els.netWorth.textContent = lead.netWorth || "Not listed";
  els.notes.disabled = false;
  els.notes.value = getNotes(lead);
  els.advanceLead.textContent =
    state.activeStage < 3 ? `Move to ${STAGES[state.activeStage + 1]}` : "Already Called Three Times";
}

function renderList(list) {
  els.listTitle.textContent = `${STAGES[state.activeStage]} Leads`;
  els.filteredCount.textContent = `${list.length.toLocaleString()} shown`;
  els.leadList.textContent = "";

  if (!list.length) {
    const empty = document.createElement("div");
    empty.className = "empty";
    empty.textContent = "No leads match this folder and search.";
    els.leadList.append(empty);
    return;
  }

  const visible = list.slice(0, PAGE_SIZE);
  const fragment = document.createDocumentFragment();
  visible.forEach((lead) => {
    const row = document.createElement("button");
    row.type = "button";
    row.className = `lead-row${lead.id === state.activeLeadId ? " active" : ""}`;
    row.setAttribute("role", "listitem");
    row.dataset.id = lead.id;
    row.innerHTML = `
      <strong></strong>
      <span></span>
      <span></span>
    `;
    row.children[0].textContent = lead.fullName || "Unnamed Lead";
    row.children[1].textContent = lead.phoneDisplay || lead.phone || "No phone";
    row.children[2].textContent = lead.email || lead.address || "No contact detail";
    row.addEventListener("click", () => {
      state.activeLeadId = lead.id;
      render();
    });
    fragment.append(row);
  });

  els.leadList.append(fragment);

  if (list.length > PAGE_SIZE) {
    const note = document.createElement("div");
    note.className = "empty";
    note.textContent = `Showing first ${PAGE_SIZE.toLocaleString()} matches. Use search to narrow the list.`;
    els.leadList.append(note);
  }
}

function render() {
  const list = filteredLeads();
  selectFirstIfNeeded(list);
  const lead = state.leads.find((item) => item.id === state.activeLeadId) || null;

  els.tabs.forEach((tab) => {
    tab.classList.toggle("active", Number(tab.dataset.stage) === state.activeStage);
  });

  updateCounts();
  renderLead(lead, list);
  renderList(list);
}

function moveSelection(offset) {
  const list = filteredLeads();
  const index = currentFilteredIndex(list);
  const next = list[index + offset];
  if (next) {
    state.activeLeadId = next.id;
    render();
  }
}

function activeLead() {
  return state.leads.find((lead) => lead.id === state.activeLeadId);
}

function exportCsv() {
  const headers = [
    "Full Name",
    "Call Stage",
    "Phone",
    "Email",
    "Address",
    "Income",
    "Net Worth",
    "Notes",
  ];
  const rows = state.leads.map((lead) => [
    lead.fullName,
    STAGES[getStage(lead)],
    lead.phone,
    lead.email,
    lead.address,
    lead.income,
    lead.netWorth,
    getNotes(lead),
  ]);

  const csv = [headers, ...rows]
    .map((row) =>
      row
        .map((value) => `"${String(value || "").replaceAll('"', '""')}"`)
        .join(","),
    )
    .join("\n");

  const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = `ria-lead-crm-progress-${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.append(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

function escapeHtml(value) {
  return String(value || "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function printLeadCard() {
  const lead = activeLead();
  if (!lead) return;

  const notes = getNotes(lead);

  const printWindow = window.open("", "_blank", "width=820,height=720");
  if (!printWindow) {
    window.alert("Please allow pop-ups for this page so the print card can open.");
    return;
  }

  printWindow.document.write(`
    <!doctype html>
    <html lang="en">
      <head>
        <meta charset="utf-8">
        <title>Lead Card - ${escapeHtml(lead.fullName)}</title>
        <style>
          @page {
            size: letter;
            margin: 0.45in;
          }

          * {
            box-sizing: border-box;
          }

          body {
            margin: 0;
            color: #17202a;
            font-family: Arial, Helvetica, sans-serif;
            background: #fff;
          }

          .card {
            width: 7.4in;
            min-height: 4.8in;
            border: 2px solid #17202a;
            border-radius: 8px;
            padding: 0.22in;
          }

          .header {
            border-bottom: 2px solid #17202a;
            padding-bottom: 0.12in;
          }

          h1 {
            margin: 0;
            font-size: 22pt;
            line-height: 1.05;
          }

          .grid {
            display: grid;
            grid-template-columns: 1fr 1fr;
            gap: 0.12in 0.24in;
            margin-top: 0.16in;
          }

          .wide {
            grid-column: 1 / -1;
          }

          .label {
            color: #4d5a68;
            font-size: 8pt;
            font-weight: 700;
            text-transform: uppercase;
          }

          .value {
            margin-top: 0.03in;
            min-height: 0.18in;
            font-size: 11.5pt;
            overflow-wrap: anywhere;
          }

          .notes {
            margin-top: 0.18in;
            border-top: 1px solid #8a96a3;
            padding-top: 0.12in;
          }

          .notes-box {
            min-height: 0.78in;
            margin-top: 0.06in;
            white-space: pre-wrap;
            font-size: 11pt;
            line-height: 1.35;
          }

          .extra-lines {
            margin-top: 0.12in;
          }

          .line {
            height: 0.28in;
            border-bottom: 1px solid #9aa5b1;
          }

          .footer {
            display: flex;
            justify-content: space-between;
            gap: 0.2in;
            margin-top: 0.15in;
            color: #4d5a68;
            font-size: 9pt;
          }

          @media print {
            body {
              print-color-adjust: exact;
              -webkit-print-color-adjust: exact;
            }
          }
        </style>
      </head>
      <body>
        <section class="card">
          <div class="header">
            <h1>${escapeHtml(lead.fullName || "Unnamed Lead")}</h1>
          </div>

          <div class="grid">
            <div>
              <div class="label">Phone</div>
              <div class="value">${escapeHtml(lead.phoneDisplay || lead.phone || "No phone")}</div>
            </div>
            <div>
              <div class="label">Email</div>
              <div class="value">${escapeHtml(lead.email || "No email")}</div>
            </div>
            <div class="wide">
              <div class="label">Address</div>
              <div class="value">${escapeHtml(lead.address || "No address")}</div>
            </div>
            <div>
              <div class="label">Income</div>
              <div class="value">${escapeHtml(lead.income || "Not listed")}</div>
            </div>
            <div>
              <div class="label">Net Worth</div>
              <div class="value">${escapeHtml(lead.netWorth || "Not listed")}</div>
            </div>
          </div>

          <div class="notes">
            <div class="label">Notes</div>
            <div class="notes-box">${escapeHtml(notes || "")}</div>
            <div class="extra-lines" aria-hidden="true">
              <div class="line"></div>
              <div class="line"></div>
              <div class="line"></div>
              <div class="line"></div>
              <div class="line"></div>
              <div class="line"></div>
            </div>
          </div>

          <div class="footer">
            <span>Passive Management Leads</span>
            <span>Additional handwritten notes</span>
          </div>
        </section>

        <script>
          window.addEventListener("load", () => {
            window.print();
          });
        </script>
      </body>
    </html>
  `);
  printWindow.document.close();
}

els.tabs.forEach((tab) => {
  tab.addEventListener("click", () => {
    state.activeStage = Number(tab.dataset.stage);
    state.activeLeadId = null;
    render();
  });
});

els.searchInput.addEventListener("input", (event) => {
  state.query = event.target.value;
  state.activeLeadId = null;
  render();
});

els.notes.addEventListener("input", (event) => {
  window.clearTimeout(noteSaveTimer);
  const lead = activeLead();
  if (!lead) return;

  noteSaveTimer = window.setTimeout(() => {
    setNotes(lead, event.target.value);
    state.activeStage = 5;
    state.activeLeadId = lead.id;
    render();
  }, NOTE_SAVE_DELAY);
});

els.previousLead.addEventListener("click", () => moveSelection(-1));
els.nextLead.addEventListener("click", () => moveSelection(1));

els.advanceLead.addEventListener("click", () => {
  const lead = activeLead();
  if (!lead || state.activeStage >= 3) return;
  setStage(lead, state.activeStage + 1);
  render();
});

els.moveBack.addEventListener("click", () => {
  const lead = activeLead();
  if (!lead || state.activeStage <= 0) return;
  setStage(lead, state.activeStage - 1);
  render();
});

els.doNotCall.addEventListener("click", () => {
  const lead = activeLead();
  if (!lead) return;
  setStage(lead, 4);
  render();
});

els.exportProgress.addEventListener("click", exportCsv);
els.printLead.addEventListener("click", printLeadCard);

els.resetProgress.addEventListener("click", () => {
  const confirmed = window.confirm("Reset all call folders back to Not Called?");
  if (!confirmed) return;
  state.progress = {};
  saveProgress();
  state.activeStage = 0;
  state.activeLeadId = null;
  render();
});

async function init() {
  loadProgress();
  const response = await fetch("./data/leads.json");
  state.leads = await response.json();
  render();
}

init().catch((error) => {
  els.fullName.textContent = "Could not load leads";
  els.address.textContent = error.message;
});
