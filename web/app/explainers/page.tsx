import { Epigraph } from "../../components/Epigraph.tsx";
import { SampleTag } from "../../components/SampleTag.tsx";
import { StepDiagram } from "../../components/StepDiagram.tsx";
import { glossaryByLetter } from "../../lib/explainers.ts";
import { DIAGRAMS, GLOSSARY, LESSONS, TOPICS } from "../../lib/sample/explainers.ts";
import styles from "./explainers.module.css";

/** The Explainers, built to the Explainers design board: a short course, two diagrams, topics and a glossary. The copy is a draft
 * until an editor writes and reviews it, so every part carries the SAMPLE tag; each links to the page it explains. */
export default function ExplainersPage() {
  const letters = glossaryByLetter(GLOSSARY);
  return (
    <div className={`wide ${styles.page}`}>
      <header>
        <span className="eyebrow blue">Civics</span>
        <h1>How it actually works</h1>
        <p className="lead">Start with the course, or look up one word. Each lesson ends on the page of the site that shows the real thing.</p>
      </header>

      <section aria-labelledby="course-h" className="member-section">
        <div className="section-head"><h2 id="course-h">From idea to law, in one evening</h2><SampleTag /></div>
        <p className="small">Legislature 101 · {LESSONS.length} lessons. The lessons are drafts until an editor writes them.</p>
        <ol className={styles.lessons}>
          {LESSONS.map((l, i) => (
            <li key={l.title}><a href={l.href} className={styles.card}><span className="eyebrow">Lesson {i + 1}</span><strong>{l.title}</strong><span>{l.dek}</span></a></li>
          ))}
        </ol>
      </section>

      <section aria-labelledby="see-h" className="member-section">
        <div className="section-head"><h2 id="see-h">See it happen</h2><SampleTag /></div>
        <p className="small">Draft diagrams, until an editor reviews them. Both come from Article I, Section 7: <a href="https://www.archives.gov/founding-docs/constitution-transcript" rel="noreferrer">the Constitution, in the National Archives transcription ↗</a></p>
        <div className={styles.diagrams}>{DIAGRAMS.map((d) => <StepDiagram key={d.id} diagram={d} />)}</div>
      </section>

      <section aria-labelledby="topics-h" className="member-section">
        <div className="section-head"><h2 id="topics-h">By topic</h2><SampleTag /></div>
        <ul className={styles.lessons}>
          {TOPICS.map((t) => <li key={t.title}><a href={t.href} className={styles.card}><strong>{t.title}</strong><span>{t.dek}</span></a></li>)}
        </ul>
      </section>

      <section aria-labelledby="gl-h" className="member-section">
        <div className="section-head"><h2 id="gl-h">Glossary</h2><SampleTag /></div>
        <p className="small">Draft definitions, until an editor reviews them.</p>
        <nav aria-label="Glossary letters" className={styles.letters}>{letters.map((g) => <a key={g.letter} href={`#letter-${g.letter}`}>{g.letter}</a>)}</nav>
        <div className={styles.glossary}>
          {letters.map((g) => (
            <div key={g.letter} id={`letter-${g.letter}`}>
              <h3>{g.letter}</h3>
              <dl>{g.entries.map((e) => (
                <div key={e.term} style={{ display: "contents" }}>
                  <dt>{e.href ? <a href={e.href}>{e.term}</a> : e.term}</dt><dd>{e.text}</dd>
                </div>
              ))}</dl>
            </div>
          ))}
        </div>
      </section>

      <Epigraph cite="U.S. Constitution · The Preamble"
        text="We the People of the United States, in Order to form a more perfect Union, establish Justice, insure domestic Tranquility, provide for the common defence, promote the general Welfare, and secure the Blessings of Liberty to ourselves and our Posterity, do ordain and establish this Constitution for the United States of America."
        gloss="Every lesson here is about how that sentence is carried out." />
    </div>
  );
}
