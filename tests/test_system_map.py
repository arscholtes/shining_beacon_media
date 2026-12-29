"""The picture of what runs where: one file, shown by every README in the system, and safe for anyone to see."""
import re
import xml.etree.ElementTree as ET
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
MAP = ROOT / "docs/system-map.svg"
PRIVATE = re.compile(r"zshrc|\bkeys?\b|token|password|secret|/Users/|~/|\.local|job ?hunt|food|fitness|failing|failed|herald|gmail|icloud", re.I)


def words():
    """Every word the picture shows or describes."""
    root = ET.parse(MAP).getroot()
    return " ".join(root.itertext()) + " " + root.get("aria-label", "")


def test_the_readme_shows_the_map():
    assert "https://raw.githubusercontent.com/arscholtes/shining_beacon_media/main/docs/system-map.svg" in (ROOT / "README.md").read_text()


def test_the_map_names_each_part_and_says_which_are_planned():
    shown = words()
    for part in ("Collectors", "The store", "The website", "The desk", "Live studio", "YouTube", "Build machine", "GitHub"):
        assert part in shown
    assert "Dashed: planned" in shown and re.search(r"As of \w+\.? \d+, \d{4}", shown)


def test_the_map_gives_away_nothing_private():
    assert PRIVATE.findall(MAP.read_text()) == []
