/** The founding text a page closes on. */
export function Epigraph({ cite, text, gloss }: { cite: string; text: string; gloss: string }) {
  return (
    <figure className="epigraph">
      <figcaption className="eyebrow gold">{cite}</figcaption>
      <blockquote><p>{text}</p></blockquote>
      <p className="small">{gloss}</p>
    </figure>
  );
}
