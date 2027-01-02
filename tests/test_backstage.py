"""Backstage: a day's strip is checked, stored, approved under a name, and only then shown."""
import copy
import json
import subprocess
import sys
from pathlib import Path

import pytest

from sbm_data import backstage

ROOT = Path(__file__).resolve().parent.parent
STRIP = {
    "date": "2026-11-02", "show": "yea-or-nay", "time": "9:59 a.m.", "today": "The House meets at 10 a.m.",
    "facts": [{"says": "The House meets at 10 a.m.", "from": "/floor"}],
    "lines": [
        {"who": "dot", "says": "In ten, nine, eight—"},
        {"who": "mags", "says": "Dot, the door is open. They can hear you."},
        {"who": "walt", "does": "Walt crosses with a cable. Everyone watches him go."},
        {"who": "becs", "says": "For the record, that is the third time today."},
        {"who": "dot", "says": "—two. (mouths “one”)"},
    ],
}


def strip(**changes):
    return {**copy.deepcopy(STRIP), **changes}


def week(*strips):
    return {"writer": "backstage", "strips": list(strips)}


def saying(text, who="mags"):
    """A strip whose second line is `text`."""
    changed = strip()
    changed["lines"][1] = {"who": who, "says": text}
    return changed


# What the check refuses


def test_a_clean_strip_passes():
    assert backstage.check(strip()) == []


@pytest.mark.parametrize("changes, said", [
    ({"date": "Nov 2"}, "date"),
    ({"show": "the-late-show"}, "the-late-show"),
    ({"today": ""}, "today"),
    ({"lines": STRIP["lines"][:4]}, "4 lines"),
    ({"lines": STRIP["lines"] * 2}, "10 lines"),
    ({"facts": [{"says": "The House meets at 10 a.m."}]}, "from"),
])
def test_a_strip_out_of_shape_is_refused_and_says_why(changes, said):
    problems = backstage.check(strip(**changes))
    assert len(problems) == 1 and said in problems[0]


def test_a_fact_comes_from_a_page_of_the_site_or_an_official_source_off_it():
    for source in ("/floor", "https://constitution.congress.gov/constitution/amendment-20/", "https://clerk.house.gov/"):
        assert backstage.check(strip(facts=[{"says": "The House meets at noon.", "from": source}])) == [], source
    for source in ("https://en.wikipedia.org/wiki/House", "http://clerk.house.gov/", "https://congress.gov.example.com/", "the Clerk", "//evil.example", "/\\evil.example"):
        assert "from" in backstage.check(strip(facts=[{"says": "The House meets at noon.", "from": source}]))[0], source


def test_only_the_cast_may_speak_and_a_line_must_fit_its_bubble():
    assert "bob" in backstage.check(saying("Hello.", who="bob"))[0]
    assert "160" in backstage.check(saying("word " * 40))[0]
    both = strip()
    both["lines"][0] = {"who": "dot", "says": "Ten.", "does": "Dot points."}
    assert "says or does" in backstage.check(both)[0]


@pytest.mark.parametrize("text", ["It feels like a war in here.", "That lamp is dead.", "Somebody call the police, a crime!", "He is so stupid."])
def test_a_strip_that_touches_the_off_limits_list_is_refused(text):
    assert "off limits" in backstage.check(saying(text))[0]


@pytest.mark.parametrize("text", ["The Republicans are late.", "Ask a Democrat.", "How conservative of you."])
def test_a_strip_that_names_a_party_is_refused(text):
    assert "party" in backstage.check(saying(text))[0]


def test_every_shot_is_cinema_and_a_deadline_is_not_a_death():
    for text in ("Every shot is cinema.", "The deadline moved. So did the boom.", "Award that lamp a medal."):
        assert backstage.check(saying(text)) == [], text


def test_a_real_name_is_refused_unless_the_days_facts_give_it():
    named = saying("Somebody tell Jane Placeholder the lights are on.")
    assert "Jane Placeholder" in backstage.check(named)[0]
    named["facts"].append({"says": "Jane Placeholder presides today.", "from": "/floor"})
    assert backstage.check(named) == []


