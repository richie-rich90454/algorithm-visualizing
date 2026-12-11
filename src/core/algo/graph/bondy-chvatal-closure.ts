/**
 * bondy-chvatal-closure.ts – Bondy-Chvátal Closure
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The Bondy-Chvátal theorem says that a graph is Hamiltonian if and only if
 * its closure is Hamiltonian, where the closure is obtained by repeatedly
 * joining two nonadjacent vertices whose degree sum is at least the number of
 * vertices n. If the closure ever becomes the complete graph, the graph is
 * certainly Hamiltonian. The closure is unique, so the construction is
 * deterministic and independent of the order in which qualifying pairs are
 * chosen.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(V^3) with an adjacency matrix, or O(V^2) pair scans per addition
 *   Space: O(V^2)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The qualifying pair is YELLOW (comparing).
 *   - A newly added closure edge is BLUE (active).
 *   - Vertices touched by closure edges are GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The closure is well defined: adding edges never lowers a degree sum, so
 *     different orders reach the same final graph.
 *   - A complete closure proves Hamiltonicity, but an incomplete closure says
 *     nothing either way.
 */

import type { AlgorithmModule, EntityState, VisualFrame, VisualEdge } from "@/types";
import { makeGraphEdges, makeGraphNodes } from "./graph-util";

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { graph?: Record<string, string[]> } | null) ?? {};
    const source: Record<string, string[]> = task.graph ?? {
        A: ["B", "D"],
        B: ["A", "C"],
        C: ["B", "D"],
        D: ["C", "A"],
    };
    const labels = [...new Set([...Object.keys(source), ...Object.values(source).flat()])].sort();
    const vertices = labels.length > 0 ? labels : ["A"];
    const n = vertices.length;
    const nodes = makeGraphNodes(vertices);
    const edges: VisualEdge[] = makeGraphEdges(source);
    const byId = new Map(nodes.map((n) => [n.id, n]));

    const adj = new Map<string, Set<string>>(vertices.map((v) => [v, new Set<string>()]));
    for (const [u, list] of Object.entries(source)) {
        for (const v of list) {
            if (u === v) continue;
            adj.get(u)?.add(v);
            adj.get(v)?.add(u);
        }
    }

    const degree = (v: string): number => adj.get(v)?.size ?? 0;
    const hasEdge = (u: string, v: string): boolean => adj.get(u)?.has(v) ?? false;

    let step = 0;
    const snap = (
        description: string,
        codeLineNumber: number,
        extra: Record<string, number | string | boolean> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: nodes.map((n) => ({ ...n })),
        edges: edges.map((e) => ({ ...e })),
        description,
        codeLineNumber,
        layout: "graph" as const,
        meta: {
            added: edges.length - makeGraphEdges(source).length,
            complete: vertices.every((u, i) =>
                vertices.slice(i + 1).every((v) => hasEdge(u, v))),
            degrees: Object.fromEntries(vertices.map((v) => [v, degree(v)])),
            ...extra,
        },
    });

    const setN = (v: string, s: EntityState): void => {
        const node = byId.get(`node-${v}`);
        if (node) node.state = s;
    };
    const clearEdges = (): void => {
        for (const e of edges) e.state = "idle";
    };

    for (const v of vertices) setN(v, "unvisited");
    yield snap("Initial degrees: " + vertices.map((v) => `${v}=${degree(v)}`).join(", ") + ".", 0);
    step += 1;

    let added = 0;
    let changed = true;
    while (changed) {
        changed = false;
        for (let i = 0; i < n && !changed; i += 1) {
            for (let j = i + 1; j < n && !changed; j += 1) {
                const u = vertices[i] as string;
                const v = vertices[j] as string;
                if (hasEdge(u, v)) continue;
                if (degree(u) + degree(v) < n) continue;

                clearEdges();
                setN(u, "comparing");
                setN(v, "comparing");
                yield snap(
                    `${u} and ${v} are nonadjacent with degree sum ${degree(u) + degree(v)} >= ${n}.`,
                    1,
                    { pair: `${u}${v}` },
                );
                step += 1;

                adj.get(u)?.add(v);
                adj.get(v)?.add(u);
                edges.push({
                    id: `edge-${u}-${v}`,
                    sourceId: `node-${u}`,
                    targetId: `node-${v}`,
                    label: "",
                    state: "active",
                    directed: false,
                });
                added += 1;
                setN(u, "sorted");
                setN(v, "sorted");
                yield snap(`Add the closure edge ${u}-${v}; both degrees grow by one.`, 2, {
                    pair: `${u}${v}`,
                    added,
                });
                step += 1;
                changed = true;
            }
        }
        if (!changed) {
            clearEdges();
            yield snap("No nonadjacent pair has degree sum at least n; the closure is stable.", 3);
            step += 1;
        }
    }

    const complete = vertices.every((u, i) => vertices.slice(i + 1).every((v) => hasEdge(u, v)));
    yield snap(
        complete
            ? "The closure is complete, so the original graph is Hamiltonian."
            : "The closure is not complete; Hamiltonicity is undecided by this test.",
        4,
        { closureComplete: complete },
    );
    step += 1;

    for (const v of vertices) setN(v, complete ? "sorted" : "visited");
    yield snap(
        `Closure finished after ${added} added edge(s); complete = ${complete}.`,
        5,
        { closureComplete: complete, added },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "A long edge can often be forced into a Hamiltonian cycle when its endpoints already have many other connections. Bondy and Chvátal turned that into a closure rule: if two nonadjacent vertices have degree sum at least n, joining them cannot change whether a Hamiltonian cycle exists. Repeating the rule can turn a sparse graph into a complete one and settle the question.",
        invariants: [
            "The closure contains every edge of the original graph.",
            "The graph and its closure have the same Hamiltonian status.",
            "Degrees only increase, so once a pair qualifies it stays qualified.",
        ],
        correctness:
            "If a Hamiltonian cycle uses a nonedge u-v, its two neighbors on the cycle are each adjacent to one of u or v, and a degree-sum argument replaces the nonedge by u-v without breaking the cycle. Thus adding u-v preserves Hamiltonicity in both directions. Applying the argument repeatedly preserves the answer, and a complete closure is trivially Hamiltonian.",
        complexityRationale:
            "Each addition scans O(V^2) vertex pairs and updates an adjacency matrix in O(1). At most V^2 edges are added, so the bound is O(V^3) time. The adjacency matrix uses O(V^2) space.",
        uses: [
            "Proving a graph is Hamiltonian before running an expensive exact search",
            "Tightening sparse graphs in TSP preprocessing",
            "Teaching the interplay between degree conditions and Hamiltonicity",
        ],
        references: [
            "Bondy and Chvátal, A method in graph theory, Discrete Mathematics, 1976",
            "Chvátal, Hamiltonian cycles, The Traveling Salesman Problem, 1985",
        ],
        workedExample:
            "On a 4-cycle every vertex has degree 2, so opposite vertices have degree sum 4, equal to n. Adding one diagonal raises the sums of the other opposite pair, so the second diagonal is added too. The closure is K4, which is Hamiltonian.",
    },
    id: "bondy-chvatal-closure",
    name: "Bondy-Chvátal Closure",
    category: "graph",
    complexity: { time: "O(V^3)", space: "O(V^2)" },
    defaultInput: {
        graph: { A: ["B", "D"], B: ["A", "C"], C: ["B", "D"], D: ["C", "A"] },
    },
    visualType: "graph",
    run,
    pseudocode: [
        "compute the degree of every vertex",
        "find a nonadjacent pair u, v with deg(u) + deg(v) at least n",
        "add the edge u-v and update both degrees",
        "repeat until no such pair remains",
        "if the closure is complete, the graph is Hamiltonian",
        "done: report the closure and whether it is complete",
    ],
};

export default module;
