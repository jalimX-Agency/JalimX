/**
 * The blog. Written by hand, one entry per article, in both languages.
 *
 * Kept in code rather than the dashboard on purpose: there is one article,
 * and the figures in it are the ones measured on the day it names. If the
 * journal grows, this is the one file to move into the dashboard.
 */

export type Block =
  | { type: "p"; text: string }
  | {
      type: "h2";
      text: string;
      /**
       * Apparatus rather than argument. The template lifts these sections out
       * of the reading column and into the evidence rail, where they sit beside
       * the claim instead of after it. Content is unchanged; only the place it
       * is read from changes.
       */
      role?: "method" | "limits" | "sources";
    }
  | { type: "lead"; text: string }
  | { type: "ul"; items: string[] }
  | { type: "chart" }
  | { type: "plate" }
  | { type: "scores"; caption: string; rows: { name: string; detail: string; score: string }[] };

/** The measured scores behind the chart, in the order they are drawn. */
export type Bar = { label: string; score: number; ours: boolean };

/** A drawn plate: the image, its printed caption strip, and its alt text. */
export type Plate = {
  src: string;
  width: number;
  height: number;
  alt: string;
  /** Left side of the caption strip: what the plate shows. */
  caption: string;
  /** Right side of the caption strip: how it was made. */
  note: string;
};

type Version = {
  /** The plate the note opens on. */
  cover: Plate;
  /** The plate that stands for the note on the index. Falls back to cover. */
  feature?: Plate;
  /** A second plate, inside the note. */
  inline?: Plate;
  /** How the figures were measured, printed in the title block. */
  method: string;
  /**
   * The two figures the index prints beside the note. Needed when the chart is
   * not a score out of 100 — an average of seconds is not a result, so a note
   * measured in seconds states its own two numbers.
   */
  figures?: { label: string; value: string }[];
  chart: {
    title: string;
    alt: string;
    caption: string;
    legendOurs: string;
    legendTheirs: string;
    /** What a full-width bar stands for. 100 when absent, a score out of 100. */
    max?: number;
    /** Printed after each value: "s" for seconds, nothing for a score. */
    unit?: string;
    bars: Bar[];
  };
  title: string;
  description: string;
  blocks: Block[];
};

export type Post = {
  slug: string;
  /** ISO date of publication. */
  published: string;
  /** Reading time in minutes, rounded. */
  minutes: number;
  en: Version;
  fr: Version;
};

