/**
 * felzenszwalb-graph-segmentation.ts – Felzenszwalb-Huttenlocher segmentation
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Treat the image as a graph whose vertices are pixels and whose edges join
 * 4-neighbors with weight equal to the intensity difference. Kruskal-style
 * processing merges two components when the connecting edge is no heavier
 * than the internal difference of either component plus a size-dependent
 * slack τ(C) = k / |C|. The predicate
 *
 *   w ≤ min( Int(C1) + τ(C1), Int(C2) + τ(C2) )
 *
 * lets large regions absorb small variations while keeping strong boundaries
 * intact. A final pass merges components smaller than a minimum size.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(E log E) for E edges
 *   Space: O(V + E)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The two endpoints of the current edge are YELLOW (comparing).
 *   - A merged component flashes PINK (active).
 *   - Final segments cycle through the palette as GREEN (sorted) families.
 *
 * ---------------------------------------------------------------------------
 * Properties
 *   - Components are connected sets of pixels.
 *   - Every final component has at least the minimum size, unless it is the
 *     only component left.
 *   - A boundary with a large intensity jump is never merged while both
 *     components are large.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

type Image = number[][];

const DEFAULT_IMAGE: Image = [
    [1, 1, 2, 2, 7, 7],
    [1, 2, 2, 2, 7, 8],
    [2, 2, 3, 2, 8, 8],
    [2, 2, 2, 2, 8, 8],
    [6, 6, 6, 6, 8, 8],
    [6, 6, 6, 6, 8, 9],
];

interface Edge {
    a: number;
    b: number;
    weight: number;
}

/**
 * Build the 4-neighbor pixel graph.
 *
 * @param image The grayscale image.
 * @returns Edges with absolute intensity differences.
 */
function buildEdges(image: Image): Edge[] {
    const rows = image.length;
    const cols = image[0]?.length ?? 0;
    const edges: Edge[] = [];
    for (let row = 0; row < rows; row += 1) {
        for (let col = 0; col < cols; col += 1) {
            const index = row * cols + col;
            const value = image[row]?.[col] ?? 0;
            if (col + 1 < cols) {
                edges.push({ a: index, b: index + 1, weight: Math.abs(value - (image[row]?.[col + 1] ?? 0)) });
            }
            if (row + 1 < rows) {
                edges.push({
                    a: index,
                    b: index + cols,
                    weight: Math.abs(value - (image[row + 1]?.[col] ?? 0)),
                });
            }
        }
    }
    edges.sort((p, q) => p.weight - q.weight || Math.min(p.a, p.b) - Math.min(q.a, q.b) || Math.max(p.a, p.b) - Math.max(q.a, q.b));
    return edges;
}