def test_the_crews_own_names_rooms_and_days_are_not_real_names():
    for text in ("Rigby, it’s Friday. In January we rehearse.", "Meet me under the dome, says Operation Gavel, tab one.",
                 "The Speaker is elected first, so the Clerk presides.", "I hate that I’ve said it.",
                 "…That is exactly it. …Has it always been on?", "(two rungs up) It's Friday. (panning) And here, the boom.", "In ten, nine— Then we go."):
        assert backstage.check(saying(text)) == [], text


# Who a line is said to, how the others take it, and a line cut off

TALK = strip(lines=[
    {"who": "dot", "says": "In ten, nine, eight—", "to": "mags", "cut": True},
    {"who": "mags", "says": "Dot, the door is open. They can hear you.", "to": "dot", "reacts": [{"who": "walt", "how": "freezes"}]},
    {"who": "walt", "does": "Walt crosses with a cable, very slowly."},
    {"who": "becs", "says": "For the record, that is the third time today.", "reacts": [{"who": "dot", "how": "sighs"}, {"who": "mags", "how": "laughs"}]},
    {"who": "dot", "says": "—two.", "to": "becs"},
])


def talk(n, **changes):
    """TALK with line n's fields changed; a field set to None is taken out."""
    changed = copy.deepcopy(TALK)
    changed["lines"][n] = {key: value for key, value in {**changed["lines"][n], **changes}.items() if value is not None}
    return changed


def test_a_line_may_say_who_it_is_said_to_how_the_others_take_it_and_that_it_is_cut_off():
    assert backstage.check(TALK) == []


def test_every_reaction_the_check_takes_is_one_the_player_can_draw():
    drawn = json.loads((ROOT / "web" / "lib" / "reactions.json").read_text())
    assert drawn == ["looks at", "nods", "shakes head", "freezes", "turns away", "laughs", "sighs", "points"]
    for how in drawn:
        assert backstage.check(talk(1, reacts=[{"who": "walt", "how": how}])) == [], how


@pytest.mark.parametrize("to, said", [("june", "june is not in this strip"), ("bob", "bob is not in this strip"), ("mags", "to themselves")])
def test_a_line_is_said_to_someone_else_in_the_strip(to, said):
    assert said in " ".join(backstage.check(talk(1, to=to)))


@pytest.mark.parametrize("reacts, said", [
    ([{"who": "walt", "how": "winks"}], "winks is not a reaction"),
    ([{"who": "june", "how": "nods"}], "june is not in this strip"),
    ([{"who": "mags", "how": "nods"}], "their own line"),
    ([{"who": "walt", "how": "nods"}, {"who": "dot", "how": "sighs"}, {"who": "becs", "how": "points"}], "at most 2"),
    ("nods", "a list of who reacts and how"),
    ([{"who": "walt"}], "a list of who reacts and how"),
])
def test_a_reaction_is_one_on_the_list_by_someone_else_in_the_strip(reacts, said):
    assert said in " ".join(backstage.check(talk(1, reacts=reacts)))


def test_a_cut_line_is_said_ends_on_a_dash_and_has_a_line_after_it():
    assert "ends on “—”" in " ".join(backstage.check(talk(0, says="In ten, nine, eight.")))
    assert "the last line" in " ".join(backstage.check(talk(4, cut=True, says="—two—")))
    assert "cut" in " ".join(backstage.check(talk(2, cut=True)))
    assert backstage.check(talk(0, cut=None)) == []


def test_the_collectors_image_carries_the_reactions_the_check_reads():
    assert "web/lib/reactions.json" in (ROOT / "Dockerfile.production").read_text()
    ignored = (ROOT / ".dockerignore").read_text().splitlines()
    assert ignored.index("!web/lib/reactions.json") > ignored.index("web")


# Storing, approving and withdrawing


def shown(con, day):
    return con.execute("SELECT approved_by FROM backstage_strip WHERE strip_date = %s", (day,)).fetchone()


