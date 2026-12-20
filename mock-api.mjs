// Mock of the Laravel API, just enough to run the admin UI for screenshots.
// Serves session-cookie auth like Sanctum: /sanctum/csrf-cookie, /login, /logout.
import http from "node:http";
import { existsSync, readFileSync } from "node:fs";
import { execSync } from "node:child_process";

const PORT = 8000;
// A short synthetic voice note, so the demo player draws a real wave.
const demoVoice = readFileSync(new URL("./mock-voice.ogg", import.meta.url));
// Conversation photos uploaded through the demo UI, kept in memory.
const demoAvatars = new Map();
const today0 = () => new Date().toISOString().slice(0, 10);

const demoExpenses = [
  { id: 1, title: "Hosting plan", spent_on: "2026-12-03", amount: "1100.00", tva_rate: "0", tva: "0.00", net: "1100.00", tva_deductible: true, category: "software", category_label: "Software & subscriptions", note: null, repeats: true },
  { id: 2, title: "Ad campaign, week 48", spent_on: "2026-12-02", amount: "2400.00", tva_rate: "0", tva: "0.00", net: "2400.00", tva_deductible: true, category: "advertising", category_label: "Advertising", note: null, repeats: false },
  { id: 3, title: "Office rent", spent_on: "2026-12-01", amount: "1500.00", tva_rate: "0", tva: "0.00", net: "1500.00", tva_deductible: true, category: "rent_office", category_label: "Rent & office", note: null, repeats: true },
  { id: 4, title: "Freelance editor", spent_on: "2026-11-28", amount: "3200.00", tva_rate: "0", tva: "0.00", net: "3200.00", tva_deductible: true, category: "contractors", category_label: "Contractors", note: null, repeats: false },
];

const demoInvoices = [
  { id: 1, number: "FAC-2026-0041", type: "invoice", status: "sent", state: "late", client_id: 1, client: "Client A (demo)", bill_to: null, subject: "Monthly retainer", issue_date: "2026-10-20", due_date: "2026-11-19", days_late: 15, currency: "MAD", total: "12000.00", balance: "4000.00" },
  { id: 2, number: "FAC-2026-0042", type: "invoice", status: "sent", state: "paid", client_id: 2, client: "Client B (demo)", bill_to: null, subject: "Brand shoot", issue_date: "2026-12-01", due_date: "2026-12-31", days_late: 0, currency: "MAD", total: "10400.00", balance: "0.00" },
  { id: 4, number: "FAC-2026-0044", type: "invoice", status: "sent", state: "waiting", client_id: 3, client: "Client C (demo)", bill_to: null, subject: "Website phase 2", issue_date: "2026-12-02", due_date: "2026-12-30", days_late: 0, currency: "MAD", total: "8000.00", balance: "8000.00" },
  { id: 5, number: "FAC-2026-0045", type: "invoice", status: "sent", state: "waiting", client_id: null, client: null, bill_to: "Walk-in customer (demo)", subject: "One-off design", issue_date: "2026-12-03", due_date: "2026-12-30", days_late: 0, currency: "MAD", total: "1500.00", balance: "1500.00" },
  { id: 6, number: null, type: "invoice", status: "draft", state: "draft", client_id: 1, client: "Client A (demo)", bill_to: null, subject: "Extra reels", issue_date: null, due_date: null, days_late: 0, currency: "MAD", total: "3000.00", balance: "3000.00" },
  { id: 3, number: "AV-2026-0003", type: "credit_note", status: "sent", state: "credit_note", client_id: 3, client: "Client C (demo)", bill_to: null, subject: null, issue_date: "2026-12-06", due_date: null, days_late: 0, currency: "MAD", total: "-1000.00", balance: "0.00" },
];

const demoActivity = (() => {
  const mk = (id, mins, actor, action, summary, subject, category, sensitive, ip, device) => ({ id, actor, user_id: 1, action, summary, subject, category, sensitive, ip, device, at: new Date(Date.now() - mins * 60000).toISOString() });
  return [
    mk(9, 5, "Owner (demo)", "login.reveal", "Showed a password", "Website login (Client A)", "logins", true, "192.0.2.10", "Mac, Chrome"),
    mk(8, 20, "Sara (demo)", "login.send", "Sent the logins PDF by email", "Client B", "logins", true, "192.0.2.44", "iPhone, Safari"),
    mk(7, 95, "Owner (demo)", "team.change", "Changed the role of a team member to Sales", "Karim (demo)", "team", true, "192.0.2.10", "Mac, Chrome"),
    mk(6, 400, "Karim (demo)", "document.delete", "Deleted an invoice or quote", "Draft #6 (Client C)", "money", true, "198.51.100.7", "Windows, Edge"),
    mk(5, 900, "Owner (demo)", "inbox.reply", "Replied on WhatsApp", "Lead D", "work", false, "192.0.2.10", "Mac, Chrome"),
    mk(4, 1200, "Unknown", "signin.failed", "Failed sign-in", "sara@example.com", "signins", true, "203.0.113.9", "Android, Chrome"),
    mk(3, 1300, "Sara (demo)", "signin", "Signed in", null, "signins", false, "192.0.2.44", "iPhone, Safari"),
  ];
})();
const demoDevices = { supported: true, sessions: [
  { id: "a1", device: "Mac, Chrome", ip: "192.0.2.10", last_active: new Date().toISOString(), current: true },
  { id: "a2", device: "iPhone, Safari", ip: "192.0.2.44", last_active: new Date(Date.now() - 2 * 3600e3).toISOString(), current: false },
  { id: "a3", device: "Windows, Edge", ip: "203.0.113.9", last_active: new Date(Date.now() - 3 * 86400e3).toISOString(), current: false },
] };
const demoDevices2 = { supported: true, sessions: demoDevices.sessions.slice(1).map((x) => ({ ...x, current: false })) };
const user = {
  id: 1,
  name: "Mohamed Jalim",
  email: "jalimxagency@gmail.com",
  roles: ["owner"],
  permissions: ["money.view", "money.manage", "logins.view", "logins.manage", "logins.reveal", "leads.view", "inbox.view", "inbox.reply", "clients.view", "clients.manage", "tasks.view", "tasks.manage", "ai.use", "team.manage", "settings.manage"],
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
  { ...bareTask, id: 72, title: "Send the November invoice to Atlas Trekking", status: "doing", priority: "normal", due_on: "2026-12-04", due_time: "11:00", client_id: 2, client: "Atlas Trekking", engagement_id: 11, work: "Site maintenance", progress: 50, checklist: [{ text: "Write the lines", done: true }, { text: "Check the ICE", done: false }] },
  { ...bareTask, id: 75, title: "Call Karim B. about the desert camp site", status: "todo", priority: "normal", due_on: "2026-12-04" },
  { ...bareTask, id: 73, title: "Prepare the quote for Villa Serena", status: "todo", priority: "high", due_on: "2026-12-04", due_time: "15:00", client_id: 6, client: "Villa Serena" },
  { ...bareTask, id: 76, title: "Backups and updates on the client sites", status: "todo", priority: "normal", due_on: "2026-12-05", due_time: "09:30", repeat: "weekly", reminders: [0] },
  { ...bareTask, id: 77, title: "Publish the Medina Tours hosting renewal notice", status: "todo", priority: "normal", due_on: "2026-12-07", due_time: "14:00", client_id: 3, client: "Medina Tours" },
  { ...bareTask, id: 78, title: "Quarterly review with Oasis Travel", status: "todo", priority: "normal", due_on: "2026-12-20", client_id: 1, client: "Oasis Travel", engagement_id: 12, work: "SEO retainer" },
  { ...bareTask, id: 79, title: "Renew the agency insurance", status: "todo", priority: "low", due_on: "2026-12-28" },
  { ...bareTask, id: 80, title: "Rewrite the portfolio page", status: "todo", priority: "low", due_on: null },
  { ...bareTask, id: 81, title: "Fix the contact form on riad-berber-towers.com", status: "done", priority: "normal", due_on: "2026-12-01", client_id: 5, client: "Riad Berber Towers", done_at: "2026-12-01T14:00:00Z", progress: 100 },
  { ...bareTask, id: 82, title: "Send the FAC-2026-041 reminder to Oasis Travel", status: "done", priority: "normal", due_on: "2026-11-28", client_id: 1, client: "Oasis Travel", done_at: "2026-11-28T10:00:00Z", progress: 100 },
];

