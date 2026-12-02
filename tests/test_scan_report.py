"""Tests of the total scan's report: findings most harmful first, checks by pass, a refresh while it runs, and escaped text."""


def report(folder):
    return (folder / "report.html").read_text()


def test_findings_are_drawn_most_harmful_first_with_a_count_of_each(tmp_path):
    from sbm_data import scan_report

    scan_report.add_finding(tmp_path, "cosmetic", "A small thing", "here", "Do this.")
    scan_report.add_finding(tmp_path, "broken", "A big thing", "there", "Do that.")

    page = report(tmp_path)
    assert page.index("A big thing") < page.index("A small thing")
    assert "1 broken · 0 wrong · 0 stale · 1 cosmetic" in page


def test_a_check_is_drawn_under_its_pass_with_its_result(tmp_path):
    from sbm_data import scan_report

    scan_report.add_check(tmp_path, "1", "pytest on a throwaway database", "pass", "243 passed")

    page = report(tmp_path)
    assert "Pass 1: Suites and state" in page and "pytest on a throwaway database" in page and "243 passed" in page


def test_the_report_refreshes_itself_while_the_scan_runs_and_stops_when_it_is_done(tmp_path):
    from sbm_data import scan_report

    scan_report.set_pass(tmp_path, "1", "running")
    running = report(tmp_path)
    scan_report.finish(tmp_path)

    assert 'http-equiv="refresh"' in running
    assert 'http-equiv="refresh"' not in report(tmp_path)


def test_text_from_a_finding_is_shown_as_text_never_as_markup(tmp_path):
    from sbm_data import scan_report

    scan_report.add_finding(tmp_path, "wrong", "<script>alert(1)</script>", "a page", "Open it.")

    page = report(tmp_path)
    assert "&lt;script&gt;alert(1)&lt;/script&gt;" in page and "<script>alert(1)</script>" not in page
