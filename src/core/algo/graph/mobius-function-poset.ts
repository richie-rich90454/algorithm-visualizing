/**
 * mobius-function-poset.ts - Moebius Function of a Poset
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The Moebius function mu(x, y) is the inverse of the zeta function of a poset,
 * where zeta(x, y) = 1 when x <= y and 0 otherwise. It is the poset analogue of
 * the inclusion-exclusion sign and powers all of Moebius inversion: if
 * g(y) = sum over x <= y of f(x), then f(y) = sum over x <= y of mu(x, y) g(x).
 *
 * On a chain mu is +1, -1, 0, 0, ...; on a Boolean lattice of subsets it is
 * (-1)^(|y| - |x|); on a divisibility poset it recovers the number-theoretic
 * Moebius function. The recursive definition used here is
 *
 *     mu(x, x) = 1
 *     mu(x, y) = - sum over x <= z < y of mu(x, z)     for x < y
 *
 * Every interval [x, y] depends only on strictly smaller intervals, so
 * processing intervals by size computes all values bottom-up.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n^3) for reachability plus O(n^3) for the interval sums
 *   Space: O(n^2) for the reachability and mu tables
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The lower endpoint x is YELLOW (comparing).
 *   - The upper endpoint y is BLUE (active).
 *   - Intermediate z inside the interval are GREEN (visited).
 */

import type { AlgorithmModule, EntityState, VisualFrame } from "@/types";
import { makeGraphEdges, makeGraphNodes } from "./graph-util";

interface Task {
    ids?: unknown;
    edges?: unknown;
}

const DEFAULT_IDS = ["A", "B", "C", "D", "E"];
const DEFAULT_EDGES: Array<[string, string]> = [
    ["A", "B"],
    ["A", "C"],
    ["B", "D"],
    ["C", "D"],
];

function readPairs(raw: unknown): Array<[string, string]> {
    if (!Array.isArray(raw)) {
        return [];
    }
    const pairs: Array<[string, string]> = [];
    for (const item of raw) {
        if (
            Array.isArray(item) &&
            typeof item[0] === "string" &&
            typeof item[1] === "string" &&
            item[0] !== item[1]
        ) {
            pairs.push([item[0], item[1]]);
        }
    }
    return pairs;
}

