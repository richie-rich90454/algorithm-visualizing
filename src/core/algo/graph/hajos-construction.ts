/**
 * hajos-construction.ts – Hajós Construction
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The Hajós construction combines two k-chromatic graphs into a third
 * k-chromatic graph. Delete one edge (u, v) from the first graph and one edge
 * (x, y) from the second, identify u with x, and join v to y. When both inputs
 * are k-critical (every proper subgraph is (k−1)-colorable), the result is
 * again k-critical. Iterating the operation builds the family of graphs that
 * generate the k-chromatic graphs, which is the constructive half of Hajós's
 * characterization of chromatic number.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(2^n · n) for the exact chromatic-number check on the result
 *   Space: O(V + E) for the merged adjacency map
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The two edges chosen for deletion are YELLOW (comparing).
 *   - The vertices being identified are ORANGE (pivot).
 *   - The newly added edge is BLUE (active); the final graph is GREEN.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Two triangles produce a 5-cycle, so the construction can change the
 *     graph drastically while preserving 3-chromaticity.
 *   - Two K4's produce a 4-chromatic graph on seven vertices.
 *   - Hajós graphs are exactly the graphs obtainable from complete graphs by
 *     this operation plus vertex deletion.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualFrame } from "@/types";
import { makeGraphNodes } from "./graph-util";

type Adjacency = Record<string, string[]>;
type Meta = Record<string, number | string | boolean | Array<number | string>>;

const MAX_INPUT_VERTICES = 7;

interface HajosInput {
    graphA?: Adjacency;
    graphB?: Adjacency;
    edgeA?: [string, string];
    edgeB?: [string, string];
}

const DEFAULT_A: Adjacency = {
    A: ["B", "C", "D"],
    B: ["A", "C", "D"],
    C: ["A", "B", "D"],
    D: ["A", "B", "C"],
};

const DEFAULT_B: Adjacency = {
    E: ["F", "G", "H"],
    F: ["E", "G", "H"],
    G: ["E", "F", "H"],
    H: ["E", "F", "G"],
};

function normalize(source: Adjacency): Adjacency {
    const labels = [...new Set([...Object.keys(source), ...Object.values(source).flat()])].sort();
    const sets = new Map(labels.map((label) => [label, new Set<string>()]));
    for (const [u, neighbors] of Object.entries(source)) {
        const su = sets.get(u);
        if (!su) continue;
        for (const v of neighbors) {
            if (v === u) continue;
            const sv = sets.get(v);
            if (!sv) continue;
            su.add(v);
            sv.add(u);
        }
    }
    const adjacency: Adjacency = {};
    for (const label of labels) adjacency[label] = [...(sets.get(label) as Set<string>)].sort();
    return adjacency;
}

function pickEdge(adjacency: Adjacency, wanted?: [string, string]): [string, string] | null {
    if (wanted) {
        const [a, b] = wanted;
        if ((adjacency[a] ?? []).includes(b)) return a < b ? [a, b] : [b, a];
    }
    for (const u of Object.keys(adjacency).sort()) {
        const neighbors = adjacency[u] ?? [];
        if (neighbors.length > 0) {
            const v = [...neighbors].sort()[0] as string;
            return u < v ? [u, v] : [v, u];
        }
    }
    return null;
}

function chromaticNumber(adjacency: Map<string, Set<string>>): number {
    const vertices = [...adjacency.keys()].sort();
    const n = vertices.length;
    if (n === 0) return 0;
    const index = new Map(vertices.map((v, i) => [v, i]));
    const masks = vertices.map((v) => {
        let mask = 0;
        for (const w of adjacency.get(v) ?? []) {
            const j = index.get(w);
            if (j !== undefined) mask |= 1 << j;
        }
        return mask;
    });
    for (let k = 1; k <= n; k += 1) {
        const color = new Array<number>(n).fill(-1);
        const assign = (i: number): boolean => {
            if (i === n) return true;
            for (let c = 0; c < k; c += 1) {
                let ok = true;
                for (let j = 0; j < i; j += 1) {
                    if (((masks[i] ?? 0) & (1 << j)) !== 0 && color[j] === c) {
                        ok = false;
                        break;
                    }
                }
                if (!ok) continue;
                color[i] = c;
                if (assign(i + 1)) return true;
                color[i] = -1;
            }
            return false;
        };
        if (assign(0)) return k;
    }
    return n;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as HajosInput | null) ?? {};
    const graphA = normalize(task.graphA ?? DEFAULT_A);
    const graphB = normalize(task.graphB ?? DEFAULT_B);

    const rename = new Map<string, string>();
    const used = new Set(Object.keys(graphA));
    for (const label of Object.keys(graphB).sort()) {
        let name = label;
        while (used.has(name)) name += "'";
        rename.set(label, name);
        used.add(name);
    }

    const adjacency = new Map<string, Set<string>>();
    const addVertex = (v: string): void => {
        if (!adjacency.has(v)) adjacency.set(v, new Set());
    };
    const addEdge = (u: string, v: string): void => {
        if (u === v) return;
        addVertex(u);
        addVertex(v);
        (adjacency.get(u) as Set<string>).add(v);
        (adjacency.get(v) as Set<string>).add(u);
    };
    const removeEdge = (u: string, v: string): void => {
        adjacency.get(u)?.delete(v);
        adjacency.get(v)?.delete(u);
    };

    for (const [u, neighbors] of Object.entries(graphA)) {
        addVertex(u);
        for (const v of neighbors) addEdge(u, v);
    }
    for (const [u, neighbors] of Object.entries(graphB)) {
        const uu = rename.get(u) as string;
        addVertex(uu);
        for (const v of neighbors) addEdge(uu, rename.get(v) as string);
    }

    const edgeA = pickEdge(graphA, task.edgeA);
    const edgeBPicked = pickEdge(graphB, task.edgeB);
    const edgeB: [string, string] | null = edgeBPicked
        ? [rename.get(edgeBPicked[0]) as string, rename.get(edgeBPicked[1]) as string]
        : null;

    let step = 0;
    const snap = (
        description: string,
        line: number,
        meta: Meta,
        nodeStates: Record<string, EntityState> = {},
        edgeStates: Array<[string, string, EntityState]> = [],
    ): VisualFrame => {
        const labels = [...adjacency.keys()].sort();
        const entities = makeGraphNodes(labels).map((node) => ({
            ...node,
            state: nodeStates[node.label] ?? ("unvisited" as EntityState),
        }));
        const edges: VisualEdge[] = [];
        const seen = new Set<string>();
        for (const u of labels) {
            for (const v of [...(adjacency.get(u) ?? [])].sort()) {
                const key = u < v ? `${u}-${v}` : `${v}-${u}`;
                if (seen.has(key)) continue;
                seen.add(key);
                let state: EntityState = "idle";
                for (const [a, b, s] of edgeStates) {
                    if ((a === u && b === v) || (a === v && b === u)) state = s;
                }
                edges.push({
                    id: `edge-${key}`,
                    sourceId: `node-${u}`,
                    targetId: `node-${v}`,
                    label: "",
                    state,
                    directed: false,
                });
            }
        }
        return {
            stepNumber: step++,
            entities,
            edges,
            description,
            codeLineNumber: line,
            layout: "graph",
            meta,
        };
    };

    if (
        Object.keys(graphA).length > MAX_INPUT_VERTICES ||
        Object.keys(graphB).length > MAX_INPUT_VERTICES
    ) {
        yield snap(
            `Inputs have ${Object.keys(graphA).length} and ${Object.keys(graphB).length} vertices; the exact chromatic certificate is capped at ${MAX_INPUT_VERTICES} per input.`,
            0,
            { chromaticResult: "undecided", capped: true },
        );
        return;
    }

    const chromaticA = chromaticNumber(
        new Map(Object.entries(graphA).map(([u, ns]) => [u, new Set(ns)])),
    );
    const chromaticB = chromaticNumber(
        new Map(Object.entries(graphB).map(([u, ns]) => [u, new Set(ns)])),
    );

    yield snap(`Two inputs: G1 is ${chromaticA}-chromatic and G2 is ${chromaticB}-chromatic.`, 0, {
        chromaticA,
        chromaticB,
    });

    if (!edgeA || !edgeB) {
        yield snap("An input has no edge to delete, so the construction stops.", 5, {
            chromaticA,
            chromaticB,
            vertices: adjacency.size,
        });
        return;
    }

    const [u, v] = edgeA;
    const [x, y] = edgeB;
    yield snap(
        `Choose edge ${u}–${v} in G1 and edge ${x}–${y} in G2.`,
        1,
        { edgeA: `${u}-${v}`, edgeB: `${x}-${y}` },
        { [u]: "comparing", [v]: "comparing", [x]: "comparing", [y]: "comparing" },
        [
            [u, v, "comparing"],
            [x, y, "comparing"],
        ],
    );

    removeEdge(u, v);
    yield snap(
        `Delete ${u}–${v} from G1.`,
        2,
        { removed: `${u}-${v}` },
        {
            [u]: "active",
            [v]: "active",
        },
    );

    removeEdge(x, y);
    yield snap(
        `Delete ${x}–${y} from G2.`,
        2,
        { removed: `${x}-${y}` },
        {
            [x]: "active",
            [y]: "active",
        },
    );

    if (x !== u) {
        for (const w of [...(adjacency.get(x) ?? [])].sort()) addEdge(u, w);
        adjacency.delete(x);
        for (const neighbors of adjacency.values()) neighbors.delete(x);
    }
    yield snap(
        `Identify ${x} with ${u}: the two endpoints become one vertex.`,
        3,
        { merged: x === u ? u : `${x}=${u}` },
        { [u]: "pivot" },
    );

    addEdge(v, y);
    yield snap(
        `Add the edge ${v}–${y}; the construction is complete.`,
        4,
        { added: `${v}-${y}` },
        { [v]: "active", [y]: "active" },
        [[v, y, "active"]],
    );

    const chromaticResult = chromaticNumber(adjacency);
    const finalStates: Record<string, EntityState> = {};
    for (const label of adjacency.keys()) finalStates[label] = "sorted";
    yield snap(
        `Result is ${chromaticResult}-chromatic on ${adjacency.size} vertices.`,
        5,
        {
            chromaticA,
            chromaticB,
            chromaticResult,
            vertices: adjacency.size,
            edges: [...adjacency.values()].reduce((sum, set) => sum + set.size, 0) / 2,
        },
        finalStates,
    );
}

const module: AlgorithmModule = {
    id: "hajos-construction",
    name: "Hajós Construction",
    category: "graph",
    complexity: { time: "O(2^n · n)", space: "O(V + E)" },
    defaultInput: {
        graphA: DEFAULT_A,
        graphB: DEFAULT_B,
        edgeA: ["A", "B"],
        edgeB: ["E", "F"],
    },
    visualType: "graph",
    run,
    pseudocode: [
        "start with two k-chromatic graphs G1 and G2",
        "choose an edge (u, v) in G1 and an edge (x, y) in G2",
        "delete both chosen edges",
        "identify u with x into a single vertex",
        "add the edge between v and y",
        "done: the result is k-chromatic when both inputs are k-critical",
    ],
    education: {
        intuition:
            "Hajós's operation glues two hard graphs together at a single vertex while rewiring one edge. The identification removes the easy escape route through the deleted edges, and the new edge restores the chromatic pressure, so a coloring of the result would give a coloring of one input after undoing the operation.",
        invariants: [
            "The identified vertex is the only place where the two inputs share a vertex.",
            "Every coloring of the result restricts to a coloring of each input.",
            "If both inputs are k-critical, the result has no (k−1)-coloring.",
        ],
        correctness:
            "Suppose the result were (k−1)-colorable. The two inputs overlap only at the identified vertex u=x. The colors on that shared vertex split the coloring into a color on G1 and a color on G2. In G1 the deleted edge u–v is missing but v–y was added, so either v and y differ or they share a color; in the latter case the G2 side is a (k−1)-coloring of G2 with x and y equal. Both alternatives contradict the k-criticality of the corresponding input. Hence the result is k-chromatic.",
        complexityRationale:
            "Merging and rewiring touch each endpoint once, so the construction itself is linear in V + E. The displayed chromatic-number certificate uses exhaustive backtracking over at most n vertices and k colors, bounded by O(2^n · n) for the small graphs shown.",
        uses: [
            "Constructive proofs about chromatic-critical graphs",
            "Generating hard coloring instances for solver benchmarks",
            "Teaching the structure theory behind the Hajós characterization",
        ],
        references: [
            "Hajós, Über eine Konstruktion nicht n-färbbarer Graphen (1961)",
            "Jensen and Toft, Graph Coloring Problems (1995)",
            "Diestel, Graph Theory, Chapter 5",
        ],
        workedExample:
            "Two triangles: delete A–B and E–F, identify A with E, add B–F. The five remaining vertices lie on the cycle A–C–B–F–G–A, so the result is a 5-cycle, which is still 3-chromatic. Two K4's instead give a 7-vertex graph that still needs 4 colors.",
    },
};

export default module;
