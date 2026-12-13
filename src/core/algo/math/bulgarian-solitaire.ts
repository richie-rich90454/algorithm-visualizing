/**
 * bulgarian-solitaire.ts - The card-shuffling process on integer partitions.
 *
 * A position is a partition of N cards into piles. One move removes a single
 * card from every pile, drops the piles that become empty, and adds one new
 * pile whose size is the number of piles that existed before the move. Sorting
 * the piles afterwards makes the position canonical. For N = k(k+1)/2 the
 * staircase 1, 2, ..., k is a fixed point; for other totals the process falls
 * into a cycle, which is detected by remembering earlier positions.
 *
 *   Time:  O(m * p log p)  for m moves over at most p piles
 *   Space: O(m * p)        the history used for cycle detection
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

function normalize(piles: number[]): number[] {
    const cleaned = piles
        .filter((pile) => Number.isFinite(pile))
        .map((pile) => Math.max(0, Math.trunc(pile)))
        .filter((pile) => pile > 0);
    if (cleaned.length === 0) return [6, 4];
    return cleaned.sort((a, b) => b - a);
}

function keyOf(piles: number[]): string {
    return piles.join(",");
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { piles?: number[] } | null) ?? {};
    let piles = normalize(Array.isArray(task.piles) ? task.piles : [6, 4]);
    const total = piles.reduce((sum, pile) => sum + pile, 0);
    const history = new Set<string>([keyOf(piles)]);
    let moves = 0;
    let step = 0;
    let newPile = 0;
    let stopped = false;
    let stable = false;

    const frame = (
        shown: number[],
        description: string,
        codeLineNumber: number,
        highlight = -1,
    ): VisualFrame => {
        const entities: VisualEntity[] = shown.map((pile, index) => ({
            id: `pile-${index}`,
            type: "bar",
            label: String(pile),
            value: pile,
            state: (index === highlight ? "swapped" : "idle") as EntityState,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { index, pile },
        }));
        return {
            stepNumber: step,
            entities,
            edges: [],
            description,
            codeLineNumber,
            layout: "array",
            meta: { piles: shown.join(","), moves, newPile, total, stable },
        };
    };

    yield frame(piles, `${total} cards in piles ${piles.join(", ")}.`, 0);
    step += 1;

    while (!stopped && moves < 500) {
        const before = piles;
        const count = before.length;

        yield frame(before, `Move ${moves + 1}: take one card from each of the ${count} piles.`, 1);
        step += 1;

        const reduced = before.map((pile) => pile - 1).filter((pile) => pile > 0);
        yield frame(reduced, reduced.length === 0 ? "Every pile is empty now." : `Piles left: ${reduced.join(", ")}.`, 2);
        step += 1;

        newPile = count;
        const added = [...reduced, newPile];
        yield frame(added, `Add a new pile of size ${newPile}, the number of piles before the move.`, 3, added.length - 1);
        step += 1;

        const sorted = [...added].sort((a, b) => b - a);
        yield frame(sorted, `Sort from largest to smallest: ${sorted.join(", ")}.`, 4);
        step += 1;

        moves += 1;
        const key = keyOf(sorted);
        stable = key === keyOf(before);
        const repeated = history.has(key);
        history.add(key);
        piles = sorted;

        yield frame(
            piles,
            stable
                ? "The position did not change, so it is a fixed point."
                : repeated
                  ? "This position appeared earlier, so the process cycles."
                  : "A new position, so continue.",
            5,
        );
        step += 1;
        stopped = repeated;
    }

    yield frame(
        piles,
        stable
            ? `Done after ${moves} move(s): the staircase ${piles.join(", ")} is stable.`
            : `Done after ${moves} move(s): the position ${piles.join(", ")} repeats a cycle.`,
        6,
    );
}

const module: AlgorithmModule = {
    id: "bulgarian-solitaire",
    name: "Bulgarian Solitaire",
    category: "math",
    complexity: { time: "O(m * p log p)", space: "O(m * p)" },
    defaultInput: { piles: [6, 4] },
    visualType: "array",
    run,
    pseudocode: [
        "start with any partition of N cards into piles",
        "take one card from every non-empty pile",
        "discard the piles that become empty",
        "add a new pile whose size equals the number of piles before the move",
        "sort the piles from largest to smallest",
        "repeat until the configuration repeats or becomes the staircase",
        "done: 1, 2, ..., k is a fixed point whenever N = k(k+1)/2",
    ],
    education: {
        intuition:
            "Think of a triangular arrangement of cards that keeps being reshuffled: every pile gives up one card, the leftovers are gathered, and the number of old piles becomes a new pile. Sorting hides the order of the piles, so the state is just a partition of N. The process is deterministic on that partition, which is why it must eventually repeat a state, and the staircase is the natural attractor when N is triangular.",
        invariants: [
            "The sum of all pile sizes is always N, since every card is only moved.",
            "After sorting, the pile sizes are non-increasing, so equal multisets give equal states.",
            "Once a state repeats, the whole future repeats, so the process is periodic from there.",
        ],
        correctness:
            "Each move conserves the total because removing one card per pile and adding a pile of that size neither creates nor destroys cards. The state space is finite (the partitions of N), so the sequence of sorted states cannot stay fresh forever; remembering states detects the first repeat exactly. When the next state equals the current one the position is a fixed point, and the only fixed point of the process is the staircase 1, 2, ..., k, which exists precisely when N is triangular.",
        complexityRationale:
            "A move is linear in the number of piles plus a sort, so each move costs O(p log p). With m moves and at most p piles the work is O(m * p log p), and storing the history costs O(m * p) in the worst case. The guard of 500 moves keeps the visualization bounded for adversarial inputs.",
        uses: [
            "Recreational mathematics and partition dynamics",
            "Illustrating cycle detection on finite state spaces",
            "Classroom demonstrations of invariant arguments",
        ],
        references: [
            "Akin and Davis, Bulgarian Solitaire, American Mathematical Monthly 92 (1985)",
            "Hopkins and Jones, Shift-induced dynamical systems on partitions, Integers (2006)",
        ],
        workedExample:
            "With 10 cards in piles 6 and 4: the move gives 5, 3 plus a pile of 2, sorted as 5, 3, 2; next 4, 2, 1 plus 3, sorted 4, 3, 2, 1; next 3, 2, 1 plus 4, which sorts back to 4, 3, 2, 1, so the staircase is reached in three moves.",
    },
};

export default module;
