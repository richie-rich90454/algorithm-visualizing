/**
 * tree-depth-exact.ts - Tree-Depth by Subset Dynamic Programming
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Tree-depth measures how close a graph is to a star-like elimination tree. It
 * is defined recursively: the empty graph has depth 0, an edgeless graph has
 * depth 1, a disconnected graph takes the maximum over its components, and a
 * connected graph has depth 1 plus the minimum depth after deleting one
 * vertex. Equivalently it is the smallest number of ranks in a vertex ranking,
 * where every path between equal-ranked vertices contains a higher rank.
 *
 * Because the recurrence only asks about subsets of vertices, a bitmask table
 * computes every induced subgraph exactly once, in increasing subset size.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(2^n * (n + m)) over all subsets
 *   Space: O(2^n) for the depth table
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Vertices still in the subset are ORANGE (visited).
 *   - The vertex chosen for deletion is YELLOW (comparing).
 *   - Vertices already removed are GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - A path on n vertices has tree-depth ceil(log2(n + 1)).
 *   - A complete graph on n vertices has tree-depth n.
 *   - Disconnected graphs combine by maximum, not by sum.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualFrame } from "@/types";
import { makeGraphNodes } from "./graph-util";

type Task = { graph?: Record<string, string[]> };

const DEFAULT_GRAPH: Record<string, string[]> = {
    A: ["B", "D"],
    B: ["A", "C"],
    C: ["B", "D"],
    D: ["C", "A"],
};

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Task | null) ?? {};
    const raw = task.graph ?? DEFAULT_GRAPH;
    const labels = [...new Set([...Object.keys(raw), ...Object.values(raw).flat()])].sort();
    const n = labels.length;
    const index = new Map(labels.map((v, i) => [v, i] as const));

    const adjMask = new Array<number>(n).fill(0);
    for (const [u, targets] of Object.entries(raw)) {
        for (const v of targets) {
            if (!index.has(u) || !index.has(v) || u === v) continue;
            adjMask[index.get(u) as number] |= 1 << (index.get(v) as number);
            adjMask[index.get(v) as number] |= 1 << (index.get(u) as number);
        }
    }

    const nodes = makeGraphNodes(n > 0 ? labels : ["A"]);
    let step = 0;
    let mask = 0;
    let chosen = "";
    let highlighted = new Set<string>();

    const snap = (
        description: string,
        line: number,
        meta: Record<string, MetaValue> = {},
    ): VisualFrame => {
        for (const node of nodes) {
            const id = String(node.value);
            const bit = 1 << (index.get(id) ?? 0);
            const state: EntityState =
                id === chosen
                    ? "comparing"
                    : highlighted.has(id)
                      ? "active"
                      : mask & bit
                        ? "visited"
                        : "sorted";
            node.state = state;
        }
        const edges = [];
        const shown = new Set<string>();
        for (let i = 0; i < n; i += 1) {
            for (let j = i + 1; j < n; j += 1) {
                if (!(adjMask[i]! & (1 << j))) continue;
                const a = labels[i] as string;
                const b = labels[j] as string;
                const key = `${a}|${b}`;
                if (shown.has(key)) continue;
                shown.add(key);
                const inside = (mask & (1 << i)) !== 0 && (mask & (1 << j)) !== 0;
                edges.push({
                    id: `edge-${a}-${b}`,
                    sourceId: `node-${a}`,
                    targetId: `node-${b}`,
                    label: "",
                    state: inside ? ("idle" as const) : ("sorted" as const),
                    directed: false,
                });
            }
        }
        const frame: VisualFrame = {
            stepNumber: step,
            entities: nodes.map((node) => ({ ...node })),
            edges,
            description,
            codeLineNumber: line,
            layout: "graph",
            meta,
        };
        step += 1;
        return frame;
    };

    const labelOf = (value: number): string =>
        labels.filter((_, i) => value & (1 << i)).join("") || "empty";

    yield snap(`Computing tree-depth of ${n} vertex(es) with subset DP.`, 0, {
        vertices: n,
        edges: adjMask.reduce((sum, bits) => sum + popcount(bits), 0) / 2,
    });

    if (n > 12) {
        yield snap("More than twelve vertices: the subset table is too large for this view.", 0, {
            vertices: n,
        });
        return;
    }

    const full = (1 << n) - 1;
    const td = new Array<number>(1 << n).fill(0);
    let lineTwoShown = false;
    let lineThreeShown = false;
    let lineFourShown = false;
    let lineFiveShown = false;
    let lineSixShown = false;
    let lineSevenShown = false;

    for (let value = 0; value <= full; value += 1) {
        mask = value;
        chosen = "";
        highlighted = new Set<string>();
        if (value === 0) {
            td[0] = 0;
            yield snap("The empty subset has tree-depth 0.", 1, { mask: "empty", treeDepth: 0 });
            continue;
        }

        const components: number[] = [];
        let left = value;
        while (left !== 0) {
            const start = left & -left;
            let component = 0;
            let frontier = start;
            while (frontier !== 0) {
                component |= frontier;
                let next = 0;
                for (let b = 0; b < n; b += 1) {
                    if (frontier & (1 << b)) next |= adjMask[b] as number;
                }
                frontier = next & value & ~component;
            }
            components.push(component);
            left &= ~component;
        }

        const first = components[0] as number;
        const hasEdge = (adjMask[Math.log2(first & -first)] as number) & value;

        if (components.length > 1) {
            if (!lineThreeShown) {
                lineThreeShown = true;
                yield snap(
                    `${labelOf(value)} splits into ${components.length} components.`,
                    3,
                    { mask: labelOf(value), components: components.map(labelOf).join(";") },
                );
            }
            let best = 0;
            let bestComponent = 0;
            for (const component of components) {
                if (td[component]! > best) {
                    best = td[component] as number;
                    bestComponent = component;
                }
            }
            td[value] = best;
            highlighted = new Set(
                labels.filter((_, i) => bestComponent & (1 << i)),
            );
            if (!lineFourShown) {
                lineFourShown = true;
                yield snap(
                    `Take the maximum over components: tree-depth ${best}.`,
                    4,
                    { mask: labelOf(value), treeDepth: best, components: components.map(labelOf).join(";") },
                );
            }
            continue;
        }

        if (hasEdge === 0) {
            td[value] = 1;
            if (!lineTwoShown) {
                lineTwoShown = true;
                yield snap(`No edge inside ${labelOf(value)}: tree-depth 1.`, 2, {
                    mask: labelOf(value),
                    treeDepth: 1,
                });
            }
            continue;
        }

        let best = Infinity;
        let bestVertex = -1;
        for (let v = 0; v < n; v += 1) {
            if (!(value & (1 << v))) continue;
            const candidate = 1 + (td[value & ~(1 << v)] as number);
            if (candidate < best) {
                best = candidate;
                bestVertex = v;
            }
        }
        td[value] = best;
        chosen = labels[bestVertex] as string;
        if (!lineFiveShown) {
            lineFiveShown = true;
            yield snap(`Try deleting each vertex; ${chosen} is best so far.`, 5, {
                mask: labelOf(value),
                chosen,
                best,
            });
        }
        if (!lineSixShown) {
            lineSixShown = true;
            yield snap(`1 + tree-depth(${labelOf(value & ~(1 << bestVertex))}) = ${best}.`, 6, {
                mask: labelOf(value),
                chosen,
                treeDepth: best,
            });
        }
        if (!lineSevenShown) {
            lineSevenShown = true;
            yield snap(`Memoize tree-depth(${labelOf(value)}) = ${best}.`, 7, {
                mask: labelOf(value),
                chosen,
                treeDepth: best,
            });
        }
    }

    mask = full;
    chosen = "";
    highlighted = new Set(labels);
    yield snap(`Done: tree-depth of the whole graph is ${td[full]}.`, 8, {
        treeDepth: td[full] as number,
        vertices: n,
    });
}

/** Number of set bits in a 32-bit mask. */
function popcount(value: number): number {
    let v = value;
    let count = 0;
    while (v !== 0) {
        v &= v - 1;
        count += 1;
    }
    return count;
}

