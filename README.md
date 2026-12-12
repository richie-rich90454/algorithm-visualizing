# Algorithm Visualization Engine

**Watch 4,311 algorithms think, one step at a time** - an interactive, offline-capable visualizer for computer science and math.

[**[Open the live app](https://richie-rich90454.github.io/algorithm-visualizing/)**] - [**[Browse the docs](https://richie-rich90454.github.io/algorithm-visualizing/docs/)**]

[![CI](https://github.com/richie-rich90454/algorithm-visualizing/actions/workflows/ci.yml/badge.svg)](https://github.com/richie-rich90454/algorithm-visualizing/actions/workflows/ci.yml)
[![Deploy](https://github.com/richie-rich90454/algorithm-visualizing/actions/workflows/deploy.yml/badge.svg)](https://github.com/richie-rich90454/algorithm-visualizing/actions/workflows/deploy.yml)
![Tests](https://img.shields.io/badge/tests-15%2C734%20passing-brightgreen)
![Algorithms](https://img.shields.io/badge/algorithms-4%2C311-blue)
![Categories](https://img.shields.io/badge/categories-20-purple)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)
![Runtime](https://img.shields.io/badge/runtime-Bun-fbf0df?logo=bun&logoColor=black)
![Vue 3](https://img.shields.io/badge/Vue-3-42b883?logo=vuedotjs&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178c6?logo=typescript&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-8-646cff?logo=vite&logoColor=white)
![PWA](https://img.shields.io/badge/PWA-offline--ready-5a0fc8)
[![Stars](https://img.shields.io/github/stars/richie-rich90454/algorithm-visualizing?style=social)](https://github.com/richie-rich90454/algorithm-visualizing/stargazers)

![Animated demonstration of an algorithm being visualized step by step](public/media/hero.gif)

[![Watch the 10-second trailer](public/media/trailer-poster.jpg)](public/media/trailer.mp4) - the trailer is a silent screen recording, so the poster frame above doubles as its description: the sidebar on the left, a step-by-step canvas in the middle, and the writeup on the right.

No sign-up, no build step, no tracking. Everything runs in your browser, and the whole catalog is installable for offline use.

If this is useful to you, a star helps other people find it: [github.com/richie-rich90454/algorithm-visualizing](https://github.com/richie-rich90454/algorithm-visualizing).

## Why this exists

Most algorithm visualizations are either a small curated set of toys or a blank workspace that expects you to write the algorithm yourself. This project takes a different route: a large, growing library of classical and modern algorithms, each already implemented as a deterministic step generator, so you can open any one of them and immediately watch it work.

Everything is self-hosted. There are no third-party CDN dependencies, fonts are bundled locally, and each algorithm is loaded as its own small code chunk only when you open it. The result is a fast, offline-capable teaching tool that stays quick no matter how large the catalog grows.

The library currently contains **4311 algorithm modules** across **20 categories**, backed by **15,734 automated tests**. Every module includes a structured writeup with intuition, invariants, a correctness sketch, complexity rationale, real-world uses, references, and a worked example.

## Features

| Feature | What it means |
| --- | --- |
| Broad, categorized catalog | 4311 modules across 20 categories, from sorting and graphs to quantum algorithms and production systems. |
| Step-by-step replay | Every algorithm is a generator that yields one frame per step. Play, pause, step forward, step back, or reset. |
| Deterministic playback | Frames are precomputed, so revisiting a step is instant and reproducible. |
| Purpose-built layouts | Arrays, grids, matrices, trees, graphs, text, and point clouds each get a renderer matched to their shape. |
| High-DPI canvas | Crisp rendering on retina displays with a single animation loop and dirty-flag redraws. |
| Structured writeups | Intuition, invariants, correctness sketch, complexity rationale, real-world uses, references, and a worked example for every algorithm. |
| Search and browse | Filter the sidebar by algorithm name or id, then open a category tree. |
| Command palette | Press `Ctrl/Cmd+K` to jump to any algorithm from the keyboard. |
| Custom input | Edit inputs with friendly forms or advanced JSON, use presets or random data, and re-run instantly. |
| Compare mode | Run two algorithms on the same input with synchronized steps and operation counters. |
| Share and export | Deep links to an algorithm and step, embed snippets, and code export in Python, JavaScript, Java, and C++. |
| Embeddable | Add `?embed=1` to any link for a chrome-free widget you can drop into a course page or blog. |
| Learning paths | Guided routes through the catalog for sorting, graphs, and dynamic programming. |
| Quiz mode | Hide the next step, guess what happens, then reveal the answer. |
| Installable and themed | Offline PWA, light/dark/high-contrast themes, reduced-motion support, and keyboard-accessible controls. |
| Keyboard controls | Drive playback without touching the mouse. |
| Offline-capable assets | Local fonts and no CDN dependencies; all assets are served from the app's own origin. |
| Lazy-loaded modules | The initial download is the app shell; algorithm code is fetched on demand. |
| Open and extensible | A plain TypeScript module contract and MIT license make it easy to add your own algorithms. |

## Categories

| Category | Representative algorithms |
| --- | --- |
| Sorting | Bubble Sort, Merge Sort (top-down), Quick Sort (Lomuto) |
| Searching | Binary Search (iterative), Binary Search (recursive), Quickselect |
| Graph Traversal | Breadth-First Search, Depth-First Search (recursive), Topological Sort |
| Shortest Path | A*, Dijkstra (binary heap), Bellman-Ford |
| Minimum Spanning Trees | Kruskal, Boruvka, Prim |
| Network Flow | Dinic, Edmonds-Karp, Hungarian |
| Tree Algorithms | AVL Tree, Tree Hashing, Lowest Common Ancestor |
| String Algorithms | Aho-Corasick, Sunday Quick Shift, Rolling Hash |
| Number Theory | Miller-Rabin, generalized Chinese Remainder Theorem, Baby-Step Giant-Step |
| Dynamic Programming | Edit Distance, Longest Increasing Subsequence, Egg Drop |
| Game Theory | Minimax, Nim, Misere Nim |
| Computational Geometry | Convex Hull (Graham Scan), Convex Hull (Jarvis March), Closest Pair of Points |
| Data Structures | Hash Map (chaining), Segment Tree (iterative), Segment Tree (lazy propagation) |
| Machine Learning & AI | Perceptron, K-Nearest Neighbors |
| Cryptography & Security | One-Time Pad, Caesar Cipher |
| Parallel & Distributed Systems | Parallel Prefix Scan, Bully Leader Election |
| Numerical Methods & Optimization | Secant Method, Jacobi Iteration |
| Quantum Algorithms | Hadamard Gate, Bell State Preparation |
| Statistics & Probability | Bayes' Theorem, Binomial Distribution |
| Production Systems | Token Bucket Rate Limiter, LRU Cache Replacement |

## Screenshots

Desktop:

![Desktop view of the visualization engine](public/media/screenshot-desktop.png)

Mobile:

![Mobile view of the visualization engine](public/media/screenshot-mobile.png)

<details>
<summary>See the seven visualization layouts</summary>

**Array** · Bubble Sort

![Six numbered bars, with the first two highlighted after a swap in Bubble Sort](public/media/layouts/array.png)

**Grid** · Edit Distance

![Edit-distance table with a highlighted cell showing the current calculation](public/media/layouts/grid.png)

**Matrix** · Gaussian Elimination

![Three-row augmented matrix with the newly eliminated entry highlighted](public/media/layouts/matrix.png)

**Tree** · AVL Tree

![Six AVL tree nodes labelled with their keys and balance factors](public/media/layouts/tree.png)

**Graph** · Prim's Algorithm

![Weighted graph showing the visited vertices and candidate edges in Prim's algorithm](public/media/layouts/graph.png)

**Text** · Rabin–Karp

![A row of characters with the first verified pattern match highlighted](public/media/layouts/text.png)

**Point** · Rectilinear Minimum Spanning Tree

![Five numbered points with weighted connections in a minimum spanning tree example](public/media/layouts/point.png)

</details>

## Quick start

Requirements: [Bun](https://bun.sh) and a modern browser with Canvas 2D and ES module support.

```sh
bun install
bun dev          # start the dev server
bun run test     # run the unit tests (Vitest)
bun run build    # type-check and produce a production build
```

To regenerate the algorithm manifest after adding or renaming a module:

```sh
bun scripts/gen-manifest.ts
bun scripts/quality-gate.ts
```

See [CONTRIBUTING.md](CONTRIBUTING.md) for the full workflow and quality bar.

## Using the engine as a library

The replay engine, frame contract, layout engines, renderers, hit testing, and HiDPI helpers are also built as a catalog-free library, so another project can bring its own algorithm modules:

```sh
bun run build:lib   # writes dist-lib/algorithm-visualizing.js
```

```ts
import { StepEngine } from "./dist-lib/algorithm-visualizing.js";
import myModule from "./my-module";

const engine = new StepEngine();
engine.load(myModule, myModule.defaultInput);
const frame = engine.getCurrentFrame();
```

The library deliberately excludes the 3,000-entry catalog and the app shell. Publishing it to npm is a separate decision, since it needs a stable package name and versioning.

## Keyboard shortcuts

| Key | Action |
| --- | --- |
| `Space` | Toggle play/pause |
| `ArrowLeft` | Step backward |
| `ArrowRight` | Step forward |
| `R` | Reset to the first step |
| `N` | Open a random algorithm |
| `Ctrl/Cmd+K` | Open the command palette |
| `?` | Show the keyboard shortcuts dialog |

Shortcuts are ignored while the search box or another text input has focus.

## Architecture overview

The engine deliberately keeps algorithms and rendering separate:

```mermaid
flowchart LR
    A["Algorithm module<br/>src/core/algo/*.ts"] -->|exports| B["AlgorithmModule<br/>metadata + run generator"]
    B --> C["StepEngine<br/>src/core/engine.ts"]
    C -->|"VisualFrame buffer"| D["Pinia store<br/>src/stores/visualizer.ts"]
    D --> E["App.vue layout"]
    E --> F["VisualContainer"]
    F --> G["Layout engines<br/>array · grid · tree · graph · text · points"]
    G --> H["Canvas renderers<br/>entities · edges · labels · overlays"]
    M["Generated manifest<br/>src/core/manifest.ts"] --> D
    M -.->|"lazy import on open"| A
```

- **Algorithm modules** live in `src/core/algo/<category>/<name>.ts`. Each exports an `AlgorithmModule` with metadata, a deterministic input, textbook pseudocode, and a `run` generator that yields `VisualFrame` objects.
- **The manifest** (`src/core/manifest.ts`) is generated. It holds lightweight metadata and one dynamic `import()` per module, so the sidebar and search work instantly while code is fetched only when an algorithm is opened.
- **The store** (`src/stores/visualizer.ts`) is a single Pinia store. A `StepEngine` drains a generator into a frame buffer; playback is pointer movement over that buffer.
- **The frame contract** (`src/types/visual.ts`) declares a `layout` per frame. `VisualContainer.vue` dispatches to the matching layout engine, which positions entities in place, and the canvas renderers paint edges, entities, labels, and overlays.
- **Layout engines** cover arrays, grids, matrices, trees, graphs, text, and point sets, so each algorithm is drawn in its natural shape.
- **Tests** live beside each module and verify that frames are well formed and generation terminates. A generated manifest test checks entry counts and metadata fidelity.

Stack: Vue 3 (Composition API), TypeScript (strict mode), Vite, Pinia, Canvas 2D, Vitest, oxfmt, and Bun.

## How this compares

Honest differences, based on each project's public positioning at the time of writing. Competitor details can change; check each project directly.

| | This project | VisuAlgo | algorithm-visualizer | USP-style applet collections |
| --- | --- | --- | --- | --- |
| Catalog | 4311 modules, 20 categories, growing | Curated set of classic algorithms | User-authored visualizations plus a public gallery | Smaller, topic-specific applet sets |
| Effort to see an algorithm | Click it in the sidebar | Click it in the catalog | Open an existing visualization or write code | Open the relevant applet |
| Write code to visualize | No | No | Usually yes | No |
| Offline-capable | Yes, self-hosted assets and no CDN | Hosted service | Hosted; can be self-hosted | Typically hosted |
| License | MIT | Source available under a research-oriented license | Open source | Varies by collection |
| Primary audience | Students and self-learners first | Students and educators | Developers building visualizations | Students and educators |
| Code line highlighting | Yes, on modules that supply pseudocode | Varies | Depends on the visualization | Varies |

What we do not claim: original algorithm designs, machine-checked formal proofs, or parity with the polish of long-established projects. Every module has a correctness sketch and many have automated brute-force checks; our bet is breadth plus an open, extensible engine.

## FAQ

**Is it free?**
Yes. The project is MIT licensed, with no account, paywall, or tracking.

**Does it really work offline?**
Yes. The app fetches everything from its own origin, bundles its font locally, uses no third-party CDN, and installs as a PWA with a service worker that caches pages for offline reuse.

**Which browsers are supported?**
Any current browser with Canvas 2D and ES module support (recent Chrome, Firefox, Safari, and Edge).

**Do I need to know how to code to use it?**
No. Browse or search the sidebar, open an algorithm, and use the playback controls or keyboard shortcuts.

**How do I add an algorithm?**
Create a module and a test, regenerate the manifest, and run the quality gate. The steps are in [CONTRIBUTING.md](CONTRIBUTING.md).

**Can I use this in a class or a write-up?**
Yes. The MIT license permits reuse. If you publish something that relies on it, a citation is appreciated but not required. A `CITATION.cff` is included for tools that support it.

**Can I embed a visualization in my own site?**
Yes. Open an algorithm, copy the embed snippet from the Share panel, or append `?embed=1` to any deep link.

**How are correctness and depth maintained as the catalog grows?**
Each module has a companion test, and the CI quality gate blocks missing pseudocode, descriptions, complexity annotations, TODOs, and spelling regressions. A curated backlog drives new modules, and every module carries the same seven-part writeup.

## Contributing

Contributions are welcome, especially new algorithm modules, correctness fixes, and improved explanations. Read [CONTRIBUTING.md](CONTRIBUTING.md) before opening a pull request, and see [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md) for community expectations. Contributors are listed in [CONTRIBUTORS.md](CONTRIBUTORS.md).

Good places to start are issues labeled [`good first issue`](https://github.com/richie-rich90454/algorithm-visualizing/labels/good%20first%20issue). The project also takes part in Hacktoberfest-style contribution sprints; see the seasonal section in CONTRIBUTING.md.

## Citation and references

The algorithms implemented here are classical results credited to their original authors; the contributions of this repository are the visualization engine, the frame-based teaching narrative, and the open catalog. Each module lists its own references in the education section. When using this resource, please also cite the primary textbook or paper for the algorithm itself (for example, Cormen, Leiserson, Rivest, and Stein, *Introduction to Algorithms*).

If you need a machine-readable citation, use [CITATION.cff](CITATION.cff).

## License

[MIT](LICENSE) - Copyright (c) 2026 Richard Jiang.