def test_a_week_is_stored_unapproved_with_its_draft_kept_whole(con):
    assert backstage.store(con, week(strip(), strip(date="2026-11-03"))) == ["2026-11-02", "2026-11-03"]
    assert shown(con, "2026-11-02") == (None,)
    row = con.execute("SELECT show_id, clock, today, lines, facts, writer FROM backstage_strip WHERE strip_date = '2026-11-02'").fetchone()
    assert row == ("yea-or-nay", "9:59 a.m.", "The House meets at 10 a.m.", STRIP["lines"], STRIP["facts"], "backstage")


def test_one_bad_strip_keeps_the_whole_week_out(con):
    with pytest.raises(backstage.Refused) as refused:
        backstage.store(con, week(strip(), strip(date="2026-11-03", show="the-late-show")))
    assert refused.value.problems == ["2026-11-03: the-late-show is not one of the seven shows."]
    assert con.execute("SELECT count(*) FROM backstage_strip").fetchone() == (0,)


def test_two_strips_for_one_day_are_refused(con):
    with pytest.raises(backstage.Refused, match="2026-11-02"):
        backstage.store(con, week(strip(), strip()))


def test_a_draft_can_be_stored_again_but_an_approved_strip_cannot(con):
    backstage.store(con, week(strip()))
    backstage.store(con, week(strip(today="The House meets at noon.")))
    assert con.execute("SELECT today FROM backstage_strip").fetchall() == [("The House meets at noon.",)]
    backstage.approve(con, "2026-11-02", "An Editor")
    with pytest.raises(ValueError, match="approved by An Editor"):
        backstage.store(con, week(strip()))


def test_approving_takes_the_week_from_its_monday_under_a_name(con):
    backstage.store(con, week(strip(), strip(date="2026-11-08"), strip(date="2026-11-09")))
    assert backstage.approve(con, "2026-11-02", "An Editor") == ["2026-11-02", "2026-11-08"]
    assert shown(con, "2026-11-08") == ("An Editor",) and shown(con, "2026-11-09") == (None,)
    with pytest.raises(ValueError, match="named editor"):
        backstage.approve(con, "2026-11-09", "")
    with pytest.raises(ValueError, match="Monday"):
        backstage.approve(con, "2026-11-10", "An Editor")
    with pytest.raises(LookupError, match="2026-11-16"):
        backstage.approve(con, "2026-11-16", "An Editor")


def test_a_strip_can_be_withdrawn_and_then_waits_for_approval_again(con):
    backstage.store(con, week(strip()))
    backstage.approve(con, "2026-11-02", "An Editor")
    backstage.withdraw(con, "2026-11-02")
    assert shown(con, "2026-11-02") == (None,)
    with pytest.raises(LookupError, match="2026-11-05"):
        backstage.withdraw(con, "2026-11-05")


# Every show, every week


WEEK_DAYS = [f"2026-11-{day:02}" for day in range(2, 9)]


def whole_week(shows=backstage.SHOWS, **more):
    """A week file with a strip for each day, in the studios given, and anything else a week file may say."""
    return {**week(*[strip(date=day, show=show) for day, show in zip(WEEK_DAYS, shows)]), **more}


WITHOUT_AMONG_NATIONS = ["so-ordered" if show == "among-nations" else show for show in backstage.SHOWS]


def test_a_whole_week_has_a_strip_in_every_studio():
    assert backstage.problems_in(whole_week()) == []
    (problem,) = backstage.problems_in(whole_week(WITHOUT_AMONG_NATIONS))
    assert "among-nations" in problem and "sits_out" in problem


def test_a_show_may_sit_a_week_out_when_the_week_says_why():
    assert backstage.problems_in(whole_week(WITHOUT_AMONG_NATIONS, sits_out={"among-nations": "It is covering a strike this week."})) == []
    for sits_out, said in (({"among-nations": ""}, "why"), ({"among-nations": "A strike.", "the-late-show": "A strike."}, "the-late-show"),
                           ({"among-nations": "A strike.", "so-ordered": "A death."}, "so-ordered")):
        assert any(said in problem for problem in backstage.problems_in(whole_week(WITHOUT_AMONG_NATIONS, sits_out=sits_out))), said


