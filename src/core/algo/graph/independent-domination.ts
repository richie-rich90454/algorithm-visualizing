/**
 * independent-domination.ts - Minimum Independent Dominating Set
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A dominating set touches every vertex (each vertex is in the set or next to
 * it). An independent dominating set is also pairwise non-adjacent, which makes
 * it exactly a maximal independent set. This module searches for the smallest
 * such set with branch and bound over a degree-ordered vertex list.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(2^V * (V + E)) worst case for the inclusion/exclusion search
 *   Space: O(V + E) for the graph plus O(V) for the recursion state
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Chosen vertices are YELLOW (path).
 *   - Dominated but unchosen vertices are BLUE (visited).
 *   - The final minimum set is GREEN (sorted).
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualFrame } from "@/types";
import { makeGraphNodes } from "./graph-util";

type Adjacency = Record<string, string[]>;

const MAX_VERTICES = 16;

const DEFAULT_ADJACENCY: Adjacency = {
    A: ["B", "E"],
    B: ["A", "C"],
    C: ["B", "D"],
    D: ["C", "E"],
    E: ["D", "A"],
};

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { adjacency?: Adjacency } | null) ?? {};
    const adjacency: Adjacency = task.adjacency ?? DEFAULT_ADJACENCY;
    const labels = [
        ...new Set([
            ...Object.keys(adjacency),
            ...Object.values(adjacency)
                .flat()
                .map((value) => String(value)),
        ]),
    ].sort();
    const neighbors = new Map<string, Set<string>>(
        labels.map((label) => [label, new Set<string>()]),
    );
    for (const [from, targets] of Object.entries(adjacency)) {
        for (const target of targets) {
            if (from === target || !neighbors.has(from) || !neighbors.has(target)) continue;
            neighbors.get(from)?.add(target);
            neighbors.get(target)?.add(from);
        }
    }
    const closed = (label: string): Set<string> =>
        new Set([label, ...(neighbors.get(label) ?? [])]);
    const order = [...labels].sort(
        (a, b) =>
            (neighbors.get(b)?.size ?? 0) - (neighbors.get(a)?.size ?? 0) || a.localeCompare(b),
    );
    const nodes = makeGraphNodes(labels);

    const greedy: string[] = [];
    for (const label of order) {
        if (greedy.every((chosen) => !(neighbors.get(chosen) ?? new Set()).has(label))) {
            greedy.push(label);
        }
    }
    let best: string[] = greedy;
    const chosen: string[] = [];
    const dominated = new Set<string>();
    const ineligible = new Set<string>();
    let step = 0;
    let emitted = 0;
    let prunes = 0;

    const snap = (
        description: string,
        codeLineNumber: number,
        current: string | null,
        meta: MetaValue = {},
    ): VisualFrame => {
        const bestSet = new Set(best);
        const entities = nodes.map((node) => {
            const label = String(node.value);
            let state: EntityState = "unvisited";
            if (bestSet.has(label) && chosen.length === 0) state = "sorted";
            else if (chosen.includes(label)) state = "path";
            else if (dominated.has(label)) state = "visited";
            if (label === current) state = "comparing";
            return { ...node, state };
        });
        return {
            stepNumber: step++,
            entities,
            edges: labels.flatMap((a) =>
                [...(neighbors.get(a) ?? [])]
                    .filter((b) => a < b)
                    .map((b) => ({
                        id: `edge-${a}-${b}`,
                        sourceId: `node-${a}`,
                        targetId: `node-${b}`,
                        label: "",
                        state: chosen.includes(a) && chosen.includes(b) ? "path" : "idle",
                        directed: false,
                    })),
            ),
            description,
            codeLineNumber,
            layout: "graph",
            meta: {
                chosen: [...chosen],
                best: [...best],
                bestSize: best.length,
                dominated: [...dominated].sort(),
                prunes,
                ...((meta as Record<string, MetaValue>) ?? {}),
            },
        };
    };

    const emit = function* (
        description: string,
        line: number,
        current: string | null,
        meta: MetaValue = {},
    ): Generator<VisualFrame, void, unknown> {
        if (emitted < 300) {
            emitted += 1;
            yield snap(description, line, current, meta);
        }
    };

    yield snap(`Start from a greedy maximal independent set of size ${best.length}.`, 0, null);

    if (labels.length > MAX_VERTICES) {
        yield snap(
            `Input has ${labels.length} vertices; the exact branch-and-bound is capped at ${MAX_VERTICES}, so the independent domination number is undecided.`,
            7,
            null,
            { bestSize: "undecided", greedySize: best.length, capped: true },
        );
        return;
    }

    function* search(index: number): Generator<VisualFrame, void, unknown> {
        if (dominated.size === labels.length) {
            const improved = chosen.length < best.length;
            if (improved) best = [...chosen];
            yield* emit(
                improved
                    ? `Every vertex is dominated; the best set shrinks to ${best.length}.`
                    : `Every vertex is dominated, but ${chosen.length} does not beat the best ${best.length}.`,
                5,
                null,
            );
            return;
        }
        if (chosen.length >= best.length) {
            prunes += 1;
            yield* emit(
                `Prune: ${chosen.length} chosen vertices cannot beat the best of ${best.length}.`,
                6,
                null,
            );
            return;
        }
        if (index >= order.length) {
            yield* emit(
                `No vertices remain and ${dominated.size}/${labels.length} are dominated; abandon this branch.`,
                6,
                null,
            );
            return;
        }

        const vertex = order[index] as string;
        yield* emit(`Consider ${vertex} at depth ${chosen.length}.`, 1, vertex);

        const canInclude = !ineligible.has(vertex);
        yield* emit(
            canInclude
                ? `${vertex} is not adjacent to the current set, so it may be included.`
                : `${vertex} touches the current set, so it cannot be included.`,
            2,
            vertex,
        );

        if (canInclude) {
            chosen.push(vertex);
            const newlyDominated = [...closed(vertex)].filter((label) => !dominated.has(label));
            for (const label of closed(vertex)) dominated.add(label);
            const newlyIneligible = [...(neighbors.get(vertex) ?? [])].filter(
                (label) => !ineligible.has(label),
            );
            for (const label of newlyIneligible) ineligible.add(label);
            yield* emit(`Include ${vertex}; its closed neighborhood is now dominated.`, 3, vertex);
            yield* search(index + 1);
            chosen.pop();
            for (const label of newlyDominated) dominated.delete(label);
            for (const label of newlyIneligible) ineligible.delete(label);
        }

        yield* emit(`Skip ${vertex} and continue with the next vertex.`, 4, vertex);
        yield* search(index + 1);
    }

    yield* search(0);

    const finalSet = new Set(best);
    yield {
        stepNumber: step,
        entities: nodes.map((node) => ({
            ...node,
            state: finalSet.has(String(node.value)) ? ("sorted" as EntityState) : "visited",
        })),
        edges: labels.flatMap((a) =>
            [...(neighbors.get(a) ?? [])]
                .filter((b) => a < b)
                .map((b) => ({
                    id: `edge-${a}-${b}`,
                    sourceId: `node-${a}`,
                    targetId: `node-${b}`,
                    label: "",
                    state: finalSet.has(a) && finalSet.has(b) ? "path" : "idle",
                    directed: false,
                })),
        ),
        description: `Done: the independent domination number is ${best.length} (${best.join(", ")}).`,
        codeLineNumber: 7,
        layout: "graph",
        meta: { best: [...best], bestSize: best.length, prunes },
    };
}

const module: AlgorithmModule = {
    id: "independent-domination",
    name: "Independent Domination Number",
    category: "graph",
    complexity: { time: "O(2^V * (V + E))", space: "O(V + E)" },
    defaultInput: { adjacency: DEFAULT_ADJACENCY },
    visualType: "graph",
    run,
    pseudocode: [
        "set best to a greedy maximal independent set",
        "pick the next vertex v in a fixed order",
        "if v is not adjacent to the current independent set",
        "include v and mark its closed neighborhood dominated",
        "otherwise skip v and keep searching",
        "when every vertex is dominated, record the smaller set",
        "stop a branch when it cannot beat the best or cannot finish",
        "done: report the minimum independent dominating set",
    ],
    education: {
        intuition:
            "An independent dominating set is a maximal independent set: nothing outside it can be added without breaking independence, which is exactly what domination requires. Searching for the smallest one is a branch-and-bound over include/exclude decisions, with the current best acting as a cutoff.",
        invariants: [
            "The chosen set is always independent.",
            "Every vertex in the dominated set is either chosen or adjacent to a chosen vertex.",
            "The best set is always a valid independent dominating set, so the answer never exceeds it.",
        ],
        correctness:
            "The search tries both including and excluding each vertex, so every independent set appears on some branch. A branch is cut only when its size already matches or exceeds the best, which cannot lead to a smaller set. Whenever all vertices are dominated the branch's set is recorded, and at the end the smallest recorded set is the independent domination number.",
        complexityRationale:
            "There are at most 2^V inclusion patterns, and each node costs O(V + E) for neighborhood updates, giving the stated worst-case bound. The adjacency, chosen set, dominated set, and ineligible set all use O(V + E) space.",
        uses: [
            "Placing mutually non-interfering facilities that cover a network",
            "Selecting test points that are both independent and exhaustive",
            "Dominating-set heuristics in wireless sensor deployment",
        ],
        references: [
            "Goddard and Henning, Independent domination in graphs: a survey, Discrete Applied Mathematics 2013",
            "Allan and Laskar, On domination and independent domination numbers of a graph, Discrete Mathematics 1978",
        ],
        workedExample:
            "On a 5-cycle, the greedy set is {A, C, E} of size 3. The search then finds {A, C}, which is independent and dominates all five vertices, and no single vertex dominates a 5-cycle, so the independent domination number is 2.",
    },
};

export default module;
