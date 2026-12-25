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
  chart: { title: string; alt: string; caption: string; legendOurs: string; legendTheirs: string; bars: Bar[] };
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
