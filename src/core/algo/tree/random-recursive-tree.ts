/**
 * random-recursive-tree.ts - Random Recursive Tree
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A random recursive tree grows one vertex at a time. Vertex 1 is the root.
 * Vertex i (for i = 2..n) picks its parent uniformly at random from vertices
 * 1..i-1 and attaches there. The result is always a tree, and every tree on
 * n labeled vertices is reachable, but small vertices are far more likely to
 * become hubs.
 *
 * The process is a Markov chain on trees and a classic model of uniform
 * attachment. The depth of vertex i satisfies E[depth(i)] = H(i-1), the
 * (i-1)-st harmonic number, so the expected depth of the whole tree grows
 * like e log n rather than log n.
 *
 * A seeded pseudo-random generator makes every run reproducible.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) - one uniform draw and one edge per vertex
 *   Space: O(n) for the parent array and the frames
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The chosen parent is YELLOW (comparing).
 *   - The new vertex is PURPLE (highlight).
 *   - Already attached vertices are GREEN (visited).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - parent(i) < i for every i, so there is no cycle.
 *   - Exactly n - 1 edges, and following parents always reaches the root.
 *   - Expected depth of vertex i is the harmonic number H(i-1).
 */

import type { AlgorithmModule, EntityState, VisualFrame } from "@/types";
import { makeTreeEdges, makeTreeNodes } from "./tree-util";

interface RrtInput {
    n?: number;
    seed?: number;
}

function makeRng(seed: number): () => number {
    let state = seed >>> 0;
    return () => {
        state = (state + 0x6d2b79f5) | 0;
        let value = Math.imul(state ^ (state >>> 15), 1 | state);
        value = (value + Math.imul(value ^ (value >>> 7), 61 | value)) ^ value;
        return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
    };
}

