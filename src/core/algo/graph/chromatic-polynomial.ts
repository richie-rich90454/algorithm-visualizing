/**
 * chromatic-polynomial.ts – Chromatic Polynomial by Deletion–Contraction
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The chromatic polynomial P(G, k) counts proper k-colorings of G. It obeys
 * the deletion–contraction recurrence P(G) = P(G − e) − P(G / e) for any edge
 * e, with the base case P(empty graph on n vertices) = k^n. This module
 * expands the recurrence with memoization on a canonical edge-set key and
 * returns the polynomial as coefficients, lowest power first.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(2^E) recurrence states worst case, far fewer with memoization
 *   Space: O(number of distinct states)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The edge being deleted or contracted is drawn PINK (highlight).
 *   - Its two endpoints are ORANGE (comparing).
 *   - Early recursion levels are shown first, capped to keep playback short.
 *
 * ---------------------------------------------------------------------------
 * Properties
 *   - P(G, k) is zero for every k below the chromatic number.
 *   - Trees on n vertices have P = k(k−1)^(n−1).
 *   - The leading coefficient is 1 and the k coefficient is always zero
 *     unless the graph has no vertices.
 */

import type { AlgorithmModule, VisualFrame } from "@/types";
import { makeGraphEdges, makeGraphNodes } from "./graph-util";

type Edge = [number, number];
type Poly = number[];

interface LogEntry {
    depth: number;
    u: number;
    v: number;
    names: string[];
    kind: "delete" | "contract" | "base";
}

const MAX_EDGES = 20;

const DEFAULT_GRAPH: Record<string, string[]> = {
    A: ["B", "E"],
    B: ["A", "C"],
    C: ["B", "D"],
    D: ["C", "E"],
    E: ["D", "A"],
};

function normalizeEdges(edges: Edge[]): Edge[] {
    const seen = new Set<string>();
    const out: Edge[] = [];
    for (const [a, b] of edges) {
        if (a === b) continue;
        const lo = Math.min(a, b);
        const hi = Math.max(a, b);
        const key = `${lo}-${hi}`;
        if (seen.has(key)) continue;
        seen.add(key);
        out.push([lo, hi]);
    }
    out.sort((x, y) => x[0] - y[0] || x[1] - y[1]);
    return out;
}

function expand(
    n: number,
    rawEdges: Edge[],
    names: string[],
    depth: number,
    memo: Map<string, Poly>,
    log: LogEntry[],
): Poly {
    const edges = normalizeEdges(rawEdges);
    const key = `${n}|${edges.map((e) => e.join("-")).join(",")}`;
    const cached = memo.get(key);
    if (cached) return cached;
    if (edges.length === 0) {
        if (log.length < 160) log.push({ depth, u: -1, v: -1, names: [...names], kind: "base" });
        const poly = new Array<number>(n + 1).fill(0);
        poly[n] = 1;
        memo.set(key, poly);
        return poly;
    }
    const [u, v] = edges[0];
    const rest = edges.slice(1);
    if (log.length < 160) log.push({ depth, u, v, names: [...names], kind: "delete" });

    const deleted = expand(n, rest, names, depth + 1, memo, log);

    const remap = new Map<number, number>();
    let k = 0;
    for (let x = 0; x < n; x++) {
        if (x !== v) remap.set(x, k++);
    }
    const merged = remap.get(u) as number;
    const contractedRaw: Edge[] = [];
    for (const [a, b] of rest) {
        const na = a === v ? merged : (remap.get(a) as number);
        const nb = b === v ? merged : (remap.get(b) as number);
        if (na !== nb) contractedRaw.push([na, nb]);
    }
    if (log.length < 160) log.push({ depth, u, v, names: [...names], kind: "contract" });
    const contracted = expand(
        n - 1,
        contractedRaw,
        names.filter((_, i) => i !== v),
        depth + 1,
        memo,
        log,
    );

    const result = new Array<number>(n + 1).fill(0);
    for (let i = 0; i <= n; i++) {
        result[i] = (deleted[i] ?? 0) - (i < contracted.length ? contracted[i] : 0);
    }
    memo.set(key, result);
    return result;
}

function evaluate(poly: Poly, k: number): number {
    let value = 0;
    for (let i = poly.length - 1; i >= 0; i--) value = value * k + poly[i];
    return value;
}

