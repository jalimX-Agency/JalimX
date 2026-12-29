/**
 * The dashboard's line to Laravel.
 *
 * Session auth over cookies: every request carries `credentials: "include"`,
 * and every write carries the XSRF token Laravel set as a readable cookie. The
 * session cookie itself is httpOnly and never touched from here — which is the
 * point of choosing it over a token in localStorage.
 *
 * Runs in the browser only. The API base must be on the same site as the page
 * (localhost with localhost, jalimx.com with api.jalimx.com) or the browser
 * will not send the session cookie at all.
 */

export const API = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";

export type Translated = { en: string; fr: string };

export type Media = {
  id: number;
  url: string;
  name: string;
  alt: string | null;
  width: number | null;
  height: number | null;
};

export type MediaCollection =
  | "cover"
  | "logo"
  | "gallery"
  | "dashboard"
  | "site_full"
  | "site_desktop"
  | "site_mobile";

export type ProjectSummary = {
  slug: string;
  client_name: string;
  title: Translated;
  year: number | null;
  is_published: boolean;
  is_featured: boolean;
  cover: Media | null;
  /** The client's logo, for the "Built for" row on the homepage. */
  logo: Media | null;
  /** What the list shows: the cover, or the capture of the live site. */
  thumb: Media | null;
  counts: { gallery: number; dashboard: number; captures: number };
};

export type TestimonialInput = {
  author_name: string;
  author_role: string | null;
  client_name: string | null;
  project_slug: string | null;
  position: number;
  is_published: boolean;
  quote: Translated;
};

export type TestimonialRow = TestimonialInput & { id: number };

export type Metric = { value: string; label: Translated };

export type ProjectDetail = ProjectSummary & {
  project_url: string | null;
  position: number;
  /** Has been published at least once, so its address is locked. */
  is_live: boolean;
  summary: Translated;
  challenge: Translated;
  solution: Translated;
  outcome: Translated;
  tags: string[];
  metrics: Metric[];
  gallery: Media[];
  dashboard: Media[];
  captures: { full: Media | null; desktop: Media | null; mobile: Media | null };
};

export type ProjectInput = {
  slug: string;
  client_name: string;
  year: number | null;
  project_url: string | null;
  position: number;
  is_published: boolean;
  is_featured: boolean;
  title: Translated;
  summary: Translated;
  challenge: Translated;
  solution: Translated;
  outcome: Translated;
  tags: string[];
  metrics: Metric[];
};

export type User = {
  id: number;
  name: string;
  email: string;
  roles?: string[];
  permissions?: string[];
};

export type AccessArea = "work" | "files" | "tasks" | "logins" | "money" | "whatsapp";
export type AccessLevel = "none" | "selected" | "see" | "reveal" | "manage";

/** What can be picked one by one on a client, and what one person already has. */
export type WorkPerson = {
  id: number;
  name: string;
  email: string;
  role: string | null;
  is_you: boolean;
  /** owner and client: not changed here. work: picked for this work. */
  source: "owner" | "client" | "work";
  level?: "see" | "manage" | null;
  /** Their own level for this work's tasks and files, and the most their role allows. */
  tasks?: "none" | "see" | "manage";
  files?: "none" | "see" | "manage";
  max?: { work: "see" | "manage"; tasks: "none" | "see" | "manage"; files: "none" | "see" | "manage" };
  /** Their percent of the work price, and what it comes to in MAD. */
  share?: number | null;
  share_amount?: number | null;
  /** Day the owner recorded the share as paid out, and whether it is owed. */
  paid_out_at?: string | null;
  owed?: boolean;
};
export type WorkShares = {
  supported: boolean;
  basis: "price" | "net";
  price: number;
  expenses: number;
  base: number;
  fully_paid: boolean;
  total_percent: number;
};
export type WorkTeam = { team: WorkPerson[]; candidates: Omit<WorkPerson, "source" | "level">[]; shares?: WorkShares | null };
export type Earnings = {
  rows: { work_id: number; work: string; client_id: number | null; client: string; percent: number; amount: number; status: "owed" | "waiting" | "paid"; paid_at: string | null }[];
  totals: { owed: number; waiting: number; paid: number };
};
export type MyShare = { work: string; percent: number; amount: number; owed: boolean };

export type ItemCatalog = {
  work: { id: number; name: string }[];
  files: { id: number; name: string; group?: string }[];
  tasks: { id: number; name: string }[];
  logins: { id: number; name: string }[];
  granted: Record<"work" | "files" | "tasks" | "logins", { id: number; level: "see" | "reveal" | "manage" }[]>;
};
export type PickedItems = Record<number, "see" | "reveal" | "manage">;

export type TeamMember = {
  id: number;
  name: string;
  email: string;
  role: string | null;
  /** False when their role is limited to the clients assigned to them. */
  sees_all_clients: boolean;
  client_ids: number[];
  /** What they may do on each assigned client, by area. Null: as the role allows. */
  client_access: Record<string, Partial<Record<AccessArea, AccessLevel>> | null>;
  status: "active" | "invited" | "disabled";
  is_you: boolean;
  invite_expires_at: string | null;
  last_login_at: string | null;
  created_at: string | null;
};

export type ActivityRow = {
  id: number;
  actor: string;
  user_id: number | null;
  action: string;
  summary: string;
  subject: string | null;
  category: string;
  sensitive: boolean;
  ip: string | null;
  device: string | null;
  at: string;
};

export type ActivityPage = {
  data: ActivityRow[];
  meta: {
    total: number;
    next: number | null;
    categories: Record<string, string>;
    people: { id: number; name: string }[];
  };
};

export type DeviceSession = {
  id: string;
  device: string;
  ip: string | null;
  last_active: string;
  current: boolean;
};
export type DeviceList = { supported: boolean; sessions: DeviceSession[] };

export type TeamRole = {
  id: number;
  name: string;
  /** The owner role: every permission, not editable. */
  locked: boolean;
  /** Every client, or only the clients assigned to each person. */
  client_scope: "all" | "assigned";
  members: number;
  permissions: string[];
};

export type PermissionGroup = {
  key: string;
  label: string;
  items: { name: string; label: string; hint: string }[];
};

export type InviteResult = {
  member: TeamMember;
  invite_url: string;
  emailed: boolean;
  email_error: string | null;
};

export const can = (user: User | null, permission: string) =>
  !!user?.permissions?.includes(permission);

export type AiProviderInfo = {
  key: string;
  name: string;
  needs_base_url: boolean;
  models: string[];
  keys_at: string | null;
};

export type AiStatus = "active" | "cooling_down" | "invalid" | "disabled";

/** A saved key, as the dashboard may see it: never the key itself. */
export type AiCredential = {
  id: number;
  label: string;
  provider: string;
  provider_name: string;
  model: string;
  base_url: string | null;
  key_hint: string;
  /** Off: e-mails, phones and bank details are masked before sending. */
  allows_personal_data: boolean;
  status: AiStatus;
  priority: number;
  available_at: string | null;
  last_used_at: string | null;
  last_success_at: string | null;
  last_error_at: string | null;
  last_error_type: string | null;
  last_error_note: string | null;
  consecutive_failures: number;
  requests_today: number;
  successes_today: number;
};

export type AiTest = {
  ok: boolean;
  error_type: string | null;
  message: string;
  checks: { label: string; ok: boolean | null }[];
  latency_ms: number | null;
};

export type AiCredentialInput = {
  label: string;
  provider: string;
  model: string;
  base_url: string | null;
  /** Blank on an edit keeps the stored key. */
  api_key: string;
  priority?: number;
  allows_personal_data: boolean;
  save_anyway?: boolean;
};

export type AiAction = "write" | "complete" | "improve" | "shorten" | "expand" | "fix" | "translate" | "custom";

export type AiAssistInput = {
  action: AiAction;
  text: string;
  target_lang?: "en" | "fr" | "ar";
  /** The person's own request, for action "custom". */
  instruction?: string;
  field: {
    label?: string;
    hint?: string;
    page?: string;
    lang?: "en" | "fr" | "ar";
    max_length?: number;
    multiline: boolean;
  };
  context: { label: string; value: string }[];
};

export type ServiceRow = {
  slug: string;
  position: number;
  is_published: boolean;
  title: Translated;
  tagline: Translated;
  body: Translated;
};

export type SiteSettings = {
  hero_headline: Translated;
  hero_body: Translated;
  contact_email: string;
  contact_phone: string;
  /** WhatsApp numbers shown on the site, one per line. */
  contact_whatsapp: string;
  contact_location: string;
};

/** A client's logo, or the case study it may be borrowed from. */
export type ClientLogo = { id: number; url: string | null; own: boolean; case_study: string | null };

export type ClientPhone = {
  id?: number;
  label: string | null;
  number: string;
  is_primary: boolean;
};

export type Client = {
  id: number;
  name: string;
  legal_name: string | null;
  ice: string | null;
  contact_name: string | null;
  email: string | null;
  phone: string | null;
  /** Every number they can be reached on, the primary first. */
  phones?: ClientPhone[];
  website: string | null;
  address: string | null;
  city: string | null;
  country: string;
  currency: string;
  notes: string | null;
  lead_id: number | null;
  /** Loaded on the client's own page, absent from the list. */
  engagements?: Engagement[];
  documents?: BillingDocument[];
  credentials?: Credential[];
  engagements_count?: number;
  /** In the list, for whoever may see money: still owed on issued invoices, per currency. */
  owed?: { currency: string; due: string; late: string }[];
  created_at: string;
};

export const DOCUMENT_TYPES = ["quote", "invoice"] as const;
export type DocumentType = (typeof DOCUMENT_TYPES)[number];

export type DocumentStatus = "draft" | "sent" | "accepted" | "declined" | "cancelled";

