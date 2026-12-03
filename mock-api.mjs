// Mock of the Laravel API, just enough to run the admin UI for screenshots.
// Serves session-cookie auth like Sanctum: /sanctum/csrf-cookie, /login, /logout.
import http from "node:http";

const PORT = 8000;

const user = {
  id: 1,
  name: "Mohamed Jalim",
  email: "jalimxagency@gmail.com",
  roles: ["owner"],
  permissions: ["*"],
};

const overview = {
  money: [
    { currency: "MAD", outstanding: "4000.00", overdue: "600.00", paid_this_month: "2200.00", recurring: "4300.00" },
  ],
  counts: { clients: 6, clients_without_ice: 0, active_work: 4 },
  unbilled: [
    { engagement_id: 11, client_id: 2, client: "Atlas Trekking", title: "Site maintenance", period: "2026-11-01", amount: "1500.00", currency: "MAD" },
  ],
  overdue: [
    { id: 41, number: "FAC-2026-041", client_id: 1, client: "Oasis Travel", due_date: "2026-11-20", days_late: 12, due: "600.00", currency: "MAD" },
  ],
  drafts: [
    { id: 55, type: "quote", client_id: 3, client: "Medina Tours", subject: "Website redesign", total: "8500.00", currency: "MAD" },
    { id: 56, type: "invoice", client_id: 4, client: "Kasbah Events", subject: null, total: "2400.00", currency: "MAD" },
  ],
  tasks: [
    { id: 71, title: "Renew domain riad-berber-towers.com", due_on: "2026-11-30", days: -2, status: "open", priority: "normal", progress: 0, engagement_id: null, work: null, client_id: 5, client: "Riad Berber Towers" },
    { id: 72, title: "Send November invoice to Atlas Trekking", due_on: "2026-12-02", days: 0, status: "open", priority: "normal", progress: 0, engagement_id: 11, work: "Site maintenance", client_id: 2, client: "Atlas Trekking" },
    { id: 73, title: "Prepare quote for Villa Serena", due_on: "2026-12-03", days: 1, status: "open", priority: "normal", progress: 0, engagement_id: null, work: null, client_id: 6, client: "Villa Serena" },
  ],
  leads: {
    unread: 1,
    recent: [
      { id: 91, name: "Karim B.", company: null, service_interest: "Desert camp website", status: "new", is_read: false, created_at: "2026-12-01T10:00:00Z" },
      { id: 92, name: "Sofia M.", company: null, service_interest: "Riad photoshoot site", status: "contacted", is_read: true, created_at: "2026-11-29T15:00:00Z" },
    ],
  },
};

const money = {
  owed: {
    kind: "owed",
    rows: [
      { client_id: 1, client: "Oasis Travel", currency: "MAD", document_id: 41, number: "FAC-2026-041", subject: "Desert camp website", due_date: "2026-11-20", days_late: 12, total: "2600.00", paid: "2000.00", credited: "0.00", balance: "600.00" },
      { client_id: 3, client: "Medina Tours", currency: "MAD", document_id: 42, number: "FAC-2026-042", subject: "Hosting year 2", due_date: "2026-12-10", days_late: 0, total: "1200.00", paid: "0.00", credited: "0.00", balance: "1200.00" },
      { client_id: 4, client: "Kasbah Events", currency: "MAD", document_id: 43, number: "FAC-2026-043", subject: "Booking form", due_date: "2026-12-15", days_late: 0, total: "2200.00", paid: "0.00", credited: "0.00", balance: "2200.00" },
    ],
    totals: [{ currency: "MAD", total: "4000.00", count: 3 }],
  },
  "came-in": {
    kind: "came-in",
    rows: [
      { client_id: 2, client: "Atlas Trekking", currency: "MAD", payment_id: 31, paid_on: "2026-12-05", amount: "1500.00", method: "bank transfer", reference: "TRF-881", number: "FAC-2026-038" },
      { client_id: 1, client: "Oasis Travel", currency: "MAD", payment_id: 32, paid_on: "2026-12-02", amount: "700.00", method: "cash", reference: null, number: "FAC-2026-039" },
    ],
    totals: [{ currency: "MAD", total: "2200.00", count: 2 }],
  },
  monthly: {
    kind: "monthly",
    rows: [
      { client_id: 2, client: "Atlas Trekking", currency: "MAD", engagement_id: 11, title: "Site maintenance", starts_on: "2026-06-01", amount: "1500.00" },
      { client_id: 1, client: "Oasis Travel", currency: "MAD", engagement_id: 12, title: "SEO retainer", starts_on: "2026-09-01", amount: "2800.00" },
    ],
    totals: [{ currency: "MAD", total: "4300.00", count: 2 }],
  },
};


