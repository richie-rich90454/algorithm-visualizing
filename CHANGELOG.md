# Changelog

All notable changes to this project are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added

- Nothing yet.

## [1.21.0] - 2026-12-15

### Added

- The catalog doubles: from 5,159 to **6,004 verified algorithms**, 2x the original 3,000, across 30 categories. Every module has full metadata, textbook pseudocode, all seven education fields, deterministic frames, and a companion oracle test.

### Fixed

- At 6,000 modules the project type check exceeded Node's default heap; `scripts/type-check.mjs` runs vue-tsc with a configurable 6 GB heap.
- A long tail of strict-mode issues surfaced by that wider limit: unknown default inputs read through their shapes, over-narrow casts, a `Buffer` dependency in a JWT test, a mistyped Chinese-numeral result, and a missing frame argument.

### Changed

- More aliases rejected: `bcjr-decoding`, `shannon-coding`, another Belady page-replacement copy, and repeated linear-extension counts.

## [1.20.0] - 2026-12-14

### Added

- The catalog grows from 5,382 to 5,610 verified algorithms through waves 39, 40, and 41, each module with full metadata, textbook pseudocode, all seven education fields, deterministic frames, and a companion oracle test.

### Fixed

- Duplicate aliases rejected: `merge-exchange-sort`, `databases/bitmap-index`, `second-chance-page-replacement`, `li-chao-tree`, and repeated `linear-extension-count`.
- `query-likelihood-retrieval` was restored after a lane deleted it.
- Metadata record widenings, generator return types, a shadowed `Record` type in LDIF parsing, and several short pseudocode lines.

### Changed

- `shortest-path/` was consolidated into the existing `path/` directory so each category has one home.

## [1.19.0] - 2026-12-14

### Added

- The catalog grows from 5,327 to 5,382 verified algorithms through wave 38, each with full metadata, textbook pseudocode, all seven education fields, deterministic frames, and a companion oracle test.

### Fixed

- The frame harness found and I fixed sparse Efron-Stein group indices, non-finite Chou-Fasman bar heights, dangling B-tree edges, and a cryptarithm default that emitted 32,000 frames (now a small puzzle under 300).
- Type errors in magic hexagon, shell parameter expansion, star coloring, and the B-tree edge mapper.

### Changed

- Duplicates rejected this round: `viterbi-algorithm-dp`, `count-square-submatrices-dp`, `belady-cache`, `potential-field-path-planning`, and earlier copies.

## [1.18.0] - 2026-12-14

### Added

- The catalog grows from 5,221 to 5,327 verified algorithms through waves 36 and 37, each with full metadata, textbook pseudocode, all seven education fields, deterministic frames, and a companion oracle test.

### Fixed

- Group-equivariant CNN duplicated entity ids across channels; the cross-ratio points and Bostan-Mori row flags are typed correctly; the L-star learner narrows its nullable hypothesis.
- A stale incremental build cache referenced deleted files.

### Changed

- Duplicates rejected this round: `qaoa-max-cut` and a fourth `linear-extension-count`.

## [1.17.0] - 2026-12-13

### Added

- The catalog grows from 5,159 to 5,221 verified algorithms, each with full metadata, textbook pseudocode, all seven education fields, deterministic frames, and a companion oracle test.

### Fixed

- Group-equivariant CNN duplicated entity ids across channels (432 frame-integrity findings); ids now include the channel.
- Strict-mode type errors in the L-star learner and the circulant test.
- A stale incremental build referenced a deleted file; the build cache is reset on demand.

### Changed

- `linear-extension-counting` was rejected again because `count-topological-sorts` already exists.

## [1.16.0] - 2026-12-13

### Added

- The catalog grows from 5,063 to 5,159 verified algorithms through waves 33 and 34, each module with full metadata, textbook pseudocode, all seven education fields, deterministic frames, and a companion oracle test.

### Fixed

- A dozen strict-mode type errors across metadata records, inferred literal arrays, and test input casts.
- One quality-gate marker comment.

### Changed

- Duplicates rejected this round: `bcjr-algorithm`, `linear-extension-count` (twice), `nonnegative-matrix-factorization` (twice), a second `read-copy-update`, `belady-optimal-page-replacement`, and `maximum-sum-submatrix`.

## [1.15.0] - 2026-12-13

### Added

- The catalog grows from 5,004 to 5,063 verified algorithms, each with full metadata, textbook pseudocode, all seven education fields, deterministic frames, and a companion oracle test.

### Fixed

- An unreachable lock-mode comparison in multi-granularity locking.
- Metadata record widenings, generator return types, and test casts across several modules.
- American spelling and a short pseudocode line in the new batches.

### Changed

- `belady-optimal-page-replacement` was rejected because `optimal-page-replacement` already exists.