def test_a_few_days_are_not_held_to_every_show():
    assert backstage.problems_in(week(strip(), strip(date="2026-11-03"))) == []


# The story so far


WORDS = "Dot has counted down to the same rehearsal for six days. Nobody has seen who keeps changing the clock."


def test_the_story_so_far_passes_the_same_check_as_a_line():
    assert backstage.problems_in({**week(strip()), "so_far": {"yea-or-nay": WORDS}}) == []
    for words, said in (("The Republicans left early.", "party"), ("It feels like a war in here.", "off limits"), ("Jane Placeholder came by.", "Jane Placeholder"),
                        ("", "empty"), ("word " * 100, "400")):
        problems = backstage.problems_in({**week(strip()), "so_far": {"yea-or-nay": words}})
        assert any(said in problem for problem in problems) and all("yea-or-nay" in problem for problem in problems), said
    assert "the-late-show" in backstage.problems_in({**week(strip()), "so_far": {"the-late-show": WORDS}})[0]


def test_the_story_so_far_belongs_to_one_week():
    assert "one week" in backstage.problems_in({**week(strip(), strip(date="2026-11-09")), "so_far": {"yea-or-nay": WORDS}})[0]


def test_the_words_are_stored_and_approved_with_their_week(con):
    backstage.store(con, {**week(strip(date="2026-11-04")), "so_far": {"yea-or-nay": WORDS}})
    assert backstage.so_far(con, "2026-11-02") == [("yea-or-nay", WORDS, None)]
    backstage.approve(con, "2026-11-02", "An Editor")
    assert backstage.so_far(con, "2026-11-02") == [("yea-or-nay", WORDS, "An Editor")]


def test_approved_words_are_withdrawn_before_they_are_replaced(con):
    file = {**week(strip()), "so_far": {"yea-or-nay": WORDS}}
    backstage.store(con, file)
    backstage.store(con, {**file, "so_far": {"yea-or-nay": "A shorter story."}})
    assert backstage.so_far(con, "2026-11-02")[0][1] == "A shorter story."
    backstage.approve(con, "2026-11-02", "An Editor")
    with pytest.raises(ValueError, match="approved by An Editor"):
        backstage.store(con, {**week(strip(date="2026-11-03")), "so_far": {"yea-or-nay": WORDS}})
    con.rollback()
    assert shown(con, "2026-11-03") is None
    backstage.withdraw_so_far(con, "2026-11-02", "yea-or-nay")
    assert backstage.so_far(con, "2026-11-02")[0][2] is None
    with pytest.raises(LookupError, match="so-ordered"):
        backstage.withdraw_so_far(con, "2026-11-02", "so-ordered")


def test_words_alone_can_be_approved(con):
    backstage.store(con, {**week(strip()), "so_far": {"yea-or-nay": WORDS}})
    backstage.approve(con, "2026-11-02", "An Editor")
    backstage.withdraw_so_far(con, "2026-11-02", "yea-or-nay")
    assert backstage.approve(con, "2026-11-02", "Another Editor") == []
    assert backstage.so_far(con, "2026-11-02") == [("yea-or-nay", WORDS, "Another Editor")]


# A skit's video


# ── a day that posts by itself ─────────────────────────────────────────────

def test_one_day_can_post_by_itself_and_says_no_person_approved_it(con):
    backstage.store(con, week(strip(date="2026-11-02"), strip(date="2026-11-03")))
    backstage.post(con, "2026-11-03")
    assert shown(con, "2026-11-03") == ("published automatically",)
    assert shown(con, "2026-11-02") == (None,)