export const PAYMENT_METHODS = ["transfer", "cheque", "cash", "card", "other"] as const;
export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

export type LineItem = {
  id: number;
  position: number;
  description: string;
  /** Decimal strings throughout: money must not become a float on the way. */
  quantity: string;
  unit_price: string;
  total: string;
};

export type LineItemInput = Pick<LineItem, "description" | "quantity" | "unit_price">;

export type Payment = {
  id: number;
  amount: string;
  paid_on: string;
  method: PaymentMethod;
  reference: string | null;
  /** When the client was told on WhatsApp that it arrived. */
  whatsapp_sent_at: string | null;
  /** When the client was told by email that it arrived. */
  emailed_at?: string | null;
};

export type PaymentInput = Omit<Payment, "id" | "whatsapp_sent_at" | "emailed_at">;

/**
 * A quote or an invoice. Named for the paper rather than "Document", which
 * in a browser already means something else entirely.
 */
export type BillingDocument = {
  id: number;
  client_id: number;
  engagement_id: number | null;
  /** A credit note is written from an issued invoice, never from scratch. */
  type: DocumentType | "credit_note";
  status: DocumentStatus;
  /** Null until it is issued; drafts have no number on purpose. */
  number: string | null;
  issue_date: string | null;
  due_date: string | null;
  /** For a retainer's invoice: the first day of the month it covers. */
  period: string | null;
  /** The invoice a credit note corrects. */
  credit_for_id?: number | null;
  /** Written by the monthly generator, not by a person. */
  auto_generated?: boolean;
  created_by?: number | null;
  created_by_name?: string | null;
  reminders_sent?: number;
  last_reminded_at?: string | null;
  currency: string;
  tva_rate: string;
  /** Off the untaxed total, before VAT: a share of it, or a fixed sum. */
  discount_type: DiscountType | null;
  discount_value: string | null;
  /** What the PDF calls it; "Remise" when empty. */
  discount_label: string | null;
  subject: string | null;
  notes: string | null;
  terms: string | null;
  items: LineItem[];
  payments: Payment[];
  totals: {
    /** The lines added up, before the discount. */
    gross: string;
    discount: string;
    /** After the discount: what VAT is worked out on. */
    subtotal: string;
    tva: string;
    total: string;
    paid: string;
    /** What issued credit notes took off an invoice. */
    credited?: string;
    due: string;
  };
  settled: boolean;
  overdue: boolean;
  editable: boolean;
  /** Issued before the client's details last changed; the PDF shows the old ones. */
  client_details_changed: boolean;
  /** The last time it went out by email, and to whom. */
  emailed_at?: string | null;
  emailed_to?: string | null;
  /** The last time it went out on WhatsApp, and how far it got. */
  whatsapp?: { status: string; error: string | null; sent_at: string | null } | null;
  created_at: string;
};

/** An edit of an issued invoice: prices, dates, and why. */
export type AmendInput = {
  issue_date: string | null;
  due_date: string | null;
  discount_type: DiscountType | null;
  discount_value: string | null;
  discount_label: string | null;
  reason: string | null;
  items: LineItemInput[];
};

/** One recorded change to an issued invoice. */
export type Revision = {
  id: number;
  at: string;
  by: string | null;
  reason: string | null;
  before: RevisionState;
  after: RevisionState;
};

export type RevisionState = {
  issue_date: string | null;
  due_date: string | null;
  discount_type: DiscountType | null;
  discount_value: string | null;
  items: LineItemInput[];
  total: string;
};

export type InvoicingSettings = {
  auto_drafts: boolean;
  draft_lookback_months: number;
  unbilled_lookback_months: number;
  reminders_enabled: boolean;
  reminder_first_after_days: number;
  reminder_every_days: number;
  reminder_max: number;
};


export type MoneyKind = "owed" | "came-in" | "monthly";
export type MoneyRow = {
  client_id: number | null;
  client: string;
  currency: string;
  document_id?: number;
  number?: string | null;
  subject?: string | null;
  due_date?: string | null;
  days_late?: number;
  total?: string;
  paid?: string;
  credited?: string;
  balance?: string;
  payment_id?: number;
  paid_on?: string;
  method?: string;
  reference?: string | null;
  engagement_id?: number;
  title?: string;
  starts_on?: string | null;
  amount?: string;
  /** A team member's share paid out: money going back out, shown negative. */
  team_payout?: boolean;
  user_id?: number;
};
export type MoneyDetail = {
  kind: string;
  rows: MoneyRow[];
  totals: { currency: string; total: string; count: number }[];
};

export type SchedulerStatus = { running: boolean; last_heartbeat: string | null };

export type RevenueRow = { currency: string; billed: string; collected: string };
export type ReportSummary = {
  currency: string;
  billed: string;
  collected: string;
  expenses: string;
  /** VAT registered: the Settings > Invoicing rate is above zero. */
  registered: boolean;
  /** Cash view: what came in less what went out. */
  profit: string;
  /** What clients owe now, all time. */
  owed: string;
  tva_collected: string;
  tva_paid: string;
  tva_due: string;
  /** Team shares marked as paid in this stretch: collected, then passed on. */
  team_paid: string;
  /** Collected less team shares paid out: what the agency keeps. */
  kept: string;
  previous: { from: string; to: string; billed: string; collected: string; expenses: string; team_paid?: string; kept?: string };
  other_currencies: string[];
};
export type ExpenseCategory = {
  category: string;
  label: string;
  amount: string;
  count: number;
  share: number;
};
export type RevenueReport = {
  from: string;
  to: string;
  summary: ReportSummary;
  expenses: {
    by_month: { month: string; amount: string }[];
    by_category: ExpenseCategory[];
  };
  by_month: (RevenueRow & { month: string })[];
  by_client: (RevenueRow & { client_id: number; client: string })[];
};

export type Expense = {
  id: number;
  title: string;
  spent_on: string;
  /** What was paid, VAT included. */
  amount: string;
  tva_rate: string;
  tva: string;
  net: string;
  tva_deductible: boolean;
  category: string;
  category_label: string;
  note: string | null;
  repeats: boolean;
  /** The work this cost belongs to, when it belongs to one. */
  engagement_id?: number | null;
  engagement_title?: string | null;
};
export type ExpenseInput = {
  engagement_id?: number | null;
  title: string;
  spent_on: string;
  amount: string;
  tva_rate: number;
  tva_deductible: boolean;
  category: string;
  note: string | null;
  repeats: boolean;
};
export const EXPENSE_CATEGORIES: [string, string][] = [
  ["software", "Software & subscriptions"],
  ["advertising", "Advertising"],
  ["contractors", "Contractors"],
  ["equipment", "Equipment"],
  ["travel", "Travel"],
  ["rent_office", "Rent & office"],
  ["internet_phone", "Internet & phone"],
  ["taxes_fees", "Taxes & bank fees"],
  ["training", "Training"],
  ["other", "Other"],
];
/** The rates in force since the 2024-2026 VAT reform (CGI art. 99). */
export const TVA_RATES = [0, 10, 20];

export type ReportLine = {
  id: number;
  number: string | null;
  type: string;
  client_id: number | null;
  client: string;
  issue_date: string | null;
  currency: string;
  total: string;
  balance: string;
};

export type InvoiceState = "late" | "waiting" | "paid" | "draft" | "quote" | "credit_note" | "cancelled";
export type InvoiceFilter = "all" | "owed" | "late" | "waiting" | "paid" | "draft" | "quotes" | "credit_notes";

/** One line of the Invoices page: a quote, invoice or credit note, with or without a client. */
export type InvoiceRow = {
  id: number;
  number: string | null;
  type: "quote" | "invoice" | "credit_note";
  status: string;
  state: InvoiceState;
  client_id: number | null;
  client: string | null;
  /** The typed name on an invoice that has no client. */
  bill_to: string | null;
  subject: string | null;
  issue_date: string | null;
  due_date: string | null;
  days_late: number;
  currency: string;
  total: string;
  balance: string;
};

export type InvoiceList = {
  data: InvoiceRow[];
  meta: { total: number; counts: Record<InvoiceFilter, number> };
  summary: {
    currency: string;
    owed: string;
    owed_count: number;
    late: string;
    late_count: number;
    paid_month: string;
    paid_month_count: number;
    drafts: string;
    draft_count: number;
  };
};

export type QuickInvoiceInput = {
  bill_to: { name: string; address: string | null; ice: string | null };
  subject: string | null;
  items: { description: string; quantity: number; unit_price: number }[];
};

/** What the draft editor sends back. */
export type DiscountType = "percent" | "amount";

export type DocumentInput = {
  engagement_id: number | null;
  issue_date: string | null;
  due_date: string | null;
  period: string | null;
  tva_rate: string;
  discount_type: DiscountType | null;
  discount_value: string | null;
  discount_label: string | null;
  subject: string | null;
  notes: string | null;
  terms: string | null;
  items: LineItemInput[];
};

/** Who the invoice is from. Every field but the name may be empty. */
export type BillingProfile = {
  name: string;
  legal_name: string;
  address: string;
  city: string;
  country: string;
  email: string;
  phone: string;
  ice: string;
  if: string;
  rc: string;
  patente: string;
  bank_name: string;
  rib: string;
  tva_rate: string;
  payment_terms: string;
  footer_note: string;
};

export type WorkType = {
  id: number;
  name: string;
  /** What this kind covers; read by the writing help when it is chosen. */
  description: string | null;
  slug: string;
  position: number;
  /** Whether work of this kind involves signing in somewhere. */
  needs_logins: boolean;
  is_active: boolean;
};

export type WorkTypeInput = Pick<WorkType, "name" | "description" | "needs_logins" | "is_active">;