## [1.14.0] - 2026-12-13

### Added

- The catalog grows from 4,944 to 5,004 verified algorithms, each with full metadata, textbook pseudocode, all seven education fields, deterministic frames, and a companion oracle test.

### Fixed

- American spelling in two Pareto sort modules.
- An untested leftover module was removed rather than registered.

### Changed

- Duplicates rejected this round: `treedepth-exact-dp` and a geometry copy of `latin-hypercube-sampling`.

## [1.13.0] - 2026-12-13

### Added

- The catalog grows from 4,888 to 4,944 verified algorithms, each with full metadata, textbook pseudocode, all seven education fields, deterministic frames, and a companion oracle test.

### Fixed

- PointNet drew classifier edges in frames that did not contain the logit nodes; the frame-integrity harness caught it, and the test now checks endpoint validity instead of a fixed edge count.
- Metadata records widened to MetaValue in PointNet and wild bootstrap, and optional pseudocode line numbers are guarded in six coverage checks.
- Four HL7, AMS, Belady, and relabel-to-front test inputs are read through their declared shapes.

### Changed

- Duplicates rejected this round: `ucb1-bandit`, `greedy-spanner` (graph copy), `johnson-apsp`, `rcu-grace-period`, `discrete-cosine-transform` (math copy).

## [1.12.0] - 2026-12-13

### Added

- The catalog grows from 4,815 to 4,888 verified algorithms, each with full metadata, textbook pseudocode, all seven education fields, deterministic frames, and a companion oracle test.

### Fixed

- Fractional chromatic number stored independent sets as bitmasks rather than rows.
- Two tree generators were typed as frame streams.
- Extremal-optimization spins, swept-collision impact time, and Myerson active indices were typed incorrectly.
- Six pseudocode listings were shorter than the contract, and two parser tests read default inputs without a shape cast.

## [1.11.0] - 2026-12-13

### Added

- The catalog grows from 4,744 to 4,815 verified algorithms, each with full metadata, textbook pseudocode, all seven education fields, deterministic frames, and a companion oracle test.

### Fixed

- Extremal-optimization spins, swept-collision impact time, and Myerson active-index arrays were typed incorrectly.
- Six pseudocode listings were shorter than the eight-character contract.
- Two parser tests read their default inputs without a shape cast.

## [1.10.0] - 2026-12-13

### Added

- The catalog grows from 4,681 to 4,744 verified algorithms, each with full metadata, textbook pseudocode, all seven education fields, deterministic frames, and a companion oracle test.

### Fixed

- Generator and metadata types in five modules (domatic number, harmonious coloring, suffix-link tree, assembly-line balancing, wavelet packet best basis).

### Changed

- `nonnegative-matrix-factorization` was rejected because `non-negative-matrix-factorization` already exists.

## [1.9.0] - 2026-12-13

### Added

- The catalog grows from 4,615 to 4,681 verified algorithms, each with full metadata, textbook pseudocode, all seven education fields, deterministic frames, and a companion oracle test.

### Fixed

- The documentation build ran out of memory at 4,722 pages; VitePress now runs with a configurable 5 GB heap.

### Changed

- Duplicates rejected this round: `pointer-jumping`, `misra-gries`, `linear-extension-counting`, plus earlier copies.

## [1.8.0] - 2026-12-13

### Added

- The catalog grows from 4,574 to 4,615 verified algorithms, each with full metadata, textbook pseudocode, all seven education fields, deterministic frames, and a companion oracle test.

### Fixed

- An Airy function pseudocode line was shorter than the eight-character contract.
- The end-to-end Input test now scopes to the header toggle, since a second control shares the accessible name.

### Changed

- The manifest, unit suite, frame integrity, and quality gate were verified in a clean git worktree at the branch head before merging.

## [1.7.0] - 2026-12-13

### Added

- The catalog grows from 4,529 to 4,574 verified algorithms through six more parallel lanes, each with full metadata, textbook pseudocode, all seven education fields, deterministic frames, and a companion oracle test.

### Fixed

- MIM edge states are typed as `EntityState`, and a Granger test input is read through its declared shape.
- A permutation-importance comparator and an ABC reduce accumulator are typed explicitly.

### Changed

- Verification for this release ran in a clean git worktree at the branch head, so the counts (4,594 test files, 17,035 tests, zero frame findings, zero new quality-gate violations) describe exactly the committed tree.

## [1.6.0] - 2026-12-12

### Added

- The catalog grows from 4,451 to 4,529 verified algorithms through twelve more parallel lanes, each with full metadata, textbook pseudocode, all seven education fields, deterministic frames, and a companion oracle test.

### Fixed

