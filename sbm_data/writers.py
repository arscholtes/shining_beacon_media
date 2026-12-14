"""What a writer agent is handed, and the check its draft passes before a person reads it.

A fact sheet is the only source of facts a writer has: rows from the public record, each with the link to its source.
`check` is plain code and no model. It fails closed: a number, date, name or quotation it cannot find on the sheet is a
problem, even where a person would see it is harmless, and the writer rewrites."""
import datetime
import html
import re
from collections import Counter

MONTHS = ("January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December")
WEEKDAYS = ("Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday")
UNITS = ("zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve", "thirteen",
         "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen")
TENS = ("twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety")
NUMBER_WORDS = {**{word: n for n, word in enumerate(UNITS)}, **{word: 20 + 10 * n for n, word in enumerate(TENS)},
                "hundred": 100, "thousand": 1000, "million": 1_000_000}
# Capitalised words a draft may use without the sheet holding them: the institutions every story is about.
COMMON_NAMES = {"I", "Congress", "House", "Senate", "Representatives", "Constitution", "America", "American", "Americans",
                "United", "States", "Capitol", "Washington", "Republic", "Union", *MONTHS, *WEEKDAYS}

NUMBER = re.compile(r"\d[\d,]*(?:\.\d+)?")
WORD = re.compile(r"[A-Za-z]+(?:[’'][a-z]+)?")
DATE = re.compile(rf"\b({'|'.join(MONTHS)}) (\d{{1,2}})(?:, (\d{{4}}))?")
# Each way a draft can mark words as someone's: double, single, angled and low-high quote marks. A single mark between
# letters is an apostrophe, and one after a plural's s opens nothing.
QUOTED = re.compile(r"""[“"]([^”"]+)[”"]|‘(.+?)’(?![A-Za-z])|(?<![A-Za-z])'(.+?)'(?![A-Za-z])|«([^»]+)»|„([^“”]+)[“”]""")
# The words a draft gives a result in, by which way they say it went.
OUTCOMES = {"carried": ("passed", "passes", "agreed to", "agrees to", "confirmed", "confirms", "adopted", "adopts"),
            "lost": ("failed", "fails", "rejected", "rejects", "defeated", "defeats")}
SENTENCE_END = re.compile(r"(?:[.!?:][”\"’']?[ \t]*|\n\s*|^\s*)$")
SPELLED = re.compile(rf"\b(?:{'|'.join(NUMBER_WORDS)})(?:(?:[ -]| and )(?:{'|'.join(NUMBER_WORDS)}))*\b", re.IGNORECASE | re.ASCII)


def written_date(iso):
    """Returns an ISO date as prose writes it, e.g. 'February 11, 2025'."""
    day = datetime.date.fromisoformat(iso)
    return f"{MONTHS[day.month - 1]} {day.day}, {day.year}"