export const ATTACHMENT_KINDS = [
  "contract",
  "quote",
  "brief",
  "image",
  "invoice",
  "other",
] as const;
export type AttachmentKind = (typeof ATTACHMENT_KINDS)[number];

export type Attachment = {
  id: number;
  engagement_id: number;
  kind: AttachmentKind;
  name: string;
  size: number;
  /** A PDF or an image, which a browser can show without being asked to run anything. */
  viewable: boolean;
  created_at: string;
};

/** A login. The secret is never in this shape — it is asked for on its own. */
export type Credential = {
  id: number;
  client_id: number;
  engagement_id: number | null;
  label: string;
  url: string | null;
  username: string | null;
  has_secret: boolean;
  has_notes: boolean;
  updated_at: string | null;
};

export type CredentialInput = {
  label: string;
  engagement_id: number | null;
  url: string | null;
  username: string | null;
  /** Left out entirely when unchanged, so saving a label keeps the password. */
  secret?: string | null;
  notes?: string | null;
};

/** One line on a piece of work's to-do list. */
export const TASK_STATUSES = ["todo", "doing", "waiting", "done"] as const;
export type TaskStatus = (typeof TASK_STATUSES)[number];
export const TASK_PRIORITIES = ["low", "normal", "high"] as const;
export type TaskPriority = (typeof TASK_PRIORITIES)[number];
export const TASK_REPEATS = ["daily", "weekdays", "weekly", "monthly"] as const;
export type TaskRepeat = (typeof TASK_REPEATS)[number];

/**
 * Something to do. It may belong to a piece of work, to a client only, or
 * to nobody ("read today's email").
 */
export type Task = {
  id: number;
  engagement_id: number | null;
  client_id: number | null;
  /** Names, filled in when the list is read across clients. */
  work: string | null;
  client: string | null;
  title: string;
  status: TaskStatus;
  priority: TaskPriority;
  /** 0–100. Counted from the checklist when it has one. */
  progress: number;
  notes: string | null;
  checklist: { text: string; done: boolean }[];
  due_on: string | null;
  /** "HH:MM"; null means the default hour used for reminder timing. */
  due_time: string | null;
  repeat: TaskRepeat | null;
  /** Minutes before due (0 = at the due time) a WhatsApp reminder is sent. */
  reminders: number[];
  /** When it was ticked off; null while it is still to do. */
  done_at: string | null;
  created_at: string;
};

/**
 * One of the WhatsApp templates the app sends: a task reminder to the
 * agency, or an invoice or logins message to a client.
 */
export type ReminderTemplate = {
  key: "basic" | "notes" | "steps" | "full" | "invoice" | "logins";
  group: "reminders" | "clients";
  /** "ar" for reminders, "fr" for clients. */
  language: string;
  footer: string;
  /** The button under the message, if it has one. */
  button: string | null;
  /** A sample file name when the message carries a PDF. */
  document: string | null;
  /** Its name on Meta's side. */
  name: string;
  label: string;
  hint: string;
  /** What {{1}}, {{2}}… stand for, in order. */
  params: string[];
  /** Sample values for the preview, in the same order. */
  example: string[];
  default_body: string;
  body: string;
  /** Meta's status; null when it has not been created there yet. */
  status: string | null;
  rejected_reason: string | null;
};

export type WhatsAppSettings = {
  /** Whether the server has the credentials at all. */
  configured: boolean;
  connection: { name: string; number: string; quality: string } | null;
  error: string | null;
  /** The number reminders go to, digits only with its country code. */
  recipient: string | null;
  templates: ReminderTemplate[];
  legacy: { name: string; status: string | null };
};

/** Someone who wrote to, or was written to from, the agency's number. */
export type InboxContact = {
  id: number;
  /** Their number, digits only with the country code. */
  wa_id: string;
  /** The name they set on WhatsApp. */
  name: string | null;
  /** A picture uploaded in the dashboard; WhatsApp's API shares none. */
  avatar_url: string | null;
  client: { id: number; name: string } | null;
  /** The agency's own number, where reminders go. */
  is_self: boolean;
  unread: number;
  /** When it was flagged to answer later; null when it is not. */
  follow_up: string | null;
  /** Marked done; a new message from them clears it again. */
  resolved: string | null;
  /** Hidden until this time; null when it shows normally. */
  later_until: string | null;
  /** Pinned conversations stay on top of the list. */
  pinned: boolean;
  last_message_at: string | null;
  /** Until when a free reply is allowed; null when the 24 hours are over. */
  reply_until: string | null;
  last: { direction: "in" | "out"; type: string; body: string | null; status: string } | null;
};

export type InboxMessage = {
  id: number;
  wamid: string | null;
  direction: "in" | "out";
  type: string;
  body: string | null;
  media: { available: boolean; mime: string | null; name: string | null; size: number | null } | null;
  extra: { latitude?: number; longitude?: number; name?: string; address?: string } | null;
  /** received, or for ours: sent, delivered, read, failed. */
  status: string;
  error: string | null;
  context_wamid: string | null;
  /** What sent ours: reply, invoice, logins, reminder, test. */
  source: string | null;
  document_id: number | null;
  sent_at: string;
  /** Only on a note still being sent from this browser: the recording itself, so it plays before the server has it. */
  local?: { url: string };
};

/** A saved answer, inserted in the composer by typing /shortcut. */
export type QuickReply = { id: number; shortcut: string; body: string };

/** One message found by the inbox search. */
export type InboxHit = {
  message_id: number;
  contact_id: number;
  who: string;
  direction: "in" | "out";
  body: string;
  sent_at: string;
};

/** The reminder offsets offered in the UI, in minutes before due. */
export const REMINDER_PRESETS: { minutes: number; label: string }[] = [
  { minutes: 2880, label: "2 days before" },
  { minutes: 1440, label: "1 day before" },
  { minutes: 180, label: "3 hours before" },
  { minutes: 60, label: "1 hour before" },
  { minutes: 15, label: "15 minutes before" },
  { minutes: 0, label: "At the due time" },
];

export type TaskInput = Partial<{
  title: string;
  notes: string | null;
  due_on: string | null;
  due_time: string | null;
  done: boolean;
  status: TaskStatus;
  priority: TaskPriority;
  progress: number;
  repeat: TaskRepeat | null;
  engagement_id: number | null;
  client_id: number | null;
  checklist: { text: string; done: boolean }[];
  reminders: number[];
}>;

/** One step of a template. `day` counts from the start date; null = no date. */
export type TemplateStep = {
  title: string;
  day: number | null;
  priority: TaskPriority;
  checklist: string[];
};

/** The steps a kind of job always takes, dropped onto new work in one go. */
export type TaskTemplate = {
  id: number;
  name: string;
  description: string | null;
  /** Suggested first for work of this kind. */
  work_type_id: number | null;
  items: TemplateStep[];
};

export type TaskTemplateInput = Omit<TaskTemplate, "id">;

/** What a task can be linked to: clients, and their unfinished work. */
export type TaskLinks = { id: number; name: string; works: { id: number; title: string }[] }[];

export const ENGAGEMENT_STATUSES = ["planned", "active", "paused", "done", "cancelled"] as const;
export type EngagementStatus = (typeof ENGAGEMENT_STATUSES)[number];

/** one_off: a job with an end. monthly: a retainer that runs on. */
export const BILLINGS = ["one_off", "monthly"] as const;
export type Billing = (typeof BILLINGS)[number];

/** A retainer's month is paid once it is over (end), or in advance (start). */
export type PaymentTiming = "end" | "start";

/** A piece of work for a client — the internal side of a "project". */
export type Engagement = {
  id: number;
  client_id: number;
  title: string;
  status: EngagementStatus;
  billing: Billing;
  payment_timing: PaymentTiming;
  /**
   * A decimal string, in the client's currency. Never a float. The whole
   * price for a one-off, the monthly charge for a retainer.
   */
  budget: string | null;
  starts_on: string | null;
  ends_on: string | null;
  description: string | null;
  case_study_id: number | null;
  case_study: { slug: string; title: string; is_published: boolean } | null;
  work_types: { id: number; name: string; needs_logins: boolean }[];
  attachments: Attachment[];
  tasks: Task[];
  created_at: string;
};

export type EngagementInput = Omit<
  Engagement,
  | "id"
  | "client_id"
  | "case_study"
  | "case_study_id"
  | "work_types"
  | "attachments"
  | "tasks"
  | "created_at"
> & { work_type_ids: number[] };

export const emptyEngagement = (): EngagementInput => ({
  title: "",
  status: "planned",
  billing: "one_off",
  payment_timing: "end",
  budget: null,
  starts_on: null,
  ends_on: null,
  description: null,
  work_type_ids: [],
});

/** What the form sends: everything editable, no id and no provenance. */
export type ClientInput = Omit<
  Client,
  | "id"
  | "lead_id"
  | "engagements"
  | "engagements_count"
  | "documents"
  | "credentials"
  | "created_at"
>;

export const emptyClient = (): ClientInput => ({
  name: "",
  legal_name: null,
  ice: null,
  contact_name: null,
  email: null,
  phone: null,
  phones: [],
  website: null,
  address: null,
  city: null,
  country: "Morocco",
  currency: "MAD",
  notes: null,
});

export const LEAD_STATUSES = ["new", "contacted", "quoted", "won", "lost"] as const;
export type LeadStatus = (typeof LEAD_STATUSES)[number];

