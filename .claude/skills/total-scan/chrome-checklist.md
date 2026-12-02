# Chrome checklist

The total scan's third pass, against the scan server (`http://localhost:3215`). Work through it in order.

For each item:
- Do the steps.
- Check what it says passes.
- Write a line in the progress file.
- On a failure, add a finding to the report with a screenshot (`save_to_disk`) and the steps.

Read the console for errors on every page: `read_console_messages` with `pattern: "error|Error|Uncaught|Warning"`. A Grammarly or extension message is not the site's; note it and move on.

For each section marked **(shots)**, save a screenshot of each step with `save_to_disk`, and copy it into `$S/shots/` named
`<item>-<what>.jpg`. Chrome's GIF export never reaches a folder, so screenshots are the evidence.

Example pages come from `examples.sql`, run at the start of the scan. Use those, not a remembered id.

## 1. Every page, signed out

1. **Header.** Front page: the ticker's chamber-status links reach `/floor`. Each of the 8 section links opens its page.
2. **Shows dropdown.** It opens, lists 6 shows, and each one opens.
3. **Account area.** It says "Sign in", and that opens `/sign-in`.
4. **Footer.** Every link opens. `/floor#bills`, `#votes` and `#committees` land on that section.
5. **Phone width (shots).** A maximized window won't resize, so check each page in a 390 px frame on the same site.
   - On any page, replace the body with an `<iframe width="390" height="700">` for each of the front page, `/floor`, a
     sitting House member and `/sign-in`, and give them a few seconds to load.
   - Inside each frame, `contentDocument.documentElement.scrollWidth` must not exceed the frame's width: no sideways
     scrolling.
   - In a screenshot, no text overlaps and the section nav is reachable.
   - Reload the page afterwards.

## 2. The floor's seat map (shots)

6. **Hover.** On `/floor`, hover a seat: the readout says "SEAT n · place", the name and party. Move off the map: the readout returns to the chamber totals.
7. **Keyboard.** Tab to the first seat. Focus moves along the seats and fills the readout. Enter opens the dialog.
8. **Dialog.** Click a seat: the dialog shows the seat number, place, name and party.
   - "Next seat" from the last seat (seat 439 in the House) wraps to seat 1.
   - "Previous seat" from seat 1 wraps to the last.
   - Esc closes the dialog, and so does Close.
   - "Open their page" opens the member.
9. **Find a member.** Type a state's two letters (for example `IN`): seats elsewhere dim. In list view, the list filters. Clearing the box restores both.
10. **Colour modes.** Party, Latest vote and Said vs. voted each change the legend and its counts. The seats keep their positions and their state initials. Party colours appear only in Party mode.
11. **Order.** Delaware is innermost on the far-left spoke; Hawaii, then the delegates, are at the right end.
12. **Senate and Indiana chambers.** The chamber tabs switch; the Indiana chambers draw without initials.
13. **List view.** Every member is listed in seat order ("Seat n"); clicking one opens the dialog.

## 3. The rest of the floor

14. **Bill tracker.**
    - A search that matches lists bills.
    - A search with no match says so.
    - On the Senate tab, the search keeps `chamber=us-senate`.
15. **Latest votes, committees, House week.** Each card opens its page.

## 4. Pages for one person or thing

16. **Member page.** For a sitting member with a portrait:
    - The portrait is inside the party ring, and the credit line's links open its licence and source.
    - The img's `referrerPolicy` is `no-referrer`.
    - The All / Broke with party filters change the record.
    - Newer and Older page through it.
17. **Historical member and state legislator.** The historical member's page and the state legislator's page (its id has a slash) both open, each with a portrait or initials.
18. **President and justice.** A president's member page and a justice's page each show a portrait with its credit, and the name stays beside the portrait.
19. **Bill.** For the bill that became law: "Read the whole summary" opens when present, and "Full text" points to congress.gov. Don't follow it.
20. **Votes.**
    - The roll call with a source note shows the note.
    - The one whose totals differ shows both counts.
    - The Voteview one opens.
21. **Committees.** The House committee, the subcommittee and the state committee each open, the last with its encoded slash id.

## 5. Other sections

22. **White House.** It opens. The cabinet picker opens each department; an unknown one is a 404.
23. **Courts.** The bench arc's seats open the justices. `/courts/federal`'s circuit tiles switch circuits and say "Sign in" for "your circuit".
24. **Statehouse.**
    - Pick Nebraska and press Show: the one-chamber legislature draws.
    - Guam draws.
    - Chamber tabs switch where there are two chambers.
25. **Calendar.** Previous week, This week and Next week move by a week.
26. **Search.** It handles an empty box, no results, and results, with a count.
27. **Wiki.** `/wiki/congress-119` pages with Earlier and Later; previous and next Congress links work.
28. **My reps, signed out (shots).**
    - Enter `1 Nowhere Lane, Nowhere, ZZ 00000`: it shows the waiting state, then says it can't place that address.
    - Then enter `200 W Washington St, Indianapolis, IN 46204` (the Indiana Statehouse): it lists Indiana's delegation.

## 6. A reader's account (shots)

The test reader is `total-scan@example.test`. Never type any other address. Never put a sign-in link or token in chat or in the report.

29. **Sign in.**
    - On `/sign-in`, submit the test address: it goes to `?sent=1`.
    - Read the newest "Sign-in link for total-scan@example.test" line from the scan server's log with `grep`, without printing it. Open it and press "Sign in": it lands on `/start`.
    - Open the same link again: it goes to `/sign-in?expired=1`.
30. **Step 1, address.** Enter the Indiana Statehouse address: it moves to step 2.
31. **Step 2, people.** The people are listed, ticked. Select all, at the bottom of the list:
    - unticking one leaves Select all partly ticked;
    - Select all ticks them all, and pressing it again clears them all.

    Tick them all again, then Continue. Back from step 3 returns here with the choices kept.
32. **Steps 3 and 4.** Alerts and shows, each with Select all at the bottom, behaving the same. Finish goes to the front page, which now shows "For you".
33. **Settings.** It shows the choices. Each Change link opens its step.
34. **`/you`.**
    - It lists the follows, alerts and shows, and the passkeys section (empty).
    - "Sign out" signs out: the header says "Sign in" again.
35. **Delete the account.** Sign in again (repeat 29's link steps, with a new link). Open `/you`, then "Delete my account" and confirm. It lands signed out.

    Then check with psql that nothing of the test reader is left:

    ```
    select count(*) from reader.app_user where email = 'total-scan@example.test'
    ```

    This must return 0, and `reader.login_link` must have no rows for that address.

## 7. Not driven

- **Passkeys:** adding one, signing in with one, removing one. Claude in Chrome can't create the stand-in security key these need. List them in the report as "check by hand", with the steps.