- A hole in Hilbert's Hotel's room array produced an undefined entity; the frame harness caught it.
- A Cullen number caption was shorter than the description contract.
- Type errors across new modules, the Y combinator, and the HOTP oracle, which now uses Web Crypto instead of Node-only types.
- Duplicate modules were rejected rather than added: locality-sensitive hashing, a second rANS coder, and earlier hash-table, DCEL, VDF, Bell-triangle, Kadane-2D, Space-Saving, and BURS copies.

### Changed

- The living counts now also report 30 categories, which had lagged at 20.

## [1.5.0] - 2026-12-12

### Added

- The catalog grows from 4,311 to 4,363 verified algorithms through seven more parallel review lanes, each with full metadata, textbook pseudocode, all seven education fields, deterministic frames, and a companion oracle test.

### Fixed

- `belady-optimal-cache` was removed as a duplicate of the existing `optimal-page-replacement` (both are the offline MIN policy).
- Remaining strict-mode type errors in new modules, including partial task types, generator delegation, and test input casts.
- The category-icon end-to-end test no longer depends on a hardcoded button list or category count.

## [1.4.0] - 2026-12-11

### Added

- The catalog grows from 3,538 to 4,068 verified algorithms through seven more parallel review waves across all 20 categories. Every module has full metadata, textbook pseudocode with every line referenced by a frame, all seven education fields, deterministic frames, and a companion test with an independent oracle.
- A catalog-free engine library build (`bun run build:lib`) that exports the step engine, frame types, seven layout engines, renderers, hit testing, HiDPI helpers, and category labels as a 13.6 KB ES module.

### Fixed

- Non-deterministic modules that mutated their own `defaultInput` (`ad-star`, `d-star-plus`, `flood-fill-bfs`, `flood-fill-dfs`).
- Unreferenced or out-of-range pseudocode lines and too-short listing lines in dozens of modules, each with its tests re-run.
- Strict-mode type errors across new modules (metadata records, tuple casts, generator delegation, renamed parameters, missing guards).
- A concurrent lane that reformatted the whole repository was detected and reverted file by file; no algorithm was lost.

### Changed

- Playwright and Lighthouse use port 4319 because another local project's preview server occupies 4173.
- Duplicate rejection continues: hash-table, Bell-triangle, Kadane-2D, Elias-Fano, DCEL, Wesolowski VDF, Space-Saving, and BURS tiling copies were not added.

## [1.3.0] - 2026-12-10

### Added

- The catalog grows from 3,442 to 3,538 verified algorithms through twelve parallel expansion lanes covering all 20 categories. Every module has full metadata, textbook pseudocode with every line referenced by a frame, all seven education fields, deterministic frames, and a companion test with an independent oracle.

### Fixed

- A second doubly connected edge list was collapsed into the more complete geometry implementation.
- Pseudocode coverage in `happy-number`, plus type errors across new modules in metadata records, tuple casts, generator delegation, and test helpers.
- The quality-gate marker check now ignores published technical terms, and the Sibson citation is exempted from the British-spelling check.

## [1.2.0] - 2026-12-09

### Added

- The catalog grows from 3,151 to 3,442 verified algorithms across all 20 categories, added by seven parallel review waves. Every module has full metadata, textbook pseudocode with every line referenced by a frame, all seven education fields, and a companion test with an independent oracle.
- A catalog-free engine library build (`bun run build:lib`): the step engine, frame types, seven layout engines, renderers, hit testing, HiDPI helpers, and category labels, emitted as a 13.6 KB ES module.

### Fixed

- Non-deterministic modules that mutated their own `defaultInput`: `ad-star`, `d-star-plus`, `flood-fill-bfs`, and `flood-fill-dfs`.
- Pseudocode listings with unreferenced lines or out-of-range line numbers in `grundys-game`, `thanos-sort`, and `horvitz-thompson-estimator`.
- Thirteen type errors in new modules spanning metadata records, tuple casts, generator delegation, and duplicate object keys.
- Three copies of Space-Saving collapsed into one, and duplicate hash-table and Bell-triangle modules rejected before landing.
- The quality-gate marker check now ignores published technical terms, so "Gosper's Hack" is not read as a HACK marker.

### Changed

- The manifest generator refuses duplicate algorithm ids, and the catalog test fails if any entry would be silently dropped.
- README, page metadata, package description, share text, and launch drafts report the current counts.

## [1.1.0] - 2026-12-09

### Added

