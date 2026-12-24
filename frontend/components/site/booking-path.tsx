/**
 * The path a guest takes, drawn as one line with six stops.
 *
 * The page's subject is not the studio, it is the route between a search and a
 * booked night, and a route is what this draws: a hairline running through six
 * numbered stops. Each stop is a link to the section that explains it, so the
 * figure doubles as the page's table of contents.
 *
 * Same paper as the rest of the site — hairlines, dashed rules, mono numbers,
 * a frame that says what it is — but its own shape, so this page is not a
 * second service page. On a phone the line turns vertical and each stop
 * becomes a row.
 */

type Stop = { name: string; line: string };

type Props = {
  stops: Stop[];
  labels: {
    title: string;
    count: string;
    foot: string;
    sheet: string;
    legend: string;
  };
};

export function BookingPath({ stops, labels }: Props) {
  return (
    <figure className="path-figure">
      <div className="path-figure-head">
        <h2>{labels.title}</h2>
        <span>{labels.count}</span>
      </div>

      <ol className="path-track">
        {stops.map((stop, index) => {
          const no = String(index + 1).padStart(2, "0");
          return (
            <li key={stop.name} className="path-stop">
              <a href={`#stop-${no}`} className="path-stop-link">
                <span className="path-dot" aria-hidden="true" />
                <span className="path-no">{no}</span>
                <span className="path-name">{stop.name}</span>
                <span className="path-line">{stop.line}</span>
              </a>
            </li>
          );
        })}
      </ol>

      <div className="path-figure-foot">
        <span>{labels.foot}</span>
        <span>{labels.legend}</span>
        <span>{labels.sheet}</span>
      </div>
    </figure>
  );
}
