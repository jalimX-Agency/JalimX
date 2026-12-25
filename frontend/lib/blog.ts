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
