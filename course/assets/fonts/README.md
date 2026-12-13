# Bundled math font (fallback only)

Phase 2 lessons write equations in native MathML. Stretchy brackets, large operators (∑, ∫) and radicals need an OpenType font with a MATH table. `course.css` tries installed math fonts first (STIX Two Math, Latin Modern Math, Cambria Math) and falls back to this file only when none is available. It is scoped to `<math>`, never preloaded, and loads over `file://` and under the `/animatable/course/` Pages subpath in Chromium, Firefox and WebKit.

| Field | Value |
| --- | --- |
| File | `STIXTwoMath-Regular.woff2` |
| Original filename | `fonts/static_otf_woff2/STIXTwoMath-Regular.woff2` |
| Upstream | <https://github.com/stipub/stixfonts> (official STIX Fonts project) |
| Upstream tag / commit | `v2.13` / `37308d44583ef882dc8b544aaa2e80ac8c406ebf` |
| Font version (name table) | Version 2.13 b170 |
| Full name / PostScript name | `STIX Two Math Regular` / `STIXTwoMath-Regular` (the names `local()` matches; the family name alone does not) |
| Licence | SIL Open Font License 1.1, `STIXTwoMath-OFL.txt` (SHA-256 `bec17cee6412788db45fd2644b301afbc99cc5d372ddd3345dc4a7bfdefb9f04`) |
| SHA-256 | `e623fcdb808e9a8a27833781f77d5a5ed5c7d5f34830aaa8bcc9fcf8ec32b9c9` |
| Size | 552,168 bytes |
| OpenType MATH table | Present; 118 glyphs with vertical variants (checked with fontTools) |

To verify a copy: `sha256sum course/assets/fonts/STIXTwoMath-Regular.woff2`.

To update: download the new release's `static_otf_woff2/STIXTwoMath-Regular.woff2` and `OFL.txt` from the tag, re-check the MATH table and the full/PostScript names, and update every row above in the same commit.