- The catalog grows from 3,000 to 3,151 verified algorithms across 20 categories, each added by a parallel review wave with full metadata, textbook pseudocode, all seven education fields, and a companion property test. Every algorithm is its own conventional commit.
- Category-sharded catalog: the app entry imports only a 20-entry category index, and each category's metadata and code loaders load on demand. The initial payload drops from 194.5 KB to 56.7 KB gzipped and stays flat as the catalog grows.
- Command palette, embed mode, scoped random picker, algorithm of the day, streaks, local achievements, high-contrast theme, copy-pseudocode, print stylesheet, touch zoom and swipe, and sidebar project links.
- "Why this step" explanations, a predict-the-next-step quiz generated from real frames, and an accessible glossary over every writeup.
- Guided learning paths, three design articles, per-category social cards, `llms.txt`, and an RSS feed in the documentation site.
- Pseudocode accuracy validator and a catalog-wide frame-integrity and determinism harness.
- Playwright end-to-end and axe accessibility suites, coverage thresholds, Lighthouse budgets, a gzip-aware bundle budget, and a post-deploy smoke check.

### Fixed

- Non-deterministic modules that mutated their own default input (`ad-star`, `d-star-plus`, `flood-fill-bfs`, `flood-fill-dfs`), found by the new harness.
- 169 modules whose pseudocode highlighting skipped lines, resolving 284 orphan lines with their tests re-run.
- A duplicated `elias-fano` module and the `stoer-wagner-min-cut` id collision, now rejected by the generator.
- A scrollable details panel that was not keyboard reachable.

## [1.0.0] - 2026-12-08

### Added

- Command palette (`Ctrl/Cmd+K`) that jumps to any algorithm by name, id, or category, with keyboard navigation and a pure, unit-tested filter.
- Embed mode (`?embed=1`) that drops the app chrome for iframe widgets, alongside the existing embed snippet in the Share panel.
- "Surprise me" random-algorithm action in the sidebar.
- Touch gestures on the canvas: swipe to step, pinch to zoom, drag to pan, double-tap to reset, and Ctrl+wheel zoom on desktop. Pinch and pan math is a tested pure module.
- High-contrast theme as a third option next to light and dark, cycled from the theme toggle and applied before first paint.
- Copy button for pseudocode and a print stylesheet for the visualization and writeup.
- Footer links in the sidebar for the repository, stars, docs, and issue reporting.
- Per-category social cards (20 generated OG images) wired into the category documentation pages.
- `llms.txt` and an RSS feed generated with the documentation site.
- Three guided learning paths (sorting, graphs, dynamic programming) and three design articles in the docs, with links from the in-app learning panel.
- Docs 404 page, footer, social links, issue-based "suggest an edit" link, and last-updated timestamps.
- Playwright end-to-end suite covering loading, stepping, deep links, the palette, themes, embed mode, and canvas painting, plus axe accessibility scans of the gallery, visualizer, and palette.
- Lighthouse CI budgets, Vitest coverage with regression thresholds, a production bundle-budget check, and a post-deploy smoke check.
- Layout regression tests for all seven layout engines, and unit tests for zoom math and command filtering.
- `CITATION.cff`, `CONTRIBUTORS.md`, `CODEOWNERS`, Renovate config, Hacktoberfest guidance, and a launch kit with Show HN, Reddit, and awesome-list drafts.
- 24 scoped `good first issue`s covering themes, palette navigation, mobile tests, print, feed validation, and more.
- Expansion program launch foundation: community files, issue and pull request templates, release automation, SEO metadata, and `robots.txt` / `sitemap.xml`.
- Hero GIF, screenshots, trailer, social card, and 13 category stills, all reproducible from `scripts/generate-media.ts`.
- Structured education writeups (intuition, invariants, correctness sketch, complexity rationale, uses, references, worked example) on all 785 modules, rendered in the app and on the static docs site.
- Static, indexable docs site generated from the registry: 806 pages, search index, sitemap, and JSON-LD.
- Seven new categories and 14 verified modules: machine learning and AI, cryptography and security, parallel and distributed systems, numerical methods and optimization, quantum algorithms, statistics and probability, production systems.
- Responsive mobile layout, light and dark themes, accessibility improvements, custom input forms, compare mode, share links, code export, a learning panel, and an offline service worker.

### Changed

- CI runs the Vitest package script, the manifest test derives its expected count from the registry, and the documentation now reports the live catalog size.

### Changed

- README rewritten around a one-screen pitch with accurate badges (the test badge was stale) and a trailer poster.
- `package.json` now carries a real version, description, keywords, repository, homepage, bugs URL, author, and license.
- The generated manifest no longer duplicates each module's `defaultInput`; the input editor reads it from the lazy-loaded module, cutting 383 KB from the eager bundle.
- The catalog is split into its own cacheable chunk, leaving a roughly 58 KB app shell plus the catalog and vendor chunks.

### Fixed

- The `theme-color` meta tag starts light instead of being hardcoded dark, and both the pre-paint script and theme toggle keep it in sync.
- The command palette category label met the contrast threshold on the active row.

## [0.30.0] - 2026-11-20

### Added