const taskLinks = [
  { id: 1, name: "Oasis Travel", works: [{ id: 12, title: "SEO retainer" }] },
  { id: 2, name: "Atlas Trekking", works: [{ id: 11, title: "Site maintenance" }] },
  { id: 3, name: "Medina Tours", works: [] },
  { id: 5, name: "Riad Berber Towers", works: [] },
  { id: 6, name: "Villa Serena", works: [] },
];

const bareTask = {
  notes: null, checklist: [], due_time: null, repeat: null, reminders: [],
  progress: 0, engagement_id: null, client_id: null, work: null, client: null,
  done_at: null, created_at: "2026-11-20T09:00:00Z",
};

const tasks = [
  { ...bareTask, id: 71, title: "Renew domain riad-berber-towers.com", status: "todo", priority: "high", due_on: "2026-11-30", client_id: 5, client: "Riad Berber Towers" },
  { ...bareTask, id: 74, title: "Chase the text for the Villa Serena homepage", status: "waiting", priority: "normal", due_on: "2026-12-01", client_id: 6, client: "Villa Serena" },
  { ...bareTask, id: 72, title: "Send the November invoice to Atlas Trekking", status: "doing", priority: "normal", due_on: "2026-12-02", client_id: 2, client: "Atlas Trekking", engagement_id: 11, work: "Site maintenance", progress: 50, checklist: [{ text: "Write the lines", done: true }, { text: "Check the ICE", done: false }] },
  { ...bareTask, id: 75, title: "Call Karim B. about the desert camp site", status: "todo", priority: "normal", due_on: "2026-12-02" },
  { ...bareTask, id: 73, title: "Prepare the quote for Villa Serena", status: "todo", priority: "high", due_on: "2026-12-03", client_id: 6, client: "Villa Serena" },
  { ...bareTask, id: 76, title: "Backups and updates on the client sites", status: "todo", priority: "normal", due_on: "2026-12-05", repeat: "weekly", reminders: [0] },
  { ...bareTask, id: 77, title: "Publish the Medina Tours hosting renewal notice", status: "todo", priority: "normal", due_on: "2026-12-06", client_id: 3, client: "Medina Tours" },
  { ...bareTask, id: 78, title: "Quarterly review with Oasis Travel", status: "todo", priority: "normal", due_on: "2026-12-20", client_id: 1, client: "Oasis Travel", engagement_id: 12, work: "SEO retainer" },
  { ...bareTask, id: 79, title: "Renew the agency insurance", status: "todo", priority: "low", due_on: "2026-12-28" },
  { ...bareTask, id: 80, title: "Rewrite the portfolio page", status: "todo", priority: "low", due_on: null },
  { ...bareTask, id: 81, title: "Fix the contact form on riad-berber-towers.com", status: "done", priority: "normal", due_on: "2026-12-01", client_id: 5, client: "Riad Berber Towers", done_at: "2026-12-01T14:00:00Z", progress: 100 },
  { ...bareTask, id: 82, title: "Send the FAC-2026-041 reminder to Oasis Travel", status: "done", priority: "normal", due_on: "2026-11-28", client_id: 1, client: "Oasis Travel", done_at: "2026-11-28T10:00:00Z", progress: 100 },
];

const leadsPage = {
  data: [],
  meta: { current_page: 1, last_page: 1, total: 2, counts: { new: 1, contacted: 1, quoted: 0, won: 0, lost: 0 }, unread: 1 },
};

