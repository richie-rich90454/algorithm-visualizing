/**
 * reveal-cards-in-increasing-order.ts – Reveal Cards in Increasing Order
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A dealer holds a deck face down and repeats two moves: reveal the top card,
 * then move the next top card to the bottom. Given the multiset of cards, we
 * want the starting order that makes the revealed values come out increasing.
 *
 * The trick is to run the process backward. Sort the cards, keep a queue of
 * empty positions, and for each card from smallest to largest put it at the
 * front position, then rotate the next front position to the back. The queue
 * mirrors exactly the order in which positions are revealed.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n log n) – sorting dominates; the queue work is O(n)
 *   Space: O(n) for the queue and the arrangement
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The position currently receiving a card is YELLOW (comparing).
 *   - Positions already filled are GREEN (sorted).
 *   - The position being moved to the back of the queue is PINK (highlight).
 *   - Empty positions stay GRAY (idle).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The arrangement is always a permutation of the input.
 *   - The queue never loses a position: each rotation is a move, not a delete.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const DEFAULT_INPUT = [17, 13, 11, 2, 3, 5, 7];

function makeBars(
    arrangement: number[],
    assigned: boolean[],
    states: Map<number, EntityState> = new Map(),
): VisualEntity[] {
    return arrangement.map((value, index) => ({
        id: `bar-${index}`,
        type: "bar" as const,
        label: assigned[index] ? String(value) : "·",
        value,
        state: states.get(index) ?? (assigned[index] ? "sorted" : "idle"),
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index, assigned: assigned[index] ?? false },
    }));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const deck =
        Array.isArray(input) &&
        input.every((value) => typeof value === "number" && Number.isFinite(value))
            ? [...(input as number[])]
            : [...DEFAULT_INPUT];
    const n = deck.length;
    const arrangement: number[] = new Array<number>(n).fill(0);
    const assigned: boolean[] = new Array<boolean>(n).fill(false);
    let step = 0;

    yield {
        stepNumber: step,
        entities: makeBars(arrangement, assigned),
        edges: [],
        description: `Deck of ${n} cards ready to be revealed in increasing order.`,
        codeLineNumber: 0,
        layout: "array",
        meta: { cards: n },
    };
    step += 1;

    if (n === 0) {
        yield {
            stepNumber: step,
            entities: makeBars(arrangement, assigned),
            edges: [],
            description: "Empty deck: the arrangement is empty.",
            codeLineNumber: 6,
            layout: "array",
            meta: { cards: 0 },
        };
        return;
    }

    const sorted = [...deck].sort((a, b) => a - b);
    yield {
        stepNumber: step,
        entities: makeBars(arrangement, assigned),
        edges: [],
        description: `Sorted cards: ${sorted.join(", ")}.`,
        codeLineNumber: 1,
        layout: "array",
        meta: { cards: n, smallest: sorted[0] as number },
    };
    step += 1;

    const queue: number[] = Array.from({ length: n }, (_, index) => index);
    yield {
        stepNumber: step,
        entities: makeBars(
            arrangement,
            assigned,
            new Map<number, EntityState>([[queue[0] as number, "pivot"]]),
        ),
        edges: [],
        description: `Position queue starts ${queue.join(", ")}.`,
        codeLineNumber: 2,
        layout: "array",
        meta: { cards: n, queueSize: queue.length },
    };
    step += 1;

    for (const card of sorted) {
        yield {
            stepNumber: step,
            entities: makeBars(
                arrangement,
                assigned,
                new Map<number, EntityState>([[queue[0] as number, "comparing"]]),
            ),
            edges: [],
            description: `Next card ${card} goes to position ${queue[0]}.`,
            codeLineNumber: 3,
            layout: "array",
            meta: { cards: n, card, queueSize: queue.length },
        };
        step += 1;

        const position = queue.shift() as number;
        arrangement[position] = card;
        assigned[position] = true;
        yield {
            stepNumber: step,
            entities: makeBars(
                arrangement,
                assigned,
                new Map<number, EntityState>([[position, "sorted"]]),
            ),
            edges: [],
            description: `Placed ${card} at position ${position}.`,
            codeLineNumber: 4,
            layout: "array",
            meta: { cards: n, card, position },
        };
        step += 1;

        if (queue.length > 0) {
            const rotated = queue.shift() as number;
            queue.push(rotated);
            yield {
                stepNumber: step,
                entities: makeBars(
                    arrangement,
                    assigned,
                    new Map<number, EntityState>([[rotated, "highlight"]]),
                ),
                edges: [],
                description: `Moved position ${rotated} to the back of the queue.`,
                codeLineNumber: 5,
                layout: "array",
                meta: { cards: n, queueSize: queue.length },
            };
            step += 1;
        }
    }

    yield {
        stepNumber: step,
        entities: makeBars(
            arrangement,
            assigned,
            new Map<number, EntityState>(
                arrangement.map((_, index) => [index, "sorted"] as [number, EntityState]),
            ),
        ),
        edges: [],
        description: `Done: arrangement ${arrangement.join(", ")} reveals the cards in increasing order.`,
        codeLineNumber: 6,
        layout: "array",
        meta: { cards: n },
    };
}

const module: AlgorithmModule = {
    id: "reveal-cards-in-increasing-order",
    name: "Reveal Cards in Increasing Order",
    category: "sorting",
    complexity: { time: "O(n log n)", space: "O(n)" },
    defaultInput: DEFAULT_INPUT,
    visualType: "array",
    run,
    pseudocode: [
        "start with the multiset of cards",
        "sort the cards in increasing order",
        "create a queue of empty positions from left to right",
        "for each card from smallest to largest, take the position at the front",
        "place the card at that position",
        "move the next front position to the back of the queue",
        "done: the arrangement reveals the cards in increasing order",
    ],
    education: {
        intuition:
            "The reveal process is easier to invert than to simulate forward. If we know the order in which positions are revealed, we can fill them with the sorted cards directly: the first revealed position gets the smallest card, the next gets the second smallest, and so on. A queue of positions, rotated exactly like the deck, tracks that reveal order.",
        invariants: [
            "The queue holds every position not yet assigned, in reveal order.",
            "Each rotation of the queue matches one bottom-deck move.",
            "Filled positions hold the smallest cards assigned so far.",
        ],
        correctness:
            "The forward process reveals the front position and then rotates the next front to the back. The backward construction performs the same queue operations but assigns cards instead of revealing them. By induction, after k cards the queue state matches the forward process after k reveals, so replaying the forward process on the built arrangement outputs the sorted cards.",
        complexityRationale:
            "Sorting costs O(n log n). Each of the n cards causes one removal and at most one rotation, both O(1), so the construction is O(n) after the sort. The queue and arrangement each hold n entries.",
        uses: [
            "Constructing adversarial or pedagogical deck orders",
            "Teaching inverse simulation and queue reasoning",
            "Interview practice for sorting plus simulation",
        ],
        references: [
            "Cormen, Leiserson, Rivest, and Stein, Introduction to Algorithms, Chapter 10 (elementary data structures)",
            "Sedgewick and Wayne, Algorithms, Section 1.3 (queues)",
        ],
        workedExample:
            "For cards 2, 3, 5 the position queue is [0, 1, 2]. Card 2 goes to 0 and the queue rotates to [2, 1]; card 3 goes to 2 and the queue becomes [1]; card 5 goes to 1. The arrangement [2, 5, 3] reveals 2, moves 5 down, reveals 3, then reveals 5: increasing.",
    },
};

export default module;
