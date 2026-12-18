/**
 * k-plex-enumeration.ts - Maximal k-Plex Enumeration
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A k-plex is a vertex set in which every member has at least |S| - k
 * neighbors inside the set. It relaxes a clique (k = 1) by allowing each
 * member to miss at most k - 1 of the others. The module enumerates every
 * nonempty subset as a bitmask, keeps the ones that satisfy the degree
 * condition, and then removes any kept subset contained in a larger one,
 * leaving exactly the maximal k-plexes.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(2^n · n^2 + 4^n) worst case for the enumeration and filter
 *   Space: O(2^n) for the kept subsets
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Members of the subset under test are YELLOW (comparing).
 *   - A kept k-plex is CYAN (highlight).
 *   - Maximal k-plexes turn GREEN (sorted) at the end.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Every clique is a k-plex for every k >= 1.
 *   - A k-plex of size s has minimum internal degree at least s - k.
 *   - Maximality is inclusion, not size.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEdge, VisualFrame } from "@/types";
import { makeGraphNodes } from "./graph-util";

type Adjacency = Record<string, string[]>;

interface KPlexInput {
    graph?: Adjacency;
    k?: number;
}

const DEFAULT_GRAPH: Adjacency = {
    A: ["B", "C", "D", "E"],
    B: ["A", "C", "D"],
    C: ["A", "B", "D"],
    D: ["A", "B", "C"],
    E: ["A"],
};
const DEFAULT_K = 2;
const MAX_VERTICES = 10;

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

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as KPlexInput | null) ?? {};
    const adjacency = normalize(task.graph ?? DEFAULT_GRAPH);
    const labels = Object.keys(adjacency).slice(0, MAX_VERTICES);
    const n = labels.length;
    const index = new Map(labels.map((label, i) => [label, i]));
    const neighbors = labels.map((label) =>
        (adjacency[label] ?? [])
            .map((other) => index.get(other))
            .filter((v): v is number => v !== undefined),
    );
    const k = Math.max(1, Math.min(n || 1, Math.floor(Number(task.k ?? DEFAULT_K)) || DEFAULT_K));
    const nodes = makeGraphNodes(labels);

    const edges: VisualEdge[] = [];
    const seen = new Set<string>();
    for (let u = 0; u < n; u += 1) {
        for (const v of neighbors[u] ?? []) {
            const key = u < v ? `${u}-${v}` : `${v}-${u}`;
            if (seen.has(key)) continue;
            seen.add(key);
            edges.push({
                id: `edge-${key}`,
                sourceId: `node-${labels[u]}`,
                targetId: `node-${labels[v]}`,
                label: "",
                state: "idle",
                directed: false,
            });
        }
    }

    const members = (mask: number): number[] => {
        const list: number[] = [];
        for (let i = 0; i < n; i += 1) if ((mask >> i) & 1) list.push(i);
        return list;
    };
    const labelOf = (mask: number): string =>
        members(mask)
            .map((v) => labels[v])
            .join("");

    let currentMask = 0;
    const keptMasks: number[] = [];
    let maximalMasks: number[] = [];
    let phase = 0;
    let step = 0;

    const stateOf = (i: number): EntityState => {
        if (phase === 2 && maximalMasks.some((mask) => (mask >> i) & 1)) return "sorted";
        if ((currentMask >> i) & 1) return "comparing";
        return "unvisited";
    };

    const emit = (
        description: string,
        codeLineNumber: number,
        meta: Record<string, MetaValue> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: nodes.map((node, i) => ({
            ...node,
            state: stateOf(i),
            metadata: { ...node.metadata },
        })),
        edges: edges.map((edge) => {
            const [a, b] = edge.id.replace("edge-", "").split("-").map(Number) as [number, number];
            const induced = ((currentMask >> a) & 1) === 1 && ((currentMask >> b) & 1) === 1;
            return { ...edge, state: induced ? "path" : "idle" } as VisualEdge;
        }),
        description,
        codeLineNumber,
        layout: "graph",
        meta,
    });

    const meta = (extra: Record<string, MetaValue> = {}): Record<string, MetaValue> => ({
        k,
        vertices: n,
        kept: keptMasks.length,
        maximal: maximalMasks.map(labelOf),
        ...extra,
    });

    yield emit(`Read ${n} vertices and k = ${k}; enumerate every nonempty subset.`, 0, meta());

    if (Object.keys(adjacency).length > MAX_VERTICES) {
        yield emit(
            `Input has ${Object.keys(adjacency).length} vertices; the exact enumeration is capped at ${MAX_VERTICES}, so the maximal k-plexes are undecided.`,
            0,
            { maximal: "undecided", capped: true },
        );
        return;
    }

    for (let mask = 1; mask < 1 << n; mask += 1) {
        currentMask = mask;
        const set = members(mask);
        yield emit(`Subset ${labelOf(mask)} (mask ${mask}).`, 1, meta({ mask, size: set.length }));

        const degrees = set.map((v) => (neighbors[v] ?? []).filter((u) => (mask >> u) & 1).length);
        const threshold = set.length - k;
        const minimum = degrees.length > 0 ? Math.min(...degrees) : 0;
        yield emit(
            `Internal degrees ${set.map((v, i) => `${labels[v]}=${degrees[i]}`).join(", ")}; need at least ${threshold}.`,
            2,
            meta({ mask, minimum, threshold }),
        );

        if (minimum >= threshold) {
            keptMasks.push(mask);
            yield emit(
                `${labelOf(mask)} is a k-plex; keep it.`,
                3,
                meta({ mask, size: set.length }),
            );
        }
    }

    for (const mask of keptMasks) {
        currentMask = mask;
        const container = keptMasks.find((other) => other !== mask && (other & mask) === mask);
        if (container === undefined) {
            maximalMasks.push(mask);
            yield emit(
                `${labelOf(mask)} has no larger kept superset; it is maximal.`,
                4,
                meta({ mask }),
            );
        } else {
            yield emit(
                `${labelOf(mask)} is contained in ${labelOf(container)}; discard it.`,
                4,
                meta({
                    mask,
                    container: labelOf(container),
                }),
            );
        }
    }

    phase = 2;
    currentMask = 0;
    yield emit(
        `Maximal ${k}-plexes: ${maximalMasks.map(labelOf).join(", ") || "none"}.`,
        5,
        meta({ count: maximalMasks.length }),
    );
}

const module: AlgorithmModule = {
    id: "k-plex-enumeration",
    name: "Maximal k-Plex Enumeration",
    category: "graph",
    complexity: { time: "O(2^n · n^2 + 4^n)", space: "O(2^n)" },
    defaultInput: { graph: DEFAULT_GRAPH, k: DEFAULT_K },
    visualType: "graph",
    run,
    pseudocode: [
        "read the graph and the relaxation k",
        "enumerate every nonempty subset as a bitmask",
        "count each member's neighbors inside the subset",
        "keep the subset when every member has at least size-k neighbors",
        "discard a kept subset when a larger kept one contains it",
        "report the remaining maximal k-plexes",
    ],
    education: {
        intuition:
            "A clique demands that everybody knows everybody. A k-plex says each member may be missing at most k-1 connections inside the group, so a large group can tolerate a few sparse members. Enumerating subsets is the simplest exact way to see the definition, and a final inclusion filter turns the family into maximal groups.",
        invariants: [
            "Every kept mask satisfies min internal degree >= |S| - k.",
            "A maximal k-plex is kept and is not contained in another kept mask.",
            "For k = 1 the condition is min degree >= |S| - 1, which is exactly a clique.",
        ],
        correctness:
            "The bitmask loop visits every nonempty subset exactly once, and the degree test is the definition of a k-plex, so keptMasks is precisely the family of all k-plexes. A k-plex is maximal exactly when no other member of the family strictly contains it, which is what the inclusion filter checks. Hence the reported list is exactly the set of maximal k-plexes.",
        complexityRationale:
            "There are 2^n - 1 subsets, and testing one costs O(n^2) to count internal degrees. The maximality filter compares O(2^n) kept masks pairwise in the worst case, adding O(4^n). Storing the kept masks takes O(2^n) space.",
        uses: [
            "Finding cohesive groups in social and biological networks with missing links",
            "Clique relaxation in integer programming and combinatorial optimization",
            "Analyzing protein interaction clusters that are dense but not complete",
        ],
        references: [
            "Seidman and Foster, A graph-theoretic generalization of the clique concept, Journal of Mathematical Sociology 1978",
            "Pattillo, Youssef, and Butenko, On clique relaxation models in network analysis, European Journal of Operational Research 2013",
            "Balasundaram and Butenko, in Handbook of Optimization in Complex Networks, Chapter 3",
        ],
        workedExample:
            "On the default graph, {A,B,C,D} is a clique and thus a 2-plex. {A,B,E} is also a 2-plex: A has two neighbors inside, B has A, and E has A, while the threshold for size 3 is 1. Adding C to {A,B,E} fails because E still has only one neighbor while the threshold becomes 2. The maximal 2-plexes are {A,B,C,D}, {A,B,E}, {A,C,E}, and {A,D,E}.",
    },
};

export default module;