const clients = [
  { id: 1, name: "Riad Dar Zellige", legal_name: "Dar Zellige SARL", ice: "002345678000091", contact_name: "Yasmine El Fassi", email: "yasmine@darzellige.ma", phone: "+212 6 61 23 45 67", website: "darzellige.ma", address: "14 Derb Jdid, Medina", city: "Marrakech", country: "MA", currency: "MAD", notes: null, lead_id: null, engagements_count: 3, created_at: "2026-01-12T09:00:00Z" },
  { id: 2, name: "Atlas Trek Co.", legal_name: null, ice: null, contact_name: "Omar Bennis", email: "omar@atlastrek.co", phone: "+212 6 55 98 76 54", website: null, address: null, city: "Imlil", country: "MA", currency: "MAD", notes: null, lead_id: null, engagements_count: 1, created_at: "2026-03-04T10:00:00Z" },
  { id: 3, name: "Cafe Noman", legal_name: "Noman SARL AU", ice: "003120987000045", contact_name: null, email: "hello@cafenoman.com", phone: null, website: "cafenoman.com", address: "7 Rue de la Liberte", city: "Casablanca", country: "MA", currency: "MAD", notes: null, lead_id: null, engagements_count: 2, created_at: "2026-04-18T14:00:00Z" },
  { id: 4, name: "Studio Kif", legal_name: null, ice: "000987123000067", contact_name: "Sara Kabbaj", email: "sara@studiokif.ma", phone: "+212 6 62 11 22 33", website: null, address: null, city: "Rabat", country: "MA", currency: "MAD", notes: null, lead_id: null, engagements_count: 0, created_at: "2026-06-30T11:00:00Z" },
  { id: 5, name: "Maison Tazi Gallery", legal_name: "Maison Tazi SARL", ice: null, contact_name: "Anas Tazi", email: "anas@maisontazi.ma", phone: null, website: "maisontazi.ma", address: "2 Place des Ferblantiers", city: "Marrakech", country: "MA", currency: "MAD", notes: null, lead_id: 12, engagements_count: 1, created_at: "2026-09-21T16:00:00Z" },
  { id: 6, name: "Sahara Solar", legal_name: "Sahara Solar SA", ice: "004556321000012", contact_name: "Karim Ouajdi", email: "karim@saharasolar.ma", phone: "+212 6 70 44 55 66", website: "saharasolar.ma", address: "Zone Industrielle, Lot 42", city: "Ouarzazate", country: "MA", currency: "MAD", notes: null, lead_id: null, engagements_count: 4, created_at: "2026-10-02T08:00:00Z" },
];
let nextClientId = 7;

function json(res, status, body, cookies = []) {
  res.writeHead(status, {
    "Content-Type": "application/json",
    "Access-Control-Allow-Origin": "http://localhost:3200",
    "Access-Control-Allow-Credentials": "true",
    ...(cookies.length ? { "Set-Cookie": cookies } : {}),
  });
  res.end(JSON.stringify(body));
}

