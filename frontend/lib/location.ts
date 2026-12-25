/**
 * The studio's address, with the country said in the page's own language.
 *
 * The dashboard stores one string — "Marrakech, Morocco" — because it is one
 * fact. The country is the part that has to be translated, so it comes from
 * the messages and the string itself supplies the city. Anything without a
 * comma is left exactly as it was stored.
 */
export function placeLabel(location: string, country: string): string {
  const cut = location.lastIndexOf(",");

  if (cut === -1) return location;

  return `${location.slice(0, cut).trim()}, ${country}`;
}