def fact_sheet(con, vote_id):
    """Returns the fact sheet for one roll call: {"story", "facts": [{"id", "label", "value", "source"}], "people":
    [{"name", "party", "place", "answer"}]}. Values are the source's own words and the record's own totals, and the
    answers counted within each party.

    Raises LookupError for an id the record holds no roll call for."""
    row = con.execute("""
        SELECT ve.question, ve.motion, ve.result, ve.yea, ve.nay, ve.present, ve.not_voting, ve.date, ve.threshold, ve.vote_type,
               ve.roll_number, bd.name, b.identifier, coalesce(b.title, b.short_title),
               CASE WHEN regexp_replace(lower(b.short_title), '[^a-z0-9]', '', 'g') <> regexp_replace(lower(b.title), '[^a-z0-9]', '', 'g')
                    THEN b.short_title END, coalesce(ve.url, s.url), b.summary, b.status_text, b.law_number, b.url
        FROM vote_event ve
        LEFT JOIN body bd ON bd.id = ve.body_id
        LEFT JOIN bill b ON b.id = ve.bill_id
        LEFT JOIN source s ON s.id = ve.source_id
        WHERE ve.id = %s""", (vote_id,)).fetchone()
    if row is None:
        raise LookupError(f"no roll call {vote_id!r} in the record")
    (question, motion, result, yea, nay, present, not_voting, date, threshold, vote_type, roll_number, chamber, bill, bill_title,
     introduced_as, source, summary, status, law_number, bill_page) = row
    labelled = [
        ("question", "The question, in the source's words", question), ("motion", "The motion, in the source's words", motion),
        ("result", "The result, in the source's word", result), ("yea", "Yeas", yea), ("nay", "Nays", nay),
        ("present", "Present", present), ("not_voting", "Not voting", not_voting),
        ("date", "The day of the vote", written_date(date) if date else None), ("weekday", "The weekday of the vote",
                                                                                 WEEKDAYS[datetime.date.fromisoformat(date).weekday()] if date else None),
        ("chamber", "The chamber", chamber), ("roll_number", "The chamber's roll call number", roll_number),
        ("vote_type", "The kind of vote, in the source's words", vote_type), ("threshold", "What was needed", threshold),
        ("bill", "The bill", bill), ("bill_title", "The bill's title", bill_title),
        ("bill_introduced_as", "The name the bill was introduced under, before its title changed", introduced_as),
    ]
    from_the_bill = [
        ("bill_summary", "What the bill does, in the latest official summary on its record", _plain(summary) if summary else None),
        ("bill_status", "Where the bill stands, in its record's words", status), ("law_number", "The public law it became", law_number),
    ]
    people = con.execute("""
        SELECT p.name, t.party, j.name, vp.option
        FROM vote_position vp
        JOIN vote_event ve ON ve.id = vp.vote_event_id
        JOIN person p ON p.id = vp.person_id
        LEFT JOIN LATERAL (
          SELECT t.party, t.jurisdiction_id FROM term t
          WHERE t.person_id = vp.person_id AND t.body_id = ve.body_id AND t.start_date <= ve.date AND ve.date < t.end_date
          ORDER BY t.start_date DESC LIMIT 1
        ) t ON true
        LEFT JOIN jurisdiction j ON j.id = t.jurisdiction_id
        WHERE vp.vote_event_id = %s
        ORDER BY p.name, vp.person_id""", (vote_id,)).fetchall()
    counted = Counter((answer, party) for _, party, _, answer in people if party)
    by_party = [(f"count_{answer}_{party}".lower().replace(" ", "_"), f"Members listed as {party} who answered {answer}", count)
                for (answer, party), count in sorted(counted.items())]
    facts = [(*fact, source) for fact in labelled + by_party] + [(*fact, bill_page) for fact in from_the_bill]
    return {
        "story": {"kind": "roll_call", "id": vote_id},
        "facts": [{"id": key, "label": label, "value": value, "source": link} for key, label, value, link in facts if value is not None],
        "people": [{"name": name, "party": party, "place": place, "answer": answer} for name, party, place, answer in people],
    }


def _plain(markup):
    """Returns a summary's text without its tags, as one line."""
    return " ".join(html.unescape(re.sub(r"<[^>]+>", " ", markup)).split())


def _sheet_text(sheet):
    """Returns every word and figure the sheet holds, as one text."""
    facts = [str(fact["value"]) for fact in sheet["facts"]]
    people = [str(value) for person in sheet["people"] for value in person.values() if value is not None]
    return "\n".join(facts + people)


def _numbers(text):
    """Returns the numbers a text states in figures, as a set of strings without commas."""
    return {found.replace(",", "") for found in NUMBER.findall(text)}


def _spelled_numbers(text):
    """Yields (the words, the number they spell) for each number a text writes out, e.g. ("two hundred eighteen", 218)."""
    for found in SPELLED.finditer(text):
        total = part = 0
        for word in re.findall(r"[a-z]+", found.group().lower()):
            if word == "and":
                continue
            value = NUMBER_WORDS[word]
            if value == 100:
                part = max(part, 1) * 100
            elif value > 100:
                total, part = total + max(part, 1) * value, 0
            else:
                part += value
        yield found.group(), total + part


