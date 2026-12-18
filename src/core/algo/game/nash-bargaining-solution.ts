/**
 * nash-bargaining-solution.ts - Nash Bargaining Solution
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Two players can agree on any feasible utility pair, or walk away with the
 * disagreement point. The Nash bargaining solution picks the feasible pair
 * that maximizes the product of each player's gain over disagreement. The
 * product is zero on the disagreement point, so the solution is individually
 * rational, and because it maximizes a monotone product it sits on the Pareto
 * frontier. It is the unique solution satisfying symmetry, Pareto efficiency,
 * invariance to affine utility rescaling, and independence of irrelevant
 * alternatives.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(f) for f feasible pairs
 *   Space: O(f) for the pairs and products
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Each node is a feasible utility pair in the plane.
 *   - The disagreement point is a separate highlighted node.
 *   - The chosen pair is green and an edge connects it to disagreement.
 */

import type { AlgorithmModule, VisualEntity, VisualFrame } from "@/types";

interface BargainingInput {
    disagreement?: [number, number];
    feasible?: Array<[number, number]>;
}

const DEFAULT_FEASIBLE: Array<[number, number]> = [
    [0, 1],
    [0.2, 0.9],
    [0.4, 0.6],
    [0.5, 0.5],
    [0.6, 0.4],
    [0.9, 0.2],
    [1, 0],
];

function makeEntities(
    feasible: Array<[number, number]>,
    disagreement: [number, number],
    products: number[],
    best: number,
    rejected: Set<number>,
): VisualEntity[] {
    const entities: VisualEntity[] = feasible.map((point, index) => ({
        id: `feasible-${index}`,
        type: "node",
        label: `(${point[0]},${point[1]}) p=${(products[index] ?? 0).toFixed(3)}`,
        value: point,
        state:
            index === best
                ? "sorted"
                : rejected.has(index)
                  ? "swapped"
                  : products[index] !== undefined
                    ? "visited"
                    : "idle",
        x: point[0],
        y: point[1],
        width: 0,
        height: 0,
        metadata: {
            kind: "feasible",
            index,
            product: products[index] ?? 0,
            rejected: rejected.has(index),
        },
    }));
    entities.push({
        id: "disagreement",
        type: "node",
        label: `d=(${disagreement[0]},${disagreement[1]})`,
        value: disagreement,
        state: "highlight",
        x: disagreement[0],
        y: disagreement[1],
        width: 0,
        height: 0,
        metadata: { kind: "disagreement" },
    });
    return entities;
}