const module: AlgorithmModule = {
    id: "tree-depth-exact",
    name: "Tree-Depth (Exact)",
    category: "graph",
    complexity: { time: "O(2^n * (n + m))", space: "O(2^n)" },
    defaultInput: { graph: DEFAULT_GRAPH },
    visualType: "graph",
    run,
    pseudocode: [
        "read the graph and encode each vertex subset as a bitmask",
        "the empty subset has tree-depth 0",
        "if the induced subgraph has no edge, its tree-depth is 1",
        "split the subset into connected components",
        "if there is more than one component, take the maximum tree-depth among them",
        "otherwise try deleting each vertex v",
        "compute 1 plus the tree-depth of the remaining subset",
        "keep the smallest over all v and memoize it",
        "done: report the tree-depth of the whole vertex set",
    ],
    education: {
        intuition:
            "Tree-depth asks how tall a nested deletion tree must be. Pick a vertex to delete, recurse on the pieces, and stack one level on top. If the graph is already split, the pieces can sit side by side and share levels, so the cost is the tallest piece rather than their sum. This is exactly the height of a closure forest.",
        invariants: [
            "td[0] = 0 and td[S] depends only on the induced subgraph on S.",
            "For a disconnected S, td[S] is the maximum over its components.",
            "For a connected S with an edge, td[S] = 1 + min over v of td[S minus v].",
        ],
        correctness:
            "The recurrence is the definition of tree-depth written for subsets. Processing masks in increasing numeric order is valid because every mask without one vertex is smaller than the mask itself, so its entry is already final. The table therefore contains the exact value for every induced subgraph, including the whole graph.",
        complexityRationale:
            "There are 2^n subsets. Finding the components of one subset scans at most n vertices and their adjacency masks, and the deletion loop tries at most n vertices, so each subset costs O(n + m) and the total is O(2^n * (n + m)). One number per subset is O(2^n) space.",
        uses: [
            "Fixed-parameter algorithms whose runtime is driven by tree-depth",
            "Measuring how treelike a network is for sparse matrix work",
            "Designing elimination orders for recursive graph algorithms",
        ],
        references: [
            "Nešetřil and Ossona de Mendez, Sparsity: Graphs, Structures, and Algorithms, 2012",
            "Bodlaender, Gilbert, Hafsteinsson and Kloks, Approximating Treewidth, Pathwidth, and Minimum Elimination Tree Height, 1992",
            "Pothen, The Complexity of Optimal Elimination Trees",
        ],
        workedExample:
            "A 4-cycle: deleting any vertex leaves a path on three vertices, whose tree-depth is 2, so the cycle has tree-depth 3. A path on four vertices also has depth 3, while a star with four leaves has depth 2 because deleting the center leaves isolated vertices of depth 1.",
    },
};

export default module;