/**
 * The Felzenszwalb-Huttenlocher segmentation generator.
 *
 * @param input `{ image, k, minSize }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as { image?: Image; k?: number; minSize?: number } | null) ?? {};
    const raw = Array.isArray(task.image) && task.image.length > 0 ? task.image : DEFAULT_IMAGE;
    const cols = Math.max(1, raw[0]?.length ?? 1);
    const image: Image = raw.map((row) =>
        Array.from({ length: cols }, (_, col) => Number(row?.[col] ?? 0)),
    );
    const rows = image.length;
    const n = rows * cols;
    const k = Number.isFinite(task.k) ? Number(task.k) : 12;
    const minSize = Math.max(1, Math.round(Number.isFinite(task.minSize) ? Number(task.minSize) : 2));

    const edges = buildEdges(image);
    const parent = Array.from({ length: n }, (_, index) => index);
    const size = new Array<number>(n).fill(1);
    const internal = new Array<number>(n).fill(0);

    const find = (x: number): number => {
        let root = x;
        while ((parent[root] ?? root) !== root) {
            root = parent[root] ?? root;
        }
        let node = x;
        while ((parent[node] ?? node) !== root) {
            const next = parent[node] ?? root;
            parent[node] = root;
            node = next;
        }
        return root;
    };

    const union = (a: number, b: number, weight: number): number => {
        const ra = find(a);
        const rb = find(b);
        if (ra === rb) {
            return ra;
        }
        let root = ra;
        let child = rb;
        if ((size[ra] ?? 0) < (size[rb] ?? 0)) {
            root = rb;
            child = ra;
        }
        parent[child] = root;
        size[root] = (size[root] ?? 0) + (size[child] ?? 0);
        internal[root] = Math.max(internal[root] ?? 0, internal[child] ?? 0, weight);
        return root;
    };

    const canonical = (): number[][] => {
        const labels = new Map<number, number>();
        const result: number[][] = [];
        for (let row = 0; row < rows; row += 1) {
            const line: number[] = [];
            for (let col = 0; col < cols; col += 1) {
                const root = find(row * cols + col);
                if (!labels.has(root)) {
                    labels.set(root, labels.size);
                }
                line.push(labels.get(root) as number);
            }
            result.push(line);
        }
        return result;
    };

    const componentOf = (row: number, col: number): number => find(row * cols + col);

    let step = 0;
    const frame = (
        line: number,
        description: string,
        highlight: Set<number>,
        active: Set<number>,
        final: boolean,
        meta: Record<string, number | string | boolean | number[][]>,
    ): VisualFrame => {
        const palette: EntityState[] = ["sorted", "visited", "path", "highlight", "pivot", "active"];
        const cells: VisualEntity[] = [];
        for (let row = 0; row < rows; row += 1) {
            for (let col = 0; col < cols; col += 1) {
                const index = row * cols + col;
                const intensity = image[row]?.[col] ?? 0;
                let state: EntityState = "unvisited";
                if (final) {
                    state = palette[componentOf(row, col) % palette.length] ?? "sorted";
                } else if (highlight.has(index)) {
                    state = "comparing";
                } else if (active.has(index)) {
                    state = "active";
                } else if (parent[index] !== index) {
                    state = "visited";
                }
                cells.push({
                    id: `cell-${row}-${col}`,
                    type: "cell" as const,
                    label: String(intensity),
                    value: intensity,
                    state,
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: { row, col, component: componentOf(row, col) },
                });
            }
        }
        return {
            stepNumber: step,
            entities: cells,
            edges: [],
            description,
            codeLineNumber: line,
            layout: "grid",
            meta,
        };
    };

    yield frame(0, `Build the 4-neighbor pixel graph for a ${rows}×${cols} image.`, new Set(), new Set(), false, {
        pixels: n,
        edges: edges.length,
    });
    step += 1;

    yield frame(1, `Sort ${edges.length} edges by intensity difference.`, new Set(), new Set(), false, {
        edges: edges.length,
        smallest: edges[0]?.weight ?? 0,
    });
    step += 1;

    yield frame(2, "Start with every pixel as its own component.", new Set(), new Set(), false, {
        components: n,
    });
    step += 1;

    let merges = 0;
    for (const edge of edges) {
        const highlight = new Set([edge.a, edge.b]);
        yield frame(3, `Consider edge ${edge.a}–${edge.b} with weight ${edge.weight}.`, highlight, new Set(), false, {
            a: edge.a,
            b: edge.b,
            weight: edge.weight,
        });
        step += 1;

        const ra = find(edge.a);
        const rb = find(edge.b);
        const slackA = k / (size[ra] ?? 1);
        const slackB = k / (size[rb] ?? 1);
        const threshold = Math.min((internal[ra] ?? 0) + slackA, (internal[rb] ?? 0) + slackB);
        const merge = ra !== rb && edge.weight <= threshold;
        yield frame(
            4,
            ra === rb
                ? "Both endpoints already share a component."
                : `Weight ${edge.weight} vs threshold ${threshold.toFixed(3)}: ${merge ? "merge" : "keep separate"}.`,
            highlight,
            new Set(),
            false,
            { weight: edge.weight, threshold, merge },
        );
        step += 1;

        if (merge) {
            const root = union(edge.a, edge.b, edge.weight);
            merges += 1;
            const active = new Set<number>();
            for (let index = 0; index < n; index += 1) {
                if (find(index) === root) {
                    active.add(index);
                }
            }
            yield frame(5, `Merge into a component of size ${size[root]}.`, new Set(), active, false, {
                merges,
                size: size[root] ?? 0,
            });
            step += 1;
        }
    }

    let mergedSmall = 0;
    for (;;) {
        const info = new Map<number, { min: number; count: number }>();
        for (let index = 0; index < n; index += 1) {
            const root = find(index);
            const entry = info.get(root) ?? { min: index, count: 0 };
            entry.min = Math.min(entry.min, index);
            entry.count = size[root] ?? 0;
            info.set(root, entry);
        }
        if (info.size <= 1) {
            break;
        }
        const small = [...info.entries()]
            .filter(([, entry]) => entry.count < minSize)
            .sort((p, q) => p[1].min - q[1].min)[0];
        if (small === undefined) {
            break;
        }
        const smallRoot = small[0];
        let best: Edge | null = null;
        let bestOther = -1;
        let bestOtherMin = Number.POSITIVE_INFINITY;
        for (const edge of edges) {
            const ra = find(edge.a);
            const rb = find(edge.b);
            if (ra === rb) {
                continue;
            }
            const other = ra === smallRoot ? rb : rb === smallRoot ? ra : -1;
            if (other < 0) {
                continue;
            }
            const otherMin = info.get(other)?.min ?? other;
            if (
                best === null ||
                edge.weight < best.weight ||
                (edge.weight === best.weight && otherMin < bestOtherMin)
            ) {
                best = edge;
                bestOther = other;
                bestOtherMin = otherMin;
            }
        }
        if (best === null) {
            break;
        }
        union(smallRoot, bestOther, best.weight);
        mergedSmall += 1;
        yield frame(6, `Merge small component into its cheapest neighbor.`, new Set(), new Set(), false, {
            mergedSmall,
            minSize,
        });
        step += 1;
    }

    yield frame(6, "Small-component pass finished.", new Set(), new Set(), false, {
        mergedSmall,
        minSize,
    });
    step += 1;

    const labels = canonical();
    yield frame(7, `Done: ${new Set(labels.flat()).size} segment(s) remain.`, new Set(), new Set(), true, {
        segments: new Set(labels.flat()).size,
        labels,
    });
}

/** The Felzenszwalb-Huttenlocher module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Grow regions along the cheapest pixel boundaries first, but be reluctant to merge across a strong edge. A component remembers the largest edge it already crossed; a new edge may join two components only if it is not much heavier than that memory, with extra slack for small components.",
        invariants: [
            "Every component is a connected set of pixels.",
            "The internal difference of a component is the heaviest edge in its spanning tree.",
            "Merging never disconnects a component, so the partition refines into connected segments.",
        ],
        correctness:
            "Processing edges in increasing weight mirrors Kruskal's algorithm, so each component's internal edges form a minimum spanning tree of that component. The predicate compares the new edge with the best of the two components' internal differences plus slack. If it passes, the edge is the new maximum and the merged set stays connected. Any edge that fails stays a boundary between components. The final size pass only merges components that are too small, preserving connectivity.",
        complexityRationale:
            "Sorting E edges costs O(E log E). Union-find with path compression and union by size handles each edge in near-constant amortized time, so the sweep is O(E α(V)). The post-pass scans edges for each small component, bounded by the number of merges times E. Space is O(V + E).",
        uses: [
            "Fast preprocessing segmentation for object detection",
            "Grouping superpixels before classification",
            "Segmenting microscopy or satellite imagery",
        ],
        references: [
            "Felzenszwalb and Huttenlocher, Efficient Graph-Based Image Segmentation, International Journal of Computer Vision 59 (2004)",
            "Kruskal, On the Shortest Spanning Subtree of a Graph, Proceedings of the AMS 7 (1956)",
        ],
        workedExample:
            "Two constant regions of intensities 0 and 9 meet along a line. Inside each region every edge has weight 0, so pixels merge freely. The boundary edges weigh 9, far above the slack of either large region, so the two regions stay separate and the image splits into exactly two segments.",
    },

    id: "felzenszwalb-graph-segmentation",
    name: "Felzenszwalb Graph Segmentation",
    category: "geometry",
    complexity: { time: "O(E log E)", space: "O(V + E)" },
    defaultInput: { image: DEFAULT_IMAGE, k: 12, minSize: 2 },
    visualType: "grid",
    run,
    pseudocode: [
        "build the pixel graph with edge weights",
        "sort edges by weight",
        "start with each pixel as its own component",
        "for each edge in increasing weight",
        "if the edge weight is small enough for both components",
        "merge the two components and update their internal difference",
        "merge leftover components smaller than the minimum size",
        "done: each remaining component is a segment",
    ],
};

export default module;