export type Lead = {
  id: number;
  name: string;
  email: string;
  phone: string | null;
  company: string | null;
  service_interest: string | null;
  budget_range: string | null;
  message: string;
  note: string | null;
  status: LeadStatus;
  locale: string;
  source: string | null;
  is_read: boolean;
  /** The client this enquiry became, or null if it hasn't been converted. */
  client: { id: number; name: string } | null;
  /** The number the reply email's WhatsApp button opens, as written for people. */
  reply_whatsapp: string | null;
  /** Emails sent to this enquiry from the dashboard, newest first. */
  replies?: LeadReply[];
  created_at: string;
};

export type LeadReply = {
  id: number;
  sent_to: string;
  subject: string;
  body: string;
  with_whatsapp: boolean;
  created_at: string;
};

export type ReplyTone = "warm" | "professional" | "short";

export type LeadPage = {
  data: Lead[];
  meta: {
    current_page: number;
    last_page: number;
    total: number;
    counts: Record<LeadStatus, number>;
    unread: number;
  };
};

/** What the first screen needs, in one shape. */
export type Overview = {
  /** One row per currency: adding dirhams to euros describes nothing. */
  money: {
    currency: string;
    outstanding: string;
    overdue: string;
    /** What the agency keeps of this month's payments: what came in, less team shares paid out. */
    paid_this_month: string;
    /** Everything clients paid this month. */
    came_in?: string;
    /** Team shares marked as paid this month. */
    team_paid?: string;
    recurring: string;
  }[];
  unbilled: {
    engagement_id: number;
    client_id: number;
    client: string;
    title: string;
    period: string;
    amount: string | null;
    prorated?: boolean;
    currency: string;
  }[];
  overdue: {
    id: number;
    number: string | null;
    client_id: number;
    client: string;
    due_date: string | null;
    days_late: number;
    due: string;
    currency: string;
  }[];
  /** Open tasks that are late or due within the week, across every client. */
  tasks: {
    id: number;
    title: string;
    due_on: string;
    /** Negative when late, 0 today, positive ahead. */
    days: number;
    status: TaskStatus;
    priority: TaskPriority;
    progress: number;
    engagement_id: number | null;
    work: string | null;
    client_id: number | null;
    client: string | null;
  }[];
  drafts: {
    id: number;
    type: DocumentType;
    /** Written by the monthly generator. */
    auto?: boolean;
    client_id: number;
    client: string;
    subject: string | null;
    total: string;
    currency: string;
    created_at: string;
  }[];
  leads: {
    unread: number;
    recent: {
      id: number;
      name: string;
      company: string | null;
      status: LeadStatus;
      is_read: boolean;
      created_at: string;
    }[];
  };
  /** Null for a role that cannot see clients. */
  counts: {
    clients: number;
    clients_without_ice: number;
    active_work: number;
    planned_work: number;
  } | null;
  as_of: string;
};

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
    public errors: Record<string, string[]> = {},
    /** The whole response body, for endpoints that explain a refusal. */
    public body: unknown = null,
  ) {
    super(message);
  }
}

/**
 * Signed out. The panel layout is already redirecting when this happens, so a
 * page keeps its skeleton rather than flashing "Unauthenticated." on the way
 * to the login screen.
 */
export const SIGNED_OUT = "jx:signed-out";

export const isSignedOut = (e: unknown) => e instanceof ApiError && e.status === 401;

function xsrf(): string {
  const match = document.cookie.match(/(?:^|; )XSRF-TOKEN=([^;]*)/);
  return match ? decodeURIComponent(match[1]) : "";
}

/** Sets the XSRF cookie. Laravel rotates it, so call before any first write. */
export async function csrf(): Promise<void> {
  await fetch(`${API}/sanctum/csrf-cookie`, { credentials: "include" });
}

async function parse<T>(res: Response): Promise<T> {
  const body = res.status === 204 ? null : await res.json().catch(() => null);

  if (!res.ok) {
    // Any answer of "who are you?" is the shell's to deal with, whichever page asked.
    if (res.status === 401 && typeof window !== "undefined") window.dispatchEvent(new Event(SIGNED_OUT));
    throw new ApiError(
      res.status,
      res.status === 401
        ? "You were signed out. Copy what you were writing, then sign in again."
        : (body?.message ?? `Request failed (${res.status})`),
      body?.errors ?? {},
      body,
    );
  }

  return body as T;
}

/*
 * What the last answers were, kept in memory for this tab only.
 *
 * Every call crosses an ocean, so a page that remembers what it showed last
 * time can paint at once and refresh quietly behind it. Anything written
 * clears the lot, and so does signing out: a remembered answer is never
 * older than the last change made from here, and never outlives the session.
 */
const memo = new Map<string, { at: number; value: unknown }>();
const MEMO_MAX_AGE = 5 * 60_000;

/** The last answer under this key, or null when there is none worth showing. */
export function peek<T>(key: string): T | null {
  const hit = memo.get(key);
  return hit && Date.now() - hit.at < MEMO_MAX_AGE ? (hit.value as T) : null;
}

/* The same question already on its way is not asked twice: a page opened
 * while its prefetch is still travelling joins it. */
const inflight = new Map<string, Promise<unknown>>();

function remember<T>(key: string, load: () => Promise<T>): Promise<T> {
  const pending = inflight.get(key);
  if (pending) return pending as Promise<T>;
  const run = load().then(
    (value) => {
      if (inflight.get(key) === run) {
        inflight.delete(key);
        memo.set(key, { at: Date.now(), value });
      }
      return value;
    },
    (error) => {
      if (inflight.get(key) === run) inflight.delete(key);
      throw error;
    },
  );
  inflight.set(key, run);
  return run;
}

/** Asks again for a page's data a moment before the person opens it. */
const asked = new Map<string, number>();
export function prefetch(href: string): void {
  const run: Record<string, () => Promise<unknown>> = {
    "/admin": () => admin.overview(),
    "/admin/calendar": () => admin.tasks(),
    "/admin/inbox": () => admin.inbox(),
    "/admin/clients": () => admin.clients(),
  };
  const load = run[href];
  if (!load) return;
  // Not again within 20 seconds, whatever the pointer does.
  if (Date.now() - (asked.get(href) ?? 0) < 20_000) return;
  asked.set(href, Date.now());
  load().catch(() => {});
}

export async function request<T>(
  path: string,
  init: RequestInit = {},
): Promise<T> {
  const write = init.method && init.method !== "GET";
  if (write) {
    memo.clear();
    inflight.clear();
  }
  if (write && !xsrf()) await csrf();

  const res = await fetch(`${API}${path}`, {
    ...init,
    credentials: "include",
    headers: {
      Accept: "application/json",
      ...(init.body && !(init.body instanceof FormData)
        ? { "Content-Type": "application/json" }
        : {}),
      ...(write ? { "X-XSRF-TOKEN": xsrf() } : {}),
      ...init.headers,
    },
  });

  return parse<T>(res);
}

