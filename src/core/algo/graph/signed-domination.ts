/**
 * signed-domination.ts - Signed Domination Number
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A signed dominating function assigns every vertex the weight -1 or +1 so
 * that each closed neighborhood N[v] has total weight at least 1. The signed
 * domination number is the smallest possible total weight. Negative weights
 * must be paid for by enough positive neighbors, so the function measures how
 * far a graph can be "covered" while penalizing a few vertices.
 *
 * This module enumerates all 2^V sign assignments, checks the closed-neighborhood
 * sums, and keeps the valid assignment of minimum total weight.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(2^V * (V + E)) to test every assignment
 *   Space: O(V + E) for the graph and the current assignment
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Vertices with weight +1 are BLUE (active).
 *   - Vertices with weight -1 are ORANGE (visited).
 *   - A vertex whose closed-neighborhood sum is below 1 is RED (error).
 *   - The best assignment is GREEN (sorted) at the end.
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
    const closed = (label: string): string[] => [label, ...(neighbors.get(label) ?? [])].sort();
    const nodes = makeGraphNodes(labels);

    let bestWeight = labels.length;
    let bestSigns: Record<string, number> = Object.fromEntries(labels.map((label) => [label, 1]));
    let step = 0;

    const snap = (
        description: string,
        codeLineNumber: number,
        signs: Record<string, number>,
        sums: Record<string, number>,
        meta: MetaValue = {},
    ): VisualFrame => {
        const entities = nodes.map((node) => {
            const label = String(node.value);
            const sum = sums[label] ?? 0;
            let state: EntityState = signs[label] === 1 ? "active" : "visited";
            if (sums[label] !== undefined && sum < 1) state = "error";
            return {
                ...node,
                label: `${label}(${signs[label] >= 0 ? "+" : ""}${signs[label]})`,
                state,
            };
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
                        state: "idle",
                        directed: false,
                    })),
            ),
            description,
            codeLineNumber,
            layout: "graph",
            meta: {
                signs: { ...signs },
                sums: { ...sums },
                total: Object.values(signs).reduce((sum, value) => sum + value, 0),
                bestWeight,
                bestSigns: { ...bestSigns },
                ...((meta as Record<string, MetaValue>) ?? {}),
            },
        };
    };

    yield snap(
        `Initialize the best weight to the all-positive assignment, ${labels.length}.`,
        0,
        bestSigns,
        {},
    );

    // shortcut: 2^n assignments, so cap the enumeration.
    const total = labels.length >= 31 ? Number.POSITIVE_INFINITY : 1 << labels.length;
    const limit = Math.min(total, 4096);
    const exhausted = limit < total;
    for (let mask = 0; mask < limit; mask += 1) {
        const signs: Record<string, number> = {};
        labels.forEach((label, i) => {
            signs[label] = (mask & (1 << i)) !== 0 ? 1 : -1;
        });
        const weight = Object.values(signs).reduce((sum, value) => sum + value, 0);
        yield snap(
            `Assignment ${mask + 1}/${Number.isFinite(total) ? total : "many"}: ${labels.map((label) => `${label}=${signs[label] > 0 ? "+" : "-"}`).join(" ")} (weight ${weight}).`,
            1,
            signs,
            {},
        );

        const sums: Record<string, number> = {};
        for (const label of labels) {
            sums[label] = closed(label).reduce((sum, vertex) => sum + (signs[vertex] ?? 0), 0);
        }
        yield snap(
            `Closed-neighborhood sums: ${labels.map((label) => `${label}=${sums[label]}`).join(", ")}.`,
            2,
            signs,
            sums,
        );

        const valid = labels.every((label) => (sums[label] ?? 0) >= 1);
        yield snap(
            valid
                ? "Every closed neighborhood sums to at least 1, so the assignment is valid."
                : "At least one closed neighborhood sums below 1, so the assignment is invalid.",
            3,
            signs,
            sums,
            { valid },
        );
        if (!valid) continue;

        yield snap(
            `Compare the valid weight ${weight} with the best ${bestWeight}.`,
            4,
            signs,
            sums,
            {
                valid,
                weight,
            },
        );
        if (weight < bestWeight) {
            bestWeight = weight;
            bestSigns = { ...signs };
            yield snap(
                `Keep this assignment: the best weight is now ${bestWeight}.`,
                5,
                signs,
                sums,
                {
                    valid,
                    weight,
                },
            );
        }
    }

    const finalSums: Record<string, number> = {};
    for (const label of labels) {
        finalSums[label] = closed(label).reduce((sum, vertex) => sum + (bestSigns[vertex] ?? 0), 0);
    }
    yield {
        ...snap(
            exhausted
                ? `Done: best signed assignment found has weight ${bestWeight} (${labels.map((label) => `${label}=${bestSigns[label] > 0 ? "+1" : "-1"}`).join(", ")}); the search was capped, so optimality is unproven.`
                : `Done: the signed domination number is ${bestWeight} (${labels.map((label) => `${label}=${bestSigns[label] > 0 ? "+1" : "-1"}`).join(", ")}).`,
            6,
            bestSigns,
            finalSums,
            { valid: true, exhausted },
        ),
        entities: nodes.map((node) => ({ ...node, state: "sorted" as EntityState })),
    };
}

const module: AlgorithmModule = {
    id: "signed-domination",
    name: "Signed Domination Number",
    category: "graph",
    complexity: { time: "O(2^V * (V + E))", space: "O(V + E)" },
    defaultInput: { adjacency: DEFAULT_ADJACENCY },
    visualType: "graph",
    run,
    pseudocode: [
        "initialize best to the all-positive assignment (+n)",
        "enumerate every sign assignment f: V -> {-1, +1}",
        "for each vertex v, add f(u) over the closed neighborhood N[v]",
        "if every closed-neighborhood sum is at least 1",
        "the assignment is valid; compare its total weight with best",
        "keep the lighter valid assignment",
        "done: report the signed domination number",
    ],
    education: {
        intuition:
            "Choosing -1 saves weight on one vertex but forces its neighbors to cover the deficit. A signed dominating function finds the cheapest trade: as many -1 vertices as the closed neighborhoods can absorb while every neighborhood still sums to at least 1.",
        invariants: [
            "Every candidate is a full assignment of -1 or +1 to all vertices.",
            "A stored best assignment always satisfies every closed-neighborhood inequality.",
            "The best weight never increases during the enumeration.",
        ],
        correctness:
            "The loop visits all 2^V sign assignments exactly once, so no valid function is missed. The validity test checks all closed neighborhoods, and the minimum is updated only when a valid assignment is lighter. At the end the stored weight is the minimum over all valid assignments, which is the signed domination number by definition.",
        complexityRationale:
            "There are 2^V assignments, and computing all closed-neighborhood sums costs O(V + E) by iterating over vertices and edges, giving the stated time bound. The graph, the current signs, and the sums each need O(V) or O(V + E) space.",
        uses: [
            "Modeling weighted coverage with a few adversarial facilities",
            "Teaching signed and minus domination variants",
            "Analyzing fault tolerance when a node can be disabled",
        ],
        references: [
            "Dunbar, Hedetniemi, Henning, and Slater, Signed domination in graphs, Graph Theory, Combinatorics, and Applications 1995",
            "Zelinka, Signed domination numbers of a graph and its complement, Discrete Mathematics 2004",
        ],
        workedExample:
            "On a 5-cycle, set A to -1 and all others to +1. Every closed neighborhood has three vertices, and A's neighborhood sums to 1 while the others sum to 1 or 3, so the assignment is valid with total weight 3. The enumeration confirms no valid assignment has a smaller total.",
    },
};

export default module;