// Demo data: enquiries as they arrive from the contact form.
const demoLeads = [
  { id: 91, name: "Karim Berrada", email: "karim@berradagroup.ma", phone: "0661234567", company: null,
    service_interest: "Desert camp website", budget_range: "10,000 - 20,000 MAD",
    message: "Salam, we run a small desert camp near Merzouga and our current site is just a Facebook page. We need a real website with online booking before the high season. French and English, photos are ready.",
    note: null, status: "new", locale: "fr", source: "contact form", is_read: false, client: null,
    reply_whatsapp: null, replies: [], created_at: "2026-12-01T10:00:00Z" },
  { id: 92, name: "Sofia Mansouri", email: "sofia.m@gmail.com", phone: null, company: "Riad Sofia",
    service_interest: "Riad photoshoot site", budget_range: null,
    message: "Hello, I would like a quote for a website for my riad with a photo gallery and a booking form.",
    note: "Called on 2 Dec - sends the photos this week.", status: "contacted", locale: "en", source: "contact form", is_read: true, client: null,
    reply_whatsapp: null, replies: [], created_at: "2026-11-29T15:00:00Z" },
  { id: 93, name: "Youssef Alami", email: "y.alami@atlasoutdoor.ma", phone: "+212 6 70 11 22 33", company: "Atlas Outdoor",
    service_interest: "Online shop", budget_range: "20,000+ MAD",
    message: "We sell hiking gear and want to move from Instagram DMs to a proper online shop with payment.",
    note: null, status: "quoted", locale: "fr", source: "contact form", is_read: true, client: null,
    reply_whatsapp: null, replies: [], created_at: "2026-11-25T09:30:00Z" },
  { id: 94, name: "Lina Cherkaoui", email: "lina@ceramiques-safi.ma", phone: null, company: "Ceramiques Safi",
    service_interest: "Website redesign", budget_range: "5,000 - 10,000 MAD",
    message: "Our site is ten years old. We want something simple and beautiful that shows the workshop and the catalog.",
    note: null, status: "won", locale: "fr", source: "contact form", is_read: true,
    client: { id: 5, name: "Maison Tazi Gallery" }, reply_whatsapp: null, replies: [], created_at: "2026-10-12T14:00:00Z" },
  { id: 95, name: "Spam King", email: "seo-offer@spam.example", phone: null, company: null,
    service_interest: null, budget_range: null, message: "Buy backlinks cheap!!!",
    note: null, status: "lost", locale: "en", source: "contact form", is_read: true, client: null,
    reply_whatsapp: null, replies: [], created_at: "2026-10-02T08:00:00Z" },
];
const leadsPage = {
  data: demoLeads,
  meta: { current_page: 1, last_page: 1, total: 5, counts: { new: 1, contacted: 1, quoted: 1, won: 1, lost: 1 }, unread: 1 },
};

// Demo data: the WhatsApp inbox. Today is 2026-12-03 in the shots.
const demoInboxContacts = [
  { id: 1, wa_id: "212661234567", name: "Yasmine El Fassi", client: { id: 1, name: "Riad Dar Zellige" }, is_self: false,
    unread: 2, follow_up: null, resolved: null, later_until: null, pinned: true, last_message_at: "2026-12-03T16:51:00Z", reply_until: "2026-12-04T16:50:00Z",
    avatar_url: "http://localhost:8000/whatsapp/avatar/1", last: { direction: "in", type: "audio", body: null, status: "received" } },
  { id: 2, wa_id: "212655987654", name: "Omar Bennis", client: { id: 2, name: "Atlas Trek Co." }, is_self: false,
    unread: 0, follow_up: "2026-12-03T13:10:00Z", resolved: null, later_until: null, pinned: false, last_message_at: "2026-12-03T13:05:00Z", reply_until: "2026-12-04T11:40:00Z",
    avatar_url: "http://localhost:8000/whatsapp/avatar/2", last: { direction: "out", type: "text", body: "Perfect, I will send the first draft on Monday.", status: "read" } },
  { id: 5, wa_id: "212699112233", name: "Rachid", client: { id: 4, name: "Studio Kif" }, is_self: false,
    unread: 0, follow_up: null, resolved: "2026-12-02T18:00:00Z", later_until: null, pinned: false, last_message_at: "2026-12-02T17:40:00Z", reply_until: null,
    last: { direction: "out", type: "text", body: "Glad it works. Write me anytime.", status: "read" } },
  { id: 3, wa_id: "212670889900", name: "Nadia", client: null, is_self: false,
    unread: 0, follow_up: null, resolved: null, later_until: null, pinned: false, last_message_at: "2026-11-30T10:20:00Z", reply_until: null,
    last: { direction: "in", type: "text", body: "Salam, how much for a small site for my bakery?", status: "received" } },
  { id: 4, wa_id: "212600000000", name: null, client: null, is_self: true,
    unread: 0, follow_up: null, resolved: null, later_until: null, pinned: false, last_message_at: "2026-12-03T07:00:00Z", reply_until: null,
    last: { direction: "out", type: "text", body: "Reminder: Send the FAC-2026-041 reminder to Oasis Travel", status: "read" } },
];
const demoQuick = [
  { id: 1, shortcut: "salam", body: "Salam! Thanks for writing, I come back to you today." },
  { id: 2, shortcut: "prices", body: "Sites start at 5,000 MAD, online shops from 12,000 MAD. Tell me what you need and I send a clear quote." },
  { id: 3, shortcut: "payment", body: "40% to start, the rest at delivery. CIH transfer or cash." },
];
const demoThreads = {
  1: [
    { id: 101, wamid: "wam1", direction: "in", type: "text", body: "Salam Mohamed, did the contact page go live? The riad season starts soon.", media: null, extra: null, status: "received", error: null, context_wamid: null, source: null, document_id: null, sent_at: "2026-12-03T15:20:00Z" },
    { id: 102, wamid: "wam2", direction: "out", type: "text", body: "Salam Yasmine, yes it is live since this morning. I am sending you the link in a moment.", media: null, extra: null, status: "read", error: null, context_wamid: null, source: "reply", document_id: null, sent_at: "2026-12-03T15:35:00Z" },
    { id: 103, wamid: "wam3", direction: "in", type: "audio", body: null, media: { available: true, mime: "audio/ogg", name: null, size: 184320 }, extra: null, status: "received", error: null, context_wamid: null, source: null, document_id: null, sent_at: "2026-12-03T16:50:00Z" },
    { id: 105, wamid: null, direction: "out", type: "note", body: "She prefers the patio photos on the first page.", media: null, extra: null, status: "internal", error: null, context_wamid: null, source: "note", document_id: null, sent_at: "2026-12-03T16:35:00Z" },
    { id: 104, wamid: "wam4", direction: "in", type: "text", body: "Also the booking form still shows the old prices, can you check?", media: null, extra: null, status: "received", error: null, context_wamid: "wam2", source: null, document_id: null, sent_at: "2026-12-03T16:51:00Z" },
  ],
  2: [
    { id: 201, wamid: "wam5", direction: "out", type: "template", body: "Invoice FAC-2026-038 for Atlas Trek Co. — 4,500 MAD due 10 Dec.", media: { available: true, mime: "application/pdf", name: "FAC-2026-038.pdf", size: 92160 }, extra: null, status: "delivered", error: null, context_wamid: null, source: "invoice", document_id: 38, sent_at: "2026-12-03T11:40:00Z" },
    { id: 202, wamid: "wam6", direction: "in", type: "text", body: "Received, thank you. Payment next week.", media: null, extra: null, status: "received", error: null, context_wamid: "wam5", source: null, document_id: null, sent_at: "2026-12-03T11:42:00Z" },
    { id: 203, wamid: "wam7", direction: "in", type: "reaction", body: "👍", media: null, extra: null, status: "received", error: null, context_wamid: "wam5", source: null, document_id: null, sent_at: "2026-12-03T11:43:00Z" },
    { id: 204, wamid: "wam8", direction: "out", type: "text", body: "Perfect, I will send the first draft on Monday.", media: null, extra: null, status: "read", error: null, context_wamid: null, source: "reply", document_id: null, sent_at: "2026-12-03T13:05:00Z" },
  ],
  3: [
    { id: 301, wamid: "wam9", direction: "in", type: "text", body: "Salam, how much for a small site for my bakery?", media: null, extra: null, status: "received", error: null, context_wamid: null, source: null, document_id: null, sent_at: "2026-11-30T10:20:00Z" },
  ],
  5: [
    { id: 501, wamid: "wam20", direction: "in", type: "text", body: "The login works now, thank you!", media: null, extra: null, status: "received", error: null, context_wamid: null, source: null, document_id: null, sent_at: "2026-12-02T17:35:00Z" },
    { id: 502, wamid: "wam21", direction: "out", type: "text", body: "Glad it works. Write me anytime.", media: null, extra: null, status: "read", error: null, context_wamid: null, source: "reply", document_id: null, sent_at: "2026-12-02T17:40:00Z" },
  ],
  4: [
    { id: 401, wamid: "wam10", direction: "out", type: "text", body: "Reminder: Send the FAC-2026-041 reminder to Oasis Travel", media: null, extra: null, status: "read", error: null, context_wamid: null, source: "reminder", document_id: null, sent_at: "2026-12-03T07:00:00Z" },
  ],
};

