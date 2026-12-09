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