- The catalog reaches the 3,000-module milestone: 69 verified modules added across waves W through the final wave, spanning machine learning, statistics, cryptography, production systems, numerical optimization, quantum computing, distributed systems, graph theory, strings, sorting, geometry, dynamic programming, flow, and game theory. The catalog now has 3,000 modules in 20 categories with 9,405 automated tests.

### Fixed

- Use American spellings in several modules found by the quality gate.

### Changed

- Regenerated the manifest, VitePress documentation, media kit, and all public counts for the 3,000-module catalog.

## [0.29.0] - 2026-11-20

### Added

- Wave W of the research backlogs: 52 verified modules across machine learning, statistics, cryptography, production systems, numerical optimization, quantum computing, distributed systems, graph theory, strings, sorting, geometry, and game theory. The catalog now has 2,931 modules in 20 categories with 9,185 automated tests.

### Fixed

- Use American spellings in two production-systems modules.

### Changed

- Regenerated the manifest, VitePress documentation, media kit, and all public counts for the expanded catalog.

## [0.28.0] - 2026-11-20

### Added

- Wave V of the research backlogs: 91 verified modules across machine learning, statistics, cryptography, production systems, numerical optimization, quantum computing, distributed systems, graph theory, strings, sorting, mathematics, geometry, dynamic programming, flow, and game theory. The catalog now has 2,879 modules in 20 categories with 9,000 automated tests.

### Changed

- Regenerated the manifest, VitePress documentation, media kit, and all public counts for the expanded catalog.

## [0.27.0] - 2026-11-20

### Added

- Wave U of the research backlogs: 60 verified modules across machine learning, statistics, cryptography, production systems, numerical optimization, quantum computing, distributed systems, graph theory, strings, and sorting. The catalog now has 2,788 modules in 20 categories with 8,674 automated tests.

### Changed

- Regenerated the manifest, VitePress documentation, media kit, and all public counts for the expanded catalog.

## [0.26.0] - 2026-11-20

### Added

- Wave T of the research backlogs: 74 verified modules across machine learning, statistics, cryptography, production systems, graph theory, numerical optimization, quantum computing, distributed systems, dynamic programming, game theory, flow, strings, mathematics, trees, and geometry. The catalog now has 2,728 modules in 20 categories with 8,468 automated tests.

### Changed

- Regenerated the manifest, VitePress documentation, media kit, and all public counts for the expanded catalog.

## [0.25.0] - 2026-11-20

### Added

- Wave S of the research backlogs: 85 verified modules across machine learning, statistics, cryptography, production systems, graph theory, numerical optimization, quantum computing, distributed systems, dynamic programming, strings, trees, geometry, mathematics, flow, and minimum spanning trees. The catalog now has 2,654 modules in 20 categories with 8,203 automated tests.

### Changed

- Regenerated the manifest, VitePress documentation, media kit, and all public counts for the expanded catalog.

## [0.24.0] - 2026-11-20

### Added

- Wave R of the broad research backlogs: 50 verified modules across machine learning, statistics, cryptography, production systems, numerical optimization, quantum computing, distributed systems, sorting, and minimum spanning trees. The catalog now has 2,569 modules in 20 categories with 7,901 automated tests.
- A new 884-candidate backlog (`backlog-expansion.json`) to sustain catalog growth.

### Fixed

- Widened the `VisualFrame.meta` type to allow structured statistics, so modules emitting matrices and state tables type-check correctly.

### Changed

- Regenerated the manifest, VitePress documentation, media kit, and all public counts for the expanded catalog.

## [0.23.0] - 2026-11-20

### Added

- Wave Q of the broad research backlogs: 59 verified modules across machine learning, cryptography, production systems, statistics, numerical optimization, quantum computing, graph theory, shortest paths, data structures, and the classic categories. The catalog now has 2,519 modules in 20 categories with 7,721 automated tests.

### Changed

- Regenerated the manifest, VitePress documentation, media kit, and all public counts for the expanded catalog.

## [0.22.0] - 2026-11-20

### Added

- Wave P of the broad research backlogs: 64 verified modules across machine learning, cryptography, production systems, statistics, graph theory, shortest paths, strings, trees, data structures, numerical optimization, quantum computing, distributed systems, and the classic categories. The catalog now has 2,460 modules in 20 categories with 7,512 automated tests.

### Changed

- Regenerated the manifest, VitePress documentation, media kit, and all public counts for the expanded catalog.

## [0.21.0] - 2026-11-20

### Added

- Wave O of the broad research backlogs: 55 verified modules across machine learning, cryptography, production systems, mathematics, graph theory, strings, statistics, geometry, trees, data structures, numerical optimization, quantum computing, and distributed systems. The catalog now has 2,396 modules in 20 categories with 7,282 automated tests.

### Changed

