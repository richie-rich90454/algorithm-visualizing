# Launch kit

Ready-to-post drafts for getting the project in front of people. Everything here
is copy-paste; the private links and account actions stay with the owner.

## GitHub settings checklist (owner)

- [ ] Set the repository social preview image to `public/media/og-image.png`
      (Settings, General, Social preview).
- [ ] Enable Discussions (Settings, Features) and create a "Show your
      visualization" category.
- [ ] Pin the `v1.0.0` release.
- [ ] Enable the `documentation`, `good first issue`, `hacktoberfest`, and
      `help wanted` labels.
- [ ] Add the repository to the GitHub Topics if any are missing.

## Show HN

Title: `Show HN: 4,068 algorithms you can watch step by step, offline`

Body:

```
I built an algorithm visualizer that covers 4,068 algorithms across 20
categories (sorting, graphs, dynamic programming, cryptography, quantum,
production systems, and more). Each one is implemented as a deterministic step
generator, so you can play, pause, step backward, and share a link to an exact
frame.

Things that might be interesting here:
- Every algorithm has pseudocode, a description, complexity, and a seven-part
  writeup (intuition, invariants, correctness sketch, complexity rationale,
  uses, references, worked example).
- It is fully static and offline-capable: no CDN, self-hosted fonts, a service
  worker, and each algorithm loaded as its own chunk only when opened.
- Compare mode runs two algorithms on the same input with synchronized steps.
- Code export in Python, JavaScript, Java, and C++.
- The docs site has a static page per algorithm for search engines.

Stack: Vue 3, TypeScript, Vite, Canvas 2D, Pinia, Vitest, Bun.

Live: https://richie-rich90454.github.io/algorithm-visualizing/
Code: https://github.com/richie-rich90454/algorithm-visualizing

I would especially like feedback on the teaching writeups and on which
categories feel thin.
```

## Reddit

### r/algorithms

Title: `I made a 4,068-algorithm visualizer with step-by-step replay and an open catalog`

```
Every algorithm is a generator that yields frames, so stepping backward and
deep-linking to a frame are trivial. 20 categories, 9,400+ tests, MIT.
Docs: https://richie-rich90454.github.io/algorithm-visualizing/docs/
App: https://richie-rich90454.github.io/algorithm-visualizing/
Happy to answer questions about the frame model or the test strategy.
```

### r/learnprogramming

Title: `Free offline algorithm visualizer with 4,068 algorithms and guided learning paths`

```
If you learn better by watching code move, this might help. Open any algorithm,
step through it, read the pseudocode with the current line highlighted, and
switch to compare mode to run two algorithms on the same input.

Start with the learning paths: Sorting in 10 minutes, Graph algorithms from zero,
and Dynamic programming intuition.
https://richie-rich90454.github.io/algorithm-visualizing/
```

### r/vuejs

Title: `A Vue 3 + Vite algorithm visualizer: 4,068 lazy modules, one Pinia store`

```
The interesting bit is scale: a generated manifest of 4,068 entries with one
dynamic import per algorithm, split into a catalog chunk so the app shell stays
around 60 KB. Frames are data, so playback is a pointer over a buffer.
Repo: https://github.com/richie-rich90454/algorithm-visualizing
```

## Awesome lists

Each entry is the exact one-line markdown to paste into the list's relevant
section. Submit from the owner's account so the PR is not rejected as an
impersonation.

| List | Section | Entry |
| --- | --- | --- |
| sindresorhus/awesome | Algorithms | `- [Algorithm Visualization Engine](https://github.com/richie-rich90454/algorithm-visualizing) - Interactive visualizer for 4,068 algorithms across 20 categories.` |
| tayllan/awesome-algorithms | Visualizations | `- [Algorithm Visualization Engine](https://richie-rich90454.github.io/algorithm-visualizing/) - Step-by-step visualizations of 4,068 algorithms with pseudocode and writeups.` |
| mfornos/awesome-microservices | (skip, not a fit) | |
| vuejs/awesome-vue | Tutorials / Projects | `- [Algorithm Visualization Engine](https://github.com/richie-rich90454/algorithm-visualizing) - Vue 3 + Canvas 2D visualizer for 4,068 algorithms with lazy-loaded modules.` |
| dzharii/awesome-typescript | Projects | `- [Algorithm Visualization Engine](https://github.com/richie-rich90454/algorithm-visualizing) - Strict TypeScript algorithm visualizer with a generated lazy manifest and 9,400+ tests.` |
| kilimchoi/engineering-blogs | (skip, not a blog) | |
| awesome-selfhosted | Education | `- [Algorithm Visualization Engine](https://github.com/richie-rich90454/algorithm-visualizing) - Offline-capable web app visualizing 4,068 algorithms across 20 categories.` |

Before submitting, read the target list's contribution rules. Several awesome
lists require a minimum age, a specific section, or a particular entry format.

## npm engine package (owner decision)

Publishing the engine as a library is not a packaging detail. `src/core` is
tightly coupled to the generated 4,068-entry manifest, so a useful package needs
the engine, the frame types, and the layouts extracted into a catalog-free
module first. That is an architecture change, not a rename. Track it as a
separate project after v1.0.0.

## Zenodo DOI (owner)

1. Sign in to Zenodo with GitHub and enable the repository.
2. Create the `v1.0.0` release on GitHub.
3. Zenodo mints a DOI automatically; add it to `CITATION.cff` and the README.
