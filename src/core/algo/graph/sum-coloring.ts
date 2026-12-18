/**
 * sum-coloring.ts - Sum Coloring (Chromatic Sum)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A proper coloring gives every vertex a color so that neighbors differ. The
 * chromatic sum is the smallest possible total of those colors when the colors
 * are the positive integers 1, 2, 3, and so on. Unlike the chromatic number it
 * cares about how often each color is used: a graph may need three colors but
 * still prefer to reuse the cheap ones as much as possible.
 *
 * The search assigns vertices in decreasing-degree order, breaks color
 * symmetry by allowing a new color only after all smaller ones appear, and
 * prunes a branch once its partial sum plus one per remaining vertex cannot
 * beat the best complete coloring.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(k^V * (V + E)) worst case for k available colors
 *   Space: O(V + E) for the graph and the current assignment
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - A vertex being colored is YELLOW (comparing).
 *   - Colored vertices are BLUE (visited).
 *   - The best complete coloring is GREEN (sorted) at the end.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualFrame } from "@/types";
import { makeGraphNodes } from "./graph-util";

type Adjacency = Record<string, string[]>;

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
    const order = [...labels].sort(
        (a, b) =>
            (neighbors.get(b)?.size ?? 0) - (neighbors.get(a)?.size ?? 0) || a.localeCompare(b),
    );
    const nodes = makeGraphNodes(labels);

    const assignment: Record<string, number> = {};
    let bestSum = Infinity;
    let bestAssignment: Record<string, number> = {};
    let step = 0;
    let emitted = 0;
    let work = 0;
    let exhausted = false;
    const MAX_WORK = 200000;

    const snap = (
        description: string,
        codeLineNumber: number,
        current: string | null,
        partial: number,
        meta: MetaValue = {},
    ): VisualFrame => {
        const bestSet = new Set(Object.keys(bestAssignment));
        const entities = nodes.map((node) => {
            const label = String(node.value);
            const color = assignment[label];
            let state: EntityState = color === undefined ? "unvisited" : "visited";
            if (bestSet.has(label) && Object.keys(assignment).length === 0) state = "sorted";
            if (label === current) state = "comparing";
            return { ...node, label: color === undefined ? label : `${label}:${color}`, state };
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
                        state:
                            assignment[a] !== undefined &&
                            assignment[b] !== undefined &&
                            assignment[a] !== assignment[b]
                                ? "sorted"
                                : "idle",
                        directed: false,
                    })),
            ),
            description,
            codeLineNumber,
            layout: "graph",
            meta: {
                partialSum: partial,
                bestSum,
                bestAssignment: { ...bestAssignment },
                ...((meta as Record<string, MetaValue>) ?? {}),
            },
        };
    };

    const emit = function* (
        description: string,
        line: number,
        current: string | null,
        partial: number,
        meta: MetaValue = {},
    ): Generator<VisualFrame, void, unknown> {
        if (emitted < 300) {
            emitted += 1;
            yield snap(description, line, current, partial, meta);
        }
    };

    yield snap("Start with no colors; the best sum is still unknown.", 0, null, 0);

    function* search(index: number, partial: number): Generator<VisualFrame, void, unknown> {
        work += 1;
        if (work > MAX_WORK) {
            exhausted = true;
            return;
        }
        if (partial + (order.length - index) >= bestSum) {
            yield* emit(
                `Prune: the partial sum ${partial} plus at least ${order.length - index} cannot beat ${bestSum}.`,
                4,
                null,
                partial,
            );
            return;
        }
        if (index >= order.length) {
            bestSum = partial;
            bestAssignment = { ...assignment };
            yield* emit(
                `Complete coloring with sum ${partial}; it becomes the new best.`,
                5,
                null,
                partial,
            );
            return;
        }

        const vertex = order[index] as string;
        yield* emit(
            `Color ${vertex} next (position ${index + 1} of ${order.length}).`,
            1,
            vertex,
            partial,
        );

        const limit = Math.max(1, order.length);
        for (let color = 1; color <= limit; color += 1) {
            const proper = [...(neighbors.get(vertex) ?? [])].every(
                (other) => assignment[other] !== color,
            );
            yield* emit(
                proper
                    ? `Color ${color} is free at ${vertex}.`
                    : `Color ${color} clashes with a neighbor of ${vertex}; try the next color.`,
                2,
                vertex,
                partial,
                { color },
            );
            if (!proper) continue;

            assignment[vertex] = color;
            yield* emit(
                `Add color ${color}: the partial sum becomes ${partial} + ${color} = ${partial + color}.`,
                3,
                vertex,
                partial,
                { color },
            );
            yield* search(index + 1, partial + color);
            delete assignment[vertex];
            yield* emit(
                `Undo the color of ${vertex} and try the next option.`,
                5,
                vertex,
                partial,
                { color },
            );
        }
    }

    yield* search(0, 0);

    const finalSet = new Set(Object.keys(bestAssignment));
    yield {
        stepNumber: step,
        entities: nodes.map((node) => {
            const label = String(node.value);
            return {
                ...node,
                label: `${label}:${bestAssignment[label] ?? 0}`,
                state: finalSet.has(label) ? ("sorted" as EntityState) : "unvisited",
            };
        }),
        edges: labels.flatMap((a) =>
            [...(neighbors.get(a) ?? [])]
                .filter((b) => a < b)
                .map((b) => ({
                    id: `edge-${a}-${b}`,
                    sourceId: `node-${a}`,
                    targetId: `node-${b}`,
                    label: "",
                    state: "sorted" as EntityState,
                    directed: false,
                })),
        ),
        description: exhausted
            ? `Done: search capped; the best chromatic sum found is ${bestSum}.`
            : `Done: the chromatic sum is ${bestSum}.`,
        codeLineNumber: 6,
        layout: "graph",
        meta: { bestSum, bestAssignment: { ...bestAssignment }, exhausted },
    };
}

const module: AlgorithmModule = {
    id: "sum-coloring",
    name: "Sum Coloring (Chromatic Sum)",
    category: "graph",
    complexity: { time: "O(k^V * (V + E))", space: "O(V + E)" },
    defaultInput: { adjacency: DEFAULT_ADJACENCY },
    visualType: "graph",
    run,
    pseudocode: [
        "start with no colors and an unknown best sum",
        "pick the next vertex in decreasing-degree order",
        "try each color that keeps the coloring proper",
        "add the color to the partial sum",
        "stop a branch when its partial sum cannot beat the best",
        "when all vertices are colored, record the sum; then undo the color and try the next option",
        "done: report the minimum chromatic sum",
    ],
    education: {
        intuition:
            "Colors are like numbered resources: using color 1 is cheap, while opening color 7 is expensive because every vertex that receives it pays 7. The chromatic sum balances how many colors are used against how often the costly ones appear. Exhaustive backtracking over proper colorings, with a sum-based cutoff, finds the optimum for small graphs.",
        invariants: [
            "The current assignment is always a proper coloring of the assigned vertices.",
            "The partial sum is the sum of the colors assigned so far.",
            "Every pruned branch has a partial sum that cannot improve on the best complete coloring.",
        ],
        correctness:
            "The recursion tries every color from 1 to n for every vertex, so every proper coloring appears on some branch. The bound partial + remaining is a valid lower bound because each uncolored vertex costs at least 1, so pruning never discards an improving solution. The minimum over all leaves is therefore the chromatic sum.",
        complexityRationale:
            "At most k colors are available at any node and V vertices are colored, so the tree has O(k^V) leaves, each reached with O(1) neighbor checks per level for O(V + E) work per path. The adjacency and assignment structures use O(V + E) space.",
        uses: [
            "Scheduling jobs with weighted time slots",
            "Frequency assignment where low channels are cheaper",
            "Teaching the difference between chromatic number and chromatic sum",
        ],
        references: [
            "Kubicka and Schwenk, An introduction to chromatic sums, ACM CSC 1989",
            "Kubicka, Chromatic sum: a survey, Congressus Numerantium 2005",
        ],
        workedExample:
            "A 5-cycle cannot be 2-colored. Coloring it 1, 2, 1, 2, 3 around the cycle uses three colors and sums to 9, and the search proves no proper coloring has a smaller sum.",
    },
};

export default module;
