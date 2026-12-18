/**
 * two-factor.ts – Two-Factor Search
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A 2-factor is a spanning subgraph in which every vertex has degree exactly
 * two: a disjoint union of cycles that touches every vertex. Finding one is
 * the natural next step after matching (a 1-factor), and it is the
 * backbone of routing problems such as the TSP, where a 2-factor is a
 * relaxation of a tour. This module searches for a 2-factor by deciding each
 * edge in turn and pruning any partial choice that can no longer give every
 * vertex degree two.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(2^E * V) in the worst case
 *   Space: O(V + E)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Chosen edges are BLUE (path) and vertices of degree 2 are GREEN.
 *   - The edge under consideration is YELLOW (comparing).
 *   - A vertex that would exceed degree 2 flashes RED (error).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Every 2-factor of a connected graph is a union of cycles.
 *   - A Hamiltonian cycle is a 2-factor with exactly one component.
 */

import type { AlgorithmModule, EntityState, VisualFrame } from "@/types";
import { makeGraphEdges, makeGraphNodes } from "./graph-util";

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { graph?: Record<string, string[]> } | null) ?? {};
    const adjacency: Record<string, string[]> = task.graph ?? {
        A: ["B", "C", "E"],
        B: ["A", "C"],
        C: ["B", "D", "A"],
        D: ["C", "E"],
        E: ["D", "A"],
    };
    const labels = [
        ...new Set([...Object.keys(adjacency), ...Object.values(adjacency).flat()]),
    ].sort();
    const vertices = labels.length > 0 ? labels : ["A"];
    const n = vertices.length;
    const nodes = makeGraphNodes(vertices);
    const edges = makeGraphEdges(adjacency);
    const byId = new Map(nodes.map((v) => [v.id, v]));
    const indexOf = new Map<string, number>(vertices.map((v, i) => [v, i]));

    const pairs: Array<[string, string]> = [];
    const seen = new Set<string>();
    for (const [u, list] of Object.entries(adjacency)) {
        for (const v of list) {
            if (u === v) continue;
            const key = u < v ? `${u}|${v}` : `${v}|${u}`;
            if (!seen.has(key)) {
                seen.add(key);
                pairs.push(u < v ? [u, v] : [v, u]);
            }
        }
    }
    pairs.sort((a, b) => (a[0] + a[1]).localeCompare(b[0] + b[1]));

    const incident: number[][] = vertices.map(() => []);
    pairs.forEach(([u, v], i) => {
        incident[indexOf.get(u) as number]?.push(i);
        incident[indexOf.get(v) as number]?.push(i);
    });

    const degree = new Array<number>(n).fill(0);
    const chosen = new Set<number>();

    let step = 0;
    const snap = (
        description: string,
        codeLineNumber: number,
        extra: Record<string, number | string | boolean> = {},
    ): VisualFrame => {
        for (let i = 0; i < n; i += 1) {
            const node = byId.get(`node-${vertices[i]}`);
            if (!node) continue;
            const d = degree[i] as number;
            node.state = d === 2 ? "sorted" : d === 1 ? "comparing" : "unvisited";
        }
        for (const e of edges) {
            const a = e.sourceId.replace("node-", "");
            const b = e.targetId.replace("node-", "");
            const key = a < b ? `${a}|${b}` : `${b}|${a}`;
            const idx = pairs.findIndex(([u, v]) => `${u}|${v}` === key);
            e.state = idx >= 0 && chosen.has(idx) ? "path" : "idle";
        }
        return {
            stepNumber: step,
            entities: nodes.map((v) => ({ ...v })),
            edges: edges.map((e) => ({ ...e })),
            description,
            codeLineNumber,
            layout: "graph" as const,
            meta: {
                decided: decidedCount,
                chosen: [...chosen].sort((a, b) => a - b).join(","),
                degrees: Object.fromEntries(vertices.map((v, i) => [v, degree[i]])),
                ...extra,
            },
        };
    };

    const markEdge = (u: string, v: string, s: EntityState): void => {
        for (const e of edges) {
            if (
                (e.sourceId === `node-${u}` && e.targetId === `node-${v}`) ||
                (e.sourceId === `node-${v}` && e.targetId === `node-${u}`)
            ) {
                e.state = s;
            }
        }
    };

    let decidedCount = 0;
    let solution: number[] | null = null;
    // shortcut: the search is 2^E, so cap the number of search nodes.
    const MAX_WORK = 20000;
    let work = 0;
    let exhausted = false;

    const feasible = (from: number): boolean => {
        for (let i = 0; i < n; i += 1) {
            let remaining = 0;
            for (const e of incident[i] ?? []) if (e >= from) remaining += 1;
            if ((degree[i] as number) + remaining < 2) return false;
        }
        return true;
    };

    yield snap("No edge chosen yet; every vertex needs degree 2.", 0);
    step += 1;

    function* choose(index: number): Generator<VisualFrame, boolean, unknown> {
        work += 1;
        if (work > MAX_WORK) {
            exhausted = true;
            return false;
        }
        if (index === pairs.length) {
            const complete = degree.every((d) => d === 2);
            yield snap(
                complete
                    ? `All edges decided and every vertex has degree 2.`
                    : `All edges decided, but some vertex does not have degree 2.`,
                4,
            );
            step += 1;
            if (complete) {
                solution = [...chosen].sort((a, b) => a - b);
                yield snap(`2-factor found with ${solution.length} edges.`, 5);
                step += 1;
                return true;
            }
            return false;
        }

        const [u, v] = pairs[index] as [string, string];
        const iu = indexOf.get(u) as number;
        const iv = indexOf.get(v) as number;

        decidedCount = index;
        markEdge(u, v, "comparing");
        yield snap(`Consider edge ${u}-${v}.`, 1);
        step += 1;

        if ((degree[iu] as number) < 2 && (degree[iv] as number) < 2) {
            degree[iu] = (degree[iu] as number) + 1;
            degree[iv] = (degree[iv] as number) + 1;
            chosen.add(index);
            markEdge(u, v, "path");
            yield snap(`Include ${u}-${v}: degrees become ${degree[iu]} and ${degree[iv]}.`, 1);
            step += 1;

            if (feasible(index + 1) && (yield* choose(index + 1))) return true;
            if (!feasible(index + 1)) {
                yield snap(`Including ${u}-${v} leaves a vertex unable to reach degree 2.`, 3);
                step += 1;
            }

            degree[iu] = (degree[iu] as number) - 1;
            degree[iv] = (degree[iv] as number) - 1;
            chosen.delete(index);
            markEdge(u, v, "idle");
            yield snap(`Backtrack: remove ${u}-${v}.`, 6);
            step += 1;
        } else {
            yield snap(`Skip ${u}-${v}: one endpoint already has degree 2.`, 2);
            step += 1;
        }

        if (feasible(index + 1)) {
            if (yield* choose(index + 1)) return true;
        } else {
            yield snap(`Excluding ${u}-${v} leaves a vertex unable to reach degree 2.`, 3);
            step += 1;
        }

        decidedCount = index + 1;
        return false;
    }

    yield* choose(0);

    if (solution) {
        for (let i = 0; i < n; i += 1) {
            const node = byId.get(`node-${vertices[i]}`);
            if (node) node.state = "sorted";
        }
        yield snap(
            `2-factor: ${(solution as number[]).map((i) => `${(pairs[i] as [string, string])[0]}-${(pairs[i] as [string, string])[1]}`).join(", ")}.`,
            7,
            { found: true },
        );
    } else if (exhausted) {
        yield snap("Search budget exhausted before a 2-factor was found or ruled out.", 7, {
            found: false,
            exhausted: true,
        });
    } else {
        yield snap("No 2-factor exists for this graph.", 7, { found: false });
    }
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Every vertex must end with exactly two chosen edges. Decide edges one by one, keep a degree counter per vertex, and abandon a branch as soon as a vertex cannot reach degree two anymore. What remains at the end is a spanning union of cycles.",
        invariants: [
            "No vertex ever exceeds degree 2 in the chosen edges.",
            "A partial choice is kept only if every vertex can still reach degree 2 using undecided edges.",
            "At a complete leaf, the chosen edges form a spanning subgraph with maximum degree 2.",
        ],
        correctness:
            "The search considers both include and exclude for every edge, so it reaches every subgraph. Pruning only discards branches that cannot possibly reach degree 2 at some vertex, so no valid 2-factor is lost. A leaf is accepted exactly when every vertex has degree 2, which is the definition of a 2-factor.",
        complexityRationale:
            "There are 2^E edge decisions. Each decision checks feasibility in O(V + E), and each frame copies O(V + E) entities, giving O(2^E * V) time in the worst case. Degree and membership arrays use O(V + E) space.",
        uses: [
            "Relaxing the TSP into a union of cycles before patching",
            "Designing balanced routes or schedules with even degree",
            "Teaching the difference between matching and factor problems",
        ],
        references: [
            "Tutte, The factorization of linear graphs, Journal of the London Mathematical Society, 1947",
            "Lovász and Plummer, Matching Theory, North-Holland, 1986",
        ],
        workedExample:
            "On a 5-cycle every vertex already has degree 2, so all five edges are chosen at once and the search stops with a single cyclic 2-factor. Adding a chord creates a choice: the cycle alone works, while taking the chord forces another vertex to drop to degree 1 and be rejected.",
    },
    id: "two-factor",
    name: "Two-Factor Search",
    category: "graph",
    complexity: { time: "O(2^E * V)", space: "O(V + E)" },
    defaultInput: {
        graph: {
            A: ["B", "C", "E"],
            B: ["A", "C"],
            C: ["B", "D", "A"],
            D: ["C", "E"],
            E: ["D", "A"],
        },
    },
    visualType: "graph",
    run,
    pseudocode: [
        "order the edges and set every vertex's chosen degree to 0",
        "decide for the next edge whether to include it",
        "reject an inclusion that pushes a vertex past degree 2",
        "reject a partial choice that can no longer give every vertex degree 2",
        "when all edges are decided, keep the choice if every vertex has degree 2",
        "if the chosen edges form a spanning 2-regular subgraph, report it",
        "otherwise backtrack and flip the last decision",
        "done: report the first 2-factor, or none",
    ],
};

export default module;