def test_only_a_stored_draft_can_post_by_itself(con):
    with pytest.raises(LookupError, match="no draft waits for 2026-11-04"):
        backstage.post(con, "2026-11-04")
    backstage.store(con, week(strip(date="2026-11-02")))
    backstage.approve(con, "2026-11-02", "An Editor")
    with pytest.raises(LookupError, match="no draft waits for 2026-11-02"):
        backstage.post(con, "2026-11-02")
    assert shown(con, "2026-11-02") == ("An Editor",)


def test_a_day_a_person_stopped_never_posts_by_itself(con):
    backstage.store(con, week(strip(date="2026-11-03")))
    backstage.withdraw(con, "2026-11-03")
    with pytest.raises(ValueError, match="2026-11-03 was stopped"):
        backstage.post(con, "2026-11-03")
    assert shown(con, "2026-11-03") == (None,)
    backstage.store(con, week(strip(date="2026-11-03", today="Another draft.")))
    with pytest.raises(ValueError, match="2026-11-03 was stopped"):
        backstage.post(con, "2026-11-03")


def test_a_strip_taken_off_after_it_posted_stays_off(con):
    backstage.store(con, week(strip(date="2026-11-03")))
    backstage.post(con, "2026-11-03")
    backstage.withdraw(con, "2026-11-03")
    with pytest.raises(ValueError, match="2026-11-03 was stopped"):
        backstage.post(con, "2026-11-03")


def test_a_person_can_still_approve_a_day_they_stopped(con):
    backstage.store(con, week(strip(date="2026-11-03")))
    backstage.withdraw(con, "2026-11-03")
    assert backstage.approve(con, "2026-11-02", "An Editor") == ["2026-11-03"]
    assert shown(con, "2026-11-03") == ("An Editor",)


def test_the_command_stops_a_day_before_it_posts(tmp_path, con, database_url):
    path = tmp_path / "day.json"
    path.write_text(json.dumps(week(strip(date="2026-11-03"))))
    env = {"SBM_DATABASE_URL": database_url}
    run("store", str(path), **env)
    assert run("withdraw", "2026-11-03", **env).stdout == "2026-11-03 is off the site, and won't post by itself\n"
    done = run("post", "2026-11-03", **env)
    assert done.returncode == 1 and "was stopped" in done.stderr
    assert run("list", **env).stdout == "2026-11-03  yea-or-nay  |  stopped\n"


def test_the_command_posts_one_day(tmp_path, con, database_url):
    path = tmp_path / "day.json"
    path.write_text(json.dumps(week(strip(date="2026-11-03"))))
    env = {"SBM_DATABASE_URL": database_url}
    run("store", str(path), **env)
    assert run("post", "2026-11-03", **env).stdout == "2026-11-03 posts by itself\n"
    assert run("list", **env).stdout == "2026-11-03  yea-or-nay  |  published automatically\n"


def video_of(con, day):
    return con.execute("SELECT youtube_id FROM backstage_strip WHERE strip_date = %s", (day,)).fetchone()[0]


def test_an_approved_strip_can_be_given_its_video_and_a_draft_cannot(con):
    backstage.store(con, week(strip()))
    with pytest.raises(LookupError, match="2026-11-02"):
        backstage.add_video(con, "2026-11-02", "Tow7gPOI_us")
    backstage.approve(con, "2026-11-02", "An Editor")
    backstage.add_video(con, "2026-11-02", "Tow7gPOI_us")
    assert video_of(con, "2026-11-02") == "Tow7gPOI_us"


@pytest.mark.parametrize("video", ["", "https://youtu.be/Tow7gPOI_us", "short", "Tow7gPOI_us\n", "Tow7gPOI<us"])
def test_only_a_youtube_id_is_taken(con, video):
    backstage.store(con, week(strip()))
    backstage.approve(con, "2026-11-02", "An Editor")
    with pytest.raises(ValueError, match="YouTube"):
        backstage.add_video(con, "2026-11-02", video)


def test_a_strip_written_again_loses_the_video_of_the_old_one(con):
    backstage.store(con, week(strip()))
    backstage.approve(con, "2026-11-02", "An Editor")
    backstage.add_video(con, "2026-11-02", "Tow7gPOI_us")
    backstage.withdraw(con, "2026-11-02")
    backstage.store(con, week(strip(today="The House meets at noon.")))
    assert video_of(con, "2026-11-02") is None


