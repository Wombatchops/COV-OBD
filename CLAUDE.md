# CLAUDE.md — COV-OBD working rules

- Read README.md first. The page source is `src/app_v1.html` + `src/cov_core_v1.js`; **never hand-edit the built
  `COV_Overall_Business_Dashboard_vN.html`** — run `node scripts/build_v1.mjs`.
- **Coastal Vintage + Coast Imports only.** Nothing from the Design Process class or its accounts may be stored or shown
  (no whole-organisation totals). Account rules are the `COV_*_RE` regexes in the core.
- Keep pure logic in the core and test it in `tests/core.test.mjs`; run the unit and e2e tests before every commit.
- Versioned file names (`_vN`) for everything produced; bump `APP_VERSION` and `VERSIONS` each release.
- Inside the claude.ai artifact, alert / confirm / prompt, downloads and print are refused — use in-page dialogs and Copy.
- Never commit real data.
- The owner's preferences: direct answers, flag assumptions and anything unverified, give a path forward plus up to two
  alternatives when something isn't possible, end replies with the date and time in AEST (Brisbane).
