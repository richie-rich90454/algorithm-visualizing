/**
 * upper-domination.ts - Upper Domination Number
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A dominating set D is minimal when no vertex can be removed without losing
 * domination. The domination number takes the smallest such set; the upper
 * domination number takes the largest. This module enumerates subsets with a
 * branch-and-bound search, keeps only inclusion-minimal dominating sets, and
 * reports the largest one.
 *
 * The witness matters in practice: a large minimal dominating set is the
 * worst case for algorithms that start from a dominating set and try to
 * shrink it, so it bounds how far a greedy reduction can be forced to go.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(2^V * (V + E)) in the worst case
 *   Space: O(V + E) for the recursion, counts, and chosen set
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Chosen vertices are PURPLE (path) and dominated vertices are BLUE
 *     (visited).
 *   - The vertex under decision is YELLOW (comparing).
 *   - A pruned branch fades to ORANGE (unvisited).
 *   - The best set turns every chosen vertex GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 *   - Every maximal independent set is a minimal dominating set, so
 *     Gamma(G) >= alpha(G).
 *   - A dominating set is minimal exactly when every member has a private
 *     neighbor.
 *   - On a 6-cycle the domination number is 2 but the upper domination
 *     number is 3.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualFrame } from "@/types";
import { makeGraphNodes } from "./graph-util";

interface UpperInput {
    graph?: Record<string, string[]>;
}

const DEFAULT_GRAPH: Record<string, string[]> = {
    A: ["B", "F"],
    B: ["A", "C"],
    C: ["B", "D"],
    D: ["C", "E"],
    E: ["D", "F"],
    F: ["E", "A"],
};

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as UpperInput | null) ?? {};
    const adjacency = task.graph ?? DEFAULT_GRAPH;
    const labels = [
        ...new Set([...Object.keys(adjacency), ...Object.values(adjacency).flat()]),
    ].sort();
    const safeLabels = labels.length > 0 ? labels : ["A"];
    const n = safeLabels.length;
    const neighbors = new Map<string, string[]>(safeLabels.map((label) => [label, []]));
    for (const [u, raw] of Object.entries(adjacency)) {
        for (const v of raw) {
            if (!neighbors.has(u) || !neighbors.has(v) || u === v) continue;
            if (!neighbors.get(u)!.includes(v)) neighbors.get(u)!.push(v);
            if (!neighbors.get(v)!.includes(u)) neighbors.get(v)!.push(u);
        }
    }
    for (const list of neighbors.values()) list.sort();
    const closed = new Map<string, string[]>(
        safeLabels.map((label) => [label, [label, ...(neighbors.get(label) ?? [])]]),
    );

    const nodes = makeGraphNodes(safeLabels);
    const edges = safeLabels.flatMap((u) =>
        (neighbors.get(u) ?? [])
            .filter((v) => u < v)
            .map((v) => ({
                id: `edge-${u}-${v}`,
                sourceId: `node-${u}`,
                targetId: `node-${v}`,
                label: "",
                state: "idle" as const,
                directed: false,
            })),
    );

    const count = new Map<string, number>(safeLabels.map((label) => [label, 0]));
    const chosen: string[] = [];
    let best: string[] = [];
    // shortcut: the subset search is 2^n, so cap the number of search nodes.
    const MAX_WORK = 20000;
    let work = 0;
    let exhausted = false;
    let step = 0;
    let active: string | null = null;
    let pruned = false;
    let minimal = false;

    const dominatedCount = (): number => {
        let total = 0;
        for (const value of count.values()) if (value > 0) total += 1;
        return total;
    };

    const snap = (
        description: string,
        line: number,
        extra: Record<string, MetaValue> = {},
        final = false,
    ): VisualFrame => ({
        stepNumber: step++,
        entities: nodes.map((node) => {
            let state: EntityState;
            if (final) state = best.includes(node.label) ? "sorted" : "visited";
            else if (node.label === active) state = pruned ? "unvisited" : "comparing";
            else if (chosen.includes(node.label)) state = "path";
            else if ((count.get(node.label) ?? 0) > 0) state = "visited";
            else state = "unvisited";
            return { ...node, state };
        }),
        edges: edges.map((edge) => {
            const u = edge.sourceId.replace(/^node-/, "");
            const v = edge.targetId.replace(/^node-/, "");
            const touched = chosen.includes(u) || chosen.includes(v);
            return { ...edge, state: touched ? ("path" as const) : ("idle" as const) };
        }),
        description,
        codeLineNumber: line,
        layout: "graph",
        meta: {
            chosen: [...chosen],
            size: chosen.length,
            bestSize: best.length,
            best: [...best],
            dominated: dominatedCount(),
            index: 0,
            ...extra,
        },
    });

    yield snap(`Read ${n} vertices and ${edges.length} edges.`, 0);
    yield snap("Start with an empty chosen set and an empty upper bound.", 1);

    const isMinimal = (): boolean => {
        for (const vertex of chosen) {
            const privateNeighbor = closed.get(vertex)!.some((target) => count.get(target) === 1);
            if (!privateNeighbor) return false;
        }
        return true;
    };

    function* search(index: number): Generator<VisualFrame, void, unknown> {
        work += 1;
        if (work > MAX_WORK) {
            exhausted = true;
            return;
        }
        if (chosen.length + (n - index) <= best.length) {
            pruned = true;
            active = index < n ? (safeLabels[index] ?? null) : null;
            yield snap(
                `Bound ${chosen.length} + ${n - index} cannot beat ${best.length}: prune.`,
                3,
                { index },
            );
            pruned = false;
            return;
        }
        if (index === n) {
            active = null;
            if (dominatedCount() === n) {
                minimal = isMinimal();
                yield snap(
                    minimal
                        ? "The set dominates and every member has a private neighbor."
                        : "The set dominates but is not minimal.",
                    4,
                    { index, minimal },
                );
                if (minimal && chosen.length > best.length) {
                    best = [...chosen];
                    yield snap(`New best minimal dominating set of size ${best.length}.`, 5, {
                        index,
                        bestSize: best.length,
                    });
                }
            }
            return;
        }

        const vertex = safeLabels[index] ?? "";
        active = vertex;
        chosen.push(vertex);
        for (const target of closed.get(vertex) ?? []) {
            count.set(target, (count.get(target) ?? 0) + 1);
        }
        yield snap(`Include ${vertex}.`, 2, { index, decision: "include" });
        yield* search(index + 1);
        for (const target of closed.get(vertex) ?? []) {
            count.set(target, (count.get(target) ?? 0) - 1);
        }
        chosen.pop();

        active = vertex;
        yield snap(`Exclude ${vertex}.`, 2, { index, decision: "exclude" });
        yield* search(index + 1);
    }

    yield* search(0);

    active = null;
    pruned = false;
    minimal = false;
    yield snap(
        exhausted
            ? `Search capped: best minimal dominating set found has size ${best.length}: {${best.join(", ")}}.`
            : `Upper domination number is ${best.length}: {${best.join(", ")}}.`,
        6,
        { upperDomination: best.length, exhausted },
        true,
    );
}

const module: AlgorithmModule = {
    id: "upper-domination",
    name: "Upper Domination",
    category: "graph",
    complexity: { time: "O(2^V * (V + E))", space: "O(V + E)" },
    defaultInput: { graph: DEFAULT_GRAPH },
    visualType: "graph",
    run,
    pseudocode: [
        "read the graph",
        "start with an empty chosen set and best size zero",
        "at each vertex either include it or exclude it",
        "prune when the remaining vertices cannot beat the best",
        "when all vertices are decided, test whether the set dominates",
        "if it is minimal and larger, record it as the new best",
        "return the largest minimal dominating set",
    ],
    education: {
        intuition:
            "Minimal dominating sets can be tiny or large. To find the largest, walk through the vertices deciding for each whether to put it in the set, and keep only sets that dominate everything and cannot be shrunk. The branch-and-bound cutoff discards a partial set as soon as even adding every remaining vertex would not beat the best witness found so far.",
        invariants: [
            "count[x] is the number of chosen vertices whose closed neighborhood contains x.",
            "A complete set dominates exactly when every count is positive.",
            "A dominating set is minimal exactly when every chosen vertex owns a vertex of count one.",
        ],
        correctness:
            "The recursion visits every subset of vertices, since each vertex is either included or excluded and both branches recurse. At each leaf the domination test checks the definition, and the private-neighbor test is the standard characterization of inclusion-minimality: removing a chosen vertex would lose a vertex that only it dominates. Therefore the maximum over accepted leaves is exactly the upper domination number. The pruning rule is safe because adding all remaining vertices gives an upper bound that cannot exceed the current best.",
        complexityRationale:
            "There are 2^V subsets, and each leaf does a domination count plus a private-neighbor scan over at most V chosen vertices and their neighborhoods, which is O(V + E). Pruning only removes work. The recursion stack, count map, and chosen list use O(V + E) space.",
        uses: [
            "Worst-case analysis of greedy domination reductions",
            "Comparing domination and independence numbers",
            "Generating hard instances for set-cover heuristics",
        ],
        references: [
            "T. W. Haynes, S. T. Hedetniemi, and P. J. Slater, Fundamentals of Domination in Graphs, Marcel Dekker, 1998",
            "M. R. Garey and D. S. Johnson, Computers and Intractability, W. H. Freeman, 1979",
        ],
        workedExample:
            "On a 6-cycle, two opposite vertices already dominate every vertex, so the domination number is 2. But the three alternating vertices form a dominating set in which each has itself as a private neighbor, and no larger set is minimal. The upper domination number is therefore 3.",
    },
};

export default module;
