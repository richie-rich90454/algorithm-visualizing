/**
 * conspiracy-number-search.ts – Conspiracy Number Search
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Best-first search for game trees that expands the leaf most likely to change
 * the root value. For a threshold t, the conspiracy number of a node is the
 * minimum number of leaf values that must change to push the minimax value
 * across t. Raising a MAX node takes one good child (minimum), while lowering
 * it takes every child (sum); MIN nodes swap those rules. The algorithm picks
 * the threshold with the smallest conspiracy and expands a leaf on its
 * conspiracy path, so effort follows the cheapest way to change the answer.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(leaves^2) for this teaching form; guided expansions in practice
 *   Space: O(leaves) for the tree and the bounds
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Evaluated leaves are GREEN (sorted).
 *   - Unevaluated leaves are gray (unvisited).
 *   - Leaves on the chosen conspiracy path are PINK (highlight).
 *   - The leaf being expanded is YELLOW (comparing).
 *
 * ---------------------------------------------------------------------------
 * Properties
 *   - Bounds always bracket the true minimax value.
 *   - Stops only when the value is exact or every leaf is evaluated.
 *   - Expansion order depends only on the leaf values, never on hash order.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/**
 * The Conspiracy Number Search generator.
 *
 * @param input `{ leaves: number[] }` – leaf values in left-to-right order.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { leaves?: number[] } | null) ?? {};
    const raw = Array.isArray(task.leaves)
        ? task.leaves.filter((value) => Number.isFinite(value))
        : [3, 1, 4, 1, 5, 9, 2, 6];

    let depth = 1;
    while (2 ** depth < raw.length) {
        depth += 1;
    }
    const leafCount = 2 ** depth;
    const values = Array.from({ length: leafCount }, (_, index) => raw[index] ?? 0);
    const minValue = Math.min(...values);
    const maxValue = Math.max(...values);

    const total = 2 * leafCount - 1;
    const expanded = new Array<boolean>(leafCount).fill(false);

    const isLeaf = (node: number): boolean => node >= leafCount - 1;
    const leafIndex = (node: number): number => node - (leafCount - 1);
    const left = (node: number): number => 2 * node + 1;
    const right = (node: number): number => 2 * node + 2;
    const isMax = (node: number): boolean => Math.floor(Math.log2(node + 1)) % 2 === 0;

    /** Lower and upper bounds of the minimax value under the evaluated leaves. */
    const bounds = (node: number): [number, number] => {
        if (isLeaf(node)) {
            const index = leafIndex(node);
            const value = values[index] as number;
            return expanded[index] ? [value, value] : [minValue, maxValue];
        }
        const [lowA, highA] = bounds(left(node));
        const [lowB, highB] = bounds(right(node));
        return isMax(node)
            ? [Math.max(lowA, lowB), Math.max(highA, highB)]
            : [Math.min(lowA, lowB), Math.min(highA, highB)];
    };

    /** Minimum changes to make the node value at least t. */
    const up = (node: number, t: number): number => {
        if (isLeaf(node)) {
            const index = leafIndex(node);
            return expanded[index] ? ((values[index] as number) >= t ? 0 : 1) : 1;
        }
        const a = up(left(node), t);
        const b = up(right(node), t);
        return isMax(node) ? Math.min(a, b) : a + b;
    };

    /** Minimum changes to make the node value below t. */
    const down = (node: number, t: number): number => {
        if (isLeaf(node)) {
            const index = leafIndex(node);
            return expanded[index] ? ((values[index] as number) < t ? 0 : 1) : 1;
        }
        const a = down(left(node), t);
        const b = down(right(node), t);
        return isMax(node) ? a + b : Math.min(a, b);
    };

    const criticalUp = (node: number, t: number, leaves: number[], nodes: Set<number>): void => {
        nodes.add(node);
        if (isLeaf(node)) {
            const index = leafIndex(node);
            if (!expanded[index]) {
                leaves.push(index);
            }
            return;
        }
        const a = up(left(node), t);
        const b = up(right(node), t);
        if (isMax(node)) {
            const best = Math.min(a, b);
            if (a === best) {
                criticalUp(left(node), t, leaves, nodes);
            }
            if (b === best) {
                criticalUp(right(node), t, leaves, nodes);
            }
        } else {
            criticalUp(left(node), t, leaves, nodes);
            criticalUp(right(node), t, leaves, nodes);
        }
    };

    const criticalDown = (node: number, t: number, leaves: number[], nodes: Set<number>): void => {
        nodes.add(node);
        if (isLeaf(node)) {
            const index = leafIndex(node);
            if (!expanded[index]) {
                leaves.push(index);
            }
            return;
        }
        const a = down(left(node), t);
        const b = down(right(node), t);
        if (isMax(node)) {
            criticalDown(left(node), t, leaves, nodes);
            criticalDown(right(node), t, leaves, nodes);
        } else {
            const best = Math.min(a, b);
            if (a === best) {
                criticalDown(left(node), t, leaves, nodes);
            }
            if (b === best) {
                criticalDown(right(node), t, leaves, nodes);
            }
        }
    };

    let step = 0;

    const makeEntities = (current: number, critical: Set<number>): VisualEntity[] => {
        const entities: VisualEntity[] = [];
        for (let node = 0; node < total; node += 1) {
            const parentId = node === 0 ? "root" : String(Math.floor((node - 1) / 2));
            if (isLeaf(node)) {
                const index = leafIndex(node);
                const done = expanded[index];
                const state: EntityState =
                    index === current
                        ? "comparing"
                        : critical.has(node)
                          ? "highlight"
                          : done
                            ? "sorted"
                            : "unvisited";
                entities.push({
                    id: `node-${node}`,
                    type: "node" as const,
                    label: done ? String(values[index]) : "?",
                    value: done ? (values[index] as number) : -1,
                    state,
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: { parentId, leaf: index, expanded: done },
                });
            } else {
                const [low, high] = bounds(node);
                entities.push({
                    id: `node-${node}`,
                    type: "node" as const,
                    label: `[${low},${high}]`,
                    value: low,
                    state: critical.has(node) ? "pivot" : "idle",
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: { parentId, max: isMax(node) },
                });
            }
        }
        return entities;
    };

    const frame = (
        current: number,
        critical: Set<number>,
        description: string,
        codeLineNumber: number,
        extra: Record<string, number | string | boolean | number[]> = {},
    ): VisualFrame => {
        const [alpha, beta] = bounds(0);
        return {
            stepNumber: step++,
            entities: makeEntities(current, critical),
            edges: [],
            description,
            codeLineNumber,
            layout: "tree",
            meta: { alpha, beta, expanded: expanded.filter(Boolean).length, ...extra },
        };
    };

    yield frame(-1, new Set(), `Start: ${leafCount} hidden leaves; nothing is evaluated yet.`, 0);

    let [alpha, beta] = bounds(0);
    yield frame(-1, new Set(), `Bounds from the evaluated leaves: [${alpha}, ${beta}].`, 1);

    let round = 0;
    while (alpha < beta && expanded.some((done) => !done)) {
        round += 1;
        yield frame(
            -1,
            new Set(),
            `Round ${round}: the root is still uncertain between ${alpha} and ${beta}.`,
            2,
        );

        const raiseT = alpha + 1;
        const lowerT = beta;
        const raise = up(0, raiseT);
        const lower = down(0, lowerT);

        yield frame(
            -1,
            new Set(),
            `Conspiracy numbers: ${raise} change(s) to reach ${raiseT}, ${lower} change(s) to drop below ${lowerT}.`,
            3,
            { raise, lower, raiseT, lowerT },
        );

        const raiseFirst = raise <= lower;
        const threshold = raiseFirst ? raiseT : lowerT;
        const conspiracy = raiseFirst ? raise : lower;

        const criticalLeaves: number[] = [];
        const criticalNodes = new Set<number>();
        if (raiseFirst) {
            criticalUp(0, threshold, criticalLeaves, criticalNodes);
        } else {
            criticalDown(0, threshold, criticalLeaves, criticalNodes);
        }

        yield frame(
            -1,
            criticalNodes,
            `Cheapest direction is ${raiseFirst ? "up" : "down"} at t=${threshold} with conspiracy ${conspiracy}.`,
            4,
            { threshold, direction: raiseFirst ? "up" : "down", conspiracy },
        );

        const fallback = expanded.findIndex((done) => !done);
        const chosen = criticalLeaves.length > 0 ? Math.min(...criticalLeaves) : fallback;
        expanded[chosen] = true;

        yield frame(
            chosen,
            criticalNodes,
            `Expand leaf ${chosen}: its value is ${values[chosen]}.`,
            5,
            { leaf: chosen, value: values[chosen] as number },
        );

        const [nextAlpha, nextBeta] = bounds(0);
        yield frame(
            -1,
            new Set(),
            `Recompute: bounds move from [${alpha}, ${beta}] to [${nextAlpha}, ${nextBeta}].`,
            5,
            { alpha: nextAlpha, beta: nextBeta },
        );
        alpha = nextAlpha;
        beta = nextBeta;
    }

    yield frame(
        -1,
        new Set(),
        alpha === beta
            ? `Done: the minimax value is ${alpha} after ${expanded.filter(Boolean).length} leaf evaluation(s).`
            : `Done: bounds [${alpha}, ${beta}] after every leaf was evaluated.`,
        6,
        { value: alpha === beta ? alpha : beta },
    );
}

