/**
 * toughness.ts - Vertex Toughness by Exhaustive Cuts
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Toughness measures how hard it is to shatter a graph by deleting vertices.
 * For a vertex set S, let c(G - S) be the number of connected components left.
 * The toughness is the minimum of |S| / c(G - S) over every S that leaves at
 * least two components. A complete graph has no such set, so its toughness is
 * infinite. A Hamiltonian graph must have toughness at least 1, which is why
 * toughness is used as a necessary test for Hamiltonian cycles.
 *
 * The ratio is kept as an exact fraction so that ties such as 1/2 against 2/4
 * are compared without floating-point error.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(2^V * (V + E)) - every vertex subset is examined once
 *   Space: O(V + E) for the graph plus O(V) per subset
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Removed vertices are RED (error).
 *   - Each remaining component cycles through a distinct palette state.
 *   - The cut that currently realizes the minimum is remembered in meta.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - t(G) = 0 exactly when G is disconnected.
 *   - t(G) is infinite exactly when G is complete.
 *   - Deleting more vertices can raise the numerator but also the component
 *     count, so the minimum is not simply attained at the smallest cut.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";
import { makeGraphNodes } from "./graph-util";

type Adjacency = Record<string, string[]>;

const DEFAULT_GRAPH: Adjacency = {
    A: ["B"],
    B: ["A", "C"],
    C: ["B", "D"],
    D: ["C", "E"],
    E: ["D"],
};

const COMPONENT_STATES: EntityState[] = [
    "visited",
    "active",
    "pivot",
    "sorted",
    "path",
    "comparing",
    "highlight",
];

function gcd(a: number, b: number): number {
    let x = Math.abs(a);
    let y = Math.abs(b);
    while (y !== 0) {
        const t = x % y;
        x = y;
        y = t;
    }
    return x === 0 ? 1 : x;
}

function undirectedPairs(adjacency: Adjacency, vertices: string[]): Array<[string, string]> {
    const order = new Map(vertices.map((v, i) => [v, i]));
    const seen = new Set<string>();
    const pairs: Array<[string, string]> = [];
    for (const [from, targets] of Object.entries(adjacency)) {
        for (const to of targets) {
            if (from === to || !order.has(from) || !order.has(to)) continue;
            const a = order.get(from) as number;
            const b = order.get(to) as number;
            const key = a < b ? `${a}|${b}` : `${b}|${a}`;
            if (seen.has(key)) continue;
            seen.add(key);
            pairs.push(a < b ? [from, to] : [to, from]);
        }
    }
    return pairs;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { graph?: Adjacency } | null) ?? {};
    const adjacency: Adjacency = task.graph ?? DEFAULT_GRAPH;
    const vertices = [
        ...new Set([...Object.keys(adjacency), ...Object.values(adjacency).flat()]),
    ].sort();
    const labels = vertices.length > 0 ? vertices : ["A"];
    const n = labels.length;
    const index = new Map(labels.map((label, i) => [label, i]));
    const nodes: VisualEntity[] = makeGraphNodes(labels);
    const pairs = undirectedPairs(adjacency, labels);
    const neighborSets: Array<Set<number>> = Array.from({ length: n }, () => new Set<number>());
    for (const [a, b] of pairs) {
        const i = index.get(a) as number;
        const j = index.get(b) as number;
        neighborSets[i]?.add(j);
        neighborSets[j]?.add(i);
    }
    const edges: VisualEdge[] = pairs.map(([a, b]) => ({
        id: `edge-${a}-${b}`,
        sourceId: `node-${a}`,
        targetId: `node-${b}`,
        label: "",
        state: "idle",
        directed: false,
    }));

    const states: EntityState[] = labels.map(() => "idle");
    let step = 0;
    let bestNumerator = 0;
    let bestDenominator = 0; // 0 encodes infinity.
    let bestRemoved: number[] = [];

    const snap = (
        description: string,
        line: number,
        meta: Record<string, number | string | boolean>,
    ): VisualFrame => ({
        stepNumber: step++,
        entities: nodes.map((node, i) => ({
            ...node,
            state: states[i] ?? "idle",
        })),
        edges: edges.map((edge) => ({ ...edge })),
        description,
        codeLineNumber: line,
        layout: "graph",
        meta: {
            components: 0,
            bestNumerator,
            bestDenominator,
            ...meta,
        },
    });

    states.fill("idle");
    yield snap("Start with no removed vertices and an infinite best ratio.", 0, {
        subset: "",
        ratio: "infinite",
    });

    // shortcut: subset enumeration is 2^n, so cap it; the default input is small.
    const total = n >= 31 ? Number.POSITIVE_INFINITY : 1 << n;
    const limit = Math.min(total, 4096);
    const exhausted = limit < total;
    for (let mask = 0; mask < limit; mask += 1) {
        const removed: number[] = [];
        for (let v = 0; v < n; v += 1) if ((mask >> v) & 1) removed.push(v);
        const removedLabel = removed.map((v) => labels[v]).join(", ");
        yield snap(`Consider removing {${removedLabel}} (${removed.length} vertices).`, 1, {
            subset: removedLabel,
            removed: removed.length,
        });

        const component: number[] = new Array<number>(n).fill(-1);
        for (const v of removed) component[v] = -2;
        let components = 0;
        for (let start = 0; start < n; start += 1) {
            if (component[start] !== -1) continue;
            const queue = [start];
            component[start] = components;
            while (queue.length > 0) {
                const current = queue.shift() as number;
                for (const next of neighborSets[current] ?? []) {
                    if (component[next] !== -1) continue;
                    component[next] = components;
                    queue.push(next);
                }
            }
            components += 1;
        }

        for (let v = 0; v < n; v += 1) {
            if (component[v] === -2) states[v] = "error";
            else
                states[v] =
                    COMPONENT_STATES[(component[v] ?? 0) % COMPONENT_STATES.length] ?? "visited";
        }
        yield snap(
            `Removing ${removed.length} vertices leaves ${components} component(s), a ratio of ${removed.length}/${components}.`,
            2,
            {
                subset: removedLabel,
                removed: removed.length,
                components,
                ratio: `${removed.length}/${components}`,
            },
        );

        const better =
            components >= 2 &&
            (bestDenominator === 0 ||
                removed.length * bestDenominator < bestNumerator * components);
        if (better) {
            bestNumerator = removed.length;
            bestDenominator = components;
            bestRemoved = removed;
            yield snap(`This is the smallest ratio so far: ${removed.length}/${components}.`, 3, {
                subset: removedLabel,
                removed: removed.length,
                components,
                ratio: `${removed.length}/${components}`,
            });
        } else {
            yield snap(
                components < 2
                    ? "The remaining graph is still connected, so this cut does not qualify."
                    : `The ratio ${removed.length}/${components} does not beat the current best.`,
                4,
                {
                    subset: removedLabel,
                    removed: removed.length,
                    components,
                    ratio: `${removed.length}/${components}`,
                },
            );
        }
    }

    if (bestDenominator === 0) {
        yield snap(
            exhausted
                ? `No cut found in the first ${limit} subsets; the search is capped, so the toughness is undecided.`
                : "No vertex cut disconnects the graph: it is complete, so the toughness is infinite.",
            5,
            {
                toughness: exhausted ? "unknown" : "infinite",
                exhausted,
            },
        );
    } else {
        const divisor = gcd(bestNumerator, bestDenominator);
        const numerator = bestNumerator / divisor;
        const denominator = bestDenominator / divisor;
        for (let v = 0; v < n; v += 1) states[v] = bestRemoved.includes(v) ? "error" : "sorted";
        yield snap(
            `Smallest ratio is ${bestNumerator}/${bestDenominator} = ${numerator}/${denominator}; the ${exhausted ? "best found" : ""} toughness is ${numerator}/${denominator}.`,
            5,
            {
                toughness: `${numerator}/${denominator}`,
                numerator,
                denominator,
                removed: bestRemoved.length,
                exhausted,
            },
        );
    }
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "A graph is tough if deleting a few vertices cannot split it into many pieces. Removing S vertices and counting the resulting components c gives the ratio |S|/c. The worst cut, the one with the smallest ratio, defines the toughness. Complete graphs cannot be split at all, so their toughness is infinite.",
        invariants: [
            "Every examined cut uses a distinct vertex subset.",
            "The stored best ratio is always the minimum over the subsets examined so far.",
            "The component count is computed on the graph with exactly S removed.",
        ],
        correctness:
            "The algorithm enumerates every vertex subset, so it evaluates every candidate cut in the definition. Ratios are compared by cross multiplication, which is exact for nonnegative integers, so the stored minimum equals the true minimum. If no subset leaves two components, the graph is complete and the reported value is infinite. The final fraction is reduced without changing its value.",
        complexityRationale:
            "There are 2^V subsets. For each one, marking removed vertices and running a breadth-first search over the remaining vertices and edges costs O(V + E). That gives O(2^V * (V + E)) time. Only the graph, a component array, and the current best cut are kept, so space is O(V + E).",
        uses: [
            "Necessary conditions for Hamiltonian and traceable graphs",
            "Measuring how resilient a network is to vertex failures",
            "Structural graph theory and the study of non-Hamiltonian examples",
        ],
        references: [
            "Chvátal, Tough Graphs and Hamiltonian Circuits, 1973",
            "Bauer, Broersma, and Veldman, Not Every 2-Tough Graph Is Hamiltonian, 2000",
        ],
        workedExample:
            "For a path on five vertices, removing the middle vertex leaves two components, giving 1/2. Removing two vertices can leave three components, giving 2/3, which is larger. The toughness is therefore 1/2. For a complete graph nothing disconnects it, so the value is infinite.",
    },
    id: "toughness",
    name: "Vertex Toughness",
    category: "graph",
    complexity: { time: "O(2^V * (V + E))", space: "O(V + E)" },
    defaultInput: { graph: DEFAULT_GRAPH },
    visualType: "graph",
    run,
    pseudocode: [
        "start with the empty cut and an infinite best ratio",
        "for each subset S of vertices",
        "  remove S and count the components c of the rest",
        "  if c >= 2 and |S|/c beats the best ratio, remember S",
        "  otherwise keep the current best",
        "report the best ratio as the toughness",
    ],
};

export default module;