const clients = [
  { id: 1, name: "Riad Dar Zellige", legal_name: "Dar Zellige SARL", ice: "002345678000091", contact_name: "Yasmine El Fassi", email: "yasmine@darzellige.ma", phone: "+212 6 61 23 45 67", website: "darzellige.ma", address: "14 Derb Jdid, Medina", city: "Marrakech", country: "MA", currency: "MAD", notes: "Prefers WhatsApp over calls. Answers fast in the evening.", lead_id: null, engagements_count: 3, created_at: "2026-01-12T09:00:00Z" },
  { id: 2, name: "Atlas Trek Co.", legal_name: null, ice: null, contact_name: "Omar Bennis", email: "omar@atlastrek.co", phone: "+212 6 55 98 76 54", website: null, address: null, city: "Imlil", country: "MA", currency: "MAD", notes: null, lead_id: null, engagements_count: 1, created_at: "2026-03-04T10:00:00Z" },
  { id: 3, name: "Cafe Noman", legal_name: "Noman SARL AU", ice: "003120987000045", contact_name: null, email: "hello@cafenoman.com", phone: null, website: "cafenoman.com", address: "7 Rue de la Liberte", city: "Casablanca", country: "MA", currency: "MAD", notes: null, lead_id: null, engagements_count: 2, created_at: "2026-04-18T14:00:00Z" },
  { id: 4, name: "Studio Kif", legal_name: null, ice: "000987123000067", contact_name: "Sara Kabbaj", email: "sara@studiokif.ma", phone: "+212 6 62 11 22 33", website: null, address: null, city: "Rabat", country: "MA", currency: "MAD", notes: null, lead_id: null, engagements_count: 0, created_at: "2026-06-30T11:00:00Z" },
  { id: 5, name: "Maison Tazi Gallery", legal_name: "Maison Tazi SARL", ice: null, contact_name: "Anas Tazi", email: "anas@maisontazi.ma", phone: null, website: "maisontazi.ma", address: "2 Place des Ferblantiers", city: "Marrakech", country: "MA", currency: "MAD", notes: null, lead_id: 12, engagements_count: 1, created_at: "2026-09-21T16:00:00Z" },
  { id: 6, name: "Sahara Solar", legal_name: "Sahara Solar SA", ice: "004556321000012", contact_name: "Karim Ouajdi", email: "karim@saharasolar.ma", phone: "+212 6 70 44 55 66", website: "saharasolar.ma", address: "Zone Industrielle, Lot 42", city: "Ouarzazate", country: "MA", currency: "MAD", notes: null, lead_id: null, engagements_count: 4, created_at: "2026-10-02T08:00:00Z" },
];
let nextClientId = 7;

// Demo data: one client's own page, with its work, paper and logins.
const workTypes = [
  { id: 1, name: "Site web", description: "Design and build of a website.", slug: "site-web", position: 1, needs_logins: true, is_active: true },
  { id: 2, name: "SEO", description: "Search visibility, month by month.", slug: "seo", position: 2, needs_logins: true, is_active: true },
  { id: 3, name: "Maintenance", description: "Updates, backups, small fixes.", slug: "maintenance", position: 3, needs_logins: true, is_active: true },
];

const clientDetails = {
  1: {
    engagements: [
      {
        id: 13, client_id: 1, title: "Website redesign", status: "active", billing: "one_off",
        payment_timing: "end", budget: "18000.00", starts_on: "2026-09-15", ends_on: null,
        description: "New site, booking-first, French and English.", case_study_id: null, case_study: null,
        work_types: [{ id: 1, name: "Site web", needs_logins: true }],
        attachments: [
          { id: 5, engagement_id: 13, kind: "contract", name: "contract-redesign.pdf", size: 182344, viewable: true, created_at: "2026-09-15T10:00:00Z" },
          { id: 6, engagement_id: 13, kind: "brief", name: "hero-mockup-v2.png", size: 1338, viewable: true, created_at: "2026-09-18T10:00:00Z" },
          { id: 7, engagement_id: 13, kind: "brief", name: "content-brief.docx", size: 98304, viewable: false, created_at: "2026-09-20T10:00:00Z" },
        ],
        tasks: [
          { id: 90, engagement_id: 13, client_id: 1, work: "Website redesign", client: "Riad Dar Zellige", title: "Build the rooms pages", status: "doing", priority: "high", progress: 40, notes: null, checklist: [{ text: "Suite page", done: true }, { text: "Room pages", done: false }, { text: "Photos", done: false }], due_on: "2026-12-05", due_time: null, repeat: null, reminders: [], done_at: null, created_at: "2026-11-10T09:00:00Z" },
          { id: 91, engagement_id: 13, client_id: 1, work: "Website redesign", client: "Riad Dar Zellige", title: "Collect the new photos from Yasmine", status: "waiting", priority: "normal", progress: 0, notes: null, checklist: [], due_on: "2026-12-08", due_time: null, repeat: null, reminders: [], done_at: null, created_at: "2026-11-20T09:00:00Z" },
        ],
        created_at: "2026-09-15T10:00:00Z",
      },
      {
        id: 14, client_id: 1, title: "Monthly SEO", status: "active", billing: "monthly",
        payment_timing: "start", budget: "2800.00", starts_on: "2026-06-01", ends_on: null,
        description: null, case_study_id: null, case_study: null,
        work_types: [{ id: 2, name: "SEO", needs_logins: true }],
        attachments: [],
        tasks: [
          { id: 92, engagement_id: 14, client_id: 1, work: "Monthly SEO", client: "Riad Dar Zellige", title: "November report", status: "done", priority: "normal", progress: 100, notes: null, checklist: [], due_on: "2026-11-30", due_time: null, repeat: null, reminders: [], done_at: "2026-11-30T16:00:00Z", created_at: "2026-11-01T09:00:00Z" },
        ],
        created_at: "2026-06-01T10:00:00Z",
      },
      {
        id: 15, client_id: 1, title: "Google Business setup", status: "done", billing: "one_off",
        payment_timing: "end", budget: "1500.00", starts_on: "2026-04-02", ends_on: "2026-04-10",
        description: null, case_study_id: null, case_study: null,
        work_types: [], attachments: [], tasks: [],
        created_at: "2026-04-02T10:00:00Z",
      },
    ],
    documents: [
      {
        id: 51, client_id: 1, engagement_id: 14, type: "invoice", status: "sent",
        number: "FAC-2026-036", issue_date: "2026-11-01", due_date: "2026-11-25", period: "2026-11-01",
        credit_for_id: null, auto_generated: true, reminders_sent: 1, last_reminded_at: "2026-11-28T10:00:00Z",
        currency: "MAD", tva_rate: "20", discount_type: null, discount_value: null, discount_label: null,
        subject: "Monthly SEO - November", notes: null, terms: null,
        items: [{ id: 1, position: 1, description: "SEO retainer - November 2026", quantity: "1", unit_price: "2800.00", total: "2800.00" }],
        payments: [{ id: 31, amount: "2000.00", paid_on: "2026-11-20", method: "transfer", reference: "TRF-447", whatsapp_sent_at: null }],
        totals: { gross: "2800.00", discount: "0.00", subtotal: "2800.00", tva: "560.00", total: "3360.00", paid: "2000.00", credited: "0.00", due: "1360.00" },
        settled: false, overdue: true, editable: false, client_details_changed: false,
        whatsapp: { status: "sent", error: null, sent_at: "2026-11-01T09:05:00Z" },
        created_at: "2026-11-01T09:00:00Z",
      },
      {
        id: 52, client_id: 1, engagement_id: 13, type: "quote", status: "sent",
        number: "DEV-2026-018", issue_date: "2026-11-26", due_date: null, period: null,
        credit_for_id: null, auto_generated: false, reminders_sent: 0, last_reminded_at: null,
        currency: "MAD", tva_rate: "20", discount_type: null, discount_value: null, discount_label: null,
        subject: "Website redesign - phase 2", notes: null, terms: null,
        items: [{ id: 2, position: 1, description: "Booking engine integration", quantity: "1", unit_price: "18000.00", total: "18000.00" }],
        payments: [],
        totals: { gross: "18000.00", discount: "0.00", subtotal: "18000.00", tva: "3600.00", total: "21600.00", paid: "0.00", credited: "0.00", due: "0.00" },
        settled: false, overdue: false, editable: false, client_details_changed: false,
        whatsapp: { status: "read", error: null, sent_at: "2026-11-26T15:00:00Z" },
        created_at: "2026-11-26T14:00:00Z",
      },
      {
        id: 54, client_id: 1, engagement_id: null, type: "invoice", status: "draft",
        number: null, issue_date: null, due_date: null, period: null,
        credit_for_id: null, auto_generated: false, reminders_sent: 0, last_reminded_at: null,
        currency: "MAD", tva_rate: "20", discount_type: null, discount_value: null, discount_label: null,
        subject: "Extra photography", notes: null, terms: null,
        items: [{ id: 4, position: 1, description: "Photo session - common areas", quantity: "1", unit_price: "1200.00", total: "1200.00" }],
        payments: [],
        totals: { gross: "1200.00", discount: "0.00", subtotal: "1200.00", tva: "240.00", total: "1440.00", paid: "0.00", credited: "0.00", due: "0.00" },
        settled: false, overdue: false, editable: true, client_details_changed: false,
        whatsapp: null,
        created_at: "2026-12-02T10:00:00Z",
      },
      {
        id: 53, client_id: 1, engagement_id: 13, type: "invoice", status: "sent",
        number: "FAC-2026-029", issue_date: "2026-10-01", due_date: "2026-10-15", period: null,
        credit_for_id: null, auto_generated: false, reminders_sent: 0, last_reminded_at: null,
        currency: "MAD", tva_rate: "20", discount_type: null, discount_value: null, discount_label: null,
        subject: "Website redesign - first half", notes: null, terms: null,
        items: [{ id: 3, position: 1, description: "Website redesign - first payment", quantity: "1", unit_price: "9000.00", total: "9000.00" }],
        payments: [{ id: 32, amount: "10800.00", paid_on: "2026-10-12", method: "transfer", reference: "TRF-302", whatsapp_sent_at: "2026-10-12T11:00:00Z" }],
        totals: { gross: "9000.00", discount: "0.00", subtotal: "9000.00", tva: "1800.00", total: "10800.00", paid: "10800.00", credited: "0.00", due: "0.00" },
        settled: true, overdue: false, editable: false, client_details_changed: false,
        whatsapp: null,
        created_at: "2026-10-01T09:00:00Z",
      },
    ],
    credentials: [
      { id: 21, client_id: 1, engagement_id: 13, label: "WordPress admin", url: "https://darzellige.ma/wp-admin", username: "yasmine", has_secret: true, has_notes: false, updated_at: "2026-09-20T10:00:00Z" },
      { id: 22, client_id: 1, engagement_id: null, label: "Booking engine (Cloudbeds)", url: "https://apps.cloudbeds.com", username: "riad@darzellige.ma", has_secret: true, has_notes: true, updated_at: "2026-05-04T10:00:00Z" },
    ],
  },
};