def _capitalised_runs(text):
    """Yields each run of capitalised words that reads as a name: (the run's words, whether it opens a sentence)."""
    run, opens, last_end = [], False, 0
    for found in WORD.finditer(text):
        word, between = found.group(), text[last_end:found.start()]
        # A full stop joins two words of a name only after an initial, as in "Neal P. Dunn"; after a word it ends the sentence.
        joined = run and (between == " " or (between in (".", ". ") and len(run[-1]) == 1))
        if word[0].isupper() and (joined or not run):
            if not run:
                opens = bool(SENTENCE_END.search(text[:found.start()]))
            run.append(word)
        else:
            if run:
                yield run, opens
            run, opens = ([word], bool(SENTENCE_END.search(text[:found.start()]))) if word[0].isupper() else ([], False)
        last_end = found.end()
    if run:
        yield run, opens


def check(draft, sheet):
    """Returns the problems that keep a draft from a person's desk, as sentences; an empty list passes it.

    A draft is {"headline", "summary", "body", "sources": [{"says", "fact"}]}; any other key is ignored, so a rewrite
    is checked exactly as a first draft is."""
    empty = [f"The draft has no {part}." for part in ("headline", "summary", "body") if not str(draft.get(part) or "").strip()]
    if empty:
        return empty
    if not draft.get("sources"):
        return ["The draft has no source list."]
    held = _sheet_text(sheet)
    fact_ids = {fact["id"] for fact in sheet["facts"]}
    text = "\n".join(str(draft.get(part, "")) for part in ("headline", "summary", "body"))
    problems = [f"The source list points at {line.get('fact')!r}, which is not a fact on the sheet."
                for line in draft["sources"] if line.get("fact") not in fact_ids]

    dates = {(month, day): year for month, day, year in DATE.findall(held)}
    for month, day, year in DATE.findall(text):
        if (month, day) not in dates or (year and year != dates[(month, day)]):
            problems.append(f"The date {month} {day}{', ' + year if year else ''} is not on the fact sheet.")

    # A district's number belongs to its district: "IN-7" on the sheet does not put a 7 there for any other use.
    places = sorted({person["place"] for person in sheet["people"] if person["place"]}, key=len, reverse=True)
    counted = re.sub("|".join(map(re.escape, places)), " ", text) if places else text
    held_numbers = _numbers("\n".join(str(fact["value"]) for fact in sheet["facts"]))
    for number in sorted(_numbers(counted) - held_numbers):
        problems.append(f"The number {number} is not on the fact sheet.")
    for words, number in _spelled_numbers(text):
        if str(number) not in held_numbers:
            problems.append(f"The number {words.lower()} is not on the fact sheet.")

    result = next((str(fact["value"]) for fact in sheet["facts"] if fact["id"] == "result"), "")
    went = next((way for way, words in OUTCOMES.items() if any(word in result.lower() for word in words)), None)
    for way, words in OUTCOMES.items():
        for word in words:
            if went and way != went and word not in held.lower() and re.search(rf"\b{word}\b", text, re.IGNORECASE):
                problems.append(f"The draft says “{word}”, and the record's result is “{result}”.")

    held_words = set(WORD.findall(held)) | {person["party"] + "s" for person in sheet["people"] if person["party"]}
    for run, opens in _capitalised_runs(text):
        # A sentence's first word is capitalised whatever it is, so it alone is never taken for a name.
        named = run[1:] if opens and run[0] not in held_words else run
        owners = [re.sub(r"[’']s$", "", word) for word in named]
        if any(word not in held_words and word not in COMMON_NAMES for word in owners):
            problems.append(f"The name {' '.join(named)} is not on the fact sheet.")

    for quoted in ("".join(groups) for groups in QUOTED.findall(text)):
        if quoted.strip(" ,.") not in held:
            problems.append(f"The quotation “{quoted}” is not on the fact sheet.")
    return list(dict.fromkeys(problems))
