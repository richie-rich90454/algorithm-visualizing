/**
 * canonical-labeling-refinement.ts - Canonical labeling by individualization-refinement.
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A canonical labeling assigns every graph a unique vertex order that depends
 * only on the graph's isomorphism class, never on how the input happened to be
 * labeled. Two graphs are isomorphic exactly when their canonical forms match.
 *
 * The algorithm is the individualization-refinement scheme behind tools such
 * as nauty and bliss. It colors vertices, initially by degree, then repeatedly
 * refines the coloring: vertices in one color class are split by the multiset
 * of colors among their neighbors. A stable coloring with all classes of size
 * one is a discrete order, and the adjacency matrix read in that order is a
 * certificate. When a class still has several vertices, the algorithm picks
 * one such class, individualizes each of its vertices in turn with a fresh
 * color, and recurses. The smallest certificate over the whole search tree is
 * the canonical form.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n! * (n + m)) in the worst case, far less after refinement
 *   Space: O(n^2) for the certificate and recursion state
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Vertices in a nonsingleton class are GRAY (unvisited).
 *   - The class chosen for individualization is YELLOW (comparing).
 *   - The vertex being individualized is BLUE (active).
 *   - Singleton classes are GREEN (sorted).
 *   - A newly improved certificate flashes its vertices BLUE (path).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Refinement never merges color classes, it only splits them.
 *   - Relabeling the input cannot change the final certificate.
 *   - The certificate is the minimum over all leaves of the individualization
 *     tree, and that minimum is invariant under relabeling.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualFrame } from "@/types";
import { makeGraphEdges, makeGraphNodes } from "./graph-util";

const DEFAULT_ADJACENCY: Record<string, string[]> = {
    A: ["B", "C"],
    B: ["A", "C"],
    C: ["A", "B", "D"],
    D: ["C", "E", "F"],
    E: ["D", "F"],
    F: ["D", "E"],
};

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { graph?: Record<string, string[]> } | null) ?? {};
    const provided = task.graph;
    const raw = provided && Object.keys(provided).length > 0 ? provided : DEFAULT_ADJACENCY;

    const labels = [...new Set([...Object.keys(raw), ...Object.values(raw).flat()])];
    if (labels.length === 0) {
        labels.push("A");
    }
    const n = labels.length;
    const indexOf = new Map(labels.map((label, index) => [label, index]));

    const adjacency: boolean[][] = Array.from({ length: n }, () =>
        Array.from({ length: n }, () => false),
    );
    for (const [u, neighbors] of Object.entries(raw)) {
        const iu = indexOf.get(u);
        if (iu === undefined || !Array.isArray(neighbors)) {
            continue;
        }
        for (const v of neighbors) {
            const iv = indexOf.get(v);
            if (iv === undefined) {
                continue;
            }
            adjacency[iu][iv] = true;
            adjacency[iv][iu] = true;
        }
    }
    const neighbors: number[][] = Array.from({ length: n }, (_, v) =>
        Array.from({ length: n }, (_, w) => w).filter((w) => adjacency[v][w]),
    );

    const symmetric: Record<string, string[]> = {};
    for (let v = 0; v < n; v += 1) {
        symmetric[labels[v] as string] = neighbors[v].map((w) => labels[w] as string);
    }

    const nodes = makeGraphNodes(labels);
    const edges = makeGraphEdges(symmetric);

    const normalize = (values: string[]): number[] => {
        const unique = [...new Set(values)].sort();
        const rank = new Map(unique.map((value, index) => [value, index]));
        return values.map((value) => rank.get(value) ?? 0);
    };

    const refine = (start: number[]): { color: number[]; rounds: number } => {
        let color = normalize(start.map((value) => `c${value}`));
        let rounds = 0;
        while (true) {
            const signatures = Array.from({ length: n }, (_, v) => {
                const counts = new Map<number, number>();
                for (const w of neighbors[v] ?? []) {
                    const c = color[w] ?? 0;
                    counts.set(c, (counts.get(c) ?? 0) + 1);
                }
                const multiset = [...counts.entries()]
                    .sort((a, b) => a[0] - b[0])
                    .map(([c, k]) => `${c}:${k}`)
                    .join(",");
                return `${color[v]}|${multiset}`;
            });
            const next = normalize(signatures);
            rounds += 1;
            if (new Set(next).size === new Set(color).size) {
                return { color, rounds };
            }
            color = next;
        }
    };

    const certificate = (color: number[]): string => {
        const order = Array.from({ length: n }, (_, v) => v).sort(
            (a, b) => (color[a] ?? 0) - (color[b] ?? 0),
        );
        let bits = "";
        for (let i = 0; i < order.length; i += 1) {
            for (let j = i + 1; j < order.length; j += 1) {
                bits += adjacency[order[i] as number][order[j] as number] ? "1" : "0";
            }
        }
        return bits;
    };

    const orderOf = (color: number[]): string[] =>
        Array.from({ length: n }, (_, v) => v)
            .sort((a, b) => (color[a] ?? 0) - (color[b] ?? 0))
            .map((v) => labels[v] as string);

    let step = 0;
    let best: string | null = null;
    let bestOrder: string[] = [];
    let currentColor: number[] = [];
    let targetVertex: number | null = null;
    let leaves = 0;
    let capped = false;
    const MAX_LEAVES = 20000;

    const snap = (
        description: string,
        codeLineNumber: number,
        meta: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const targetCell = targetVertex === null ? new Set<number>() : new Set([targetVertex]);
        if (targetVertex !== null) {
            const cell = currentColor[targetVertex] ?? 0;
            for (let v = 0; v < n; v += 1) {
                if (currentColor[v] === cell) {
                    targetCell.add(v);
                }
            }
        }
        const cellSize = (v: number): number =>
            currentColor.filter((c) => c === currentColor[v]).length;

        const entities = nodes.map((node, index) => {
            let state: EntityState = "unvisited";
            if (currentColor.length > 0) {
                if (cellSize(index) === 1) {
                    state = "sorted";
                } else if (targetCell.has(index)) {
                    state = index === targetVertex ? "active" : "comparing";
                }
            }
            if (best !== null && bestOrder.includes(node.label) && cellSize(index) === 1) {
                state = state === "active" ? "active" : "path";
            }
            return {
                ...node,
                state,
                metadata: { ...node.metadata, color: currentColor[index] ?? -1 },
            };
        });

        return {
            stepNumber: step,
            entities,
            edges: edges.map((edge) => {
                const source = edge.sourceId.replace("node-", "");
                const target = edge.targetId.replace("node-", "");
                const si = indexOf.get(source) ?? -1;
                const ti = indexOf.get(target) ?? -1;
                const active =
                    targetCell.has(si) &&
                    targetCell.has(ti) &&
                    currentColor[si] === currentColor[ti];
                return { ...edge, state: active ? "active" : "idle" };
            }),
            description,
            codeLineNumber,
            layout: "graph",
            meta,
        };
    };

    const degrees = neighbors.map((list) => list.length);
    const initial = normalize(degrees.map((degree) => `d${degree}`));
    currentColor = initial;
    yield snap(
        `Color every vertex by degree: ${labels.map((label, i) => `${label}=${initial[i]}`).join(", ")}.`,
        0,
        { colors: initial, distinct: new Set(initial).size },
    );
    step += 1;

    function* search(coloring: number[]): Generator<VisualFrame, void, unknown> {
        // shortcut: the individualization tree can have n! leaves.
        if (leaves >= MAX_LEAVES) {
            capped = true;
            return;
        }
        currentColor = coloring;
        targetVertex = null;
        yield snap(
            `Split classes by neighbor-color multisets, starting from ${new Set(coloring).size} class(es).`,
            1,
            {
                classes: new Set(coloring).size,
            },
        );
        step += 1;

        const refined = refine(coloring);
        currentColor = refined.color;
        yield snap(
            `Refinement reached a stable coloring in ${refined.rounds} round(s) with ${new Set(refined.color).size} class(es).`,
            2,
            { rounds: refined.rounds, classes: new Set(refined.color).size },
        );
        step += 1;

        const cells = new Map<number, number[]>();
        for (let v = 0; v < n; v += 1) {
            const c = refined.color[v] ?? 0;
            const list = cells.get(c) ?? [];
            list.push(v);
            cells.set(c, list);
        }
        const nonSingleton = [...cells.entries()]
            .filter(([, members]) => members.length > 1)
            .sort((a, b) => a[0] - b[0]);

        if (nonSingleton.length === 0) {
            leaves += 1;
            const cert = certificate(refined.color);
            yield snap(
                `Discrete coloring ${orderOf(refined.color).join(" < ")} gives certificate ${cert}.`,
                3,
                {
                    certificate: cert,
                    order: orderOf(refined.color),
                    leaves,
                },
            );
            step += 1;
            if (best === null || cert < best) {
                best = cert;
                bestOrder = orderOf(refined.color);
                yield snap(`New smallest certificate: ${best}.`, 5, {
                    best,
                    order: bestOrder,
                });
                step += 1;
            }
            return;
        }

        const target = nonSingleton[0] as [number, number[]];
        const cellColor = target[0];
        for (const vertex of target[1]) {
            targetVertex = vertex;
            currentColor = refined.color;
            yield snap(
                `Individualize ${labels[vertex]} at the front of the class of size ${target[1].length}.`,
                4,
                { vertex: labels[vertex], classSize: target[1].length },
            );
            step += 1;
            const next = refined.color.map((color, index) => {
                if (color > cellColor) {
                    return color + 1;
                }
                if (color === cellColor) {
                    return index === vertex ? cellColor : cellColor + 1;
                }
                return color;
            });
            yield* search(next);
        }
        targetVertex = null;
        currentColor = refined.color;
    }

    yield* search(initial);

    currentColor = Array.from({ length: n }, (_, v) => v);
    targetVertex = null;
    yield snap(
        capped
            ? `Search capped after ${leaves} leaves: the canonical form is undecided.`
            : `Canonical order ${bestOrder.join(" < ")} gives the smallest certificate ${best}.`,
        6,
        {
            best: capped ? "undecided" : (best ?? ""),
            order: bestOrder,
            leaves,
            canonical: !capped,
        },
    );
}

const module: AlgorithmModule = {
    id: "canonical-labeling-refinement",
    name: "Canonical Labeling (Individualization-Refinement)",
    category: "graph",
    complexity: { time: "O(n!) worst case", space: "O(n^2)" },
    defaultInput: { graph: DEFAULT_ADJACENCY },
    visualType: "graph",
    run,
    pseudocode: [
        "read the graph and color each vertex by its degree",
        "split every color class by the multiset of neighbor colors",
        "repeat the refinement until no class splits",
        "if all classes are singletons, encode the adjacency matrix in color order",
        "otherwise pick the first nonsingleton class and individualize each vertex",
        "recurse on every individualized coloring and keep the smallest encoding",
        "return the smallest encoding and the vertex order that produced it",
    ],
    education: {
        intuition:
            "Give every vertex a color, then let vertices that look different split apart. Degree is the first hint; after that a vertex is described by how many neighbors it has of each color. Refinement continues until the description stops changing. If some class still holds several vertices, they are genuinely symmetric so far, and the only way to tell them apart is to guess: pick one, make it unique, and refine again. Trying every guess and keeping the smallest final adjacency string removes the guess from the answer.",
        invariants: [
            "Refinement only splits classes, so a class never gains vertices it did not already contain.",
            "Isomorphic graphs always reach the same stable partition, independent of vertex names.",
            "Every leaf of the search tree is a discrete coloring and therefore a permutation of the vertices.",
            "The minimum certificate over all leaves depends only on the isomorphism class.",
        ],
        correctness:
            "At a stable coloring, two vertices in the same class have identical neighbor-color multisets, so no isomorphism-invariant rule can separate them without a guess. Individualizing one vertex and recursing enumerates every way of breaking that symmetry, because each discrete coloring is reached from exactly one chain of individualizations. Taking the lexicographically smallest adjacency string over all leaves therefore gives the same value for any relabeling of an isomorphic graph, which is the definition of a canonical form. Conversely, two isomorphic graphs produce the same set of leaves up to relabeling, so their minima agree.",
        complexityRationale:
            "Each refinement pass costs O(n + m) and produces at most n classes, so a branch costs O(n(n + m)) before any pruning. In the worst case the search tree has n! leaves, one per permutation, giving O(n! (n + m)) time. The certificate is an n(n-1)/2-bit string, and each recursion level stores one coloring of n entries, so space is O(n^2) including the certificate.",
        uses: [
            "Graph isomorphism testing and database deduplication",
            "Symmetry detection for SAT and constraint solvers",
            "Canonical forms for chemical and molecular graphs",
            "Indexing graph patterns in data mining",
        ],
        references: [
            "B. D. McKay and A. Piperno, Practical graph isomorphism II, Journal of Symbolic Computation 60 (2014)",
            "B. Weisfeiler, On construction and identification of graphs, Lecture Notes in Mathematics 558, Springer, 1976",
            "M. Furer, W. Schnyder, and E. Specker, Normal forms for trivalent graphs and graphs of bounded valence, STOC 1983",
        ],
        workedExample:
            "Two triangles joined by the edge C-D have no vertex of unique degree: C and D have degree 3 while the other four have degree 2. Refinement cannot split the four degree-2 vertices, because each sees one degree-3 neighbor and one degree-2 neighbor. Individualizing A and refining separates B from E and F, and the search continues until every class is a singleton. The smallest certificate is attained by an order that lists the two triangles consistently, and the same value appears no matter how the six vertices were originally named.",
    },
};

export default module;
