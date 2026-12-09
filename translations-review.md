# Translations review

`src/messages/te.json` (Telugu) and `src/messages/ta.json` (Tamil) were translated
by an AI assistant and **must be reviewed by a native speaker** before launch.
The English source of truth is `src/messages/en.json`.

Strings most in need of review (mixed script/transliteration risk is highest here):

- `hero.title`, `hero.subtitle`, `hero.badge` — marketing headline copy
- `benefits.items[*].title` / `.text` — benefit descriptions
- `products.*.desc` / `.points` — product descriptions
- `faq.items[*].q` / `.a` — FAQ answers (check product claims match English)
- `form.*` — form labels, placeholders, success/error messages
- `nav.*`, `footer.*`, `common.*` — short UI strings (lowest risk)
- `meta.title` / `meta.description` — SEO text

Notes:

- `form.options.vehicle.*` intentionally mixes native script with English loanwords
  (e.g. "ట్రక్", "ட iconicال लिए" style terms) — verify these match how customers
  actually speak.
- The `state` field options (Telangana / Tamil Nadu / Andhra Pradesh) are proper
  nouns and may stay in English, or use revision).
- After edits, re-check that all three JSON files have identical key structure.

## Phase 2 additions (also need native review)

New namespaces added for product pages, location pages and the calculator:

- `productPageShared.*` — shared section headings
- `productPages.gps-tracker|fuel-sensor|gps-fuel-combo.*` — names, taglines,
  meta descriptions, 4 features, 3 "who it's for", 3 install steps, 3 FAQs each
- `areaPages.*` — location page template strings (interpolated with area names)
- `calculator.*` — calculator UI strings, disclaimer

Caveats specific to these:

- `areaPages.benefits[0]` in te/ta may have awkward time phrasing — verify.
- Per-area intro paragraphs in `src/lib/locations.ts` are English-only by
  design (proper nouns); decide whether to localize them.
- Calculator currency formatting uses `en-IN` grouping (₹1,00,000) regardless
  of locale — confirm preference.
- Product/area page FAQs were written to match English claims — verify
  warranty (1 year) and install-time (90 min) statements against reality.

## Phase 3 additions

- `form.otp.*` — OTP send/verify/resend strings (en/te/ta). Verify the
  Telugu/Tamil phrasing for "verification code" matches SMS wording your
  provider template will actually send.

## Phase 4 additions

- `form.consent`, `form.privacyLink`, `form.termsLink` — consent checkbox copy.
- `legal.privacy.*` and `legal.terms.*` — **the te/ta files currently contain
  the ENGLISH text** (only titles are translated). These pages are marked
  DRAFT and MUST be professionally translated AND lawyer-reviewed before
  launch; do not ship English legal text under a Telugu/Tamil URL.