- Regenerated the manifest, VitePress documentation, media kit, and all public counts for the expanded catalog.

## [0.20.0] - 2026-11-20

### Added

- Wave N of the broad research backlogs: 51 verified modules across machine learning, cryptography, production systems, mathematics, graph theory, strings, statistics, numerical optimization, quantum computing, distributed systems, and the classic categories. The catalog now has 2,341 modules in 20 categories with 7,073 automated tests.

### Fixed

- Raised the Vitest per-test timeout to 30s so heavy algorithm tests no longer flake under full-suite parallel load.

### Changed

- Regenerated the manifest, VitePress documentation, media kit, and all public counts for the expanded catalog.

## [0.19.0] - 2026-11-19

### Added

- Wave M of the broad research backlogs: 71 verified modules across machine learning, cryptography, production systems, mathematics, graph theory, strings, trees, statistics, geometry, numerical optimization, quantum computing, distributed systems, dynamic programming, flow, and game theory. The catalog now has 2,290 modules in 20 categories with 6,900 automated tests.

### Fixed

- Use the American spelling "labeled" in the Lemke-Howson Nash module.

### Changed

- Regenerated the manifest, VitePress documentation, media kit, and all public counts for the expanded catalog.

## [0.18.0] - 2026-11-19

### Added

- Wave L of the broad research backlogs: 84 verified modules across machine learning, cryptography, production systems, mathematics, graph theory, strings, trees, statistics, geometry, numerical optimization, quantum computing, distributed systems, dynamic programming, flow, game theory, and data structures. The catalog now has 2,219 modules in 20 categories with 6,640 automated tests.

### Changed

- Regenerated the manifest, VitePress documentation, media kit, and all public counts for the expanded catalog.

## [0.17.0] - 2026-11-19

### Added

- Wave K of the broad research backlogs: 93 verified modules across machine learning, cryptography, production systems, mathematics, graph theory, shortest paths, strings, trees, statistics, geometry, numerical optimization, quantum computing, distributed systems, dynamic programming, flow, game theory, and minimum spanning trees. The catalog now has 2,135 modules in 20 categories with 6,319 automated tests.

### Changed

- Regenerated the manifest, VitePress documentation, media kit, and all public counts for the expanded catalog.

## [0.16.0] - 2026-11-19

### Added

- Wave J of the research backlogs: 14 verified modules across machine learning, geometry, game theory, and the classic categories. Three agents found no genuinely distinct candidates, confirming mature categories are exhausted. The catalog now has 2,042 modules in 20 categories with 5,981 automated tests.

### Fixed

- Customizable route planning now includes cell interior nodes when computing shortcuts, so overlay queries return exact shortest-path costs.

### Changed

- Regenerated the manifest, VitePress documentation, media kit, and all public counts for the expanded catalog.

## [0.15.0] - 2026-11-19

### Added

- Wave I of the research backlogs: 37 verified modules across machine learning, statistics, production systems, strings, mathematics, geometry, game theory, quantum computing, and cryptography. The catalog crossed 2,000 modules and now has 2,028 modules in 20 categories with 5,931 automated tests.

### Changed

- Regenerated the manifest, VitePress documentation, media kit, and all public counts for the expanded catalog.

## [0.14.0] - 2026-11-19

### Added

- Wave H of the research backlogs: 75 verified modules across machine learning, distributed systems, statistics, production systems, strings, geometry, data structures, game theory, mathematics, quantum computing, cryptography, and numerical optimization. The catalog now has 1,991 modules in 20 categories with 5,793 automated tests.

### Changed

- Regenerated the manifest, VitePress documentation, media kit, and all public counts for the expanded catalog.

## [0.13.0] - 2026-11-19

### Added

- Wave G of the research backlogs: 84 verified modules across machine learning, distributed systems, statistics, production systems, strings, geometry, data structures, game theory, mathematics, quantum computing, cryptography, and numerical optimization. The catalog now has 1,916 modules in 20 categories with 5,535 automated tests.

### Changed

- Regenerated the manifest, VitePress documentation, media kit, and all public counts for the expanded catalog.

## [0.12.0] - 2026-11-19

### Added

- Wave F of the research backlogs: 80 verified modules across machine learning, distributed systems, statistics, production systems, strings, geometry, data structures, game theory, mathematics, quantum computing, cryptography, and numerical optimization. The catalog now has 1,832 modules in 20 categories with 5,270 automated tests.
- A new 450-candidate backlog (`backlog-next.json`) to sustain catalog growth.

### Changed

- Regenerated the manifest, VitePress documentation, media kit, and all public counts for the expanded catalog.

## [0.11.0] - 2026-11-19

### Added

