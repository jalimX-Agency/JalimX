/**
 * The service as an assembly drawing.
 *
 * One figure, six numbered parts, each part carrying the promise and the line
 * that explains it. It reads as a specification rather than a brochure: the
 * grid is drawn in hairlines and dashed rules, the numbers are mono, and the
 * frame says what it is ("Fig. 01", "Sheet 1 of 1").
 *
 * The parts are the dashboard's "what the work includes" copy, so the figure
 * never claims anything the rest of the site does not already say. On a phone
 * each part becomes a row with the number in a gutter, so six parts still read
 * as six things rather than one long list.
 */

type Item = { term: string; note: string };

type Props = {
  items: Item[];
  labels: { title: string; parts: string; foot: string; sheet: string };
};

export function ServiceFigure({ items, labels }: Props) {
  return (
    <figure className="svc-figure">
      <div className="svc-figure-head">
        <h2>{labels.title}</h2>
        <span>{labels.parts}</span>
      </div>

      <div className="svc-parts">
        {items.map((item, index) => (
          <div key={item.term} className="svc-part">
            <span className="svc-part-no">{String(index + 1).padStart(2, "0")}</span>
            <h3>{item.term}</h3>
            <p>{item.note}</p>
          </div>
        ))}
      </div>

      <div className="svc-figure-foot">
        <span>{labels.foot}</span>
        <span>{labels.sheet}</span>
      </div>
    </figure>
  );
}