function polyToString(poly: Poly): string {
    const terms: string[] = [];
    for (let i = poly.length - 1; i >= 0; i--) {
        const coefficient = poly[i];
        if (coefficient === 0) continue;
        const sign = coefficient < 0 ? " − " : terms.length > 0 ? " + " : "";
        const magnitude = Math.abs(coefficient);
        const mono = i === 0 ? "" : i === 1 ? "k" : `k^${i}`;
        terms.push(`${sign}${magnitude === 1 && i > 0 ? "" : magnitude}${mono}`);
    }
    return terms.length > 0 ? terms.join("") : "0";
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { graph?: Record<string, string[]> } | null) ?? {};
    const adjacency = task.graph ?? DEFAULT_GRAPH;
    const labels = [
        ...new Set([...Object.keys(adjacency), ...Object.values(adjacency).flat()]),
    ].sort();
    const nodes = makeGraphNodes(labels.length > 0 ? labels : ["A"]);
    const edges = makeGraphEdges(adjacency);
    const byId = new Map(nodes.map((n) => [n.id, n]));
    let step = 0;

    const snap = (
        description: string,
        codeLineNumber: number,
        meta: Record<string, number | string | boolean> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: nodes.map((n) => ({ ...n })),
        edges: edges.map((e) => ({ ...e })),
        description,
        codeLineNumber,
        layout: "graph" as const,
        meta,
    });

    if (labels.length === 0) {
        yield snap("Empty graph – the polynomial is 1 for every k.", 0);
        return;
    }

    const index = new Map(labels.map((label, i) => [label, i]));
    const raw: Edge[] = [];
    for (const [u, neighbors] of Object.entries(adjacency)) {
        const iu = index.get(u);
        if (iu === undefined) continue;
        for (const v of neighbors) {
            const iv = index.get(v);
            if (iv === undefined || iu === iv) continue;
            raw.push([iu, iv]);
        }
    }

    const distinctEdges = new Set(raw.map(([a, b]) => (a < b ? `${a}-${b}` : `${b}-${a}`)));
    if (distinctEdges.size > MAX_EDGES) {
        yield snap(
            `Input has ${distinctEdges.size} edges; the exact deletion–contraction expansion is capped at ${MAX_EDGES}, so the chromatic polynomial is undecided.`,
            0,
            { capped: true, coefficients: "", chromaticNumber: "undecided" },
        );
        return;
    }

    yield snap("Expand P(G) = P(G − e) − P(G / e) on the first edge.", 0, {
        vertices: labels.length,
    });
    step += 1;
    const log: LogEntry[] = [];
    const poly = expand(labels.length, raw, labels, 0, new Map(), log);

    for (const entry of log) {
        for (const n of nodes) n.state = "unvisited";
        for (const e of edges) e.state = "idle";
        const a = entry.u >= 0 ? entry.names[entry.u] : undefined;
        const b = entry.v >= 0 ? entry.names[entry.v] : undefined;
        const na = a !== undefined ? byId.get(`node-${a}`) : undefined;
        const nb = b !== undefined ? byId.get(`node-${b}`) : undefined;
        if (na) na.state = "comparing";
        if (nb) nb.state = "comparing";
        if (a !== undefined && b !== undefined) {
            const e = edges.find(
                (x) =>
                    (x.sourceId === `node-${a}` && x.targetId === `node-${b}`) ||
                    (x.sourceId === `node-${b}` && x.targetId === `node-${a}`),
            );
            if (e) e.state = "highlight";
        }
        yield snap(
            entry.kind === "base"
                ? `Base case at depth ${entry.depth}: edgeless graph on ${entry.names.length} vertices.`
                : `Depth ${entry.depth}: ${entry.kind === "contract" ? "contract" : "delete"} edge ${a}–${b}.`,
            entry.kind === "base" ? 4 : entry.kind === "contract" ? 2 : 1,
            {
                depth: entry.depth,
                edge: entry.kind === "base" ? "" : `${a}-${b}`,
                kind: entry.kind,
            },
        );
        step += 1;
    }

    yield snap(
        `Expansion complete: branch polynomials combined by coefficient-wise subtraction.`,
        3,
        { terms: poly.length },
    );
    step += 1;

    let chromatic = 1;
    while (chromatic <= labels.length && evaluate(poly, chromatic) <= 0) chromatic += 1;
    for (const n of nodes) n.state = "sorted";
    yield snap(`P(G, k) = ${polyToString(poly)}; chromatic number ${chromatic}.`, 5, {
        polynomial: polyToString(poly),
        coefficients: poly.join(","),
        chromaticNumber: chromatic,
    });
}

const module: AlgorithmModule = {
    id: "chromatic-polynomial",
    name: "Chromatic Polynomial",
    category: "graph",
    complexity: { time: "O(2^E)", space: "O(2^E)" },
    defaultInput: { graph: DEFAULT_GRAPH },
    visualType: "graph",
    run,
    pseudocode: [
        "pick an edge e of the current graph",
        "recurse on G − e (delete the edge)",
        "recurse on G / e (contract the edge)",
        "subtract the two polynomials coefficient by coefficient",
        "base case: no edges left gives k^(vertices)",
        "done: the coefficients of P(G, k)",
    ],
    education: {
        intuition:
            "Every proper coloring either gives the two endpoints of e different colors or the same color. Colorings with different colors are exactly colorings of G − e, and colorings with the same color are exactly colorings of G / e after merging the endpoints. The recurrence turns that split into subtraction.",
        invariants: [
            "Each recursive state is a multigraph with loops and parallel edges removed.",
            "The base polynomial for n isolated vertices is exactly k^n.",
            "Coefficients are combined lowest power first, so degrees line up across the subtraction.",
        ],
        correctness:
            "The partition of proper colorings of G by whether the endpoints of e agree is exhaustive and disjoint. Deleting e counts the disagreeing colorings, contracting e counts the agreeing ones, so P(G) = P(G − e) − P(G / e). Induction on the number of edges reduces every branch to the empty-graph base case, so the computed coefficients define the true polynomial.",
        complexityRationale:
            "Each edge branches into a deletion and a contraction, so without sharing there are O(2^E) leaves. Memoization on the canonical edge set collapses isomorphic states, but the worst case stays exponential in the number of edges; the memo table dominates space.",
        uses: [
            "Computing the chromatic number and counting colorings",
            "Acyclic orientations and reliability-style graph invariants",
            "Teaching inclusion–exclusion and graph decomposition",
        ],
        references: [
            "Birkhoff, A determinant formula for the number of ways of coloring a map (1912)",
            "Read, An introduction to chromatic polynomials (1968)",
            "Dong, Koh, and Teo, Chromatic Polynomials and Chromaticity of Graphs (2005)",
        ],
        workedExample:
            "For a triangle, deleting one edge gives a path on three vertices, P = k(k−1)^2, and contracting gives an edge, P = k(k−1). Subtracting yields k(k−1)^2 − k(k−1) = k(k−1)(k−2), which is zero at k = 1 and k = 2 and six at k = 3.",
    },
};

export default module;