function popcount(mask: number): number {
    let count = 0;
    for (let m = mask; m !== 0; m &= m - 1) {
        count += 1;
    }
    return count;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Task | null) ?? {};
    const pairs = Array.isArray(task.edges) ? readPairs(task.edges) : DEFAULT_EDGES;
    const rawIds = Array.isArray(task.ids)
        ? task.ids.filter((id): id is string => typeof id === "string")
        : [];
    const ids = [
        ...new Set([...rawIds, ...(rawIds.length === 0 ? DEFAULT_IDS : []), ...pairs.flat()]),
    ];
    const n = ids.length;
    const index = new Map(ids.map((id, i) => [id, i]));

    const reach = ids.map((_, i) => 1 << i);
    const simple: Record<string, string[]> = {};
    for (const id of ids) {
        simple[id] = [];
    }
    for (const [from, to] of pairs) {
        const u = index.get(from);
        const v = index.get(to);
        if (u === undefined || v === undefined) {
            continue;
        }
        reach[u] |= 1 << v;
        simple[from]?.push(to);
    }
    for (let k = 0; k < n; k += 1) {
        for (let i = 0; i < n; i += 1) {
            if ((reach[i] & (1 << k)) !== 0) {
                reach[i] |= reach[k];
            }
        }
    }

    const nodes = makeGraphNodes(ids);
    const edges = makeGraphEdges(simple);
    for (const edge of edges) {
        edge.directed = true;
    }

    const mu = new Map<string, number>();
    const key = (i: number, j: number): string => `${i},${j}`;

    let step = 0;
    const snap = (
        x: number | null,
        y: number | null,
        interval: number,
        line: number,
        description: string,
        extra: Record<string, number | string | boolean> = {},
    ): VisualFrame => {
        const states = new Map<string, EntityState>();
        ids.forEach((id, i) => {
            if (i === x) {
                states.set(id, "comparing");
            } else if (i === y) {
                states.set(id, "active");
            } else if (interval !== 0 && (interval & (1 << i)) !== 0) {
                states.set(id, "visited");
            } else {
                states.set(id, "unvisited");
            }
        });
        return {
            stepNumber: step++,
            entities: nodes.map((node) => ({
                ...node,
                state: states.get(String(node.metadata["label"])) ?? "unvisited",
            })),
            edges: edges.map((edge) => ({
                ...edge,
                state:
                    interval !== 0 &&
                    (interval & (1 << (index.get(edge.sourceId.replace("node-", "")) ?? 0))) !==
                        0 &&
                    (interval & (1 << (index.get(edge.targetId.replace("node-", "")) ?? 0))) !== 0
                        ? "active"
                        : "idle",
            })),
            description,
            codeLineNumber: line,
            layout: "graph",
            meta: {
                lower: x === null ? "" : (ids[x] as string),
                upper: y === null ? "" : (ids[y] as string),
                ...extra,
            },
        };
    };

    yield snap(
        null,
        null,
        0,
        0,
        `Read a poset on ${n} elements with ${pairs.length} relation(s).`,
        {
            elements: n,
            relations: pairs.length,
        },
    );

    yield snap(null, null, 0, 1, "Computed reachability: x <= y is now known for every pair.", {
        comparablePairs: ids.reduce((sum, _, i) => sum + popcount(reach[i]), 0),
    });

    for (let i = 0; i < n; i += 1) {
        mu.set(key(i, i), 1);
    }
    yield snap(null, null, 0, 2, "Every element is comparable to itself, so mu[x][x] = 1.", {
        diagonal: n,
    });

    const intervals: Array<{ x: number; y: number; mask: number }> = [];
    for (let x = 0; x < n; x += 1) {
        for (let y = 0; y < n; y += 1) {
            if (x === y || (reach[x] & (1 << y)) === 0) {
                continue;
            }
            let mask = 0;
            for (let z = 0; z < n; z += 1) {
                if ((reach[x] & (1 << z)) !== 0 && (reach[z] & (1 << y)) !== 0) {
                    mask |= 1 << z;
                }
            }
            intervals.push({ x, y, mask });
        }
    }
    intervals.sort((a, b) => popcount(a.mask) - popcount(b.mask) || a.x - b.x || a.y - b.y);

    for (const { x, y, mask } of intervals) {
        const size = popcount(mask);
        yield snap(
            x,
            y,
            mask,
            3,
            `Process interval [${ids[x]}, ${ids[y]}] of size ${size}, the next smallest open interval.`,
            { intervalSize: size },
        );

        const terms: string[] = [];
        let sum = 0;
        for (let z = 0; z < n; z += 1) {
            if (z === y || (mask & (1 << z)) === 0) {
                continue;
            }
            const value = mu.get(key(x, z)) ?? 0;
            sum += value;
            terms.push(`mu[${ids[x]},${ids[z]}]=${value}`);
        }
        const value = -sum;
        mu.set(key(x, y), value === 0 ? 0 : value);
        yield snap(
            x,
            y,
            mask,
            4,
            `mu[${ids[x]},${ids[y]}] = -(${terms.join(" + ")}) = ${value === 0 ? 0 : value}.`,
            { mu: value === 0 ? 0 : value, terms: terms.join("; ") },
        );
    }

    const muMatrix: Record<string, number> = {};
    for (const [k, v] of [...mu.entries()].sort()) {
        const [i, j] = k.split(",").map(Number) as [number, number];
        muMatrix[`${ids[i]}|${ids[j]}`] = v;
    }
    const nonZero = [...mu.values()].filter((v) => v !== 0).length;
    const final = snap(
        null,
        null,
        0,
        5,
        `Done: ${nonZero} nonzero Moebius value(s) over all intervals of the poset.`,
        { nonZero },
    );
    final.meta["mu"] = muMatrix;
    yield final;
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "The Moebius function measures how much of a quantity at y is genuinely new rather than inherited from lower elements. If you know a cumulative value for every x <= y, Moebius inversion peels the cumulative layers apart. On a chain it alternates +1 and -1; on a lattice of sets it is the inclusion-exclusion sign; on divisibility it is the classical number-theoretic mu.",
        invariants: [
            "mu(x, x) = 1 for every element.",
            "The sum of mu(x, z) over all z with x <= z <= y is 0 whenever x < y.",
            "Each interval value depends only on strictly smaller intervals, so size-ordered processing is well defined.",
        ],
        correctness:
            "The zeta matrix Z has Z[x][y] = 1 exactly when x <= y. We claim the computed matrix M is its inverse. For x = y the recurrence gives 1. For x < y, the sum over z with x <= z < y of mu(x, z) plus mu(x, y) is zero by construction, which is exactly the (x, y) entry of Z times M. Entries with x not <= y never appear in either product, so Z M is the identity and M is the Moebius function.",
        complexityRationale:
            "Reachability is computed with a bitset Floyd-Warshall, which is O(n^3) bit operations. There are at most n^2 intervals and each sums over at most n intermediate elements, so the second phase is O(n^3) as well. Both tables are n by n.",
        uses: [
            "Inclusion-exclusion over partially ordered structures",
            "Inverting cumulative sums on a DAG of dependencies",
            "Computing characteristic polynomials of arrangements and posets",
            "Counting connected structures from all structures in enumerative combinatorics",
        ],
        references: [
            "G.-C. Rota, On the foundations of combinatorial theory I: Theory of Moebius functions, 1964",
            "R. P. Stanley, Enumerative Combinatorics, Volume 1, Chapter 3",
            "M. Aigner, Combinatorial Theory, Chapter IV",
        ],
        workedExample:
            "On the diamond poset A < B, A < C, B < D, C < D, the interval [A, D] contains A, B, C, D. We get mu(A, A) = 1, mu(A, B) = mu(A, C) = -1, and mu(A, D) = -(1 - 1 - 1) = 1. The alternating signs reflect the two independent paths from A to D.",
    },
    id: "mobius-function-poset",
    name: "Moebius Function of a Poset",
    category: "graph",
    complexity: { time: "O(n^3)", space: "O(n^2)" },
    defaultInput: { ids: DEFAULT_IDS, edges: DEFAULT_EDGES },
    visualType: "graph",
    run,
    pseudocode: [
        "read the poset as a DAG of elements and relations",
        "compute reachability so x <= y is known for every pair",
        "set mu[x][x] = 1 for every element",
        "process intervals [x, y] in increasing size",
        "for x < y, mu[x][y] = minus the sum of mu[x][z] over x <= z < y",
        "done: each mu[x][y] is the Moebius value of the interval",
    ],
};

export default module;