function json(res, status, body, cookies = []) {
  res.writeHead(status, {
    "Content-Type": "application/json",
    "Access-Control-Allow-Origin": "http://localhost:3200",
    "Access-Control-Allow-Credentials": "true",
    ...(cookies.length ? { "Set-Cookie": cookies } : {}),
  });
  res.end(JSON.stringify(body));
}


// A small but real PDF for the demo contract: proper xref, so the
// browser's own viewer renders it inside the preview modal.
function demoContractPdf() {
  const lines = [
    ["BT /F1 18 Tf 56 770 Td (Contrat de prestation - Refonte du site) Tj ET"],
    ["BT /F1 11 Tf 56 730 Td (Entre JalimX Agency et le client.) Tj ET"],
    ["BT /F1 11 Tf 56 712 Td (Objet : refonte complete du site, reservation d'abord,) Tj ET"],
    ["BT /F1 11 Tf 56 696 Td (en francais et en anglais.) Tj ET"],
    ["BT /F1 11 Tf 56 660 Td (Montant : 18 000 MAD HT, payable a la livraison.) Tj ET"],
    ["BT /F1 11 Tf 56 642 Td (Debut : 15 septembre 2026.) Tj ET"],
    ["BT /F1 11 Tf 56 590 Td (Le client : ______________    JalimX : ______________) Tj ET"],
    ["BT /F1 9 Tf 56 60 Td (Demo file - not a real contract) Tj ET"],
  ];
  const stream = lines.join("\n");
  const objects = [
    "<</Type/Catalog/Pages 2 0 R>>",
    "<</Type/Pages/Kids[3 0 R]/Count 1>>",
    "<</Type/Page/Parent 2 0 R/MediaBox[0 0 595 842]/Contents 4 0 R/Resources<</Font<</F1 5 0 R>>>>>>",
    `<</Length ${stream.length}>>\nstream\n${stream}\nendstream`,
    "<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>",
  ];
  let pdf = "%PDF-1.4\n";
  const offsets = [];
  objects.forEach((body, i) => {
    offsets.push(pdf.length);
    pdf += `${i + 1} 0 obj\n${body}\nendobj\n`;
  });
  const xrefAt = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (const off of offsets) pdf += `${String(off).padStart(10, "0")} 00000 n \n`;
  pdf += `trailer\n<</Size ${objects.length + 1}/Root 1 0 R>>\nstartxref\n${xrefAt}\n%%EOF`;
  return Buffer.from(pdf, "latin1");
}

const DEMO_PNG_B64 = "iVBORw0KGgoAAAANSUhEUgAAAeAAAAEsCAIAAACUnPcNAAAFAElEQVR4nO3YsWoUUQCG0VmZ1sKUYSE2PorPYGcngrWPYS2InZ3P4KPYGHaTMhYyW9uGsIgTs95PPKe/w19cPi6z2V3tJgB65mmatufb0TMAuOvR6AEAHCfQAFECDRAl0ABRAg0QJdAAUQINECXQAFECDRAl0ABRAg0QJdAAUfPaAxevPp9iR8flxxejJwBMkxc0QJZAA0QJNECUQANECTRAlEADRAk0QJRAA0QJNECUQANECTRAlEADRG12V7vt+Xb0DADu8oIGiBJogCiBBogSaIAogQaIEmiAKIEGiBJogCiBBogSaIAogQaIEmiAqHmapv31fvQMAO7aLIdl9AYAjvCLAyBKoAGiBBogSqABogQaIEqgAaIEGiBKoAGiBBogSqABogQaIEqgAaIEGiBKoAGiBBogSqABogQaIEqgAaLmtQcunj47xQ74n11++zp6AkVe0ABRAg0QJdAAUQINECXQAFECDRAl0ABRAg0QJdAAUQINECXQAFECDRAl0ABRAg0QJdAAUQINECXQAFECDRAl0ABRAg0QJdAAUQINECXQAFECDRAl0ABRAg0QJdAAUQINECXQAFECDRAl0ABRAg0QJdAAUQINECXQAFECDRC1WQ7L6A0AHOEFDRAl0ABRAg0QJdAAUQINECXQAFECDRAl0ABRAg0QJdAAUQINECXQAFHz2gPvP3w6xQ647c3rl6MnwHhe0ABRAg0QJdAAUQINECXQAFECDRAl0ABRAg0QJdAAUQINECXQAFECDRAl0ABRAg0QtVkOy+gNABzhBQ0QJdAAUQINECXQAFECDRAl0ABRAg0QJdAAUQINECXQAFECDRAl0ABRAg0QJdAAUQINECXQAFECDRAl0ABRAg0QJdAAUQINECXQAFECDRAl0ABR89oDP949P8UOfu3x2y+jJwB/mxc0QJRAA0QJNECUQANECTRAlEADRAk0QJRAA0QJNECUQANECTRAlEADRAk0QJRAA0QJNECUQANECTRAlEADRAk0QJRAA0QJNECUQANECTRAlEADRAk0QJRAA0QJNECUQANECTRAlEADRG2WwzJ6AwBHeEEDRAk0QJRAA0QJNECUQANECTRAlEADRAk0QJRAA0QJNECUQANECTRAlEADRAk0QJRAA0QJNECUQANECTRAlEADRAk0QJRAA0QJNECUQANECTRAlEADRAk0QJRAA0QJNEDUvPbAzfebU+yA286enP35R9xVglbd7dWBnqZpe769xyn4Tfvr/UN9yl0lZe3d9osDIEqgAaIEGiBKoAGiBBogSqABogQaIEqgAaIEGiBKoAGiBBogSqABogQaIEqgAaIEGiBKoAGiBBogSqABogQaIEqgAaIEGiBKoAGiBBogSqABogQaIEqgAaIEGiBKoAGiBBogSqABogQaIEqgAaIEGiBKoAGiBBogSqABogQaIEqgAaIEGiBKoAGiBBogSqABogQaIEqgAaIEGiBKoAGiBBogSqABogQaIEqgAaIEGiBKoAGiBBogSqABogQaIEqgAaIEGiBKoAGiBBogSqABogQaIEqgAaIEGiBKoAGiBBogSqABogQaIEqgAaLme5zZX+8ffAecgrvKP22zHJbRGwA4wi8OgCiBBogSaIAogQaIEmiAKIEGiBJogCiBBogSaIAogQaIEmiAKIEGiBJogCiBBogSaIAogQaIEmiAKIEGiPoJgAQ2yMSymaQAAAAASUVORK5CYII=";