const harmonic = (n: number): number => {
    let sum = 0;
    for (let k = 1; k <= n; k += 1) {
        sum += 1 / k;
    }
    return sum;
};

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as RrtInput | null) ?? {};
    const rawN = Number(task.n ?? 10);
    const n = Number.isFinite(rawN) ? Math.max(2, Math.min(24, Math.floor(rawN))) : 10;
    const rawSeed = Number(task.seed ?? 3);
    const seed = Number.isFinite(rawSeed) ? Math.floor(rawSeed) : 3;
    const rng = makeRng(seed);

    const parent = new Array<number>(n + 1).fill(0);
    const depth = new Array<number>(n + 1).fill(0);
    parent[1] = 0;

    let stepNumber = 0;
    let current = 1;

    const treeMap = (limit: number): Map<string, string | null> => {
        const map = new Map<string, string | null>();
        for (let v = 1; v <= limit; v += 1) {
            map.set(String(v), v === 1 ? null : String(parent[v]));
        }
        return map;
    };

    const idsUpTo = (limit: number): string[] => Array.from({ length: limit }, (_, i) => String(i + 1));

    const counts = (limit: number) => {
        const children = new Map<number, number[]>();
        for (let v = 1; v <= limit; v += 1) {
            children.set(v, []);
        }
        for (let v = 2; v <= limit; v += 1) {
            children.get(parent[v])?.push(v);
        }
        const maxDepth = Math.max(...depth.slice(1, limit + 1), 0);
        const totalDepth = depth.slice(1, limit + 1).reduce((sum, value) => sum + value, 0);
        const leaves = [...children.values()].filter((list) => list.length === 0).length;
        const maxDegree = Math.max(
            ...[...children.values()].map((list, i) => list.length + (i === 0 ? 0 : 1)),
            0,
        );
        let expected = 0;
        for (let v = 1; v <= limit; v += 1) {
            expected += harmonic(v - 1);
        }
        return { maxDepth, totalDepth, leaves, maxDegree, expected };
    };

    const snap = (
        description: string,
        line: number,
        limit: number,
        states: Record<string, EntityState> = {},
        activeEdge: string | null = null,
        extra: Record<string, number | string | boolean> = {},
    ): VisualFrame => {
        const map = treeMap(limit);
        const ids = idsUpTo(limit);
        const stats = counts(limit);
        return {
            stepNumber: stepNumber++,
            entities: makeTreeNodes(map, ids).map((node) => {
                const label = String(node.metadata["label"]);
                return { ...node, state: states[label] ?? "visited" };
            }),
            edges: makeTreeEdges(map, ids).map((edge) => ({
                ...edge,
                state: edge.id === activeEdge ? "active" : "idle",
            })),
            description,
            codeLineNumber: line,
            layout: "tree",
            meta: {
                n,
                seed,
                current,
                added: limit,
                parent: current > 1 ? parent[current] : 0,
                depth: depth[current] ?? 0,
                maxDepth: stats.maxDepth,
                totalDepth: stats.totalDepth,
                averageDepth: limit > 0 ? stats.totalDepth / limit : 0,
                expectedTotalDepth: Number(stats.expected.toFixed(6)),
                leaves: stats.leaves,
                maxDegree: stats.maxDegree,
                ...extra,
            },
        };
    };

    yield snap("Start with the root vertex 1 at depth 0.", 0, 1, { "1": "highlight" });

    for (let i = 2; i <= n; i += 1) {
        current = i;
        yield snap(`Vertex ${i} arrives; it must choose a parent among 1..${i - 1}.`, 1, i - 1, {
            [String(i - 1)]: "visited",
        });

        const chosen = 1 + Math.floor(rng() * (i - 1));
        parent[i] = chosen;
        yield snap(`Draw ${chosen} uniformly from 1..${i - 1}.`, 2, i - 1, {
            [String(chosen)]: "comparing",
        });

        depth[i] = (depth[chosen] ?? 0) + 1;
        yield snap(`Attach ${i} as a child of ${chosen}.`, 3, i, {
            [String(i)]: "highlight",
            [String(chosen)]: "comparing",
        }, `edge-${chosen}-${i}`);

        yield snap(`Depth of ${i} is depth of ${chosen} plus one: ${depth[i]}.`, 4, i, {
            [String(i)]: "comparing",
            [String(chosen)]: "visited",
        });

        yield snap(`Vertex ${i} is attached; continue until all ${n} vertices are added.`, 5, i, {
            [String(i)]: "visited",
        });
    }

    const stats = counts(n);
    yield snap(
        `Done: random recursive tree on ${n} vertices with ${n - 1} edges, max depth ${stats.maxDepth}, average depth ${(stats.totalDepth / n).toFixed(3)}.`,
        6,
        n,
        Object.fromEntries(idsUpTo(n).map((id) => [id, "sorted" as EntityState])),
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "New vertices prefer old ones simply because there are more of them: vertex i picks uniformly from the i-1 vertices already present. Early vertices are therefore chosen often and become hubs, while late vertices are usually leaves. The rule is uniform, not degree-proportional, so the tree differs from preferential attachment even though both produce heavy-tailed degrees.",
        invariants: [
            "parent(i) is in 1..i-1, so the parent graph is acyclic.",
            "After i vertices there are exactly i - 1 edges and one component.",
            "Following parent pointers from any vertex reaches vertex 1.",
        ],
        correctness:
            "Each step adds one vertex and one edge to an existing connected tree, so the result stays a tree. The parent draw is uniform over the i-1 candidates by construction. The expected depth recurrence is E[d_i] = 1 + (1/(i-1)) * sum_{j<i} E[d_j], with E[d_1] = 0, which solves to the harmonic number H(i-1).",
        complexityRationale:
            "Each of the n - 1 arrivals performs one uniform draw, one parent assignment, and one edge insertion, so the work is linear. The parent and depth arrays hold n entries, and the precomputed frames dominate memory.",
        uses: [
            "Modeling growing networks with uniform attachment",
            "Average-case analysis of hash tables and union-find forests",
            "The theory of increasing trees and heap-ordered structures",
            "Baseline null model in phylogenetics and classification",
        ],
        references: [
            "H. Na and A. Rapoport, A note on the distribution of the number of edges in a random tree, Bulletin of Mathematical Biophysics 32 (1970)",
            "K. Szymanski, On the maximum degree and the height of a random recursive tree, Colloquia Mathematica Societatis Janos Bolyai 25 (1987)",
            "L. Devroye, Branching processes in the analysis of the heights of trees, Acta Informatica 24 (1987)",
            "H. M. Mahmoud, Evolution of Random Search Trees, Wiley, 1992",
        ],
        workedExample:
            "For n = 4: start with 1. Vertex 2 must attach to 1. Vertex 3 attaches to 1 or 2 with equal chance. Vertex 4 attaches to one of 1, 2, 3. If 3 and 4 both choose 1, then 1 has three children and depth 1, while the expected depth of vertex 4 is H(3) = 1 + 1/2 + 1/3 = 1.833.",
    },
    id: "random-recursive-tree",
    name: "Random Recursive Tree",
    category: "tree",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: { n: 10, seed: 3 },
    visualType: "tree",
    run,
    pseudocode: [
        "start with a single root vertex",
        "for each new vertex i from 2 to n",
        "choose a parent uniformly among vertices 1 to i-1",
        "attach i as a child of that parent",
        "depth of i = depth of parent + 1",
        "repeat until all n vertices are added",
        "done: report the random recursive tree",
    ],
};

export default module;