export const POSTS: Post[] = [
  {
    slug: "whatsapp-or-a-booking-page",
    published: "2026-12-26",
    minutes: 5,
    en: {
      chart: {
        title: "Is the price on the page?",
        max: 24,
        unit: "pages",
        alt: "Two bars: twenty-four pages show no price before the first scroll, eight show one.",
        caption: "Thirty-two home pages, a price visible before the first scroll or not, 26 December 2026.",
        legendOurs: "No price on the first screen",
        legendTheirs: "A price on the first screen",
        bars: [
          { label: "no price", score: 24, ours: true },
          { label: "a price", score: 8, ours: false },
        ],
      },
      cover: {
        src: "/blog/plate-route-dots.webp",
        width: 1672,
        height: 941,
        alt: "Five rows of thirty-two dots, filled where the page offers that route: fifteen offer WhatsApp, eighteen a phone number, twenty-four an email address, twenty that carry a form, fifteen a booking engine.",
        caption: "One dot per page, filled where the page offers the route. From the top: WhatsApp, a phone number, an email address, a form, a booking engine.",
        note: "26 December 2026",
      },
      inline: {
        src: "/blog/plate-route-grid.webp",
        width: 1400,
        height: 900,
        alt: "Thirty-two squares, one per page: fifteen orange for a booking engine, eleven dark for a form and no engine, three blue for WhatsApp alone, three outlined for none of the three.",
        caption: "Each square is one page. Orange: a booking engine. Dark: a form and no engine. Blue: WhatsApp alone. Outline: none of the three.",
        note: "26 December 2026",
      },
      figures: [
        { label: "WhatsApp pages with no price", value: "11 of 15" },
        { label: "Pages with a booking engine", value: "15 of 32" },
      ],
      method: "Each home page opened once, no cache, on a 390 by 844 screen; the ways to ask for a room counted in the rendered page",
      title: "Of the fifteen sites that offer WhatsApp, eleven show no price before the first scroll.",
      description: "We counted how each of the same thirty-two home pages lets a visitor ask for a room: fifteen offer WhatsApp, eighteen a phone number you can tap, twenty-four an email address, twenty a form, fifteen a booking engine, three none of the three. Of the fifteen with WhatsApp, eleven show no price before the first scroll.",
      blocks: [
        {
          type: "p",
          text: "It is the first question an owner asks: why would I put a booking page on my site when every guest already has my WhatsApp? It is a fair question, and the answer is not that WhatsApp is wrong. WhatsApp and a booking route do different jobs, and most of the pages we opened offer the first and leave the second out.",
        },
        { type: "h2", text: "What we counted", role: "method" },
        {
          type: "p",
          text: "The same thirty-two pages as the weight note: hotels, riads and tour operators found by searching for accommodation and excursions in six Moroccan destinations. Each home page was opened once on a phone-sized screen, and we counted the ways it lets a visitor ask for a room: a WhatsApp link, a phone number you can tap, an email address, a form on the page, or a link or frame to a booking engine. We did not write to any of the thirty-two, so nothing here says how fast anyone answers.",
        },
        { type: "chart" },
        { type: "plate" },
        {
          type: "scores",
          caption: "The routes, counted",
          rows: [
            { name: "WhatsApp", detail: "A chat window, or a link that opens one.", score: "15 of 32" },
            { name: "A phone number you can tap", detail: "A call, from the page.", score: "18 of 32" },
            { name: "An email address", detail: "A message into an inbox.", score: "24 of 32" },
            { name: "A form on the page", detail: "Dates and a name, if you asked for them.", score: "20 of 32" },
            { name: "A booking engine", detail: "A calendar with prices behind it.", score: "15 of 32" },
            { name: "None of the three", detail: "No WhatsApp, no form, no engine.", score: "3 of 32" }
          ],
        },
        {
          type: "scores",
          caption: "All thirty-two, by the route they offer",
          rows: [
            { name: "Site 01", detail: "A phone number, an email address, a form, a booking engine.", score: "no price" },
            { name: "Site 02", detail: "A form, a booking engine.", score: "price visible" },
            { name: "Site 03", detail: "Whatsapp, a phone number, an email address, a booking engine.", score: "no price" },
            { name: "Site 04", detail: "Whatsapp, a phone number, an email address, a form, a booking engine.", score: "no price" },
            { name: "Site 05", detail: "Whatsapp, a phone number, an email address, a form, a booking engine.", score: "price visible" },
            { name: "Site 06", detail: "A phone number, an email address, a form, a booking engine.", score: "no price" },
            { name: "Site 07", detail: "Whatsapp, a form, a booking engine.", score: "no price" },
            { name: "Site 08", detail: "A phone number, an email address, a booking engine.", score: "no price" },
            { name: "Site 09", detail: "A phone number, an email address, a booking engine.", score: "no price" },
            { name: "Site 10", detail: "An email address, a form, a booking engine.", score: "no price" },
            { name: "Site 11", detail: "Whatsapp, a phone number, an email address, a form, a booking engine.", score: "no price" },
            { name: "Site 12", detail: "An email address, a booking engine.", score: "price visible" },
            { name: "Site 13", detail: "A form, a booking engine.", score: "no price" },
            { name: "Site 14", detail: "Whatsapp, a phone number, an email address, a booking engine.", score: "price visible" },
            { name: "Site 15", detail: "Whatsapp, an email address, a booking engine.", score: "price visible" },
            { name: "Site 16", detail: "Whatsapp, a phone number, an email address, a form.", score: "no price" },
            { name: "Site 17", detail: "An email address, a form.", score: "price visible" },
            { name: "Site 18", detail: "A form.", score: "no price" },
            { name: "Site 19", detail: "Whatsapp, a phone number, an email address, a form.", score: "no price" },
            { name: "Site 20", detail: "Whatsapp, an email address, a form.", score: "no price" },
            { name: "Site 21", detail: "A phone number, an email address, a form.", score: "price visible" },
            { name: "Site 22", detail: "A form.", score: "no price" },
            { name: "Site 23", detail: "Whatsapp, a phone number, an email address, a form.", score: "no price" },
            { name: "Site 24", detail: "A form.", score: "no price" },
            { name: "Site 25", detail: "Whatsapp, a phone number, an email address, a form.", score: "price visible" },
            { name: "Site 26", detail: "A phone number, an email address, a form.", score: "no price" },
            { name: "Site 27", detail: "Whatsapp.", score: "no price" },
            { name: "Site 28", detail: "Whatsapp, a phone number, an email address.", score: "no price" },
            { name: "Site 29", detail: "Whatsapp, a phone number, an email address.", score: "no price" },
            { name: "Site 30", detail: "A phone number, an email address.", score: "no price" },
            { name: "Site 31", detail: "No route at all.", score: "no price" },
            { name: "Site 32", detail: "An email address.", score: "no price" }
          ],
        },
        { type: "h2", text: "What the numbers say" },
        {
          type: "ul",
          items: [
            "WhatsApp is on fifteen of the thirty-two pages, and on eleven of those fifteen no price is visible on the first screen. The page shows no price; what happens in the chat is not something this note measured.",
            "Fifteen link to a booking engine. Nine of those also carry a form, so the page offers two places for the same request and no rule about which one wins.",
            "Three pages offer WhatsApp with no form and no engine behind it. Three more offer none of the three.",
            "Twenty-four give an email address and twenty a form. Both wait for you: a form sits in an inbox until someone opens it, and an email is the same thing with an extra step.",
            "Only eight of the thirty-two show a price before the first scroll, the same eight as in the weight note, and five of those eight link to a booking engine.",
          ],
        },
        { type: "h2", text: "One request, three routes" },
        {
          type: "p",
          text: "The counts say what the pages offer. They do not say what each route is for. That part is our judgement, written down so you can disagree with it:",
        },
        {
          type: "scores",
          caption: "What the guest gets, what you get",
          rows: [
            { name: "WhatsApp", detail: "An answer when you look at your phone, in a thread with no date, no room and no price.", score: "A conversation you have to remember to answer." },
            { name: "A form on the page", detail: "A message into an inbox, with the fields you asked for.", score: "A record, if someone opens the inbox." },
            { name: "A booking engine", detail: "A price and a date at two in the morning, without you.", score: "A booking with a date, a name and a price you set." }
          ],
        },
        { type: "h2", text: "If you keep WhatsApp" },
        {
          type: "ul",
          items: [
            "Keep it. It is where the guest already is, and it answers the question a page cannot: is this place right for me.",
            "Put the price on the page anyway. A visitor who cannot see one has to write to find out.",
            "Add one route that leaves a record: a form with dates, or a booking engine. Then a request that arrives at midnight is still there in the morning.",
            "Decide which route wins. Two routes on one page is fine; two routes and no rule is how a request gets answered twice, or not at all.",
          ],
        },
        { type: "h2", text: "Where we are wrong", role: "limits" },
        {
          type: "p",
          text: "This counts what is on the page, not what the business does with it. A page with no form may answer WhatsApp in four minutes and beat one with an engine nobody checks. A WhatsApp link can sit inside a widget we did not open, and an engine can hide behind a button that says book without saying whose. The three pages with none of the three are counted as they loaded, not as they are meant to work. And because we wrote to nobody, nothing here measures how fast any of the thirty-two replies.",
        },
        { type: "h2", text: "Sources", role: "sources" },
        {
          type: "p",
          text: "Our own run of 26 December 2026: the same thirty-two home pages as the weight note, each opened once on a 390 by 844 screen with no cache. In the rendered page we counted a WhatsApp link, a tel link, a mailto link, a form element, and a link or frame to a booking engine. The list of sites is kept with the method; no site is named in this note.",
        },
      ],
    },
    fr: {
      chart: {
        title: "Le prix est-il sur la page ?",
        max: 24,
        unit: "pages",
        alt: "Deux barres : vingt-quatre pages n'affichent aucun prix avant le premier défilement, huit en affichent un.",
        caption: "Trente-deux pages d'accueil, un prix visible avant le premier défilement ou non, 26 décembre 2026.",
        legendOurs: "Aucun prix au premier écran",
        legendTheirs: "Un prix au premier écran",
        bars: [
          { label: "aucun prix", score: 24, ours: true },
          { label: "un prix", score: 8, ours: false },
        ],
      },
      cover: {
        src: "/blog/plate-route-dots.webp",
        width: 1672,
        height: 941,
        alt: "Cinq rangées de trente-deux points, remplis là où la page offre cette voie : quinze offrent WhatsApp, dix-huit un numéro de téléphone, vingt-quatre une adresse e-mail, vingt un formulaire, quinze un moteur de réservation.",
        caption: "Un point par page, rempli là où la page offre la voie. De haut en bas : WhatsApp, un numéro de téléphone, une adresse e-mail, un formulaire, un moteur de réservation.",
        note: "26 décembre 2026",
      },
      inline: {
        src: "/blog/plate-route-grid.webp",
        width: 1400,
        height: 900,
        alt: "Trente-deux carrés, un par page : quinze en orange pour un moteur de réservation, onze en sombre pour un formulaire sans moteur, trois en bleu pour WhatsApp seul, trois en contour pour aucune des trois.",
        caption: "Chaque carré est une page. Orange : un moteur de réservation. Sombre : un formulaire, sans moteur. Bleu : WhatsApp seul. Contour : aucune des trois.",
        note: "26 décembre 2026",
      },
      figures: [
        { label: "Pages WhatsApp sans prix", value: "11 sur 15" },
        { label: "Pages avec un moteur de réservation", value: "15 sur 32" },
      ],
      method: "Chaque page d'accueil ouverte une fois, sans cache, sur un écran de 390 par 844 ; les façons de demander une chambre comptées sur la page rendue",
      title: "Sur les quinze sites qui offrent WhatsApp, onze n'affichent aucun prix avant le premier défilement.",
      description: "Nous avons compté comment chacune des mêmes trente-deux pages d'accueil laisse un visiteur demander une chambre : quinze offrent WhatsApp, dix-huit un numéro de téléphone, vingt-quatre une adresse e-mail, vingt un formulaire, quinze un moteur de réservation, trois aucune des trois. Sur les quinze qui offrent WhatsApp, onze n'affichent aucun prix avant le premier défilement.",
      blocks: [
        {
          type: "p",
          text: "C'est la première question d'un propriétaire : pourquoi payer une page de réservation quand chaque client a déjà mon WhatsApp ? La question est juste, et la réponse n'est pas que WhatsApp a tort. WhatsApp et une voie de réservation ne font pas le même travail, et la plupart des pages que nous avons ouvertes offrent la première en laissant la seconde de côté.",
        },
        { type: "h2", text: "Ce que nous avons compté", role: "method" },
        {
          type: "p",
          text: "Les mêmes trente-deux pages que la note sur le poids : hôtels, riads et organisateurs d'excursions trouvés en cherchant un hébergement et une excursion dans six destinations marocaines. Chaque page d'accueil a été ouverte une fois sur un écran de téléphone, et nous avons compté les façons qu'elle donne au visiteur de demander une chambre : un lien WhatsApp, un numéro de téléphone, une adresse e-mail, un formulaire sur la page, ou un lien ou un cadre vers un moteur de réservation. Nous n'avons écrit à aucun des trente-deux, donc rien ici ne dit à quelle vitesse on répond.",
        },
        { type: "chart" },
        { type: "plate" },
        {
          type: "scores",
          caption: "Les voies, comptées",
          rows: [
            { name: "WhatsApp", detail: "Une fenêtre de discussion, ou un lien qui l'ouvre.", score: "15 sur 32" },
            { name: "Un num\u00e9ro de t\u00e9l\u00e9phone", detail: "Un appel, depuis la page.", score: "18 sur 32" },
            { name: "Une adresse e-mail", detail: "Un message dans une boîte.", score: "24 sur 32" },
            { name: "Un formulaire sur la page", detail: "Des dates et un nom, si vous les avez demandés.", score: "20 sur 32" },
            { name: "Un moteur de r\u00e9servation", detail: "Un calendrier avec des prix derrière.", score: "15 sur 32" },
            { name: "Aucune des trois", detail: "Ni WhatsApp, ni formulaire, ni moteur.", score: "3 sur 32" }
          ],
        },
        {
          type: "scores",
          caption: "Les trente-deux, par voie offerte",
          rows: [
            { name: "Site 01", detail: "Un numéro, un e-mail, un formulaire, un moteur de réservation.", score: "aucun prix" },
            { name: "Site 02", detail: "Un formulaire, un moteur de réservation.", score: "prix visible" },
            { name: "Site 03", detail: "Whatsapp, un numéro, un e-mail, un moteur de réservation.", score: "aucun prix" },
            { name: "Site 04", detail: "Whatsapp, un numéro, un e-mail, un formulaire, un moteur de réservation.", score: "aucun prix" },
            { name: "Site 05", detail: "Whatsapp, un numéro, un e-mail, un formulaire, un moteur de réservation.", score: "prix visible" },
            { name: "Site 06", detail: "Un numéro, un e-mail, un formulaire, un moteur de réservation.", score: "aucun prix" },
            { name: "Site 07", detail: "Whatsapp, un formulaire, un moteur de réservation.", score: "aucun prix" },
            { name: "Site 08", detail: "Un numéro, un e-mail, un moteur de réservation.", score: "aucun prix" },
            { name: "Site 09", detail: "Un numéro, un e-mail, un moteur de réservation.", score: "aucun prix" },
            { name: "Site 10", detail: "Un e-mail, un formulaire, un moteur de réservation.", score: "aucun prix" },
            { name: "Site 11", detail: "Whatsapp, un numéro, un e-mail, un formulaire, un moteur de réservation.", score: "aucun prix" },
            { name: "Site 12", detail: "Un e-mail, un moteur de réservation.", score: "prix visible" },
            { name: "Site 13", detail: "Un formulaire, un moteur de réservation.", score: "aucun prix" },
            { name: "Site 14", detail: "Whatsapp, un numéro, un e-mail, un moteur de réservation.", score: "prix visible" },
            { name: "Site 15", detail: "Whatsapp, un e-mail, un moteur de réservation.", score: "prix visible" },
            { name: "Site 16", detail: "Whatsapp, un numéro, un e-mail, un formulaire.", score: "aucun prix" },
            { name: "Site 17", detail: "Un e-mail, un formulaire.", score: "prix visible" },
            { name: "Site 18", detail: "Un formulaire.", score: "aucun prix" },
            { name: "Site 19", detail: "Whatsapp, un numéro, un e-mail, un formulaire.", score: "aucun prix" },
            { name: "Site 20", detail: "Whatsapp, un e-mail, un formulaire.", score: "aucun prix" },
            { name: "Site 21", detail: "Un numéro, un e-mail, un formulaire.", score: "prix visible" },
            { name: "Site 22", detail: "Un formulaire.", score: "aucun prix" },
            { name: "Site 23", detail: "Whatsapp, un numéro, un e-mail, un formulaire.", score: "aucun prix" },
            { name: "Site 24", detail: "Un formulaire.", score: "aucun prix" },
            { name: "Site 25", detail: "Whatsapp, un numéro, un e-mail, un formulaire.", score: "prix visible" },
            { name: "Site 26", detail: "Un numéro, un e-mail, un formulaire.", score: "aucun prix" },
            { name: "Site 27", detail: "Whatsapp.", score: "aucun prix" },
            { name: "Site 28", detail: "Whatsapp, un numéro, un e-mail.", score: "aucun prix" },
            { name: "Site 29", detail: "Whatsapp, un numéro, un e-mail.", score: "aucun prix" },
            { name: "Site 30", detail: "Un numéro, un e-mail.", score: "aucun prix" },
            { name: "Site 31", detail: "Aucune piste.", score: "aucun prix" },
            { name: "Site 32", detail: "Un e-mail.", score: "aucun prix" }
          ],
        },
        { type: "h2", text: "Ce que disent les chiffres" },
        {
          type: "ul",
          items: [
            "WhatsApp est sur quinze des trente-deux pages, et sur onze de ces quinze aucun prix n'est visible au premier écran. La page n'affiche pas de prix ; ce qui se passe dans la discussion n'est pas mesuré ici.",
            "Quinze renvoient vers un moteur de réservation. Neuf d'entre elles portent aussi un formulaire : la page offre deux endroits pour la même demande, sans règle sur celui qui gagne.",
            "Trois pages offrent WhatsApp sans formulaire ni moteur derrière. Trois autres n'offrent aucune des trois.",
            "Vingt-quatre donnent une adresse e-mail et vingt un formulaire. Les deux attendent : un formulaire reste dans une boîte jusqu'à ce que quelqu'un l'ouvre, et un e-mail, c'est la même chose avec une étape de plus.",
            "Huit des trente-deux seulement affichent un prix avant le premier défilement, les mêmes huit que dans la note sur le poids, et cinq de ces huit renvoient vers un moteur de réservation.",
          ],
        },
        { type: "h2", text: "Une demande, trois voies" },
        {
          type: "p",
          text: "Les comptes disent ce que les pages offrent. Ils ne disent pas à quoi sert chaque voie. Cette partie est notre jugement, écrit pour que vous puissiez le contester :",
        },
        {
          type: "scores",
          caption: "Ce que le client obtient, ce que vous obtenez",
          rows: [
            { name: "WhatsApp", detail: "Une réponse quand vous regardez votre téléphone, dans un fil sans date, sans chambre et sans prix.", score: "Une conversation qu'il faut penser à reprendre." },
            { name: "Un formulaire", detail: "Un message dans une boîte, avec les champs que vous avez demandés.", score: "Une trace, si quelqu'un ouvre la boîte." },
            { name: "Un moteur de r\u00e9servation", detail: "Un prix et une date à deux heures du matin, sans vous.", score: "Une réservation avec une date, un nom et le prix que vous avez fixé." }
          ],
        },
        { type: "h2", text: "Si vous gardez WhatsApp" },
        {
          type: "ul",
          items: [
            "Gardez-le. C'est là que le client se trouve déjà, et il répond à une question qu'une page ne peut pas poser : est-ce que cet endroit me convient.",
            "Mettez quand même le prix sur la page. Un visiteur qui n'en voit pas doit écrire pour le savoir.",
            "Ajoutez une voie qui laisse une trace : un formulaire avec des dates, ou un moteur de réservation. Une demande qui arrive à minuit est encore là le matin.",
            "Décidez quelle voie gagne. Deux voies sur une page, c'est bien ; deux voies sans règle, c'est ainsi qu'une demande reçoit deux réponses, ou aucune.",
          ],
        },
        { type: "h2", text: "Là où nous nous trompons", role: "limits" },
        {
          type: "p",
          text: "Ceci compte ce qui est sur la page, pas ce que l'entreprise en fait. Une page sans formulaire peut répondre sur WhatsApp en quatre minutes et battre une page avec un moteur que personne ne consulte. Un lien WhatsApp peut se cacher dans un module que nous n'avons pas ouvert, et un moteur derrière un bouton qui dit réserver sans dire chez qui. Les trois pages sans aucune des trois sont comptées telles qu'elles se sont chargées, pas telles qu'elles sont censées marcher. Et comme nous n'avons écrit à personne, rien ici ne mesure la vitesse de réponse des trente-deux.",
        },
        { type: "h2", text: "Sources", role: "sources" },
        {
          type: "p",
          text: "Notre propre passage du 26 décembre 2026 : les mêmes trente-deux pages d'accueil que la note sur le poids, chacune ouverte une fois sur un écran de 390 par 844, sans cache. Sur la page rendue, nous avons compté un lien WhatsApp, un lien tel, un lien mailto, un formulaire, et un lien ou un cadre vers un moteur de réservation. La liste des sites reste avec la méthode ; aucun site n'est nommé dans cette note.",
        },
      ],
    },
  },
  {
    slug: "what-a-moroccan-hotel-site-sends-to-a-phone",
    published: "2026-12-26",
    minutes: 5,
    en: {
      chart: {
        title: "Home pages by weight, on a phone screen",
        max: 11,
        unit: "sites",
        alt: "Four bars counting home pages by weight: eleven under 500 kilobytes, five between 500 kilobytes and one megabyte, eleven between one and two megabytes, five over two megabytes.",
        caption: "Thirty-two home pages, bytes received on a 390 by 844 screen, 26 December 2026.",
        legendOurs: "Over a megabyte",
        legendTheirs: "Under a megabyte",
        bars: [
          { label: "under 500 KB", score: 11, ours: false },
          { label: "500 KB – 1 MB", score: 5, ours: false },
          { label: "1 – 2 MB", score: 11, ours: true },
          { label: "over 2 MB", score: 5, ours: true },
        ],
      },
      cover: {
        src: "/blog/plate-census-bars.webp",
        width: 1672,
        height: 941,
        alt: "Thirty-two vertical bars, lightest on the left and heaviest on the right, the ones above one megabyte drawn in orange and the rest in black.",
        caption: "Thirty-two sites, lightest to heaviest. The line across is the median, 951 KB.",
        note: "26 December 2026",
      },
      inline: {
        src: "/blog/plate-census-stack.webp",
        width: 1536,
        height: 1024,
        alt: "Thirty-two sheets stacked in a pile, each sheet thicker than the one above it, the heavier half drawn in orange.",
        caption: "The same thirty-two, as paper",
        note: "Thickness follows the bytes received",
      },
      method: "Each home page loaded once, no cache, on a 390 by 844 screen; bytes counted as the browser received them",
      figures: [
        { label: "Median page", value: "951 KB" },
        { label: "Over one megabyte", value: "16 of 32" },
      ],
      title: "Half the hotel and riad sites we opened send more than a megabyte to a phone.",
      description:
        "We opened thirty-two hotel, riad and tour sites from Marrakech, Fes, Essaouira, Agadir and the desert on a phone-sized screen and counted what each one sent. The median is 951 KB. Sixteen send more than a megabyte, five send more than two, and only eight show a price before you scroll.",
      blocks: [
        {
          type: "lead",
          text: "A visitor on a phone in a taxi is the customer most of these sites are for. So we opened thirty-two of them the way that visitor would: one page, one phone-sized screen, nothing cached. We did not score them and we did not run a speed test that guesses. We counted the bytes the browser actually received, the number of requests it took, how many languages each site offers, and whether a price is visible before the first scroll.",
        },
        { type: "h2", text: "The short version" },
        {
          type: "lead",
          text: "The median site sends 951 KB to a phone. Sixteen of the thirty-two send more than a megabyte, and five send more than two. The heaviest sends 5,408 KB, a hundred times the lightest, which sends 51.",
        },
        {
          type: "p",
          text: "Weight is not the same thing as speed, and this note does not claim seconds. What it shows is the load the page puts on a phone before anything can be read: on a weak connection in the medina, a megabyte is the difference between a page that arrives and a page that is abandoned.",
        },
        { type: "chart" },
        { type: "h2", text: "What we counted", role: "method" },
        {
          type: "p",
          text: "Thirty-two sites: hotels, riads and tour operators found by searching for accommodation and excursions in Marrakech, Fes, Essaouira, Agadir, Ouarzazate and Merzouga. One home page each, loaded once, no cache, in a desktop browser set to a 390 by 844 screen. For each we recorded the bytes received, the number of requests, the languages the site declares, and whether a currency amount appears in the text visible before scrolling.",
        },
        { type: "plate" },
        {
          type: "scores",
          caption: "The range, measured",
          rows: [
            { name: "Heaviest site", detail: "5,408 KB over 108 requests, nine languages declared, no price visible.", score: "5,408 KB" },
            { name: "Second heaviest", detail: "3,120 KB, one language, no price visible.", score: "3,120 KB" },
            { name: "Median site", detail: "951 KB over 46 requests.", score: "951 KB" },
            { name: "A quarter of them", detail: "Under 352 KB.", score: "352 KB" },
            { name: "Lightest site", detail: "51 KB over ten requests, five languages, a price on the first screen.", score: "51 KB" },
          ],
        },
        {
          type: "scores",
          caption: "All thirty-two, heaviest first",
          rows: [
            { name: "Site 01", detail: "108 requests · price not visible on the first screen.", score: "5,408 KB" },
            { name: "Site 02", detail: "80 requests · price not visible on the first screen.", score: "3,120 KB" },
            { name: "Site 03", detail: "11 requests · price not visible on the first screen.", score: "2,650 KB" },
            { name: "Site 04", detail: "43 requests · price visible on the first screen.", score: "2,265 KB" },
            { name: "Site 05", detail: "38 requests · price not visible on the first screen.", score: "2,049 KB" },
            { name: "Site 06", detail: "49 requests · price visible on the first screen.", score: "2,019 KB" },
            { name: "Site 07", detail: "68 requests · price not visible on the first screen.", score: "1,906 KB" },
            { name: "Site 08", detail: "85 requests · price not visible on the first screen.", score: "1,863 KB" },
            { name: "Site 09", detail: "72 requests · price visible on the first screen.", score: "1,563 KB" },
            { name: "Site 10", detail: "133 requests · price not visible on the first screen.", score: "1,528 KB" },
            { name: "Site 11", detail: "15 requests · price not visible on the first screen.", score: "1,488 KB" },
            { name: "Site 12", detail: "80 requests · price not visible on the first screen.", score: "1,283 KB" },
            { name: "Site 13", detail: "57 requests · price not visible on the first screen.", score: "1,179 KB" },
            { name: "Site 14", detail: "122 requests · price not visible on the first screen.", score: "1,074 KB" },
            { name: "Site 15", detail: "81 requests · price not visible on the first screen.", score: "1,071 KB" },
            { name: "Site 16", detail: "81 requests · price not visible on the first screen.", score: "1,047 KB" },
            { name: "Site 17", detail: "36 requests · price visible on the first screen.", score: "855 KB" },
            { name: "Site 18", detail: "18 requests · price not visible on the first screen.", score: "806 KB" },
            { name: "Site 19", detail: "11 requests · price not visible on the first screen.", score: "697 KB" },
            { name: "Site 20", detail: "84 requests · price not visible on the first screen.", score: "685 KB" },
            { name: "Site 21", detail: "22 requests · price not visible on the first screen.", score: "600 KB" },
            { name: "Site 22", detail: "25 requests · price visible on the first screen.", score: "433 KB" },
            { name: "Site 23", detail: "8 requests · price not visible on the first screen.", score: "357 KB" },
            { name: "Site 24", detail: "22 requests · price not visible on the first screen.", score: "352 KB" },
            { name: "Site 25", detail: "58 requests · price not visible on the first screen.", score: "307 KB" },
            { name: "Site 26", detail: "9 requests · price visible on the first screen.", score: "287 KB" },
            { name: "Site 27", detail: "29 requests · price visible on the first screen.", score: "284 KB" },
            { name: "Site 28", detail: "8 requests · price not visible on the first screen.", score: "236 KB" },
            { name: "Site 29", detail: "73 requests · price not visible on the first screen.", score: "132 KB" },
            { name: "Site 30", detail: "56 requests · price not visible on the first screen.", score: "119 KB" },
            { name: "Site 31", detail: "12 requests · price not visible on the first screen.", score: "66 KB" },
            { name: "Site 32", detail: "10 requests · price visible on the first screen.", score: "51 KB" }
          ],
        },
        { type: "h2", text: "What the numbers say" },
        {
          type: "ul",
          items: [
            "Half the sites send more than a megabyte to a phone, and five of the thirty-two send more than two. A home page does not need a megabyte: the page you are reading now sends about 525 KB, this note's plates included.",
            "Weight is not spent on text. On the pages we opened, the bytes are almost always images and the files behind them, which is the same finding as the note on one photograph exported five ways.",
            "Twelve of the thirty-two offer a single language. The median offers three, and the sites that offer most are the ones that sell excursions to several markets. Two declare more than thirty, which is markup, not thirty finished translations.",
            "Only eight of the thirty-two show a price before the first scroll. A visitor who cannot see a price has to write to find one out, which is the moment most of them leave.",
            "The two heaviest sites are not the ones with the most languages or the best price display. Weight is a build decision, not a consequence of ambition.",
          ],
        },
        { type: "h2", text: "If you are checking your own site" },
        {
          type: "ul",
          items: [
            "Open it on a phone with the cache cleared and watch what arrives before the first screen is readable. If it takes more than a couple of seconds on a normal connection, the page is too heavy.",
            "Look at the images before anything else. A photograph straight from a camera is three megabytes; the same photograph prepared for the web is a fifth of that.",
            "Count the languages you actually maintain. Two good ones beat five half-written ones, and every extra language is another set of pages nobody updates.",
            "Put a price on the first screen if you sell at a price. Hiding it does not create a conversation, it creates a bounce.",
          ],
        },
        { type: "h2", text: "Where we are careful", role: "limits" },
        {
          type: "ul",
          items: [
            "Thirty-two sites is a sample, not a census. We found them by searching, so they are the sites that rank, not a random draw of Moroccan tourism.",
            "Bytes received depend on the connection, the compression the server offers and the images the page chooses for that screen. Another run on another day will differ in the details, not in the shape.",
            "The language count comes from what a site declares in its markup, not from reading every page. A site can declare a language it has not finished.",
            "A price visible before scrolling is a judgement made by looking, not a measurement. Two of us would disagree on one or two sites.",
            "We build websites, so we are not a neutral judge. The method is written down so anyone can repeat it on the same thirty-two, or on their own.",
          ],
        },
        { type: "h2", text: "Sources", role: "sources" },
        {
          type: "ul",
          items: [
            "Our own run of 26 December 2026: thirty-two home pages, bytes and requests as reported by the browser, raw results kept.",
            "The list of sites was built from search results for accommodation and excursions in six Moroccan destinations; no site is named in this note.",
          ],
        },
        {
          type: "p",
          text: "If you want the list of the thirty-two and the numbers behind each one, write to us and we will send them.",
        },
      ],
    },
    fr: {
      chart: {
        title: "Pages d'accueil par poids, sur un écran de téléphone",
        max: 11,
        unit: "sites",
        alt: "Quatre barres comptant les pages d'accueil par poids : onze sous 500 kilo-octets, cinq entre 500 kilo-octets et un mégaoctet, onze entre un et deux mégaoctets, cinq au-dessus de deux mégaoctets.",
        caption: "Trente-deux pages d'accueil, octets reçus sur un écran de 390 par 844, 26 décembre 2026.",
        legendOurs: "Plus d'un mégaoctet",
        legendTheirs: "Moins d'un mégaoctet",
        bars: [
          { label: "moins de 500 Ko", score: 11, ours: false },
          { label: "500 Ko – 1 Mo", score: 5, ours: false },
          { label: "1 – 2 Mo", score: 11, ours: true },
          { label: "plus de 2 Mo", score: 5, ours: true },
        ],
      },
      cover: {
        src: "/blog/plate-census-bars.webp",
        width: 1672,
        height: 941,
        alt: "Trente-deux barres verticales, de la plus légère à gauche à la plus lourde à droite, celles au-dessus d'un mégaoctet en orange et les autres en noir.",
        caption: "Trente-deux sites, du plus léger au plus lourd. La ligne en travers marque la médiane, 951 Ko.",
        note: "26 décembre 2026",
      },
      inline: {
        src: "/blog/plate-census-stack.webp",
        width: 1536,
        height: 1024,
        alt: "Trente-deux feuilles empilées, chacune plus épaisse que celle du dessus, la moitié la plus lourde en orange.",
        caption: "Les mêmes trente-deux, en papier",
        note: "L'épaisseur suit les octets reçus",
      },
      method: "Chaque page d'accueil chargée une fois, sans cache, sur un écran de 390 par 844 ; octets comptés tels que le navigateur les a reçus",
      figures: [
        { label: "Page médiane", value: "951 Ko" },
        { label: "Plus d'un mégaoctet", value: "16 sur 32" },
      ],
      title: "La moitié des sites d'hôtels et de riads que nous avons ouverts envoient plus d'un mégaoctet à un téléphone.",
      description:
        "Nous avons ouvert trente-deux sites d'hôtels, de riads et d'excursions à Marrakech, Fès, Essaouira, Agadir et dans le désert, sur un écran de téléphone, et nous avons compté ce que chacun envoie. La médiane est de 951 Ko. Seize envoient plus d'un mégaoctet, cinq plus de deux, et huit seulement affichent un prix avant de faire défiler.",
      blocks: [
        {
          type: "lead",
          text: "Le visiteur qui consulte ces sites depuis un téléphone, dans un taxi, est le client pour lequel la plupart d'entre eux existent. Nous en avons donc ouvert trente-deux comme ce visiteur le ferait : une page, un écran de téléphone, aucun cache. Nous ne les avons pas notés et nous n'avons pas lancé un test de vitesse qui devine. Nous avons compté les octets réellement reçus par le navigateur, le nombre de requêtes nécessaires, le nombre de langues que chaque site déclare, et si un prix apparaît avant le premier défilement.",
        },
        { type: "h2", text: "La version courte" },
        {
          type: "lead",
          text: "Le site médian envoie 951 Ko à un téléphone. Seize des trente-deux envoient plus d'un mégaoctet, et cinq plus de deux. Le plus lourd envoie 5 408 Ko, cent fois le plus léger, qui en envoie 51.",
        },
        {
          type: "p",
          text: "Le poids n'est pas la vitesse, et cette note ne promet pas des secondes. Elle montre la charge qu'une page impose à un téléphone avant que quoi que ce soit puisse être lu : sur une connexion faible dans la médina, un mégaoctet fait la différence entre une page qui arrive et une page qu'on abandonne.",
        },
        { type: "chart" },
        { type: "h2", text: "Ce que nous avons compté", role: "method" },
        {
          type: "p",
          text: "Trente-deux sites : hôtels, riads et tour-opérateurs trouvés en cherchant un hébergement ou une excursion à Marrakech, Fès, Essaouira, Agadir, Ouarzazate et Merzouga. Une page d'accueil chacun, chargée une fois, sans cache, dans un navigateur de bureau réglé sur un écran de 390 par 844. Pour chacun nous avons relevé les octets reçus, le nombre de requêtes, les langues que le site déclare, et la présence d'un montant en devise dans le texte visible avant défilement.",
        },
        { type: "plate" },
        {
          type: "scores",
          caption: "L'étendue, mesurée",
          rows: [
            { name: "Le site le plus lourd", detail: "5 408 Ko en 108 requêtes, neuf langues déclarées, aucun prix visible.", score: "5 408 Ko" },
            { name: "Le deuxième", detail: "3 120 Ko, une seule langue, aucun prix visible.", score: "3 120 Ko" },
            { name: "Le site médian", detail: "951 Ko en 46 requêtes.", score: "951 Ko" },
            { name: "Un quart d'entre eux", detail: "Moins de 352 Ko.", score: "352 Ko" },
            { name: "Le site le plus léger", detail: "51 Ko en dix requêtes, cinq langues, un prix dès le premier écran.", score: "51 Ko" },
          ],
        },
        {
          type: "scores",
          caption: "Les trente-deux, du plus lourd au plus léger",
          rows: [
            { name: "Site 01", detail: "108 requêtes · prix non visible au premier écran.", score: "5 408 Ko" },
            { name: "Site 02", detail: "80 requêtes · prix non visible au premier écran.", score: "3 120 Ko" },
            { name: "Site 03", detail: "11 requêtes · prix non visible au premier écran.", score: "2 650 Ko" },
            { name: "Site 04", detail: "43 requêtes · prix visible au premier écran.", score: "2 265 Ko" },
            { name: "Site 05", detail: "38 requêtes · prix non visible au premier écran.", score: "2 049 Ko" },
            { name: "Site 06", detail: "49 requêtes · prix visible au premier écran.", score: "2 019 Ko" },
            { name: "Site 07", detail: "68 requêtes · prix non visible au premier écran.", score: "1 906 Ko" },
            { name: "Site 08", detail: "85 requêtes · prix non visible au premier écran.", score: "1 863 Ko" },
            { name: "Site 09", detail: "72 requêtes · prix visible au premier écran.", score: "1 563 Ko" },
            { name: "Site 10", detail: "133 requêtes · prix non visible au premier écran.", score: "1 528 Ko" },
            { name: "Site 11", detail: "15 requêtes · prix non visible au premier écran.", score: "1 488 Ko" },
            { name: "Site 12", detail: "80 requêtes · prix non visible au premier écran.", score: "1 283 Ko" },
            { name: "Site 13", detail: "57 requêtes · prix non visible au premier écran.", score: "1 179 Ko" },
            { name: "Site 14", detail: "122 requêtes · prix non visible au premier écran.", score: "1 074 Ko" },
            { name: "Site 15", detail: "81 requêtes · prix non visible au premier écran.", score: "1 071 Ko" },
            { name: "Site 16", detail: "81 requêtes · prix non visible au premier écran.", score: "1 047 Ko" },
            { name: "Site 17", detail: "36 requêtes · prix visible au premier écran.", score: "855 Ko" },
            { name: "Site 18", detail: "18 requêtes · prix non visible au premier écran.", score: "806 Ko" },
            { name: "Site 19", detail: "11 requêtes · prix non visible au premier écran.", score: "697 Ko" },
            { name: "Site 20", detail: "84 requêtes · prix non visible au premier écran.", score: "685 Ko" },
            { name: "Site 21", detail: "22 requêtes · prix non visible au premier écran.", score: "600 Ko" },
            { name: "Site 22", detail: "25 requêtes · prix visible au premier écran.", score: "433 Ko" },
            { name: "Site 23", detail: "8 requêtes · prix non visible au premier écran.", score: "357 Ko" },
            { name: "Site 24", detail: "22 requêtes · prix non visible au premier écran.", score: "352 Ko" },
            { name: "Site 25", detail: "58 requêtes · prix non visible au premier écran.", score: "307 Ko" },
            { name: "Site 26", detail: "9 requêtes · prix visible au premier écran.", score: "287 Ko" },
            { name: "Site 27", detail: "29 requêtes · prix visible au premier écran.", score: "284 Ko" },
            { name: "Site 28", detail: "8 requêtes · prix non visible au premier écran.", score: "236 Ko" },
            { name: "Site 29", detail: "73 requêtes · prix non visible au premier écran.", score: "132 Ko" },
            { name: "Site 30", detail: "56 requêtes · prix non visible au premier écran.", score: "119 Ko" },
            { name: "Site 31", detail: "12 requêtes · prix non visible au premier écran.", score: "66 Ko" },
            { name: "Site 32", detail: "10 requêtes · prix visible au premier écran.", score: "51 Ko" }
          ],
        },
        { type: "h2", text: "Ce que disent les chiffres" },
        {
          type: "ul",
          items: [
            "La moitié des sites envoient plus d'un mégaoctet à un téléphone, et cinq sur trente-deux plus de deux. Une page d'accueil n'a pas besoin d'un mégaoctet : la page que vous lisez envoie environ 525 Ko, planches de cette note comprises.",
            "Le poids ne part pas dans le texte. Sur les pages ouvertes, les octets sont presque toujours des images et les fichiers qui les accompagnent, ce qui rejoint la note sur une photographie exportée de cinq façons.",
            "Douze des trente-deux n'offrent qu'une seule langue. La médiane en propose trois, et les sites qui en offrent le plus sont ceux qui vendent des excursions à plusieurs marchés. Deux en déclarent plus de trente : du balisage, pas trente traductions achevées.",
            "Huit des trente-deux seulement affichent un prix avant le premier défilement. Un visiteur qui ne voit pas de prix doit écrire pour le connaître, et c'est le moment où la plupart partent.",
            "Les deux sites les plus lourds ne sont pas ceux qui ont le plus de langues ni le meilleur affichage de prix. Le poids est une décision de construction, pas une conséquence de l'ambition.",
          ],
        },
        { type: "h2", text: "Pour vérifier votre propre site" },
        {
          type: "ul",
          items: [
            "Ouvrez-le sur un téléphone avec le cache vidé et regardez ce qui arrive avant que le premier écran soit lisible. Si cela prend plus de deux secondes sur une connexion normale, la page est trop lourde.",
            "Regardez les images avant tout le reste. Une photographie sortie d'un appareil pèse trois mégaoctets ; la même préparée pour le web en pèse un cinquième.",
            "Comptez les langues que vous tenez vraiment. Deux bonnes valent mieux que cinq à moitié écrites, et chaque langue de plus, ce sont des pages que personne ne met à jour.",
            "Affichez un prix dès le premier écran si vous vendez à un prix. Le cacher ne crée pas une conversation, il crée un départ.",
          ],
        },
        { type: "h2", text: "Là où nous restons prudents", role: "limits" },
        {
          type: "ul",
          items: [
            "Trente-deux sites, c'est un échantillon, pas un recensement. Nous les avons trouvés en cherchant : ce sont les sites qui se classent, pas un tirage au hasard du tourisme marocain.",
            "Les octets reçus dépendent de la connexion, de la compression offerte par le serveur et des images que la page choisit pour cet écran. Une autre mesure un autre jour différera dans le détail, pas dans la forme.",
            "Le nombre de langues vient de ce que le site déclare dans son balisage, pas de la lecture de chaque page. Un site peut déclarer une langue qu'il n'a pas finie.",
            "Un prix visible avant défilement est un jugement à l'œil, pas une mesure. Deux personnes seraient en désaccord sur un ou deux sites.",
            "Nous construisons des sites, nous ne sommes donc pas un juge neutre. La méthode est écrite pour que chacun puisse la refaire sur les mêmes trente-deux, ou sur les siens.",
          ],
        },
        { type: "h2", text: "Sources", role: "sources" },
        {
          type: "ul",
          items: [
            "Notre propre relevé du 26 décembre 2026 : trente-deux pages d'accueil, octets et requêtes tels que le navigateur les a rapportés, résultats bruts conservés.",
            "La liste des sites a été construite à partir de résultats de recherche pour un hébergement ou une excursion dans six destinations marocaines ; aucun site n'est nommé dans cette note.",
          ],
        },
        {
          type: "p",
          text: "Si vous voulez la liste des trente-deux et les chiffres derrière chacun, écrivez-nous et nous vous les envoyons.",
        },
      ],
    },
  },

  {
    slug: "one-photo-five-exports",
    published: "2026-12-13",
    minutes: 4,
    en: {
      chart: {
        title: "Seconds before the photo is on screen",
        max: 16.7,
        unit: "s",
        alt: "Bar chart of seconds until the photograph appears. Straight from the camera, 3.1 MB: 16.7 seconds. Resized to 2400 pixels: 4.7 seconds. WebP at 1600 pixels: 2.3 seconds. AVIF at 1600 pixels: 1.7 seconds. AVIF sized for the screen: 1.7 seconds.",
        caption: "Lab Largest Contentful Paint in seconds, one page, Lighthouse mobile, simulated slow 4G, median of three runs, 13 December 2026.",
        legendOurs: "Prepared for the web",
        legendTheirs: "Straight from the camera",
        bars: [
          { label: "3.1 MB photo", score: 16.7, ours: false },
          { label: "781 KB photo", score: 4.7, ours: false },
          { label: "312 KB WebP", score: 2.3, ours: true },
          { label: "168 KB AVIF", score: 1.7, ours: true },
          { label: "AVIF, sized for the screen", score: 1.7, ours: true },
        ],
      },
      cover: {
        src: "/blog/plate-photo-exports.webp",
        width: 1672,
        height: 941,
        alt: "Five copies of the same photograph, each one smaller than the last, lying on a sheet of paper with a steel ruler across them, one frame marked in orange.",
        caption: "One photo, five exports",
        note: "13 December 2026",
      },
      inline: {
        src: "/blog/plate-photo-weight.webp",
        width: 1013,
        height: 1024,
        alt: "Five cards of the same picture standing in a rack, each card thinner than the one before it.",
        caption: "The same picture, five weights",
        note: "Lighthouse mobile · median of three runs",
      },
      method: "Lab LCP: Lighthouse 13.8.0, mobile, simulated slow 4G, one page, median of three runs",
      figures: [
        { label: "Straight from the camera", value: "16.7 s" },
        { label: "Prepared for the web", value: "1.7 s" },
      ],
      title: "Your best photo is 3 MB. Here is what that costs on a phone.",
      description:
        "One courtyard photo, exported five ways, measured on a simulated mid-range phone. Straight from the camera it takes 16.7 seconds to appear; prepared for the web, the same photo takes 1.7. The score moves from 75 to 100 while the wait falls by fifteen seconds, which is how a mid-range score hides a long wait.",
      blocks: [
        {
          type: "lead",
          text: "Most sites that are meant to bring enquiries open on one photograph: a courtyard, a room, a view, a vehicle, a table. We took one such photo, at the size a phone camera produces, exported it five ways, and measured the same page five times on a simulated mid-range phone. Nothing else on the page changed.",
        },
        { type: "h2", text: "The short version" },
        {
          type: "lead",
          text: "Straight from the camera, the photo takes 16.7 seconds to appear. The same photo, exported for the web, appears in 1.7 seconds. Same picture, same page, same connection, fifteen seconds between them.",
        },
        {
          type: "p",
          text: "The performance score hides most of it. With the 3 MB file the page scores 75 out of 100, which the tool's own bands call “needs improvement”. What the number does not say is how long the wait really is: nobody waits seventeen seconds to see a picture of a pool.",
        },
        { type: "chart" },
        { type: "h2", text: "What we did", role: "method" },
        {
          type: "p",
          text: "One page: a heading, two short paragraphs, one photograph. Five copies of that page, identical except for the image. The first uses the file exactly as a phone produces it, 4032 pixels wide. The other four are exports of that same photo at smaller widths and in newer formats. Lighthouse 13.8.0 in mobile mode, simulated slow 4G, three runs per page, the median reported here. The photo is ours, the page is ours, and the raw results are kept.",
        },
        { type: "plate" },
        {
          type: "scores",
          caption: "Each export, measured",
          rows: [
            { name: "Straight from the camera", detail: "4032 px wide, JPEG quality 92, 3,181 KB", score: "16.7 s" },
            { name: "Resized to 2400 px", detail: "JPEG quality 80, 781 KB", score: "4.7 s" },
            { name: "1600 px, WebP", detail: "quality 78, 312 KB", score: "2.3 s" },
            { name: "1600 px, AVIF", detail: "quality 50, 168 KB", score: "1.7 s" },
            { name: "1600 px, WebP, sized for the screen", detail: "640, 1080 and 1600 px files; the phone picked the 1080 one, 181 KB", score: "1.7 s" },
          ],
        },
        { type: "h2", text: "Why the numbers move like that" },
        {
          type: "p",
          text: "A 3 MB photo has to travel down a phone connection before anything appears on the screen, and on a slow connection that travel is most of the wait. Cutting the width to 1600 pixels removes detail a phone screen cannot show anyway. WebP and AVIF then store the same picture in fewer bytes, and the last export adds nothing visual at all: it simply lets the browser pick a smaller file for a smaller screen.",
        },
        { type: "h2", text: "What to ask for on your own site" },
        {
          type: "ul",
          items: [
            "1600 pixels on the long side, for every photo that goes on a page. A phone screen is 390 to 430 pixels wide, so 1600 still covers a high-density screen.",
            "WebP, or AVIF where the host supports it. The same picture, roughly a fifth of the bytes.",
            "Sized for the screen, so a phone downloads the small file instead of the big one.",
            "The photo at the top of the page loads immediately; photos further down wait until the visitor scrolls to them.",
            "Width and height written on every image, so the page does not jump while it loads.",
            "The original file kept somewhere else, for print and for social. The website does not need it.",
          ],
        },
        { type: "h2", text: "Where we are careful", role: "limits" },
        {
          type: "ul",
          items: [
            "These are laboratory numbers on a simulated connection, from one machine, on one day. A real visitor on a good connection will wait less, but the distance between the first row and the last one holds.",
            "Our test page carried almost nothing else, so the photo dominates it. On a busy page the same photo still costs the same seconds; it is simply a smaller share of a longer wait.",
            "The score compresses the difference. 75 and 100 are two numbers on the same scale, but they stand for 16.7 seconds and 1.7 seconds of waiting. A mid-range score can hide a long wait.",
            "We build websites, so we are not a neutral judge. Anyone can repeat this test: same page, same photo, same tool.",
          ],
        },
        { type: "h2", text: "Sources", role: "sources" },
        {
          type: "ul",
          items: [
            "How the Lighthouse performance score is calculated: developer.chrome.com/docs/lighthouse/performance/performance-scoring",
            "Largest Contentful Paint thresholds: web.dev/articles/lcp",
            "Performance score bands (0-49 poor, 50-89 needs improvement, 90-100 good): developer.chrome.com/docs/lighthouse/performance/performance-scoring",
            "Our own measurements of 13 December 2026, raw results kept.",
          ],
        },
        {
          type: "p",
          text: "If you want the five exports and the test page to run yourself, write to us and we will send them.",
        },
      ],
    },
    fr: {
      chart: {
        title: "Secondes avant que la photo apparaisse",
        max: 16.7,
        unit: "s",
        alt: "Graphique du temps avant l'apparition de la photographie. Sortie d'appareil, 3,1 Mo : 16,7 secondes. Redimensionnée à 2400 pixels : 4,7 secondes. WebP à 1600 pixels : 2,3 secondes. AVIF à 1600 pixels : 1,7 seconde. AVIF dimensionné pour l’écran : 1,7 seconde.",
        caption: "Largest Contentful Paint en laboratoire, en secondes, une page, Lighthouse mobile, 4G lente simulée, médiane de trois mesures, 13 décembre 2026.",
        legendOurs: "Préparée pour le web",
        legendTheirs: "Sortie d'appareil",
        bars: [
          { label: "photo 3,1 Mo", score: 16.7, ours: false },
          { label: "photo 781 Ko", score: 4.7, ours: false },
          { label: "312 Ko WebP", score: 2.3, ours: true },
          { label: "168 Ko AVIF", score: 1.7, ours: true },
          { label: "AVIF, dimensionné pour l’écran", score: 1.7, ours: true },
        ],
      },
      cover: {
        src: "/blog/plate-photo-exports.webp",
        width: 1672,
        height: 941,
        alt: "Cinq copies de la même photographie, chacune plus petite que la précédente, posées sur une feuille avec un mètre métallique en travers, un cadre marqué en orange.",
        caption: "Une photo, cinq exports",
        note: "13 décembre 2026",
      },
      inline: {
        src: "/blog/plate-photo-weight.webp",
        width: 1013,
        height: 1024,
        alt: "Cinq fiches de la même image debout dans un râtelier, chacune plus fine que la précédente.",
        caption: "La même image, cinq poids",
        note: "Lighthouse mobile · médiane de trois mesures",
      },
      method: "LCP en laboratoire : Lighthouse 13.8.0, mobile, 4G lente simulée, une page, médiane de trois mesures",
      figures: [
        { label: "Sortie d'appareil", value: "16,7 s" },
        { label: "Préparée pour le web", value: "1,7 s" },
      ],
      title: "Votre plus belle photo pèse 3 Mo. Voici ce que cela coûte sur un téléphone.",
      description:
        "Une photo de cour, exportée de cinq façons, mesurée sur un téléphone milieu de gamme simulé. Sortie d'appareil, elle met 16,7 secondes à apparaître ; préparée pour le web, la même photo met 1,7 seconde. Le score passe de 75 à 100 pendant que l'attente tombe de quinze secondes : voilà comment un score moyen cache une longue attente.",
      blocks: [
        {
          type: "lead",
          text: "La plupart des sites faits pour amener des demandes s'ouvrent sur une photographie : une cour, une chambre, une vue, un véhicule, une table. Nous avons pris une de ces photos, à la taille que produit un téléphone, nous l'avons exportée de cinq façons, et nous avons mesuré cinq fois la même page sur un téléphone milieu de gamme simulé. Rien d'autre sur la page n'a changé.",
        },
        { type: "h2", text: "La version courte" },
        {
          type: "lead",
          text: "Sortie d'appareil, la photo met 16,7 secondes à apparaître. La même photo, exportée pour le web, apparaît en 1,7 seconde. Même image, même page, même connexion : quinze secondes d'écart.",
        },
        {
          type: "p",
          text: "Le score de performance cache l'essentiel. Avec le fichier de 3 Mo, la page marque 75 sur 100, ce que les bandes de l'outil appellent « à améliorer ». Ce que le chiffre ne dit pas, c'est la durée réelle de l'attente : personne n'attend dix-sept secondes pour voir une photo de piscine.",
        },
        { type: "chart" },
        { type: "h2", text: "Ce que nous avons fait", role: "method" },
        {
          type: "p",
          text: "Une page : un titre, deux courts paragraphes, une photographie. Cinq copies de cette page, identiques sauf l'image. La première utilise le fichier tel qu'un téléphone le produit, 4032 pixels de large. Les quatre autres sont des exports de la même photo, à des largeurs plus petites et dans des formats plus récents. Lighthouse 13.8.0 en mode mobile, 4G lente simulée, trois mesures par page, la médiane est celle publiée ici. La photo est la nôtre, la page est la nôtre, et les résultats bruts sont conservés.",
        },
        { type: "plate" },
        {
          type: "scores",
          caption: "Chaque export, mesuré",
          rows: [
            { name: "Sortie d'appareil", detail: "4032 px de large, JPEG qualité 92, 3 181 Ko", score: "16,7 s" },
            { name: "Redimensionnée à 2400 px", detail: "JPEG qualité 80, 781 Ko", score: "4,7 s" },
            { name: "1600 px, WebP", detail: "qualité 78, 312 Ko", score: "2,3 s" },
            { name: "1600 px, AVIF", detail: "qualité 50, 168 Ko", score: "1,7 s" },
            { name: "1600 px, WebP, dimensionné pour l’écran", detail: "fichiers de 640, 1080 et 1600 px ; le téléphone a pris celui de 1080, 181 Ko", score: "1,7 s" },
          ],
        },
        { type: "h2", text: "Pourquoi les chiffres bougent ainsi" },
        {
          type: "p",
          text: "Une photo de 3 Mo doit descendre une connexion mobile avant que quoi que ce soit apparaisse à l'écran, et sur une connexion lente ce trajet fait l'essentiel de l'attente. Réduire la largeur à 1600 pixels enlève des détails qu'un écran de téléphone ne peut pas montrer de toute façon. WebP et AVIF stockent ensuite la même image en moins d'octets, et le dernier export n'ajoute rien de visuel : il laisse simplement le navigateur choisir un fichier plus petit pour un écran plus petit.",
        },
        { type: "h2", text: "Ce qu'il faut demander pour votre site" },
        {
          type: "ul",
          items: [
            "1600 pixels sur le grand côté, pour chaque photo mise en ligne. Un écran de téléphone fait 390 à 430 pixels de large, donc 1600 couvre encore un écran à haute densité.",
            "Du WebP, ou de l'AVIF quand l'hébergeur le permet. La même image, environ un cinquième des octets.",
            "Un dimensionnement pour l'écran, pour qu'un téléphone télécharge le petit fichier et non le gros.",
            "La photo en haut de page se charge tout de suite ; celles du bas attendent que le visiteur descende.",
            "La largeur et la hauteur écrites sur chaque image, pour que la page ne saute pas pendant le chargement.",
            "Le fichier d'origine gardé ailleurs, pour l'impression et les réseaux. Le site n'en a pas besoin.",
          ],
        },
        { type: "h2", text: "Là où nous restons prudents", role: "limits" },
        {
          type: "ul",
          items: [
            "Ce sont des chiffres de laboratoire, sur une connexion simulée, depuis une seule machine, un seul jour. Un vrai visiteur sur une bonne connexion attendra moins, mais l'écart entre la première ligne et la dernière tient.",
            "Notre page de test ne portait presque rien d'autre, donc la photo la domine. Sur une page chargée, la même photo coûte toujours les mêmes secondes ; elle représente simplement une part plus petite d'une attente plus longue.",
            "Le score écrase la différence. 75 et 100 sont deux nombres de la même échelle, mais ils valent 16,7 secondes et 1,7 seconde d'attente. Un score moyen peut cacher une longue attente.",
            "Nous construisons des sites, nous ne sommes donc pas un juge neutre. Chacun peut refaire ce test : même page, même photo, même outil.",
          ],
        },
        { type: "h2", text: "Sources", role: "sources" },
        {
          type: "ul",
          items: [
            "Calcul du score de performance Lighthouse : developer.chrome.com/docs/lighthouse/performance/performance-scoring",
            "Seuils du Largest Contentful Paint : web.dev/articles/lcp",
            "Bandes du score de performance (0-49 faible, 50-89 à améliorer, 90-100 bon) : developer.chrome.com/docs/lighthouse/performance/performance-scoring",
            "Nos propres mesures du 13 décembre 2026, résultats bruts conservés.",
          ],
        },
        {
          type: "p",
          text: "Si vous voulez les cinq exports et la page de test pour refaire la mesure, écrivez-nous et nous vous les envoyons.",
        },
      ],
    },
  },
  {
    slug: "we-tested-our-sites-against-template-sites",
    published: "2026-12-08",
    minutes: 4,
    en: {
      chart: {
        title: "Mobile performance score, out of 100",
        alt: "Bar chart of mobile performance scores out of 100. Our sites: 91, 84, 83 and 73. Template sites: 83, 66 and 53.",
        caption: "Lighthouse mobile performance score, median of three runs, 8 December 2026.",
        legendOurs: "Our sites",
        legendTheirs: "Template sites",
        bars: [
          { label: "Our site 1", score: 91, ours: true },
          { label: "Our site 2", score: 84, ours: true },
          { label: "Our site 3", score: 83, ours: true },
          { label: "Our site 4", score: 73, ours: true },
          { label: "Template A", score: 83, ours: false },
          { label: "Template B", score: 66, ours: false },
          { label: "Template C", score: 53, ours: false },
        ],
      },
      feature: {
        src: "/blog/plate-sheets.webp",
        width: 1672,
        height: 941,
        alt: "Seven sheets of paper on a large surface, one pulled forward and marked in orange.",
        caption: "Seven sites, one bench",
        note: "8 December 2026",
      },
      cover: {
        src: "/blog/plate-calipers.webp",
        width: 1536,
        height: 1024,
        alt: "A phone standing between two measuring calipers, drawn on paper.",
        caption: "The bench: one phone, measured",
        note: "Lighthouse mobile · median of three runs",
      },
      inline: {
        src: "/blog/plate-bench.webp",
        width: 1536,
        height: 1024,
        alt: "A phone lying on a measuring bench beside a stopwatch and three gauges.",
        caption: "One bench, seven home pages",
        note: "8 December 2026",
      },
      method: "Lighthouse 13.7.0, mobile, median of three runs",
      title: "Our sites vs template sites: the real numbers",
      description:
        "Four of our sites and three template sites, tested on a simulated mid-range phone. The gap is real, it is not a clean sweep, and we show where we lose.",
      blocks: [
        {
          type: "lead",
          text: "We say our sites are built from an empty file, not a template, and that this is why they load fast. So we measured it, on four of our own client sites and on three template-built tour sites, and we are showing the numbers including where we lose.",
        },
        { type: "h2", text: "The short version" },
        {
          type: "lead",
          text: "On a simulated mid-range phone, our four sites scored 73 to 91 out of 100 (average 83). Three template-built sites scored 53 to 83 (average 67).",
        },
        {
          type: "p",
          text: "That is a real gap, but it is not a clean sweep. The best template site scored the same as our third-best. The honest claim is this: building from scratch gives you a better chance of a fast site, and a fast site is a choice you still have to keep making.",
        },
        { type: "chart" },
        { type: "h2", text: "How we tested", role: "method" },
        {
          type: "ul",
          items: [
            "Tool: Lighthouse 13.7.0, the open performance test built into Google's tooling, in mobile mode with its standard simulated slow phone and network.",
            "Date: 8 December 2026, home page of each site, three runs per site. We report the middle run.",
            "Our sites: four recent client sites, kept anonymous so no client is named.",
            "Template sites: three tour-company sites we found by searching for tour operators, whose page source shows a standard template setup. We kept them anonymous. A fourth would not load in our test, so we left it out rather than guess.",
            "Score is Lighthouse's 0 to 100 performance score. Main content time is Largest Contentful Paint, where Google calls 2.5 s or less good and over 4.0 s poor. Script blocking is Total Blocking Time: how long the page is stuck and ignores taps.",
          ],
        },
        { type: "plate" },
        {
          type: "scores",
          caption: "Our sites",
          rows: [
            { name: "Our site 1", detail: "Page weight 3.8 MB. Main content at 2.8 s. Script blocking 234 ms.", score: "91" },
            { name: "Our site 2", detail: "Page weight 2.3 MB. Main content at 3.2 s. Script blocking 380 ms.", score: "84" },
            { name: "Our site 3", detail: "Page weight 4.5 MB. Main content at 1.4 s. Script blocking 654 ms.", score: "83" },
            { name: "Our site 4", detail: "Page weight 0.5 MB. Main content at 3.8 s. Script blocking 607 ms.", score: "73" },
          ],
        },
        {
          type: "scores",
          caption: "Template sites",
          rows: [
            { name: "Template site A", detail: "Page weight 0.4 MB. Main content at 3.8 s. Script blocking 77 ms.", score: "83" },
            { name: "Template site B", detail: "Page weight 3.8 MB. Main content at 11.0 s. Script blocking 66 ms.", score: "66" },
            { name: "Template site C", detail: "Page weight 2.2 MB. Main content at 4.4 s. Script blocking 1,734 ms.", score: "53" },
          ],
        },
        { type: "h2", text: "What the numbers say" },
        {
          type: "ul",
          items: [
            "Our worst result (site 4, 73) is below the best template site (83). Starting from scratch does not make a site fast by itself.",
            "The slowest template site shows its main content after 11 seconds, and another blocks the page for 1.7 seconds. That is where a template stack hurts most: many add-ons loaded and nobody removed.",
            "Our weak spots are script blocking time on two sites (about 0.6 s) and heavy images: site 3 weighs 4.5 MB. Those are the first things we look at.",
            "No site had layout jumping (shift of 0.00 on all seven).",
          ],
        },
        { type: "h2", text: "If you are choosing a builder" },
        {
          type: "ul",
          items: [
            "Ask for the Lighthouse mobile score of the builder's own recent sites, not a demo.",
            "Look at page weight first. Over 3 MB on a phone is a warning on any site.",
            "Ask who owns speed after launch. Photos added later by the client are the usual cause of slow-downs.",
          ],
        },
        { type: "h2", text: "Limits, stated plainly", role: "limits" },
        {
          type: "ul",
          items: [
            "Seven sites and one day is a small sample. Scores vary between runs: template site C ranged from 43 to 63 and our site 1 from 90 to 93.",
            "These are lab results from one location with simulated conditions. Real visitors on real phones will differ.",
            "We picked the template sites ourselves from search results. They are not a random sample of the industry.",
            "We build the sites in the first table, so we are not a neutral judge. Anyone can repeat the test with the same tool.",
          ],
        },
        { type: "h2", text: "Sources", role: "sources" },
        {
          type: "ul",
          items: [
            "Lighthouse performance scoring: developer.chrome.com/docs/lighthouse/performance/performance-scoring",
            "Largest Contentful Paint thresholds: web.dev/articles/lcp",
            "Our own test runs, 8 December 2026 (raw results kept).",
          ],
        },
      ],
    },
    fr: {
      chart: {
        title: "Score de performance mobile, sur 100",
        alt: "Graphique en barres des scores de performance mobile sur 100. Nos sites : 91, 84, 83 et 73. Sites sur modèle : 83, 66 et 53.",
        caption: "Score de performance mobile Lighthouse, médiane de trois mesures, 8 décembre 2026.",
        legendOurs: "Nos sites",
        legendTheirs: "Sites sur modèle",
        bars: [
          { label: "Notre site 1", score: 91, ours: true },
          { label: "Notre site 2", score: 84, ours: true },
          { label: "Notre site 3", score: 83, ours: true },
          { label: "Notre site 4", score: 73, ours: true },
          { label: "Modèle A", score: 83, ours: false },
          { label: "Modèle B", score: 66, ours: false },
          { label: "Modèle C", score: 53, ours: false },
        ],
      },
      feature: {
        src: "/blog/plate-sheets.webp",
        width: 1672,
        height: 941,
        alt: "Sept feuilles de papier sur une grande surface, une tirée vers l'avant et marquée en orange.",
        caption: "Sept sites, un banc",
        note: "8 décembre 2026",
      },
      cover: {
        src: "/blog/plate-calipers.webp",
        width: 1536,
        height: 1024,
        alt: "Un téléphone debout entre deux pieds à coulisse, dessiné sur papier.",
        caption: "Le banc : un téléphone, mesuré",
        note: "Lighthouse mobile · médiane de trois mesures",
      },
      inline: {
        src: "/blog/plate-bench.webp",
        width: 1536,
        height: 1024,
        alt: "Un téléphone posé sur un banc de mesure, un chronomètre et trois jauges à côté.",
        caption: "Un banc, sept pages d'accueil",
        note: "8 décembre 2026",
      },
      method: "Lighthouse 13.7.0, mobile, médiane de trois mesures",
      title: "Nos sites face aux sites sur modèle : les chiffres",
      description:
        "Quatre de nos sites et trois sites sur modèle, testés sur un téléphone moyen simulé. L'écart est réel, sans être un sans-faute : nous montrons où nous perdons.",
      blocks: [
        {
          type: "lead",
          text: "Nous disons que nos sites sont construits à partir d'un fichier vide, et non d'un modèle, et que c'est pour cela qu'ils se chargent vite. Nous l'avons donc mesuré, sur quatre de nos sites clients et sur trois sites de voyagistes bâtis sur modèle, et nous montrons les chiffres, y compris là où nous perdons.",
        },
        { type: "h2", text: "En bref" },
        {
          type: "lead",
          text: "Sur un téléphone moyen simulé, nos quatre sites ont obtenu de 73 à 91 sur 100 (moyenne 83). Trois sites sur modèle ont obtenu de 53 à 83 (moyenne 67).",
        },
        {
          type: "p",
          text: "L'écart est réel, mais ce n'est pas un sans-faute. Le meilleur site sur modèle a fait le même score que notre troisième. L'affirmation honnête est la suivante : construire à partir de zéro donne plus de chances d'obtenir un site rapide, et un site rapide reste un choix qu'il faut continuer à faire.",
        },
        { type: "chart" },
        { type: "h2", text: "Comment nous avons testé", role: "method" },
        {
          type: "ul",
          items: [
            "Outil : Lighthouse 13.7.0, le test de performance ouvert intégré aux outils de Google, en mode mobile avec son téléphone et son réseau lents simulés par défaut.",
            "Date : 8 décembre 2026, page d'accueil de chaque site, trois mesures par site. Nous retenons la médiane.",
            "Nos sites : quatre sites clients récents, laissés anonymes afin de ne nommer aucun client.",
            "Sites sur modèle : trois sites de voyagistes trouvés en cherchant des tour-opérateurs, dont le code source montre une configuration standard sur modèle. Nous les avons gardés anonymes. Un quatrième ne se chargeait pas dans notre test, nous l'avons écarté plutôt que de deviner.",
            "Le score est la note de performance de Lighthouse, de 0 à 100. Le temps du contenu principal est le Largest Contentful Paint, que Google juge bon à 2,5 s ou moins et mauvais au-delà de 4,0 s. Le blocage par les scripts est le Total Blocking Time : la durée pendant laquelle la page est figée et ignore les appuis.",
          ],
        },
        { type: "plate" },
        {
          type: "scores",
          caption: "Nos sites",
          rows: [
            { name: "Notre site 1", detail: "Poids de la page 3,8 Mo. Contenu principal à 2,8 s. Blocage des scripts 234 ms.", score: "91" },
            { name: "Notre site 2", detail: "Poids de la page 2,3 Mo. Contenu principal à 3,2 s. Blocage des scripts 380 ms.", score: "84" },
            { name: "Notre site 3", detail: "Poids de la page 4,5 Mo. Contenu principal à 1,4 s. Blocage des scripts 654 ms.", score: "83" },
            { name: "Notre site 4", detail: "Poids de la page 0,5 Mo. Contenu principal à 3,8 s. Blocage des scripts 607 ms.", score: "73" },
          ],
        },
        {
          type: "scores",
          caption: "Sites sur modèle",
          rows: [
            { name: "Site sur modèle A", detail: "Poids de la page 0,4 Mo. Contenu principal à 3,8 s. Blocage des scripts 77 ms.", score: "83" },
            { name: "Site sur modèle B", detail: "Poids de la page 3,8 Mo. Contenu principal à 11,0 s. Blocage des scripts 66 ms.", score: "66" },
            { name: "Site sur modèle C", detail: "Poids de la page 2,2 Mo. Contenu principal à 4,4 s. Blocage des scripts 1 734 ms.", score: "53" },
          ],
        },
        { type: "h2", text: "Ce que disent les chiffres" },
        {
          type: "ul",
          items: [
            "Notre pire résultat (site 4, 73) est inférieur au meilleur site sur modèle (83). Partir de zéro ne suffit pas à rendre un site rapide.",
            "Le site sur modèle le plus lent affiche son contenu principal après 11 secondes, et un autre fige la page pendant 1,7 seconde. C'est là que l'empilement d'un modèle fait le plus de dégâts : beaucoup d'extensions chargées que personne n'a retirées.",
            "Nos points faibles sont le blocage par les scripts sur deux sites (environ 0,6 s) et les images lourdes : le site 3 pèse 4,5 Mo. Ce sont les premiers points que nous regardons.",
            "Aucun site n'a de décalage de mise en page (0,00 sur les sept).",
          ],
        },
        { type: "h2", text: "Si vous choisissez un prestataire" },
        {
          type: "ul",
          items: [
            "Demandez le score Lighthouse mobile des sites récents du prestataire lui-même, pas d'une démo.",
            "Regardez d'abord le poids de la page. Au-delà de 3 Mo sur mobile, c'est un signal d'alerte pour n'importe quel site.",
            "Demandez qui garde la main sur la vitesse après la mise en ligne. Les photos ajoutées plus tard par le client sont la cause habituelle des ralentissements.",
          ],
        },
        { type: "h2", text: "Les limites, dites clairement", role: "limits" },
        {
          type: "ul",
          items: [
            "Sept sites et une journée, c'est un petit échantillon. Les scores varient d'une mesure à l'autre : le site sur modèle C va de 43 à 63 et notre site 1 de 90 à 93.",
            "Ce sont des résultats de laboratoire, depuis un seul lieu, en conditions simulées. De vrais visiteurs sur de vrais téléphones obtiendront autre chose.",
            "Nous avons choisi nous-mêmes les sites sur modèle dans les résultats de recherche. Ce n'est pas un échantillon aléatoire du secteur.",
            "Nous construisons les sites du premier tableau, nous ne sommes donc pas un juge neutre. Chacun peut refaire le test avec le même outil.",
          ],
        },
        { type: "h2", text: "Sources", role: "sources" },
        {
          type: "ul",
          items: [
            "Calcul du score de performance Lighthouse : developer.chrome.com/docs/lighthouse/performance/performance-scoring",
            "Seuils du Largest Contentful Paint : web.dev/articles/lcp",
            "Nos propres mesures du 8 décembre 2026 (résultats bruts conservés).",
          ],
        },
      ],
    },
  },
];

export function getPost(slug: string): Post | undefined {
  return POSTS.find((p) => p.slug === slug);
}