# The command


def run(*args, **env):
    return subprocess.run([sys.executable, "scripts/backstage.py", *args], cwd=ROOT, capture_output=True, text=True, env={"PATH": "/usr/bin:/bin", **env})


def test_check_needs_no_database_and_changes_nothing(tmp_path):
    good, bad = tmp_path / "good.json", tmp_path / "bad.json"
    good.write_text(json.dumps(week(strip())))
    bad.write_text(json.dumps(week(saying("The Republicans are late."))))
    passed, refused = run("check", str(good)), run("check", str(bad))
    assert passed.returncode == 0 and passed.stdout == "1 strip passes the check\n"
    assert refused.returncode == 1 and refused.stdout.startswith("2026-11-02: ")


def test_the_command_stores_lists_approves_and_withdraws(tmp_path, con, database_url):
    path = tmp_path / "week.json"
    path.write_text(json.dumps(week(strip())))
    env = {"SBM_DATABASE_URL": database_url, "SBM_EDITOR": "An Editor"}
    assert run("store", str(path), **env).stdout == "stored 2026-11-02\n"
    assert run("list", **env).stdout == "2026-11-02  yea-or-nay  |  draft by backstage\n"
    assert run("approve", "2026-11-02", **env).stdout == "approved 2026-11-02\n"
    assert run("list", **env).stdout == "2026-11-02  yea-or-nay  |  approved by An Editor\n"
    assert run("withdraw", "2026-11-02", **env).returncode == 0
    assert "stopped" in run("list", **env).stdout


def test_check_says_who_sits_out_and_when_the_file_is_not_a_whole_week(tmp_path):
    path = tmp_path / "week.json"
    path.write_text(json.dumps(whole_week(WITHOUT_AMONG_NATIONS, sits_out={"among-nations": "It is covering a strike this week."})))
    assert run("check", str(path)).stdout == "7 strips pass the check\namong-nations sits this week out: It is covering a strike this week.\n"
    path.write_text(json.dumps(week(strip(), strip(date="2026-11-03"))))
    assert run("check", str(path)).stdout == "2 strips pass the check\nNot a whole week, so a show left out was not checked for\n"


def test_the_command_carries_the_story_so_far(tmp_path, con, database_url):
    path = tmp_path / "week.json"
    path.write_text(json.dumps({**week(strip()), "so_far": {"yea-or-nay": WORDS}}))
    env = {"SBM_DATABASE_URL": database_url, "SBM_EDITOR": "An Editor"}
    assert run("store", str(path), **env).stdout == "stored 2026-11-02\nstored the story so far in yea-or-nay\n"
    assert run("approve", "2026-11-02", **env).stdout == "approved 2026-11-02\napproved the story so far in yea-or-nay\n"
    assert run("withdraw-so-far", "2026-11-02", "yea-or-nay", **env).returncode == 0
    assert backstage.so_far(con, "2026-11-02")[0][2] is None


def test_the_collectors_image_carries_the_cast_the_check_reads():
    assert "web/lib/crew.json" in (ROOT / "Dockerfile.production").read_text()
    ignored = (ROOT / ".dockerignore").read_text().splitlines()
    assert ignored.index("!web/lib/crew.json") > ignored.index("web")


def test_the_command_gives_a_strip_its_video(tmp_path, con, database_url):
    path = tmp_path / "week.json"
    path.write_text(json.dumps(week(strip())))
    env = {"SBM_DATABASE_URL": database_url, "SBM_EDITOR": "An Editor"}
    run("store", str(path), **env)
    run("approve", "2026-11-02", **env)
    assert run("video", "2026-11-02", "Tow7gPOI_us", **env).stdout == "2026-11-02 plays at https://www.youtube.com/watch?v=Tow7gPOI_us\n"
    assert video_of(con, "2026-11-02") == "Tow7gPOI_us"
