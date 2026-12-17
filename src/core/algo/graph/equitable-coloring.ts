/**
 * equitable-coloring.ts – Equitable Coloring
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * An equitable k-coloring is a proper coloring with k colors whose class
 * sizes differ by at most one. Many scheduling and load-balancing problems ask
 * for one, and the Hajnal–Szemerédi theorem guarantees that k = Δ + 1 colors
 * always suffice. This module finds the smallest k that works by trying
 * k = 1, 2, ... and backtracking over class assignments. Classes are kept
 * unlabeled: the first vertex opens class 0 and each vertex either reuses a
 * class or opens the next new one, which removes the symmetry of renaming
 * colors.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  exponential in V – backtracking over set partitions
 *   Space: O(V + E)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The vertex being assigned is YELLOW (comparing).
 *   - Assigned vertices are colored by class and show their class in the label.
 *   - A rejected vertex flashes RED (swapped).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - k = n always works, so the search always terminates.
 *   - A star K(1,t) needs 3 classes when t ≥ 3, even though χ = 2.
 */

import type { AlgorithmModule, EntityState, VisualFrame } from "@/types";
import { makeGraphEdges, makeGraphNodes } from "./graph-util";

type Adjacency = Record<string, string[]>;

const DEFAULT_GRAPH: Adjacency = {
    A: ["B", "C", "D"],
    B: ["A"],
    C: ["A"],
    D: ["A"],
};

const MAX_VERTICES = 12;
const MAX_FRAMES = 900;
const CLASS_STATES: EntityState[] = [
    "sorted",
    "visited",
    "pivot",
    "highlight",
    "active",
    "unvisited",
];

function normalize(input: unknown): Adjacency {
    const task = (input as { graph?: Adjacency } | null) ?? {};
    const source = task.graph ?? DEFAULT_GRAPH;
    const labels = [...new Set([...Object.keys(source), ...Object.values(source).flat()])].sort();
    const sets = new Map(labels.map((label) => [label, new Set<string>()]));
    for (const [u, neighbors] of Object.entries(source)) {
        const su = sets.get(u);
        if (!su) continue;
        for (const v of neighbors) {
            const sv = sets.get(v);
            if (!sv || v === u) continue;
            su.add(v);
            sv.add(u);
        }
    }
    const adjacency: Adjacency = {};
    for (const label of labels) adjacency[label] = [...(sets.get(label) as Set<string>)].sort();
    return adjacency;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const adjacency = normalize(input);
    const labels = Object.keys(adjacency);
    const index = new Map(labels.map((label, i) => [label, i]));
    const n = labels.length;
    const nodes = makeGraphNodes(labels.length > 0 ? labels : ["A"]);
    const edges = makeGraphEdges(adjacency);
    let step = 0;
    let emitted = 0;

    const snap = (
        description: string,
        codeLineNumber: number,
        meta: Record<string, number | string | boolean> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: nodes.map((node) => ({ ...node })),
        edges: edges.map((edge) => ({ ...edge })),
        description,
        codeLineNumber,
        layout: "graph",
        meta,
    });

    const adjMask = new Array<number>(n).fill(0);
    for (let u = 0; u < n; u += 1) {
        for (const v of adjacency[labels[u]]) adjMask[u] |= 1 << (index.get(v) as number);
    }

    const classOf = new Array<number>(n).fill(-1);
    const sizes: number[] = [];
    const paint = (current: number, rejected: number): void => {
        for (let v = 0; v < n; v += 1) {
            const c = classOf[v];
            nodes[v].label = c >= 0 ? `${labels[v]}:${c}` : labels[v];
            if (v === current) nodes[v].state = "comparing";
            else if (v === rejected) nodes[v].state = "swapped";
            else if (c >= 0) nodes[v].state = CLASS_STATES[c % CLASS_STATES.length];
            else nodes[v].state = "unvisited";
        }
        for (const edge of edges) {
            const source = index.get(edge.sourceId.slice(5)) as number;
            const target = index.get(edge.targetId.slice(5)) as number;
            edge.state =
                classOf[source] >= 0 && classOf[source] === classOf[target] ? "swapped" : "idle";
        }
    };

    const canEmit = (): boolean => emitted < MAX_FRAMES;
    const emit = (frame: VisualFrame): VisualFrame => {
        emitted += 1;
        step += 1;
        return frame;
    };

    if (n === 0) {
        paint(-1, -1);
        yield snap("Empty graph – equitable chromatic number 0.", 7, {
            equitableChromaticNumber: 0,
        });
        return;
    }
    if (n > MAX_VERTICES) {
        yield snap(`Input has ${n} vertices; the exact search is capped at ${MAX_VERTICES}.`, 0);
        return;
    }

    function* search(k: number): Generator<VisualFrame, boolean, unknown> {
        const cap = Math.ceil(n / k);
        function* dfs(i: number, used: number): Generator<VisualFrame, boolean, unknown> {
            if (i === n) {
                const current = sizes.slice(0, used);
                const balanced = used === k && Math.max(...current) - Math.min(...current) <= 1;
                if (canEmit()) {
                    paint(-1, -1);
                    yield emit(
                        snap(
                            `Full assignment with ${used} class(es) of sizes [${current.join(",")}]; balanced? ${balanced}.`,
                            4,
                            { classes: used, balanced },
                        ),
                    );
                }
                return balanced;
            }
            if (used + (n - i) < k) return false;
            for (let c = 0; c <= Math.min(used, k - 1); c += 1) {
                if ((sizes[c] ?? 0) >= cap) {
                    if (canEmit()) {
                        paint(i, i);
                        yield emit(
                            snap(`Class ${c} is full (cap ${cap}); skip it for ${labels[i]}.`, 3, {
                                vertex: labels[i],
                                class: c,
                            }),
                        );
                    }
                    continue;
                }
                let proper = true;
                for (let u = 0; u < i; u += 1) {
                    if (classOf[u] === c && ((adjMask[u] >> i) & 1) === 1) {
                        proper = false;
                        break;
                    }
                }
                if (!proper) {
                    if (canEmit()) {
                        paint(i, i);
                        yield emit(
                            snap(
                                `Reject class ${c} for ${labels[i]}: a neighbor already has it.`,
                                2,
                                {
                                    vertex: labels[i],
                                    class: c,
                                },
                            ),
                        );
                    }
                    continue;
                }
                classOf[i] = c;
                sizes[c] = (sizes[c] ?? 0) + 1;
                if (canEmit()) {
                    paint(i, -1);
                    yield emit(
                        snap(
                            `Put ${labels[i]} in class ${c} (${c === used ? "new class" : "existing class"}).`,
                            1,
                            { vertex: labels[i], class: c },
                        ),
                    );
                }
                if (yield* dfs(i + 1, c === used ? used + 1 : used)) return true;
                classOf[i] = -1;
                sizes[c] -= 1;
                if (canEmit()) {
                    paint(-1, i);
                    yield emit(
                        snap(`Backtrack from ${labels[i]}; try another class.`, 6, {
                            vertex: labels[i],
                        }),
                    );
                }
            }
            return false;
        }
        return yield* dfs(0, 0);
    }

    paint(-1, -1);
    yield snap("Search for the smallest k admitting a balanced proper coloring.", 0, {});
    step += 1;

    let best = n;
    for (let k = 1; k <= n; k += 1) {
        sizes.length = 0;
        classOf.fill(-1);
        paint(-1, -1);
        yield snap(`Try k = ${k} classes (target sizes differ by at most one).`, 0, { k });
        step += 1;
        const solved = yield* search(k);
        if (solved) {
            best = k;
            paint(-1, -1);
            yield snap(`k = ${k} admits an equitable proper coloring.`, 5, {
                equitableChromaticNumber: k,
            });
            step += 1;
            break;
        }
    }

    paint(-1, -1);
    yield snap(`Equitable chromatic number = ${best}.`, 7, { equitableChromaticNumber: best });
}