export const admin = {
  me: () => request<{ data: User }>("/api/v1/auth/me").then((r) => r.data),

  /**
   * Sections the person's role cannot see come back null; they are turned
   * into empty ones here so the page simply leaves them out.
   */
  overview: () =>
    remember("overview", () =>
      request<{ data: Overview }>("/api/v1/admin/overview").then(({ data: o }) => ({
        ...o,
        money: o.money ?? [],
        unbilled: o.unbilled ?? [],
        overdue: o.overdue ?? [],
        drafts: o.drafts ?? [],
        tasks: o.tasks ?? [],
        leads: o.leads ?? { unread: 0, recent: [] },
      })),
    ),

  /**
   * remember: Laravel's "remember me" cookie, which signs the person back in
   * after the session itself has ended (a redeploy, a quiet week).
   */
  async login(email: string, password: string, remember = true) {
    await csrf();
    return request<{ data: User }>("/login", {
      method: "POST",
      body: JSON.stringify({ email, password, remember }),
    }).then((r) => r.data);
  },

  logout: () => request("/logout", { method: "POST" }),

  team: () =>
    request<{
      data: {
        members: TeamMember[];
        roles: TeamRole[];
        permissions: PermissionGroup[];
        clients: { id: number; name: string }[];
      };
    }>(
      "/api/v1/admin/team",
    ).then((r) => r.data),

  inviteMember: (input: { name: string; email: string; role: string; client_ids?: number[] }) =>
    request<{ data: InviteResult }>("/api/v1/admin/team/invites", {
      method: "POST",
      body: JSON.stringify(input),
    }).then((r) => r.data),

  resendInvite: (id: number) =>
    request<{ data: InviteResult }>(`/api/v1/admin/team/${id}/invite`, { method: "POST" }).then((r) => r.data),

  updateMember: (
    id: number,
    change: {
      name?: string;
      role?: string;
      is_active?: boolean;
      client_ids?: number[];
      client_access?: Record<string, Partial<Record<AccessArea, AccessLevel>>>;
      client_items?: Record<string, Partial<Record<"work" | "files" | "tasks" | "logins", { id: number; level: string }[]>>>;
    },
  ) =>
    request<{ data: TeamMember }>(`/api/v1/admin/team/${id}`, {
      method: "PATCH",
      body: JSON.stringify(change),
    }).then((r) => r.data),

  memberItems: (id: number, clientId: number) =>
    request<{ data: ItemCatalog }>(`/api/v1/admin/team/${id}/clients/${clientId}/items`).then((r) => r.data),

  workTeam: (workId: number) =>
    request<{ data: WorkTeam }>(`/api/v1/admin/engagements/${workId}/team`).then((r) => r.data),
  addToWork: (workId: number, userIds: number[], level: "see" | "manage" = "see") =>
    request<{ data: WorkTeam }>(`/api/v1/admin/engagements/${workId}/team`, {
      method: "POST",
      body: JSON.stringify({ user_ids: userIds, level }),
    }).then((r) => r.data),
  setWorkLevel: (workId: number, userId: number, levels: { level?: "see" | "manage"; tasks?: "none" | "see" | "manage"; files?: "none" | "see" | "manage"; share?: number | null; paid?: boolean }) =>
    request<{ data: WorkTeam }>(`/api/v1/admin/engagements/${workId}/team/${userId}`, {
      method: "PATCH",
      body: JSON.stringify(levels),
    }).then((r) => r.data),
  setShareBasis: (workId: number, basis: "price" | "net") =>
    request<{ data: WorkTeam }>(`/api/v1/admin/engagements/${workId}/share-basis`, {
      method: "PATCH",
      body: JSON.stringify({ basis }),
    }).then((r) => r.data),
  myEarnings: () => request<{ data: Earnings }>(`/api/v1/admin/my-earnings`).then((r) => r.data),
  myShare: (workId: number) =>
    request<{ data: MyShare }>(`/api/v1/admin/engagements/${workId}/my-share`).then((r) => r.data),
  clientExpenses: (clientId: number) =>
    request<{ data: Expense[] }>(`/api/v1/admin/expenses?client_id=${clientId}&limit=100`).then((r) => r.data),
  removeFromWork: (workId: number, userId: number) =>
    request<{ data: WorkTeam }>(`/api/v1/admin/engagements/${workId}/team/${userId}`, { method: "DELETE" }).then((r) => r.data),

  removeMember: (id: number) => request(`/api/v1/admin/team/${id}`, { method: "DELETE" }),
  /** Permanent. The address must match theirs. */
  deleteMember: (id: number, confirmEmail: string) =>
    request(`/api/v1/admin/team/${id}`, { method: "DELETE", body: JSON.stringify({ confirm_email: confirmEmail }) }),

  createRole: (input: { name: string; permissions: string[]; client_scope: "all" | "assigned" }) =>
    request<{ data: TeamRole[] }>("/api/v1/admin/roles", {
      method: "POST",
      body: JSON.stringify(input),
    }).then((r) => r.data),

  updateRole: (id: number, input: { name: string; permissions: string[]; client_scope: "all" | "assigned" }) =>
    request<{ data: TeamRole[] }>(`/api/v1/admin/roles/${id}`, {
      method: "PUT",
      body: JSON.stringify(input),
    }).then((r) => r.data),

  deleteRole: (id: number) =>
    request<{ data: TeamRole[] }>(`/api/v1/admin/roles/${id}`, { method: "DELETE" }).then((r) => r.data),

  /** Who an invite link is for; public. */
  inviteInfo: (token: string) =>
    request<{ data: { name: string; email: string } }>(`/api/v1/invites/${encodeURIComponent(token)}`).then(
      (r) => r.data,
    ),

  async acceptInvite(token: string, password: string, confirmation: string) {
    await csrf();
    return request<{ data: User }>("/invite/accept", {
      method: "POST",
      body: JSON.stringify({ token, password, password_confirmation: confirmation }),
    }).then((r) => r.data);
  },

  mySessions: () => request<{ data: DeviceList }>("/api/v1/account/sessions").then((r) => r.data),
  endSession: (id: string) =>
    request<{ data: DeviceList }>(`/api/v1/account/sessions/${id}`, { method: "DELETE" }).then((r) => r.data),
  endOtherSessions: () =>
    request<{ data: DeviceList }>("/api/v1/account/sessions/others", { method: "POST" }).then((r) => r.data),
  memberSessions: (id: number) =>
    request<{ data: DeviceList }>(`/api/v1/admin/team/${id}/sessions`).then((r) => r.data),
  signMemberOut: (id: number) =>
    request<{ data: DeviceList }>(`/api/v1/admin/team/${id}/sign-out`, { method: "POST" }).then((r) => r.data),

  async forgotPassword(email: string) {
    await csrf();
    await request<{ message: string }>("/forgot-password", { method: "POST", body: JSON.stringify({ email }) });
  },

  async resetPassword(token: string, email: string, password: string, confirmation: string) {
    await csrf();
    return request<{ data: User }>("/reset-password", {
      method: "POST",
      body: JSON.stringify({ token, email, password, password_confirmation: confirmation }),
    }).then((r) => r.data);
  },

  changePassword: (current: string, password: string, confirmation: string) =>
    request<{ data: null }>("/api/v1/account/password", {
      method: "PUT",
      body: JSON.stringify({ current_password: current, password, password_confirmation: confirmation }),
    }),

  projects: () =>
    request<{ data: ProjectSummary[] }>("/api/v1/admin/projects").then(
      (r) => r.data,
    ),

  project: (slug: string) =>
    request<{ data: ProjectDetail }>(`/api/v1/admin/projects/${slug}`).then(
      (r) => r.data,
    ),

  clients: (q?: string) =>
    remember(`clients:${q ?? ""}`, () =>
      request<{ data: Client[] }>(`/api/v1/admin/clients${q ? `?q=${encodeURIComponent(q)}` : ""}`).then(
        (r) => r.data,
      ),
    ),

  /*
   * The server leaves out what the person may not see: no tasks when their
   * tasks level is None, no files when files is None. The page reads those
   * lists everywhere, so a missing one is an empty one, never undefined.
   */
  client: (id: number | string) =>
    request<{ data: Client }>(`/api/v1/admin/clients/${id}`).then((r) => ({
      ...r.data,
      engagements: r.data.engagements?.map((e) => ({
        ...e,
        tasks: e.tasks ?? [],
        attachments: e.attachments ?? [],
        work_types: e.work_types ?? [],
      })),
    })),

  createClient: (input: ClientInput) =>
    request<{ data: Client }>("/api/v1/admin/clients", {
      method: "POST",
      body: JSON.stringify(input),
    }).then((r) => r.data),

  updateClient: (id: number, input: ClientInput) =>
    request<{ data: Client }>(`/api/v1/admin/clients/${id}`, {
      method: "PUT",
      body: JSON.stringify(input),
    }).then((r) => r.data),

  /** Every logo at once: the dashboard finds each by the client's id. */
  clientLogos: () => request<{ data: ClientLogo[] }>("/api/v1/admin/clients/logos").then((r) => r.data),

  uploadClientLogo: (id: number, file: File) => {
    const body = new FormData();
    body.append("file", file);
    return request<{ data: ClientLogo[] }>(`/api/v1/admin/clients/${id}/logo`, { method: "POST", body }).then((r) => r.data);
  },

  removeClientLogo: (id: number) =>
    request<{ data: ClientLogo[] }>(`/api/v1/admin/clients/${id}/logo`, { method: "DELETE" }).then((r) => r.data),

  removeClient: (id: number) =>
    request(`/api/v1/admin/clients/${id}`, { method: "DELETE" }),

  createEngagement: (clientId: number, input: EngagementInput) =>
    request<{ data: Engagement }>(`/api/v1/admin/clients/${clientId}/engagements`, {
      method: "POST",
      body: JSON.stringify(input),
    }).then((r) => r.data),

  updateEngagement: (id: number, input: EngagementInput) =>
    request<{ data: Engagement }>(`/api/v1/admin/engagements/${id}`, {
      method: "PUT",
      body: JSON.stringify(input),
    }).then((r) => r.data),

  removeEngagement: (id: number) =>
    request(`/api/v1/admin/engagements/${id}`, { method: "DELETE" }),

  /** Starts the public page about a piece of work, and links the two. */
  createCaseStudy: (engagementId: number) =>
    request<{ data: Engagement }>(`/api/v1/admin/engagements/${engagementId}/case-study`, {
      method: "POST",
    }).then((r) => r.data),

  workTypes: () =>
    request<{ data: WorkType[] }>("/api/v1/admin/work-types").then((r) => r.data),

  createWorkType: (input: WorkTypeInput) =>
    request<{ data: WorkType }>("/api/v1/admin/work-types", {
      method: "POST",
      body: JSON.stringify(input),
    }).then((r) => r.data),

  updateWorkType: (id: number, input: WorkTypeInput) =>
    request<{ data: WorkType }>(`/api/v1/admin/work-types/${id}`, {
      method: "PUT",
      body: JSON.stringify(input),
    }).then((r) => r.data),

  removeWorkType: (id: number) =>
    request(`/api/v1/admin/work-types/${id}`, { method: "DELETE" }),

  createCredential: (clientId: number, input: CredentialInput) =>
    request<{ data: Credential }>(`/api/v1/admin/clients/${clientId}/credentials`, {
      method: "POST",
      body: JSON.stringify(input),
    }).then((r) => r.data),

  updateCredential: (id: number, input: CredentialInput) =>
    request<{ data: Credential }>(`/api/v1/admin/credentials/${id}`, {
      method: "PUT",
      body: JSON.stringify(input),
    }).then((r) => r.data),

  /** Fetched only when the person asks to see one. */
  revealCredential: (id: number) =>
    request<{ data: { id: number; secret: string; notes: string } }>(
      `/api/v1/admin/credentials/${id}/reveal`,
    ).then((r) => r.data),

  /** A PDF of the chosen logins, and its password when it has one. */
  credentialSheet: (clientId: number, ids: number[], protect: boolean) =>
    request<{ data: { filename: string; pdf: string; password: string | null } }>(
      `/api/v1/admin/clients/${clientId}/credentials/sheet`,
      { method: "POST", body: JSON.stringify({ ids, protect }) },
    ).then((r) => r.data),

  /** Emails the PDF; its password, when it has one, comes back here — never in the email. */
  sendCredentials: (
    clientId: number,
    ids: number[],
    to: string | null,
    note: string | null,
    protect: boolean,
  ) =>
    request<{ data: { sent_to: string; count: number; password: string | null } }>(
      `/api/v1/admin/clients/${clientId}/credentials/send`,
      { method: "POST", body: JSON.stringify({ ids, to, note, protect }) },
    ).then((r) => r.data),

  removeCredential: (id: number) =>
    request(`/api/v1/admin/credentials/${id}`, { method: "DELETE" }),

  tasks: () =>
    remember("tasks", () => request<{ data: Task[]; links: TaskLinks }>("/api/v1/admin/tasks")),

  /** With an engagement id it goes under that work; otherwise as sent. */
  createTask: (engagementId: number | null, input: TaskInput & { title: string }) =>
    request<{ data: Task }>(
      engagementId ? `/api/v1/admin/engagements/${engagementId}/tasks` : "/api/v1/admin/tasks",
      { method: "POST", body: JSON.stringify(input) },
    ).then((r) => r.data),

  /**
   * Partial: send only what changed — a tick, a date, a status. `next` is
   * the following one of a repeating task that was just finished.
   */
  updateTask: (id: number, change: TaskInput) =>
    request<{ data: Task; next: Task | null }>(`/api/v1/admin/tasks/${id}`, {
      method: "PATCH",
      body: JSON.stringify(change),
    }).then((r) => ({ task: r.data, next: r.next })),

  taskTemplates: () =>
    request<{ data: TaskTemplate[] }>("/api/v1/admin/task-templates").then((r) => r.data),

  createTaskTemplate: (input: TaskTemplateInput) =>
    request<{ data: TaskTemplate }>("/api/v1/admin/task-templates", {
      method: "POST",
      body: JSON.stringify(input),
    }).then((r) => r.data),

  updateTaskTemplate: (id: number, input: TaskTemplateInput) =>
    request<{ data: TaskTemplate }>(`/api/v1/admin/task-templates/${id}`, {
      method: "PUT",
      body: JSON.stringify(input),
    }).then((r) => r.data),

  removeTaskTemplate: (id: number) =>
    request(`/api/v1/admin/task-templates/${id}`, { method: "DELETE" }),

  /** Makes the template's steps into tasks, dated from `start_on`. */
  applyTaskTemplate: (
    id: number,
    input: {
      engagement_id?: number | null;
      client_id?: number | null;
      start_on: string;
      /** Indexes of steps to leave out. */
      skip?: number[];
    },
  ) =>
    request<{ data: Task[] }>(`/api/v1/admin/task-templates/${id}/apply`, {
      method: "POST",
      body: JSON.stringify(input),
    }).then((r) => r.data),

  /** Saves a work's tasks as a new template. */
  templateFromWork: (engagementId: number, name: string) =>
    request<{ data: TaskTemplate }>(`/api/v1/admin/engagements/${engagementId}/task-template`, {
      method: "POST",
      body: JSON.stringify({ name }),
    }).then((r) => r.data),

  /** One change to many tasks: ticking a batch off, or clearing it out. */
  bulkTasks: (ids: number[], action: "delete" | "done" | "undone") =>
    request<{ data: Task[]; next: Task[]; deleted: number[] }>("/api/v1/admin/tasks/bulk", {
      method: "POST",
      body: JSON.stringify({ ids, action }),
    }),

  whatsapp: () =>
    request<{ data: WhatsAppSettings }>("/api/v1/admin/whatsapp").then((r) => r.data),

  updateWhatsAppRecipient: (recipient: string) =>
    request<{ data: { recipient: string } }>("/api/v1/admin/whatsapp/recipient", {
      method: "PUT",
      body: JSON.stringify({ recipient }),
    }).then((r) => r.data.recipient),

  /** Saves the wording and sends it to Meta, which reviews it again. */
  updateReminderTemplate: (key: ReminderTemplate["key"], body: string) =>
    request<{ data: WhatsAppSettings }>(`/api/v1/admin/whatsapp/templates/${key}`, {
      method: "PUT",
      body: JSON.stringify({ body }),
    }).then((r) => r.data),

  createMissingReminderTemplates: () =>
    request<{ data: WhatsAppSettings }>("/api/v1/admin/whatsapp/templates/create-missing", {
      method: "POST",
    }).then((r) => r.data),

  /** Sends a sample reminder to the reminder number. */
  testWhatsApp: () =>
    request<{ data: { template: string; to: string } }>("/api/v1/admin/whatsapp/test", {
      method: "POST",
    }).then((r) => r.data),

  /** An issued invoice, emailed to the client with its PDF. */
  sendInvoiceEmail: (documentId: number, to?: string) =>
    request<{ data: { sent_to: string; document: BillingDocument } }>(`/api/v1/admin/documents/${documentId}/email`, {
      method: "POST",
      body: JSON.stringify({ to: to || null }),
    }).then((r) => r.data),

  /** "Payment received", emailed with the invoice as it now stands. */
  sendPaymentEmail: (paymentId: number, to?: string) =>
    request<{ data: { sent_to: string; document: BillingDocument } }>(`/api/v1/admin/payments/${paymentId}/email`, {
      method: "POST",
      body: JSON.stringify({ to: to || null }),
    }).then((r) => r.data),

  /** An issued invoice, sent to the client on WhatsApp with its PDF. */
  sendInvoiceWhatsApp: (documentId: number, to?: string) =>
    request<{ data: { sent_to: string } }>(`/api/v1/admin/documents/${documentId}/whatsapp`, {
      method: "POST",
      body: JSON.stringify({ to: to || null }),
    }).then((r) => r.data),

  /** Logins as a PDF on WhatsApp; its password, when it has one, comes back here. */
  sendCredentialsWhatsApp: (clientId: number, ids: number[], protect: boolean, to?: string) =>
    request<{ data: { sent_to: string; count: number; password: string | null } }>(
      `/api/v1/admin/clients/${clientId}/credentials/whatsapp`,
      { method: "POST", body: JSON.stringify({ ids, to: to || null, protect }) },
    ).then((r) => r.data),

  inbox: () =>
    remember("inbox", () => request<{ data: InboxContact[]; unread: number }>("/api/v1/admin/inbox")),

  /** Whether anything happened in the inbox; answered from cache, asked often. */
  inboxPulse: () =>
    request<{ data: { version: string; unread: number; conversations?: number } }>("/api/v1/admin/inbox/pulse").then((r) => r.data),

  /** One conversation; with `after`, only what is newer than that message. */
  inboxThread: (contactId: number, after?: number) =>
    request<{ data: { contact: InboxContact; messages: InboxMessage[] } }>(
      `/api/v1/admin/inbox/${contactId}${after ? `?after=${after}` : ""}`,
    ).then((r) => r.data),

  /** A free reply — text, a file, or both — inside the 24-hour window. */
  inboxReply: (contactId: number, text: string, file?: File | null) => {
    const form = new FormData();
    if (text) form.append("text", text);
    if (file) form.append("file", file);
    return request<{ data: InboxMessage[] }>(`/api/v1/admin/inbox/${contactId}/reply`, {
      method: "POST",
      body: form,
    }).then((r) => r.data);
  },

  inboxLink: (contactId: number, clientId: number | null) =>
    request<{ data: InboxContact }>(`/api/v1/admin/inbox/${contactId}/client`, {
      method: "PUT",
      body: JSON.stringify({ client_id: clientId }),
    }).then((r) => r.data),

  inboxSearch: (q: string) =>
    request<{ data: InboxHit[] }>(`/api/v1/admin/inbox/search?q=${encodeURIComponent(q)}`).then((r) => r.data),

  inboxDone: (contactId: number, on: boolean) =>
    request<{ data: InboxContact }>(`/api/v1/admin/inbox/${contactId}/done`, {
      method: "PUT",
      body: JSON.stringify({ on }),
    }).then((r) => r.data),

  inboxLater: (contactId: number, until: string | null) =>
    request<{ data: InboxContact }>(`/api/v1/admin/inbox/${contactId}/later`, {
      method: "PUT",
      body: JSON.stringify({ until }),
    }).then((r) => r.data),

  inboxPin: (contactId: number, on: boolean) =>
    request<{ data: InboxContact }>(`/api/v1/admin/inbox/${contactId}/pin`, {
      method: "PUT",
      body: JSON.stringify({ on }),
    }).then((r) => r.data),

  inboxNote: (contactId: number, text: string) =>
    request<{ data: InboxMessage[] }>(`/api/v1/admin/inbox/${contactId}/note`, {
      method: "POST",
      body: JSON.stringify({ text }),
    }).then((r) => r.data),

  /** The conversation's picture: WhatsApp's API shares none, so we upload. */
  inboxAvatar: (contactId: number, photo: File) => {
    const body = new FormData();
    body.append("photo", photo);
    return request<{ data: InboxContact }>(`/api/v1/admin/inbox/${contactId}/avatar`, {
      method: "POST",
      body,
    }).then((r) => r.data);
  },

  inboxFollowUp: (contactId: number, on: boolean) =>
    request<{ data: InboxContact }>(`/api/v1/admin/inbox/${contactId}/follow-up`, {
      method: "PUT",
      body: JSON.stringify({ on }),
    }).then((r) => r.data),

  quickReplies: () => request<{ data: QuickReply[] }>("/api/v1/admin/inbox/quick-replies").then((r) => r.data),

  saveQuickReply: (shortcut: string, body: string) =>
    request<{ data: QuickReply }>("/api/v1/admin/inbox/quick-replies", {
      method: "POST",
      body: JSON.stringify({ shortcut, body }),
    }).then((r) => r.data),

  removeQuickReply: (id: number) => request(`/api/v1/admin/inbox/quick-replies/${id}`, { method: "DELETE" }),

  /** Followed as a link or an <img>, so it goes to the session-backed web route. */
  inboxMedia: (messageId: number) => `${API}/whatsapp/media/${messageId}`,

  removeTask: (id: number) => request(`/api/v1/admin/tasks/${id}`, { method: "DELETE" }),

  removeAttachment: (id: number) =>
    request(`/api/v1/admin/attachments/${id}`, { method: "DELETE" }),

  /** Followed as links, so they go to the session-backed web routes. */
  attachmentDownload: (id: number) => `${API}/attachments/${id}/download`,
  attachmentPreview: (id: number) => `${API}/attachments/${id}/preview`,

  createDocument: (
    clientId: number,
    body: {
      type: DocumentType;
      engagement_id?: number | null;
      preset?: "deposit" | "balance" | "full" | "month";
      /** Which month a retainer's invoice covers. */
      period?: string;
      /** Sent again after the duplicate warning was accepted. */
      confirm_duplicate?: boolean;
    },
  ) =>
    request<{ data: BillingDocument }>(`/api/v1/admin/clients/${clientId}/documents`, {
      method: "POST",
      body: JSON.stringify(body),
    }).then((r) => r.data),

  updateDocument: (id: number, input: DocumentInput) =>
    request<{ data: BillingDocument }>(`/api/v1/admin/documents/${id}`, {
      method: "PUT",
      body: JSON.stringify(input),
    }).then((r) => r.data),

  issueDocument: (id: number) =>
    request<{ data: BillingDocument }>(`/api/v1/admin/documents/${id}/issue`, {
      method: "POST",
    }).then((r) => r.data),

  setDocumentStatus: (id: number, status: DocumentStatus) =>
    request<{ data: BillingDocument }>(`/api/v1/admin/documents/${id}/status`, {
      method: "POST",
      body: JSON.stringify({ status }),
    }).then((r) => r.data),

  removeDocument: (id: number) =>
    request(`/api/v1/admin/documents/${id}`, { method: "DELETE" }),

  /**
   * Opened in a tab rather than fetched: the browser renders the PDF.
   * Deliberately not under /api — a new tab sends no Origin header, and
   * Sanctum would refuse the session cookie on a request that has none.
   */
  documentPdf: (id: number) => `${API}/documents/${id}/pdf`,

  addPayment: (documentId: number, input: PaymentInput) =>
    request<{ data: BillingDocument }>(`/api/v1/admin/documents/${documentId}/payments`, {
      method: "POST",
      body: JSON.stringify(input),
    }).then((r) => r.data),

  /** Copies the client's current details (ICE, address…) into an issued document. */
  refreshDocumentClient: (documentId: number) =>
    request<{ data: BillingDocument }>(`/api/v1/admin/documents/${documentId}/client-details`, {
      method: "POST",
    }).then((r) => r.data),

  /** "Payment received" to the client on WhatsApp, with the updated invoice attached. */
  sendPaymentWhatsApp: (paymentId: number, to?: string) =>
    request<{ data: { sent_to: string; document: BillingDocument } }>(
      `/api/v1/admin/payments/${paymentId}/whatsapp`,
      { method: "POST", body: JSON.stringify({ to: to || null }) },
    ).then((r) => r.data),

  removePayment: (id: number) =>
    request<{ data: BillingDocument }>(`/api/v1/admin/payments/${id}`, {
      method: "DELETE",
    }).then((r) => r.data),

  amendDocument: (id: number, input: AmendInput) =>
    request<{ data: BillingDocument }>(`/api/v1/admin/documents/${id}/amend`, {
      method: "PUT",
      body: JSON.stringify(input),
    }).then((r) => r.data),

  documentRevisions: (id: number) =>
    request<{ data: Revision[] }>(`/api/v1/admin/documents/${id}/revisions`).then((r) => r.data),

  /** A draft credit note for an issued invoice: all of it, or one sum. */
  createCreditNote: (id: number, input: { amount?: string; reason?: string }) =>
    request<{ data: BillingDocument }>(`/api/v1/admin/documents/${id}/credit-note`, {
      method: "POST",
      body: JSON.stringify(input),
    }).then((r) => r.data),

  /** A full credit note plus a fresh draft copy to fix and issue. */
  correctDocument: (id: number) =>
    request<{ data: { credit_note: BillingDocument; replacement: BillingDocument } }>(
      `/api/v1/admin/documents/${id}/correct`,
      { method: "POST" },
    ).then((r) => r.data),

  /** One overdue reminder to the client on WhatsApp, now. */
  remindDocument: (id: number) =>
    request<{ data: BillingDocument }>(`/api/v1/admin/documents/${id}/reminder`, {
      method: "POST",
    }).then((r) => r.data),

  invoicingSettings: () =>
    request<{ data: InvoicingSettings }>("/api/v1/admin/invoicing-settings").then((r) => r.data),

  updateInvoicingSettings: (input: InvoicingSettings) =>
    request<{ data: InvoicingSettings }>("/api/v1/admin/invoicing-settings", {
      method: "PUT",
      body: JSON.stringify(input),
    }).then((r) => r.data),

  moneyDetail: (kind: MoneyKind) =>
    request<{ data: MoneyDetail }>(`/api/v1/admin/money/${kind}`).then((r) => r.data),

  schedulerStatus: () =>
    request<{ data: SchedulerStatus }>("/api/v1/admin/scheduler-status").then((r) => r.data),

  revenueReport: (from: string, to: string) =>
    request<{ data: RevenueReport }>(
      `/api/v1/admin/reports/revenue?from=${from}&to=${to}`,
    ).then((r) => r.data),

  reportLines: (from: string, to: string, filter: { month?: string; clientId?: number }) =>
    request<{ data: ReportLine[] }>(
      `/api/v1/admin/reports/documents?from=${from}&to=${to}${
        filter.month ? `&month=${filter.month}` : ""
      }${filter.clientId !== undefined && filter.clientId !== null ? `&client_id=${filter.clientId}` : ""}`,
    ).then((r) => r.data),

  invoices: (f: { status: InvoiceFilter; q: string; clientId: string; from: string; to: string }) =>
    request<InvoiceList>(
      `/api/v1/admin/documents?status=${f.status}${f.q ? `&q=${encodeURIComponent(f.q)}` : ""}${
        f.clientId ? `&client_id=${f.clientId}` : ""
      }${f.from ? `&from=${f.from}` : ""}${f.to ? `&to=${f.to}` : ""}`,
    ),
  createQuickInvoice: (input: QuickInvoiceInput) =>
    request<{ data: BillingDocument }>("/api/v1/admin/documents", {
      method: "POST",
      body: JSON.stringify(input),
    }).then((r) => r.data),

  expenses: (from: string, to: string, category: string) =>
    request<{ data: Expense[]; meta: { total: number } }>(
      `/api/v1/admin/expenses?from=${from}&to=${to}&limit=60${category ? `&category=${category}` : ""}`,
    ),
  saveExpense: (id: number | null, input: ExpenseInput) =>
    request<{ data: Expense }>(id ? `/api/v1/admin/expenses/${id}` : "/api/v1/admin/expenses", {
      method: id ? "PUT" : "POST",
      body: JSON.stringify(input),
    }).then((r) => r.data),
  deleteExpense: (id: number) => request(`/api/v1/admin/expenses/${id}`, { method: "DELETE" }),

  /**
   * The CSV is fetched with the session, then handed to the browser as a
   * file: a plain link would carry no Origin header and be refused.
   */
  async downloadInvoicesCsv(from: string, to: string) {
    const res = await fetch(`${API}/api/v1/admin/reports/invoices.csv?from=${from}&to=${to}`, {
      credentials: "include",
      headers: { Accept: "text/csv" },
    });
    if (!res.ok) throw new ApiError(res.status, `Export failed (${res.status})`);
    const url = URL.createObjectURL(await res.blob());
    const a = document.createElement("a");
    a.href = url;
    a.download = `invoices-${from}-${to}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  },

  activity: (category: string, userId: string, before?: number | null) => {
    const q = new URLSearchParams();
    if (category) q.set("category", category);
    if (userId) q.set("user_id", userId);
    if (before) q.set("before", String(before));
    return request<ActivityPage>(`/api/v1/admin/activity?${q}`);
  },

  async downloadActivityCsv(category: string, userId: string) {
    const q = new URLSearchParams();
    if (category) q.set("category", category);
    if (userId) q.set("user_id", userId);
    const res = await fetch(`${API}/api/v1/admin/activity.csv?${q}`, {
      credentials: "include",
      headers: { Accept: "text/csv" },
    });
    if (!res.ok) throw new ApiError(res.status, `Export failed (${res.status})`);
    const url = URL.createObjectURL(await res.blob());
    const a = document.createElement("a");
    a.href = url;
    a.download = "activity.csv";
    a.click();
    URL.revokeObjectURL(url);
  },

  billingProfile: () =>
    request<{ data: BillingProfile }>("/api/v1/admin/billing-profile").then((r) => r.data),

  updateBillingProfile: (input: BillingProfile) =>
    request<{ data: BillingProfile }>("/api/v1/admin/billing-profile", {
      method: "PUT",
      body: JSON.stringify(input),
    }).then((r) => r.data),

  /** Makes a client from an enquiry; returns the existing one if already converted. */
  convertLead: (leadId: number) =>
    request<{ data: Client }>(`/api/v1/admin/leads/${leadId}/convert`, {
      method: "POST",
    }).then((r) => r.data),

  leads(params: { status?: LeadStatus; q?: string; page?: number } = {}) {
    const query = new URLSearchParams();
    if (params.status) query.set("status", params.status);
    if (params.q) query.set("q", params.q);
    if (params.page && params.page > 1) query.set("page", String(params.page));
    const qs = query.toString();
    return request<LeadPage>(`/api/v1/admin/leads${qs ? `?${qs}` : ""}`);
  },

  lead: (id: number | string) =>
    request<{ data: Lead }>(`/api/v1/admin/leads/${id}`).then((r) => r.data),

  updateLead: (
    id: number,
    change: Partial<Pick<Lead, "status" | "note" | "is_read">>,
  ) =>
    request<{ data: Lead }>(`/api/v1/admin/leads/${id}`, {
      method: "PATCH",
      body: JSON.stringify(change),
    }).then((r) => r.data),

  removeLead: (id: number) =>
    request(`/api/v1/admin/leads/${id}`, { method: "DELETE" }),

  /** The team's own reply templates (the built-in ones live in the dashboard). */
  leadReplyTemplates: () =>
    request<{ data: { id: string; name: string; subject: string; body: string }[] }>(
      "/api/v1/admin/lead-reply-templates",
    ).then((r) => r.data),

  saveLeadReplyTemplates: (templates: { id?: string; name: string; subject: string; body: string }[]) =>
    request<{ data: { id: string; name: string; subject: string; body: string }[] }>(
      "/api/v1/admin/lead-reply-templates",
      { method: "PUT", body: JSON.stringify({ templates }) },
    ).then((r) => r.data),

  /** A first draft of the email answer. Nothing is sent. */
  draftLeadReply: (
    id: number,
    input: { tone: ReplyTone; language: "en" | "fr" | "ar"; instruction?: string; whatsapp: boolean },
  ) =>
    request<{ data: { subject: string; body: string; source: string | null } }>(
      `/api/v1/admin/leads/${id}/reply/draft`,
      { method: "POST", body: JSON.stringify(input) },
    ).then((r) => r.data),

  /** Sends the email. The lead comes back with the reply in its history. */
  sendLeadReply: (
    id: number,
    input: { subject: string; body: string; whatsapp: boolean; to?: string },
  ) =>
    request<{ data: Lead }>(`/api/v1/admin/leads/${id}/reply`, {
      method: "POST",
      body: JSON.stringify(input),
    }).then((r) => r.data),

  createProject: (input: { client_name: string; title_en: string; slug?: string }) =>
    request<{ data: ProjectDetail }>("/api/v1/admin/projects", {
      method: "POST",
      body: JSON.stringify(input),
    }).then((r) => r.data),

  updateProject: (slug: string, input: ProjectInput) =>
    request<{ data: ProjectDetail }>(`/api/v1/admin/projects/${slug}`, {
      method: "PUT",
      body: JSON.stringify(input),
    }).then((r) => r.data),

  services: () =>
    request<{ data: ServiceRow[] }>("/api/v1/admin/services").then((r) => r.data),

  updateService: (row: ServiceRow) =>
    request<{ data: ServiceRow }>(`/api/v1/admin/services/${row.slug}`, {
      method: "PUT",
      body: JSON.stringify(row),
    }).then((r) => r.data),

  settings: () =>
    request<{ data: SiteSettings }>("/api/v1/admin/settings").then((r) => r.data),

  updateSettings: (input: SiteSettings) =>
    request<{ data: SiteSettings }>("/api/v1/admin/settings", {
      method: "PUT",
      body: JSON.stringify(input),
    }).then((r) => r.data),

  /** The providers the form offers, and server settings that weaken security. */
  aiProviders: () =>
    request<{ data: AiProviderInfo[]; warnings: string[] }>("/api/v1/admin/ai/providers"),

  aiCredentials: () =>
    request<{ data: AiCredential[] }>("/api/v1/admin/ai/credentials").then((r) => r.data),

  saveAiCredential: (input: AiCredentialInput, id?: number) =>
    request<{ data: AiCredential; test: AiTest | null }>(
      id ? `/api/v1/admin/ai/credentials/${id}` : "/api/v1/admin/ai/credentials",
      { method: id ? "PUT" : "POST", body: JSON.stringify(input) },
    ),

  removeAiCredential: (id: number) =>
    request(`/api/v1/admin/ai/credentials/${id}`, { method: "DELETE" }),

  testAiCredential: (id: number) =>
    request<{ data: AiCredential; test: AiTest }>(`/api/v1/admin/ai/credentials/${id}/test`, {
      method: "POST",
    }),

  /** Tests the form as it is; with `id` and no key, the stored key is used. */
  testAiDraft: (input: Omit<AiCredentialInput, "label" | "allows_personal_data"> & { id?: number }) =>
    request<{ test: AiTest }>("/api/v1/admin/ai/test", {
      method: "POST",
      body: JSON.stringify(input),
    }).then((r) => r.test),

  setAiCredentialState: (id: number, action: "enable" | "disable" | "retry") =>
    request<{ data: AiCredential; test?: AiTest }>(`/api/v1/admin/ai/credentials/${id}/state`, {
      method: "POST",
      body: JSON.stringify({ action }),
    }),

  reorderAiCredentials: (ids: number[]) =>
    request<{ data: AiCredential[] }>("/api/v1/admin/ai/credentials-order", {
      method: "POST",
      body: JSON.stringify({ ids }),
    }).then((r) => r.data),

  aiAssist: (input: AiAssistInput, signal?: AbortSignal) =>
    request<{ data: { text: string; source: string | null; model: string | null } }>(
      "/api/v1/admin/ai/assist",
      { method: "POST", body: JSON.stringify(input), signal },
    ).then((r) => r.data),

  removeMedia: (id: number) =>
    request(`/api/v1/admin/media/${id}`, { method: "DELETE" }),

  updateMediaAlt: (id: number, alt: string) =>
    request<{ data: Media }>(`/api/v1/admin/media/${id}`, {
      method: "PATCH",
      body: JSON.stringify({ alt }),
    }).then((r) => r.data),

  /** `ids` is the whole collection, first to last. */
  reorderMedia: (slug: string, collection: "gallery" | "dashboard", ids: number[]) =>
    request<{ data: ProjectDetail }>(`/api/v1/admin/projects/${slug}/media-order`, {
      method: "POST",
      body: JSON.stringify({ collection, ids }),
    }).then((r) => r.data),

  removeProject: (slug: string) =>
    request(`/api/v1/admin/projects/${slug}`, { method: "DELETE" }),

  reorderProjects: (slugs: string[]) =>
    request("/api/v1/admin/projects-order", {
      method: "POST",
      body: JSON.stringify({ slugs }),
    }),

  testimonials: () =>
    request<{ data: TestimonialRow[] }>("/api/v1/admin/testimonials").then((r) => r.data),

  saveTestimonial: (row: TestimonialInput, id?: number) =>
    request<{ data: TestimonialRow }>(
      id ? `/api/v1/admin/testimonials/${id}` : "/api/v1/admin/testimonials",
      { method: id ? "PUT" : "POST", body: JSON.stringify(row) },
    ).then((r) => r.data),

  removeTestimonial: (id: number) =>
    request(`/api/v1/admin/testimonials/${id}`, { method: "DELETE" }),

  /** Same XHR reasoning as `upload` below: a contract on a slow line. */
  uploadAttachment(
    engagementId: number,
    kind: AttachmentKind,
    file: File,
    onProgress: (fraction: number) => void,
  ): Promise<Attachment> {
    return new Promise((resolve, reject) => {
      const send = () => {
        const form = new FormData();
        form.append("kind", kind);
        form.append("file", file);

        const xhr = new XMLHttpRequest();
        xhr.open("POST", `${API}/api/v1/admin/engagements/${engagementId}/attachments`);
        xhr.withCredentials = true;
        xhr.setRequestHeader("Accept", "application/json");
        xhr.setRequestHeader("X-XSRF-TOKEN", xsrf());

        xhr.upload.onprogress = (e) => {
          if (e.lengthComputable) onProgress(e.loaded / e.total);
        };
        xhr.onerror = () => reject(new ApiError(0, "Network error — check the connection."));
        xhr.onload = () => {
          const body = (() => {
            try {
              return JSON.parse(xhr.responseText);
            } catch {
              return null;
            }
          })();
          if (xhr.status >= 200 && xhr.status < 300) resolve(body.data);
          else
            reject(
              new ApiError(
                xhr.status,
                body?.message ?? `Upload failed (${xhr.status})`,
                body?.errors ?? {},
              ),
            );
        };
        xhr.send(form);
      };

      if (xsrf()) send();
      else csrf().then(send, reject);
    });
  },

  /*
   * XMLHttpRequest rather than fetch, for one reason: fetch still cannot report
   * upload progress, and a 6 MB photo on a hotel's wifi with no bar looks the
   * same as a dashboard that has frozen.
   */
  upload(
    slug: string,
    collection: MediaCollection,
    file: File,
    onProgress: (fraction: number) => void,
  ): Promise<Media> {
    return new Promise((resolve, reject) => {
      const send = () => {
        const form = new FormData();
        form.append("collection", collection);
        form.append("file", file);

        const xhr = new XMLHttpRequest();
        xhr.open("POST", `${API}/api/v1/admin/projects/${slug}/media`);
        xhr.withCredentials = true;
        xhr.setRequestHeader("Accept", "application/json");
        xhr.setRequestHeader("X-XSRF-TOKEN", xsrf());

        xhr.upload.onprogress = (e) => {
          if (e.lengthComputable) onProgress(e.loaded / e.total);
        };
        xhr.onerror = () => reject(new ApiError(0, "Network error — check the connection."));
        xhr.onload = () => {
          const body = (() => {
            try {
              return JSON.parse(xhr.responseText);
            } catch {
              return null;
            }
          })();
          if (xhr.status >= 200 && xhr.status < 300) resolve(body.data);
          else
            reject(
              new ApiError(
                xhr.status,
                body?.message ?? `Upload failed (${xhr.status})`,
                body?.errors ?? {},
              ),
            );
        };
        xhr.send(form);
      };

      if (xsrf()) send();
      else csrf().then(send, reject);
    });
  },
};