http.createServer(async (req, res) => {
  const url = new URL(req.url, `http://localhost:${PORT}`);
  const path = url.pathname;

  if (req.method === "OPTIONS") {
    res.writeHead(204, {
      "Access-Control-Allow-Origin": "http://localhost:3200",
      "Access-Control-Allow-Credentials": "true",
      "Access-Control-Allow-Methods": "GET,POST,PUT,PATCH,DELETE,OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type,Accept,X-XSRF-TOKEN",
    });
    return res.end();
  }

  if (path === "/sanctum/csrf-cookie") {
    res.writeHead(204, {
      "Set-Cookie": "XSRF-TOKEN=mock-token; Path=/; SameSite=Lax",
      "Access-Control-Allow-Origin": "http://localhost:3200",
      "Access-Control-Allow-Credentials": "true",
    });
    return res.end();
  }
  if (path === "/login" && req.method === "POST") {
    return json(res, 200, { data: user }, ["jalimx_session=mock-session; Path=/; HttpOnly; SameSite=Lax"]);
  }
  if (path === "/logout" && req.method === "POST") return json(res, 204, null);
  if (path === "/api/v1/auth/me") return json(res, 200, { data: user });
  if (path === "/api/v1/admin/overview") return json(res, 200, { data: overview });
  if (path === "/api/v1/admin/leads") return json(res, 200, leadsPage);
  if (path === "/api/v1/admin/clients" && req.method === "GET") {
    const q = (url.searchParams.get("q") || "").toLowerCase().trim();
    const hit = (c) =>
      !q || [c.name, c.contact_name, c.email, c.city].filter(Boolean).some((v) => v.toLowerCase().includes(q));
    return json(res, 200, { data: clients.filter(hit) });
  }
  if (path === "/api/v1/admin/clients" && req.method === "POST") {
    let body = "";
    for await (const chunk of req) body += chunk;
    const input = JSON.parse(body || "{}");
    if (!input.name) return json(res, 422, { message: "The name field is required.", errors: { name: ["The name field is required."] } });
    const client = {
      id: nextClientId++, legal_name: null, ice: null, contact_name: null, email: null,
      phone: null, website: null, address: null, city: null, country: "Morocco", currency: "MAD",
      notes: null, lead_id: null, engagements_count: 0, created_at: new Date().toISOString(), ...input,
    };
    clients.push(client);
    return json(res, 201, { data: client });
  }
  if (path === "/api/v1/admin/inbox") return json(res, 200, { data: [], unread: 1 });
  if (path === "/api/v1/admin/inbox/pulse") return json(res, 200, { data: { version: "1", unread: 1 } });
  if (path === "/api/v1/admin/scheduler-status") return json(res, 200, { data: { running: true, last_heartbeat: new Date().toISOString() } });
  if (path === "/api/v1/admin/invoicing-settings") {
    return json(res, 200, {
      data: {
        auto_drafts: true, draft_lookback_months: 2, unbilled_lookback_months: 2,
        reminders_enabled: false, reminder_first_after_days: 3, reminder_every_days: 7, reminder_max: 3,
      },
    });
  }
  // Quick actions on Today.
  if (path.match(/^\/api\/v1\/admin\/clients\/\d+\/documents$/) && req.method === "POST") {
    return json(res, 201, { data: { id: 99, type: "invoice", status: "draft", number: null } });
  }
  if (path.match(/^\/api\/v1\/admin\/documents\/\d+\/issue$/) && req.method === "POST") {
    return json(res, 200, { data: { id: 99, type: "invoice", status: "sent", number: "FAC-2026-044" } });
  }
  if (path.match(/^\/api\/v1\/admin\/documents\/\d+\/payments$/) && req.method === "POST") {
    return json(res, 200, { data: { id: 41, status: "paid" } });
  }
  if (path.match(/^\/api\/v1\/admin\/documents\/\d+\/reminder$/) && req.method === "POST") {
    return json(res, 200, { data: { id: 41, reminded_at: new Date().toISOString() } });
  }
  if (path.match(/^\/api\/v1\/admin\/documents\/\d+\/whatsapp$/) && req.method === "POST") {
    return json(res, 200, { data: { sent_to: "+212600000000" } });
  }
  if (path.startsWith("/api/v1/admin/money/")) {
    const kind = path.split("/").pop();
    return money[kind] ? json(res, 200, { data: money[kind] }) : json(res, 404, { message: "Not found" });
  }
  if (path === "/api/v1/admin/task-templates" && req.method === "GET") {
    return json(res, 200, {
      data: [
        { id: 1, name: "New client onboarding", work_type_id: null, items: [{ title: "Kickoff call", offset_days: 0 }, { title: "Collect logins", offset_days: 1 }] },
        { id: 2, name: "Monthly maintenance", work_type_id: null, items: [{ title: "Updates", offset_days: 0 }, { title: "Backup check", offset_days: 0 }] },
        { id: 3, name: "Quote follow-up", work_type_id: null, items: [{ title: "Send the quote", offset_days: 0 }, { title: "Follow up", offset_days: 3 }] },
      ],
    });
  }
  if (path === "/api/v1/admin/tasks" && req.method === "POST") {
    let body = "";
    for await (const chunk of req) body += chunk;
    const input = JSON.parse(body || "{}");
    const task = { ...bareTask, id: 90, status: "todo", priority: "normal", ...input, created_at: new Date().toISOString(), client: input.client_id ? (taskLinks.find((c) => c.id === input.client_id)?.name ?? null) : null, work: null };
    return json(res, 201, { data: task });
  }
  if (path === "/api/v1/admin/tasks/bulk" && req.method === "POST") {
    return json(res, 200, { data: [], next: [], deleted: [] });
  }
  if (path === "/api/v1/admin/tasks" && req.method === "GET") {
    return json(res, 200, { data: tasks, links: taskLinks });
  }
  if (path.match(/^\/api\/v1\/admin\/tasks\/\d+$/) && req.method === "PATCH") {
    const id = Number(path.split("/").pop());
    const t = tasks.find((x) => x.id === id) ?? { ...bareTask, id, title: "Task", status: "todo", priority: "normal", due_on: null };
    return json(res, 200, { data: t, next: null });
  }
  // Anything else: an empty but valid answer, so pages degrade quietly.
  return json(res, 200, { data: [] });
}).listen(PORT, () => console.log(`mock api on :${PORT}`));