http.createServer(async (req, res) => {
  // MOCK_DELAY=300 makes every answer take that many ms, like a far-away server.
  if (process.env.MOCK_DELAY) await new Promise((r) => setTimeout(r, Number(process.env.MOCK_DELAY)));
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

  if (path.match(/^\/whatsapp\/media\/\d+$/)) {
    // iOS Safari has no ogg/opus: the player asks for ?format=aac and the
    // real backend transcodes with ffmpeg; mirror that here. Byte ranges
    // too: Safari refuses audio served without 206 support.
    let bytes, mime;
    if (url.searchParams.get("format") === "aac") {
      const cache = "/tmp/mock-voice-aac.m4a";
      if (!existsSync(cache)) {
        execSync(`ffmpeg -y -v error -i ${new URL("./mock-voice.ogg", import.meta.url).pathname} -c:a aac -b:a 64k -movflags +faststart ${cache}`);
      }
      bytes = readFileSync(cache);
      mime = "audio/mp4";
    } else {
      bytes = demoVoice;
      mime = "audio/ogg";
    }
    const cors = {
      "Access-Control-Allow-Origin": "http://localhost:3200",
      "Access-Control-Allow-Credentials": "true",
      "Access-Control-Expose-Headers": "Content-Range,Accept-Ranges,Content-Length",
    };
    const m = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range ?? "");
    if (m) {
      let start, end;
      if (m[1] === "" && m[2] !== "") {
        start = Math.max(0, bytes.length - Number(m[2]));
        end = bytes.length - 1;
      } else {
        start = Number(m[1]);
        end = m[2] === "" ? bytes.length - 1 : Math.min(Number(m[2]), bytes.length - 1);
      }
      if (start < bytes.length && start <= end) {
        const slice = bytes.subarray(start, end + 1);
        res.writeHead(206, {
          "Content-Type": mime,
          "Accept-Ranges": "bytes",
          "Content-Range": `bytes ${start}-${end}/${bytes.length}`,
          "Content-Length": slice.length,
          ...cors,
        });
        return res.end(slice);
      }
      res.writeHead(416, { "Content-Range": `bytes */${bytes.length}`, ...cors });
      return res.end();
    }
    res.writeHead(200, {
      "Content-Type": mime,
      "Accept-Ranges": "bytes",
      "Content-Length": bytes.length,
      ...cors,
    });
    return res.end(bytes);
  }
  const avatarGet = path.match(/^\/whatsapp\/avatar\/(\d+)$/);
  if (avatarGet) {
    const id = avatarGet[1];
    const uploaded = demoAvatars.get(id);
    const file = id === "1" ? "mock-avatar-riad.png" : id === "2" ? "mock-avatar-atlas.png" : null;
    if (!uploaded && !file) return json(res, 404, { message: "Not found" });
    res.writeHead(200, {
      "Content-Type": uploaded ? uploaded.mime : "image/png",
      "Access-Control-Allow-Origin": "http://localhost:3200",
      "Access-Control-Allow-Credentials": "true",
    });
    return res.end(uploaded ? uploaded.bytes : readFileSync(new URL(file, import.meta.url)));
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
  if (path === "/forgot-password" && req.method === "POST") return json(res, 200, { message: "If that address belongs to an account, a link is on its way." });
  if (path === "/reset-password" && req.method === "POST") return json(res, 200, { data: user });
  if (path === "/api/v1/account/password" && req.method === "PUT") {
    let raw = ""; req.on("data", (c) => (raw += c)); await new Promise((r) => req.on("end", r));
    const b = JSON.parse(raw || "{}");
    if (b.current_password !== "demo-current-pass") return json(res, 422, { message: "The given data was invalid.", errors: { current_password: ["That is not your current password."] } });
    return json(res, 200, { data: null });
  }
  if (path === "/api/v1/account/sessions" && req.method === "GET") return json(res, 200, { data: demoDevices });
  if (path === "/api/v1/account/sessions/others" && req.method === "POST") return json(res, 200, { data: { supported: true, sessions: demoDevices.sessions.filter((x) => x.current) } });
  if (/^\/api\/v1\/admin\/team\/\d+\/sessions$/.test(path)) return json(res, 200, { data: demoDevices2 });
  if (path === "/api/v1/admin/team" && req.method === "GET") {
    const m = (id, name, role, extra = {}) => ({ id, name, email: name.split(" ")[0].toLowerCase() + "@example.test", role, sees_all_clients: true, client_ids: [], client_access: {}, status: "active", is_you: false, invite_expires_at: null, last_login_at: new Date().toISOString(), created_at: new Date().toISOString(), ...extra });
    const sales = ["clients.view", "clients.manage", "tasks.view", "tasks.manage", "logins.view", "logins.reveal", "money.view", "inbox.view"];
    return json(res, 200, { data: {
      members: [m(1, "Owner (demo)", "owner", { is_you: true }), m(2, "Sara (demo)", "Sales", { sees_all_clients: false, client_ids: [1, 2], client_access: { "1": { work: "manage", files: "manage", tasks: "manage", logins: "see", money: "none", whatsapp: "see" } } })],
      roles: [{ id: 1, name: "owner", locked: true, client_scope: "all", members: 1, permissions: [] }, { id: 2, name: "Sales", locked: false, client_scope: "assigned", members: 1, permissions: sales }],
      permissions: [], clients: [{ id: 1, name: "Client A (demo)" }, { id: 2, name: "Client B (demo)" }] } });
  }
  if (/^\/api\/v1\/admin\/team\/\d+$/.test(path) && req.method === "PATCH") {
    return json(res, 200, { data: { id: 2, name: "Sara (demo)", email: "sara@example.test", role: "Sales", sees_all_clients: false, client_ids: [1, 2], client_access: { "1": { work: "manage", files: "manage", tasks: "manage", logins: "see", money: "none", whatsapp: "see" } }, status: "active", is_you: false, invite_expires_at: null, last_login_at: new Date().toISOString(), created_at: new Date().toISOString() } });
  }
  if (path === "/api/v1/admin/activity") {
    const cat = url.searchParams.get("category");
    const data = demoActivity.filter((r) => !cat || r.category === cat);
    return json(res, 200, { data, meta: { total: data.length, next: null, categories: { logins: "Passwords and logins", money: "Money", team: "Team and roles", signins: "Sign-ins", work: "Clients and work" }, people: [{ id: 1, name: "Owner (demo)" }, { id: 2, name: "Sara (demo)" }] } });
  }
  if (path === "/api/v1/auth/me") return json(res, 200, { data: user });
  if (path === "/api/v1/admin/overview") return json(res, 200, { data: overview });
  if (path === "/api/v1/admin/leads") {
    const status = url.searchParams.get("status");
    const q = (url.searchParams.get("q") || "").toLowerCase().trim();
    let rows = demoLeads;
    if (status) rows = rows.filter((l) => l.status === status);
    if (q) rows = rows.filter((l) => [l.name, l.email, l.company, l.phone].filter(Boolean).some((v) => v.toLowerCase().includes(q)));
    return json(res, 200, { data: rows, meta: { ...leadsPage.meta, total: rows.length } });
  }
  const leadOne = path.match(/^\/api\/v1\/admin\/leads\/(\d+)$/);
  if (leadOne && req.method === "GET") {
    const l = demoLeads.find((x) => x.id === Number(leadOne[1]));
    if (!l) return json(res, 404, { message: "Not found" });
    return json(res, 200, { data: l });
  }
  if (leadOne && req.method === "PATCH") {
    let body = "";
    for await (const chunk of req) body += chunk;
    const input = JSON.parse(body || "{}");
    const l = demoLeads.find((x) => x.id === Number(leadOne[1]));
    if (!l) return json(res, 404, { message: "Not found" });
    Object.assign(l, input);
    return json(res, 200, { data: l });
  }
  if (leadOne && req.method === "DELETE") {
    const i = demoLeads.findIndex((x) => x.id === Number(leadOne[1]));
    if (i >= 0) demoLeads.splice(i, 1);
    res.writeHead(204, { "Access-Control-Allow-Origin": "http://localhost:3200", "Access-Control-Allow-Credentials": "true" });
    return res.end();
  }
  if (path === "/api/v1/admin/clients" && req.method === "GET") {
    const q = (url.searchParams.get("q") || "").toLowerCase().trim();
    const hit = (c) =>
      !q || [c.name, c.contact_name, c.email, c.city].filter(Boolean).some((v) => v.toLowerCase().includes(q));
    return json(res, 200, { data: clients.filter(hit) });
  }
  const clientOne = path.match(/^\/api\/v1\/admin\/clients\/(\d+)$/);
  if (clientOne && req.method === "GET") {
    const c = clients.find((x) => x.id === Number(clientOne[1]));
    if (!c) return json(res, 404, { message: "Not found" });
    const extra = clientDetails[c.id] || { engagements: [], documents: [], credentials: [] };
    return json(res, 200, { data: { ...c, ...extra } });
  }
  if (path === "/api/v1/admin/work-types" && req.method === "GET") {
    return json(res, 200, { data: workTypes });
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
  if (path.match(/^\/api\/v1\/admin\/clients\/\d+$/) && req.method === "PUT") {
    let body = "";
    for await (const chunk of req) body += chunk;
    const input = JSON.parse(body || "{}");
    const id = Number(path.split("/").pop());
    const c = clients.find((x) => x.id === id);
    if (!c) return json(res, 404, { message: "Not found" });
    Object.assign(c, input);
    const extra = clientDetails[c.id] || { engagements: [], documents: [], credentials: [] };
    return json(res, 200, { data: { ...c, ...extra } });
  }
  if (path === "/api/v1/admin/inbox") return json(res, 200, { data: demoInboxContacts, unread: 2 });
  if (path === "/api/v1/admin/inbox/pulse") return json(res, 200, { data: { version: "1", unread: 2 } });
  if (path.startsWith("/whatsapp/media/") && path.endsWith("/201")) {
    const pdf = "%PDF-1.4\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 300 200]/Contents 4 0 R/Resources<</Font<</F1 5 0 R>>>>>>endobj\n4 0 obj<</Length 60>>stream\nBT /F1 18 Tf 30 100 Td (DEMO invoice PDF) Tj ET\nendstream endobj\n5 0 obj<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>endobj\ntrailer<</Root 1 0 R/Size 6>>\n%%EOF";
    res.writeHead(200, { "Content-Type": "application/pdf", "Access-Control-Allow-Origin": "*" }); return res.end(pdf);
  }
  if (path.startsWith("/whatsapp/media/")) {
    const n = 8000, buf = Buffer.alloc(44 + n * 2);
    buf.write("RIFF", 0); buf.writeUInt32LE(36 + n * 2, 4); buf.write("WAVEfmt ", 8); buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20);
    buf.writeUInt16LE(1, 22); buf.writeUInt32LE(8000, 24); buf.writeUInt32LE(16000, 28); buf.writeUInt16LE(2, 32); buf.writeUInt16LE(16, 34);
    buf.write("data", 36); buf.writeUInt32LE(n * 2, 40);
    for (let i = 0; i < n; i++) buf.writeInt16LE(Math.round(Math.sin(i / 9) * 6000), 44 + i * 2);
    res.writeHead(200, { "Content-Type": "audio/wav", "Access-Control-Allow-Origin": "*" }); return res.end(buf);
  }
  if (path === "/api/v1/admin/inbox/search") {
    const q = (new URL(req.url, "http://x").searchParams.get("q") || "").toLowerCase();
    const hits = [];
    for (const c of demoInboxContacts) for (const m of demoThreads[c.id] ?? []) {
      if (m.body && q.length > 1 && m.body.toLowerCase().includes(q)) hits.push({ message_id: m.id, contact_id: c.id, who: c.client?.name ?? c.name ?? "+" + c.wa_id, direction: m.direction, body: m.body, sent_at: m.sent_at });
    }
    return json(res, 200, { data: hits.sort((a, b) => b.sent_at.localeCompare(a.sent_at)) });
  }
  if (path === "/api/v1/admin/inbox/quick-replies" && req.method === "GET") return json(res, 200, { data: demoQuick });
  if (path === "/api/v1/admin/inbox/quick-replies" && req.method === "POST") {
    let body = ""; for await (const chunk of req) body += chunk;
    const input = JSON.parse(body || "{}");
    const found = demoQuick.find((x) => x.shortcut === input.shortcut);
    if (found) found.body = input.body; else demoQuick.push({ id: Date.now(), ...input });
    return json(res, 201, { data: found ?? demoQuick[demoQuick.length - 1] });
  }
  const qrDel = path.match(/^\/api\/v1\/admin\/inbox\/quick-replies\/(\d+)$/);
  if (qrDel && req.method === "DELETE") { const i = demoQuick.findIndex((x) => x.id === Number(qrDel[1])); if (i >= 0) demoQuick.splice(i, 1); res.writeHead(204); return res.end(); }
  const inboxFollow = path.match(/^\/api\/v1\/admin\/inbox\/(\d+)\/follow-up$/);
  if (inboxFollow && req.method === "PUT") {
    let body = ""; for await (const chunk of req) body += chunk;
    const c = demoInboxContacts.find((x) => x.id === Number(inboxFollow[1]));
    if (!c) return json(res, 404, { message: "Not found" });
    c.follow_up = JSON.parse(body || "{}").on ? new Date().toISOString() : null;
    return json(res, 200, { data: c });
  }
  const inboxDone = path.match(/^\/api\/v1\/admin\/inbox\/(\d+)\/(done|later|pin)$/);
  if (inboxDone && req.method === "PUT") {
    let body = ""; for await (const chunk of req) body += chunk;
    const c = demoInboxContacts.find((x) => x.id === Number(inboxDone[1]));
    if (!c) return json(res, 404, { message: "Not found" });
    const input = JSON.parse(body || "{}");
    if (inboxDone[2] === "done") c.resolved = input.on ? new Date().toISOString() : null;
    if (inboxDone[2] === "later") c.later_until = input.until ?? null;
    if (inboxDone[2] === "pin") c.pinned = !!input.on;
    return json(res, 200, { data: c });
  }
  const inboxNote = path.match(/^\/api\/v1\/admin\/inbox\/(\d+)\/note$/);
  if (inboxNote && req.method === "POST") {
    let body = ""; for await (const chunk of req) body += chunk;
    const input = JSON.parse(body || "{}");
    const msg = { id: Date.now(), wamid: null, direction: "out", type: "note", body: String(input.text ?? ""), media: null, extra: null,
      status: "internal", error: null, context_wamid: null, source: "note", document_id: null, sent_at: new Date().toISOString() };
    const id = Number(inboxNote[1]);
    demoThreads[id] = [...(demoThreads[id] ?? []), msg];
    const cc = demoInboxContacts.find((x) => x.id === id);
    if (cc) { cc.last = { direction: "out", type: "note", body: msg.body, status: "internal" }; cc.last_message_at = msg.sent_at; }
    return json(res, 201, { data: [msg] });
  }
  const inboxOne = path.match(/^\/api\/v1\/admin\/inbox\/(\d+)$/);
  if (inboxOne && req.method === "GET") {
    const c = demoInboxContacts.find((x) => x.id === Number(inboxOne[1]));
    if (!c) return json(res, 404, { message: "Not found" });
    return json(res, 200, { data: { contact: c, messages: demoThreads[c.id] ?? [] } });
  }
  const inboxReply = path.match(/^\/api\/v1\/admin\/inbox\/(\d+)\/reply$/);
  if (inboxReply && req.method === "POST") {
    let body = "";
    for await (const chunk of req) body += chunk;
    const text = (body.match(/name="text"\r\n\r\n([\s\S]*?)\r\n--/) ?? [])[1] ?? "";
    const fileHead = body.match(/name="file"; filename="([^"]*)"\r\nContent-Type: ([^\r]*)/);
    const isAudio = !!fileHead && fileHead[2].startsWith("audio/");
    const msg = { id: Date.now(), wamid: null, direction: "out", type: isAudio ? "audio" : "text", body: isAudio ? null : text,
      media: isAudio ? { available: true, mime: fileHead[2], name: fileHead[1], size: 24000 } : null, extra: null,
      status: "sent", error: null, context_wamid: null, source: "reply", document_id: null, sent_at: new Date().toISOString() };
    const cc = demoInboxContacts.find((x) => x.id === Number(inboxReply[1]));
    if (cc) { cc.last = { direction: "out", type: msg.type, body: msg.body, status: "sent" }; cc.last_message_at = msg.sent_at; }
    const id = Number(inboxReply[1]);
    demoThreads[id] = [...(demoThreads[id] ?? []), msg];
    return json(res, 200, { data: [msg] });
  }
  const inboxAvatar = path.match(/^\/api\/v1\/admin\/inbox\/(\d+)\/avatar$/);
  if (inboxAvatar && req.method === "POST") {
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    const body = Buffer.concat(chunks);
    const c = demoInboxContacts.find((x) => x.id === Number(inboxAvatar[1]));
    if (!c) return json(res, 404, { message: "Not found" });
    const mimeMatch = body.toString("latin1", 0, 800).match(/name="photo"[^\r\n]*\r\nContent-Type: ([^\r\n]*)/);
    const mime = mimeMatch ? mimeMatch[1].trim() : "image/png";
    // Slice the file bytes out of the multipart envelope: the photo part
    // starts after its headers and ends right before the closing boundary.
    const photoAt = body.indexOf('name="photo"');
    const headEnd = body.indexOf("\r\n\r\n", photoAt);
    const closeAt = body.lastIndexOf("\r\n--");
    const bytes = body.subarray(headEnd + 4, closeAt);
    demoAvatars.set(String(c.id), { bytes, mime });
    c.avatar_url = `http://localhost:8000/whatsapp/avatar/${c.id}?v=${Date.now()}`;
    return json(res, 200, { data: c });
  }
  const inboxLink = path.match(/^\/api\/v1\/admin\/inbox\/(\d+)\/client$/);
  if (inboxLink && req.method === "POST") {
    let body = "";
    for await (const chunk of req) body += chunk;
    const c = demoInboxContacts.find((x) => x.id === Number(inboxLink[1]));
    if (!c) return json(res, 404, { message: "Not found" });
    const cid = Number((JSON.parse(body || "{}")).client_id) || null;
    c.client = cid ? { id: cid, name: clients.find((x) => x.id === cid)?.name ?? "" } : null;
    return json(res, 200, { data: c });
  }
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
    let body = "";
    for await (const chunk of req) body += chunk;
    const input = JSON.parse(body || "{}");
    const type = input.type === "quote" ? "quote" : "invoice";
    const draft = {
      id: 99, client_id: Number(path.split("/")[5]), engagement_id: input.engagement_id ?? null,
      type, status: "draft", number: null, issue_date: null, due_date: null,
      period: input.period ?? null, credit_for_id: null, auto_generated: false,
      reminders_sent: 0, last_reminded_at: null, currency: "MAD", tva_rate: "20",
      discount_type: null, discount_value: null, discount_label: null,
      subject: null, notes: null, terms: null, items: [], payments: [],
      totals: { gross: "0.00", discount: "0.00", subtotal: "0.00", tva: "0.00", total: "0.00", paid: "0.00", credited: "0.00", due: "0.00" },
      settled: false, overdue: false, editable: true, client_details_changed: false,
      whatsapp: null, created_at: new Date().toISOString(),
    };
    const c = clientDetails[draft.client_id];
    if (c) c.documents.unshift(draft);
    return json(res, 201, { data: draft });
  }
  if (path.match(/^\/api\/v1\/admin\/documents\/\d+\/issue$/) && req.method === "POST") {
    return json(res, 200, { data: { id: 99, type: "invoice", status: "sent", number: "FAC-2026-044" } });
  }
  if (path.match(/^\/api\/v1\/admin\/documents\/(\d+)\/payments$/) && req.method === "POST") {
    // Record it against FAC-2026-036: the balance settles the invoice.
    const doc = clientDetails[1].documents.find((d) => d.id === 51);
    let body = "";
    for await (const chunk of req) body += chunk;
    const input = JSON.parse(body || "{}");
    doc.payments.push({
      id: 33, amount: input.amount ?? "0.00", paid_on: input.paid_on ?? today0(),
      method: input.method ?? "transfer", reference: input.reference ?? null, whatsapp_sent_at: null,
    });
    doc.totals.paid = "3360.00";
    doc.totals.due = "0.00";
    doc.settled = true;
    doc.overdue = false;
    return json(res, 200, { data: doc });
  }
  if (path.match(/^\/api\/v1\/admin\/documents\/\d+\/reminder$/) && req.method === "POST") {
    return json(res, 200, { data: { id: 41, reminded_at: new Date().toISOString() } });
  }
  if (path.match(/^\/api\/v1\/admin\/documents\/\d+\/whatsapp$/) && req.method === "POST") {
    return json(res, 200, { data: { sent_to: "+212600000000" } });
  }
  const emailed = path.match(/^\/api\/v1\/admin\/(documents|payments)\/(\d+)\/email$/);
  if (emailed && req.method === "POST") {
    // The invoice or a payment confirmation by email: stamps when and to whom.
    const docs = Object.values(clientDetails).flatMap((c) => c.documents ?? []);
    const id = Number(emailed[2]);
    const at = new Date().toISOString();
    const doc = docs.find((d) => (emailed[1] === "documents" ? d.id === id : (d.payments ?? []).some((p) => p.id === id)));
    if (doc && emailed[1] === "documents") Object.assign(doc, { emailed_at: at, emailed_to: "client@example.com" });
    if (doc && emailed[1] === "payments") doc.payments.find((p) => p.id === id).emailed_at = at;
    return json(res, 200, { data: { sent_to: "client@example.com", document: doc ?? null } });
  }
  if (path.match(/^\/api\/v1\/admin\/payments\/(\d+)\/whatsapp$/) && req.method === "POST") {
    // Payment confirmation: return the document the payment belongs to.
    const pid = Number(path.match(/^\/api\/v1\/admin\/payments\/(\d+)\/whatsapp$/)[1]);
    const doc = Object.values(clientDetails)
      .flatMap((c) => c.documents ?? [])
      .find((d) => (d.payments ?? []).some((p) => p.id === pid));
    if (doc) {
      const pay = doc.payments.find((p) => p.id === pid);
      pay.whatsapp_sent_at = new Date().toISOString();
    }
    return json(res, 200, { data: { sent_to: "+212600000000", document: doc ?? null } });
  }
  // Reports and expenses, all demo figures (MAD).
  if (path === "/api/v1/admin/reports/revenue") {
    const from = url.searchParams.get("from") ?? "2026-01-01";
    const to = url.searchParams.get("to") ?? "2026-12-31";
    const mockMonths = ["2026-06", "2026-07", "2026-08", "2026-09", "2026-10", "2026-11", "2026-12"].filter((m) => m >= from.slice(0, 7) && m <= to.slice(0, 7));
    const billedBy = { "2026-06": 11000, "2026-07": 16000, "2026-08": 21000, "2026-09": 26000, "2026-10": 15000, "2026-11": 31800, "2026-12": 22400 };
    const gotBy = { "2026-06": 9000, "2026-07": 14000, "2026-08": 18000, "2026-09": 22000, "2026-10": 12600, "2026-11": 29400, "2026-12": 18000 };
    const spentBy = { "2026-06": 6000, "2026-07": 7000, "2026-08": 9000, "2026-09": 10000, "2026-10": 17000, "2026-11": 11000, "2026-12": 9500 };
    const sum = (o) => mockMonths.reduce((n, m) => n + o[m], 0);
    const f = (n) => n.toFixed(2);
    const cats = [["software", "Software & subscriptions", 19800, 18], ["advertising", "Advertising", 15300, 14], ["contractors", "Contractors", 12700, 6], ["rent_office", "Rent & office", 9000, 4], ["equipment", "Equipment", 6100, 3], ["travel", "Travel", 3200, 2], ["training", "Training", 2400, 1], ["other", "Other", 2950, 2]];
    const catTotal = cats.reduce((n, c) => n + c[2], 0);
    return json(res, 200, { data: {
      from, to,
      summary: {
        currency: "MAD", billed: f(sum(billedBy)), collected: f(sum(gotBy)), expenses: f(sum(spentBy)), registered: false,
        profit: f(sum(gotBy) - sum(spentBy)), owed: "46300.00", tva_collected: "0.00", tva_paid: "0.00", tva_due: "0.00",
        previous: { from: "2025-01-01", to: "2025-12-31", billed: f(sum(billedBy) * 0.89), collected: f(sum(gotBy) * 0.93), expenses: f(sum(spentBy) * 0.8) },
        other_currencies: [],
      },
      expenses: {
        by_month: mockMonths.map((m) => ({ month: m, amount: f(spentBy[m]) })),
        by_category: cats.map((c) => ({ category: c[0], label: c[1], amount: f(c[2]), count: c[3], share: Math.round((c[2] * 1000) / catTotal) / 10 })),
      },
      by_month: mockMonths.map((m) => ({ month: m, currency: "MAD", billed: f(billedBy[m]), collected: f(gotBy[m]) })),
      by_client: [
        { client_id: 1, client: "Client A (demo)", currency: "MAD", billed: "48000.00", collected: "36000.00" },
        { client_id: 2, client: "Client B (demo)", currency: "MAD", billed: "35200.00", collected: "35200.00" },
        { client_id: 3, client: "Client C (demo)", currency: "MAD", billed: "29400.00", collected: "18100.00" },
      ],
    } });
  }
  if (path === "/api/v1/admin/reports/documents") {
    return json(res, 200, { data: [
      { id: 1, number: "FAC-2026-0041", type: "invoice", client_id: 1, client: "Client A (demo)", issue_date: "2026-12-01", currency: "MAD", total: "12000.00", balance: "4000.00" },
      { id: 2, number: "FAC-2026-0042", type: "invoice", client_id: 2, client: "Client B (demo)", issue_date: "2026-12-04", currency: "MAD", total: "10400.00", balance: "0.00" },
      { id: 3, number: "AV-2026-0003", type: "credit_note", client_id: 3, client: "Client C (demo)", issue_date: "2026-12-06", currency: "MAD", total: "-1000.00", balance: "0.00" },
    ] });
  }
  // Invoices page, demo rows only.
  if (path === "/api/v1/admin/documents" && req.method === "GET") {
    const st = url.searchParams.get("status") || "all";
    const cid = url.searchParams.get("client_id");
    const q = (url.searchParams.get("q") || "").toLowerCase();
    const all = demoInvoices;
    const pick = (r) =>
      (st === "all" || (st === "owed" && (r.state === "late" || r.state === "waiting")) || r.state === st || (st === "quotes" && r.state === "quote") || (st === "credit_notes" && r.state === "credit_note")) &&
      (cid === null || cid === "" || String(r.client_id ?? 0) === cid) &&
      (!q || `${r.number} ${r.client} ${r.bill_to} ${r.subject}`.toLowerCase().includes(q));
    const n = (f) => all.filter(f).length;
    const sum = (f) => all.filter(f).reduce((a, r) => a + Number(r.balance), 0).toFixed(2);
    return json(res, 200, {
      data: all.filter(pick),
      meta: { total: all.filter(pick).length, counts: { all: all.length, owed: n((r) => r.state === "late" || r.state === "waiting"), late: n((r) => r.state === "late"), waiting: n((r) => r.state === "waiting"), paid: n((r) => r.state === "paid"), draft: n((r) => r.state === "draft"), quotes: n((r) => r.state === "quote"), credit_notes: n((r) => r.state === "credit_note") } },
      summary: { currency: "MAD", owed: sum((r) => r.state === "late" || r.state === "waiting"), owed_count: n((r) => r.state === "late" || r.state === "waiting"), late: sum((r) => r.state === "late"), late_count: n((r) => r.state === "late"), paid_month: "10400.00", paid_month_count: 1, drafts: "3000.00", draft_count: 1 },
    });
  }
  if (path === "/api/v1/admin/documents" && req.method === "POST") {
    let body = "";
    for await (const chunk of req) body += chunk;
    const input = JSON.parse(body || "{}");
    const errors = {};
    if (!input.bill_to?.name) errors["bill_to.name"] = ["Write who the invoice is for."];
    if (!input.items?.length) errors.items = ["Add at least one line."];
    if (Object.keys(errors).length) return json(res, 422, { message: "Invalid", errors });
    const total = input.items.reduce((a, i) => a + i.quantity * i.unit_price, 0);
    const id = 100 + demoInvoices.length;
    const number = `FAC-2026-${String(50 + demoInvoices.length).padStart(4, "0")}`;
    demoInvoices.unshift({ id, number, type: "invoice", status: "sent", state: "waiting", client_id: null, client: null, bill_to: input.bill_to.name, subject: input.subject, issue_date: today0(), due_date: today0(), days_late: 0, currency: "MAD", total: total.toFixed(2), balance: total.toFixed(2) });
    return json(res, 201, { data: { id, number, totals: { total: total.toFixed(2) } } });
  }
  if (path === "/api/v1/admin/expenses" && req.method === "GET") {
    const cat = url.searchParams.get("category");
    const rows = demoExpenses.filter((e) => !cat || e.category === cat);
    return json(res, 200, { data: rows, meta: { total: rows.length } });
  }
  if (path === "/api/v1/admin/expenses" && req.method === "POST") {
    let body = "";
    for await (const chunk of req) body += chunk;
    const input = JSON.parse(body || "{}");
    const errors = {};
    if (!(Number(input.amount) > 0)) errors.amount = ["The amount must be above zero."];
    if (!input.category) errors.category = ["Pick a category."];
    if (Object.keys(errors).length) return json(res, 422, { message: "Invalid", errors });
    const label = { software: "Software & subscriptions", advertising: "Advertising", contractors: "Contractors", equipment: "Equipment", travel: "Travel", rent_office: "Rent & office", internet_phone: "Internet & phone", taxes_fees: "Taxes & bank fees", training: "Training", other: "Other" }[input.category];
    const amount = Number(input.amount);
    const vat = input.tva_rate > 0 ? (amount * input.tva_rate) / (100 + input.tva_rate) : 0;
    const e = { id: Date.now(), ...input, amount: amount.toFixed(2), tva_rate: String(input.tva_rate), tva: vat.toFixed(2), net: (amount - vat).toFixed(2), category_label: label };
    demoExpenses.unshift(e);
    return json(res, 201, { data: e });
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
  // Logins: revealed one at a time; writes keep the demo list in step.
  if (path.match(/^\/api\/v1\/admin\/credentials\/\d+\/reveal$/) && req.method === "GET") {
    const id = Number(path.split("/")[5]);
    return json(res, 200, { data: { id, secret: "Riad!Zellige-2026 (demo)", notes: id === 22 ? "Recovery email is Yasmine's Gmail. Demo note." : "" } });
  }
  if (path.match(/^\/api\/v1\/admin\/clients\/\d+\/credentials$/) && req.method === "POST") {
    let body = "";
    for await (const chunk of req) body += chunk;
    const input = JSON.parse(body || "{}");
    const cred = {
      id: 900 + Math.floor(Math.random() * 90), client_id: Number(path.split("/")[5]),
      engagement_id: input.engagement_id ?? null, label: input.label ?? "Login",
      url: input.url ?? null, username: input.username ?? null,
      has_secret: !!input.secret, has_notes: !!input.notes, updated_at: new Date().toISOString(),
    };
    clientDetails[cred.client_id]?.credentials.push(cred);
    return json(res, 201, { data: cred });
  }
  if (path.match(/^\/api\/v1\/admin\/credentials\/\d+$/) && req.method === "PUT") {
    let body = "";
    for await (const chunk of req) body += chunk;
    const input = JSON.parse(body || "{}");
    const id = Number(path.split("/").pop());
    const creds = clientDetails[1].credentials;
    const i = creds.findIndex((c) => c.id === id);
    if (i < 0) return json(res, 404, { message: "Not found" });
    creds[i] = {
      ...creds[i], label: input.label ?? creds[i].label, url: input.url ?? null,
      username: input.username ?? null, engagement_id: input.engagement_id ?? null,
      has_secret: input.secret ? true : creds[i].has_secret,
      has_notes: input.notes ? true : creds[i].has_notes, updated_at: new Date().toISOString(),
    };
    return json(res, 200, { data: creds[i] });
  }
  if (path.match(/^\/api\/v1\/admin\/credentials\/\d+$/) && req.method === "DELETE") {
    const id = Number(path.split("/").pop());
    const creds = clientDetails[1].credentials;
    const i = creds.findIndex((c) => c.id === id);
    if (i >= 0) creds.splice(i, 1);
    return json(res, 200, { data: null });
  }
  if (path.match(/^\/api\/v1\/admin\/clients\/\d+\/credentials\/sheet$/) && req.method === "POST") {
    let body = "";
    for await (const chunk of req) body += chunk;
    const input = JSON.parse(body || "{}");
    const pdf = "%PDF-1.1\n1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj\n2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj\n3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 300 144]/Contents 4 0 R/Resources<</Font<</F1 5 0 R>>>>>>endobj\n4 0 obj<</Length 70>>stream\nBT /F1 14 Tf 20 100 Td (Demo logins sheet - not real data) Tj ET\nendstream\nendobj\n5 0 obj<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>endobj\ntrailer<</Root 1 0 R>>\n";
    return json(res, 200, { data: { filename: "logins-riad-dar-zellige.pdf", pdf: Buffer.from(pdf).toString("base64"), password: input.protect ? "DEMO-4821" : null } });
  }
  if (path.match(/^\/api\/v1\/admin\/clients\/\d+\/credentials\/send$/) && req.method === "POST") {
    let body = "";
    for await (const chunk of req) body += chunk;
    const input = JSON.parse(body || "{}");
    return json(res, 200, { data: { sent_to: input.to || "yasmine@darzellige.ma", count: (input.ids ?? []).length, password: input.protect ? "DEMO-4821" : null } });
  }
  if (path.match(/^\/api\/v1\/admin\/clients\/\d+\/credentials\/whatsapp$/) && req.method === "POST") {
    let body = "";
    for await (const chunk of req) body += chunk;
    const input = JSON.parse(body || "{}");
    return json(res, 200, { data: { sent_to: (input.to || "212661234567").replace(/^\+/, ""), count: (input.ids ?? []).length, password: input.protect ? "DEMO-4821" : null } });
  }
  const attachFile = path.match(/^\/attachments\/(\d+)\/(preview|download)$/);
  if (attachFile && req.method === "GET") {
    const [, id, mode] = attachFile;
    const inline = mode === "preview";
    const files = {
      "5": { name: "contract-redesign.pdf", mime: "application/pdf", bytes: demoContractPdf() },
      "6": { name: "hero-mockup-v2.png", mime: "image/png", bytes: Buffer.from(DEMO_PNG_B64, "base64") },
      "7": { name: "content-brief.docx", mime: "application/octet-stream", bytes: Buffer.from("Demo brief - not real data\n") },
    };
    const f = files[id];
    if (!f) return json(res, 404, { message: "Not found" });
    res.writeHead(200, {
      "Content-Type": inline ? f.mime : "application/octet-stream",
      "Content-Disposition": `${inline ? "inline" : "attachment"}; filename="${f.name}"`,
      "Access-Control-Allow-Origin": "http://localhost:3200",
      "Access-Control-Allow-Credentials": "true",
    });
    return res.end(f.bytes);
  }

  // Anything else: an empty but valid answer, so pages degrade quietly.
  return json(res, 200, { data: [] });
}).listen(PORT, () => console.log(`mock api on :${PORT}`));