/** The Conspiracy Number Search module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "A leaf is worth expanding only if its value could change the root's answer. Conspiracy numbers measure that: they count how many leaf values must change to push the minimax value across a threshold. The cheapest threshold is the most fragile part of the current evaluation, so expanding a leaf on its path is the most informative move.",
        invariants: [
            "The bounds always bracket the true minimax value.",
            "The conspiracy number is a lower bound on the changes needed for that threshold.",
            "An expanded leaf never changes value again.",
        ],
        correctness:
            "Bounds are computed by exact minimax over evaluated leaves and the full value range for hidden ones, so the true value always lies inside. The conspiracy count is exact for the chosen threshold: MIN sums the independent child requirements and MAX needs only one child. Expanding a leaf on that path either moves a bound or reveals that the estimate was already tight, and with finitely many leaves the process ends with equal bounds.",
        complexityRationale:
            "Each expansion recomputes bounds and conspiracy numbers over the whole tree, which is O(leaves) per round and O(leaves^2) in the worst case. Conspiracy guidance usually expands far fewer leaves than a full minimax because only the fragile threshold is pursued. The tree and the evaluated flags take O(leaves) space.",
        uses: [
            "Selective deepening in computer chess and checkers",
            "Risk-aware analysis where the cheapest way to be wrong is the interesting one",
            "Teaching the link between uncertainty and search effort",
        ],
        references: [
            "McAllester, Conspiracy numbers for min-max search, Artificial Intelligence, 1988",
            "Schaeffer, Conspiracy numbers, Artificial Intelligence, 1990",
            "Korf, Best-first search for minimax problems, Artificial Intelligence, 1993",
        ],
        workedExample:
            "With leaves [3, 1, 4, 1, 5, 9, 2, 6] the root is a MAX over MIN nodes. The initial bounds are [1, 9]; pushing the root above 1 is cheap because only one MAX child must rise, so the search expands a leaf on that side first. After a few expansions the bounds meet at the true minimax value.",
    },
    id: "conspiracy-number-search",
    name: "Conspiracy Number Search",
    category: "searching",
    complexity: { time: "O(leaves^2) teaching form", space: "O(leaves)" },
    defaultInput: { leaves: [3, 1, 4, 1, 5, 9, 2, 6] },
    visualType: "tree",
    run,
    pseudocode: [
        "start: build the game tree; no leaf is evaluated yet",
        "compute the bounds [α, β] of the root from the evaluated leaves",
        "while α < β:",
        "compute the conspiracy number of each threshold between α and β",
        "pick the threshold with the smallest conspiracy number",
        "expand an unevaluated leaf that lies on its conspiracy path and recompute the bounds",
        "done: report the value once α = β",
    ],
};

export default module;