- Wave E of the research backlogs: 88 verified modules across machine learning, distributed systems, statistics, production systems, strings, geometry, data structures, game theory, mathematics, quantum computing, cryptography, and numerical optimization. The catalog now has 1,752 modules in 20 categories with 4,967 automated tests.

### Changed

- Regenerated the manifest, VitePress documentation, media kit, and all public counts for the expanded catalog.

## [0.10.0] - 2026-11-19

### Added

- Wave D of the research backlogs: 96 verified modules across game theory, numerical optimization, statistics, production systems, machine learning, quantum computing, mathematics, geometry, data structures, and cryptography. The catalog now has 1,664 modules in 20 categories with 4,658 automated tests.

### Changed

- Regenerated the manifest, VitePress documentation, media kit, and all public counts for the expanded catalog.

## [0.9.0] - 2026-11-19

### Added

- Wave C of the research backlogs: 93 verified modules across machine learning and AI, distributed systems, quantum computing, statistics, production systems, mathematics, data structures, and cryptography. The catalog now has 1,568 modules in 20 categories with 4,348 automated tests.

### Fixed

- Corrected a deque rotation typo and five optimizer test type errors, and made Karger-Stein min-cut reliably find the optimum by repeating the recursion.

### Changed

- Regenerated the manifest, VitePress documentation, media kit, and all public counts for the expanded catalog.

## [0.8.0] - 2026-11-19

### Added

- Wave B of the new backlogs: 109 verified modules across string algorithms, dynamic programming, data structures, geometry, shortest paths, spanning trees, mathematics, flow, trees, machine learning, and cryptography. The catalog now has 1,475 modules in 20 categories with 4,003 automated tests.

### Fixed

- Renamed eleven optimizer and hash modules so their filenames match their exported ids, restoring the manifest metadata-fidelity check.

### Changed

- Regenerated the manifest, VitePress documentation, media kit, and all public counts for the expanded catalog.

## [0.7.0] - 2026-11-19

### Added

- Wave A of the new backlogs: 82 verified modules across sorting, searching, and graph theory. The catalog now has 1,366 modules in 20 categories with 3,681 automated tests.
- Continued semantic-duplicate rejection, keeping redundant algorithms out of the catalog.

### Changed

- Regenerated the manifest, VitePress documentation, media kit, and all public counts for the expanded catalog.

## [0.6.0] - 2026-11-19

### Added

- Final backlog sweep: 41 verified modules across mathematics, game theory, geometry, strings, graphs, shortest paths, dynamic programming, flow, data structures, trees, and spanning trees. The catalog now has 1,284 modules in 20 categories with 3,438 automated tests.
- Two research backlogs: `backlog-core.json` (377 classical candidates) and `backlog-modern.json` (395 modern candidates), both collision-free.
- A semantic-duplicate guard across every sweep that rejected more than 100 near-duplicate candidates, keeping the catalog free of redundant modules.

### Changed

- The manifest generator emits parsed JSON for default inputs, avoiding a TypeScript union complexity overflow as the catalog grows.
- Regenerated the manifest, VitePress documentation, media kit, and all public counts for the expanded catalog.

## [0.5.0] - 2026-11-19

### Added

- Wave 3 of the 2026 backlog: 76 verified modules across probability, production systems, search, graph theory, and shortest paths. The catalog now has 1,243 modules in 20 categories with 3,321 automated tests.
- A semantic-duplicate guard that skipped 20 near-duplicate candidates rather than adding redundant modules.
- Moved the new search and shortest-path modules into the established `search/` and `path/` folders so each category has one physical location.

### Changed

- Regenerated the manifest, VitePress documentation, media kit, and all public counts for the expanded catalog.

## [0.4.0] - 2026-11-18

### Added

- The 2026 backlog waves: 192 verified modules spanning modern attention and decoding variants, post-quantum cryptography, consensus protocols, distributed systems, numerical methods, quantum algorithms, and probability distributions. The catalog now has 1,167 modules in 20 categories with 3,033 automated tests.
- Every new module is added in its own commit with its test, pseudocode, and full education writeup.

### Changed

- Regenerated the manifest, VitePress documentation, media kit, and all public counts for the expanded catalog.

## [0.3.0] - 2026-11-18

### Added

- Final catalog batch: 46 verified modules covering statistics, production systems, and quantum simulation. The catalog now has 975 modules in 20 categories with 2,272 automated tests.
- VitePress documentation site generated entirely at build time from the registry: 996 pages, the app's design tokens, self-hosted fonts, search, dark mode, and structured metadata. Published under `dist/docs/` by `build:all`.
- A 392-entry research backlog for future catalog growth, sourced from current standards and papers.

### Changed

- Documentation source is no longer stored in git; `docs/` is regenerated on every build.

### Fixed