const module: AlgorithmModule = {
    id: "equitable-coloring",
    name: "Equitable Coloring",
    category: "graph",
    complexity: { time: "exponential in V", space: "O(V + E)" },
    defaultInput: { graph: DEFAULT_GRAPH },
    visualType: "graph",
    run,
    pseudocode: [
        "try k from 1 up to n",
        "assign vertices to classes, reusing a class or opening the next new one",
        "reject if a neighbor already shares the class",
        "reject if the class would exceed ceil(n/k) vertices",
        "at a full assignment, check that class sizes differ by at most one",
        "if so, k is the equitable chromatic number",
        "otherwise backtrack and try the next k",
        "done: the smallest k with a balanced proper coloring",
    ],
    education: {
        intuition:
            "Balancing a proper coloring means each color class should carry almost the same load while still being an independent set. That is exactly the shape of many scheduling problems: spread jobs over machines without putting conflicting jobs together. The smallest feasible k is not always the chromatic number, because a proper coloring can be forced into very uneven classes.",
        invariants: [
            "Each class is an independent set at all times, since conflicting assignments are rejected.",
            "Classes are opened in order 0, 1, 2, ... with no gaps, which removes color-renaming symmetry.",
            "No class ever exceeds ceil(n/k) vertices.",
        ],
        correctness:
            "Every equivalence class assignment can be renamed into the canonical first-use order, so the search reaches a representative of every coloring with k classes. Properness and the size cap are enforced exactly, and the leaf test accepts exactly the assignments that use k classes with sizes differing by at most one. Scanning k upward therefore returns the smallest k with an equitable proper coloring.",
        complexityRationale:
            "The canonical assignments with at most k classes are set partitions of the vertex set, so the search is bounded by the Bell number of V, with O(V) work per assignment for the proper check and the leaf test. Pruning on the cap and on remaining vertices cuts most branches. Space is O(V + E) for the adjacency masks and the class array.",
        uses: [
            "Balanced assignment of tasks to machines with conflicts",
            "Timetabling with equal-sized groups",
            "Partitioning data into balanced independent shards",
        ],
        references: [
            "Hajnal and Szemeredi, Proof of a conjecture of Erdos (1970)",
            "Meyer, Equitable coloring (1973)",
            "Kierstead and Kostochka, A short proof of the Hajnal-Szemeredi theorem (2008)",
        ],
        workedExample:
            "On the star with center A and leaves B, C, D, two classes cannot work: A must sit alone, leaving all three leaves for one class of size 3, so sizes 1 and 3 differ by two. With three classes A is alone and the leaves split 2 + 1, giving sizes 1, 1, 2, which differ by at most one.",
    },
};

export default module;