/** The Nash bargaining solution generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as BargainingInput | null) ?? {};
    const disagreement: [number, number] = Array.isArray(task.disagreement)
        ? [Number(task.disagreement[0]) || 0, Number(task.disagreement[1]) || 0]
        : [0, 0];
    const feasible: Array<[number, number]> = Array.isArray(task.feasible)
        ? task.feasible.map(
              (point) => [Number(point?.[0]) || 0, Number(point?.[1]) || 0] as [number, number],
          )
        : DEFAULT_FEASIBLE.map((point) => [point[0], point[1]] as [number, number]);

    const rejected = new Set<number>();
    feasible.forEach((point, index) => {
        if (point[0] < disagreement[0] || point[1] < disagreement[1]) rejected.add(index);
    });
    const products: number[] = feasible.map((point, index) =>
        rejected.has(index)
            ? Number.NEGATIVE_INFINITY
            : (point[0] - disagreement[0]) * (point[1] - disagreement[1]),
    );
    let best = -1;
    let bestProduct = Number.NEGATIVE_INFINITY;
    products.forEach((product, index) => {
        if (product > bestProduct) {
            bestProduct = product;
            best = index;
        }
    });

    let step = 0;
    const emit = (
        description: string,
        codeLine: number,
        visibleProducts: boolean,
        found: boolean,
    ): VisualFrame => {
        const frame: VisualFrame = {
            stepNumber: step,
            entities: makeEntities(
                feasible,
                disagreement,
                visibleProducts ? products : [],
                best,
                rejected,
            ),
            edges: found
                ? [
                      {
                          id: "agreement",
                          sourceId: "disagreement",
                          targetId: `feasible-${best}`,
                          label: Number.isFinite(bestProduct) ? bestProduct.toFixed(3) : "-",
                          state: "path",
                          directed: false,
                      },
                  ]
                : [],
            description,
            codeLineNumber: codeLine,
            layout: "point",
            meta: {
                count: feasible.length,
                disagreement,
                feasible: feasible.flat(),
                products: visibleProducts ? products.map((p) => (Number.isFinite(p) ? p : -1)) : [],
                best,
                solution: best >= 0 ? (feasible[best] ?? [0, 0]) : disagreement,
                maxProduct: Number.isFinite(bestProduct) ? bestProduct : -1,
                rejected: rejected.size,
            },
        };
        step += 1;
        return frame;
    };

    yield emit(
        `Read ${feasible.length} feasible pairs and disagreement (${disagreement[0]}, ${disagreement[1]}).`,
        0,
        false,
        false,
    );
    yield emit(
        `Discard ${rejected.size} pair(s) worse than disagreement for either player.`,
        1,
        false,
        false,
    );
    yield emit("Compute the Nash product for every remaining pair.", 2, true, false);
    yield emit(`Track the largest product ${bestProduct.toFixed(3)}.`, 3, true, false);
    yield emit(`Break ties by the first pair in input order: index ${best}.`, 4, true, false);
    yield emit(
        `The bargaining solution is (${(feasible[best]?.[0] ?? 0).toFixed(3)}, ${(feasible[best]?.[1] ?? 0).toFixed(3)}).`,
        5,
        true,
        true,
    );
    yield emit("The solution is Pareto efficient, symmetric, and scale invariant.", 6, true, true);
    yield emit(
        `Done: utilities (${feasible[best]?.join(", ") ?? "none"}) with product ${bestProduct.toFixed(3)}.`,
        7,
        true,
        true,
    );
}

/** The Nash bargaining solution module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Each player measures an outcome by how much it beats walking away. The Nash product multiplies those two gains, so a pair scores well only if both players do better than disagreement. Sliding along the Pareto frontier, the product rises while both gains grow and falls once one player's gain starts shrinking, so its peak is the balanced compromise.",
        invariants: [
            "The solution is never worse than disagreement for either player.",
            "The solution maximizes the product over the feasible set.",
            "Rescaling a player's utility by a positive affine map rescales the solution the same way.",
        ],
        correctness:
            "The feasible set is finite, so the maximum of the continuous product over it exists and is found by exhaustive comparison with a deterministic tie-break. The disagreement point has product zero, and any pair that beats disagreement for both players has positive product, so the maximizer is individually rational. If another feasible pair dominated it, that pair would have a strictly larger product, contradicting maximality, so the solution is Pareto efficient. Positive affine rescaling multiplies every product by the same positive constant, so the maximizer is unchanged up to the inverse map.",
        complexityRationale:
            "Filtering, product evaluation, and the maximum scan each touch every feasible pair once, so the total is O(f) time. The pairs and their products are stored, O(f) space.",
        uses: [
            "Negotiation protocols and fair division",
            "Cooperative multi-agent reinforcement learning",
            "Resource allocation when players have outside options",
        ],
        references: [
            "Nash, The Bargaining Problem, Econometrica 1950",
            "Osborne and Rubinstein, Bargaining and Markets, 1990",
            "Thomson, Bargaining Theory: The Axiomatic Approach, 2021",
        ],
        workedExample:
            "With disagreement at the origin and feasible pairs (0,1), (0.4,0.6), (0.5,0.5), (0.6,0.4), (1,0), the products are 0, 0.24, 0.25, 0.24, 0, so the solution is (0.5, 0.5). Doubling the first player's utility scale to (0,2), (0.8,1.2), (1,1), (1.2,0.8), (2,0) keeps the same winner, now reported as (1, 1): the solution scales with the utilities.",
    },
    id: "nash-bargaining-solution",
    name: "Nash Bargaining Solution",
    category: "game",
    complexity: { time: "O(feasible pairs)", space: "O(feasible pairs)" },
    defaultInput: {
        disagreement: [0, 0],
        feasible: DEFAULT_FEASIBLE.map((point) => [point[0], point[1]]),
    },
    visualType: "point",
    run,
    pseudocode: [
        "read the feasible utility pairs and the disagreement point",
        "discard points worse than disagreement for either player",
        "compute the Nash product of each remaining point",
        "keep the point with the largest product",
        "break ties by the first point in the input",
        "report it as the bargaining solution",
        "the solution is Pareto efficient and symmetric",
        "done: report the utilities and the product",
    ],
};

export default module;