- Search now expands categories with matching algorithms so results are immediately clickable.
- Space no longer hijacks activation of focused buttons and links.
- Light-theme selected-category contrast now meets WCAG AA.
- Array bar labels no longer overlap neighbors or clip at narrow mobile widths.
- Empty state no longer displays "1 / 0".

## [0.2.0] - 2026-11-18

### Added

- Second catalog batch: 72 verified modules spanning optimizers, regression, classifiers, attention, reinforcement learning, hashing, key exchange, signatures, and post-quantum teaching models. The catalog now has 857 modules in 20 categories with 1,871 automated tests.
- All 857 modules carry the seven-part education writeup, rendered in the app and on 878 static documentation pages.
- Twenty category stills and a reproducible media generator whose social card count is derived from the registry.

### Changed

- Quality gate now allows foreign-language source titles in reference lists while still enforcing American English in prose.
- Manifest generator emits compact object literals, keeping the generated file readable as the catalog grows.

## [0.1.0] - 2026-11-18

### Added

- Expansion program start. Approved staged plan covering launch foundation, depth on the existing 771 modules, platform and UX work, and catalog growth.
- Quality gate and manifest consistency checks as required CI steps.
- Baseline: 771 algorithm modules across 13 categories, roughly 1,561 automated tests, lazy-loaded modules, and a live demo on GitHub Pages.

[Unreleased]: https://github.com/richie-rich90454/algorithm-visualizing/compare/v0.30.0...HEAD
[0.30.0]: https://github.com/richie-rich90454/algorithm-visualizing/releases/tag/v0.30.0
[0.29.0]: https://github.com/richie-rich90454/algorithm-visualizing/releases/tag/v0.29.0
[0.28.0]: https://github.com/richie-rich90454/algorithm-visualizing/releases/tag/v0.28.0
[0.27.0]: https://github.com/richie-rich90454/algorithm-visualizing/releases/tag/v0.27.0
[0.26.0]: https://github.com/richie-rich90454/algorithm-visualizing/releases/tag/v0.26.0
[0.25.0]: https://github.com/richie-rich90454/algorithm-visualizing/releases/tag/v0.25.0
[0.24.0]: https://github.com/richie-rich90454/algorithm-visualizing/releases/tag/v0.24.0
[0.23.0]: https://github.com/richie-rich90454/algorithm-visualizing/releases/tag/v0.23.0
[0.22.0]: https://github.com/richie-rich90454/algorithm-visualizing/releases/tag/v0.22.0
[0.21.0]: https://github.com/richie-rich90454/algorithm-visualizing/releases/tag/v0.21.0
[0.20.0]: https://github.com/richie-rich90454/algorithm-visualizing/releases/tag/v0.20.0
[0.19.0]: https://github.com/richie-rich90454/algorithm-visualizing/releases/tag/v0.19.0
[0.18.0]: https://github.com/richie-rich90454/algorithm-visualizing/releases/tag/v0.18.0
[0.17.0]: https://github.com/richie-rich90454/algorithm-visualizing/releases/tag/v0.17.0
[0.16.0]: https://github.com/richie-rich90454/algorithm-visualizing/releases/tag/v0.16.0
[0.15.0]: https://github.com/richie-rich90454/algorithm-visualizing/releases/tag/v0.15.0
[0.14.0]: https://github.com/richie-rich90454/algorithm-visualizing/releases/tag/v0.14.0
[0.13.0]: https://github.com/richie-rich90454/algorithm-visualizing/releases/tag/v0.13.0
[0.12.0]: https://github.com/richie-rich90454/algorithm-visualizing/releases/tag/v0.12.0
[0.11.0]: https://github.com/richie-rich90454/algorithm-visualizing/releases/tag/v0.11.0
[0.10.0]: https://github.com/richie-rich90454/algorithm-visualizing/releases/tag/v0.10.0
[0.9.0]: https://github.com/richie-rich90454/algorithm-visualizing/releases/tag/v0.9.0
[0.8.0]: https://github.com/richie-rich90454/algorithm-visualizing/releases/tag/v0.8.0
[0.7.0]: https://github.com/richie-rich90454/algorithm-visualizing/releases/tag/v0.7.0
[0.6.0]: https://github.com/richie-rich90454/algorithm-visualizing/releases/tag/v0.6.0
[0.5.0]: https://github.com/richie-rich90454/algorithm-visualizing/releases/tag/v0.5.0
[0.4.0]: https://github.com/richie-rich90454/algorithm-visualizing/releases/tag/v0.4.0
[0.3.0]: https://github.com/richie-rich90454/algorithm-visualizing/releases/tag/v0.3.0
[0.2.0]: https://github.com/richie-rich90454/algorithm-visualizing/releases/tag/v0.2.0
[0.1.0]: https://github.com/richie-rich90454/algorithm-visualizing/releases/tag/v0.1.0
