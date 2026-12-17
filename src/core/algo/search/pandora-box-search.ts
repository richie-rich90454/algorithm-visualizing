/**
 * pandora-box-search.ts – Pandora's Box (Weitzman Reservation-Value Search)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Each closed box hides an unknown value and costs money to open. You may stop
 * at any time and keep the best value seen so far, or pay to inspect another
 * box. For each box define its reservation value z as the value where the
 * expected gain from opening equals the inspection cost, E[(v - z)+] = cost.
 * The optimal policy is startlingly simple: inspect boxes in decreasing z, and
 * stop as soon as the best value seen is at least the largest z that remains.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n log n) to sort plus O(n) inspections
 *   Space: O(n) for the boxes and the sorted order
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The next box to inspect is YELLOW (active).
 *   - Inspected boxes are PINK (visited); the best one is GREEN (sorted).
 *   - Uninspected boxes stay gray with their reservation value shown.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Optimal for expected net payoff when values are independent.
 *   - A box with z below the outside option is never worth opening.
 *   - The rule needs only the distributions' reservation values, not a plan.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface Box {
    cost: number;
    value: number;
}

interface PandoraTask {
    boxes?: Box[];
}

interface PreparedBox extends Box {
    index: number;
    reservation: number;
}

function makeBoxes(
    boxes: PreparedBox[],
    states: Map<number, EntityState> = new Map(),
): VisualEntity[] {
    return boxes.map((box, order) => ({
        id: `box-${box.index}`,
        type: "cell" as const,
        label: `v=${box.value} c=${box.cost} z=${box.reservation}`,
        value: box.value,
        state: states.get(box.index) ?? "idle",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: {
            index: box.index,
            cost: box.cost,
            value: box.value,
            reservation: box.reservation,
            order,
        },
    }));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as PandoraTask | null) ?? {};
    const raw: Box[] =
        Array.isArray(task.boxes) && task.boxes.length > 0
            ? task.boxes
                  .filter(
                      (box) =>
                          box &&
                          typeof box.cost === "number" &&
                          typeof box.value === "number" &&
                          Number.isFinite(box.cost) &&
                          Number.isFinite(box.value),
                  )
                  .map((box) => ({ cost: Math.max(0, box.cost), value: box.value }))
            : [
                  { cost: 2, value: 10 },
                  { cost: 1, value: 4 },
                  { cost: 3, value: 12 },
                  { cost: 2, value: 3 },
              ];
    const prepared: PreparedBox[] = raw.map((box, index) => ({
        ...box,
        index,
        reservation: box.value - box.cost,
    }));
    const order = [...prepared].sort((a, b) => b.reservation - a.reservation || a.index - b.index);
    const display = [...prepared].sort((a, b) => a.index - b.index);

    let step = 0;
    let costPaid = 0;
    let best = 0;
    let bestBox: number | null = null;
    let inspected = 0;

    const emit = (
        description: string,
        codeLineNumber: number,
        states: Map<number, EntityState> = new Map(),
        extra: Record<string, number | string | boolean> = {},
    ): VisualFrame => {
        const frame: VisualFrame = {
            stepNumber: step,
            entities: makeBoxes(display, states),
            edges: [],
            description,
            codeLineNumber,
            layout: "array",
            meta: {
                best,
                costPaid,
                payoff: best - costPaid,
                inspected,
                order: order.map((box) => box.index).join(","),
                ...extra,
            },
        };
        step += 1;
        return frame;
    };

    yield emit("Closed boxes; the reservation value z makes opening a box break even.", 0);

    yield emit(
        `Sorted by reservation value: ${order.map((box) => `#${box.index}(z=${box.reservation})`).join(", ")}.`,
        1,
        new Map(order.map((box) => [box.index, "highlight"] as [number, EntityState])),
    );

    let cursor = 0;
    while (true) {
        if (cursor >= order.length) {
            yield emit(
                "No boxes remain; the best value is final.",
                5,
                new Map(bestBox === null ? [] : [[bestBox, "sorted"]]),
                { stopped: true },
            );
            break;
        }
        const next = order[cursor] as PreparedBox;
        if (best >= next.reservation) {
            yield emit(
                `Best ${best} is at least the next z=${next.reservation}; stop without opening it.`,
                5,
                new Map(bestBox === null ? [] : [[bestBox, "sorted"]]),
                { stopped: true },
            );
            break;
        }
        yield emit(
            `Next box is #${next.index} with the largest remaining z=${next.reservation}.`,
            2,
            new Map([[next.index, "active"]]),
        );

        costPaid += next.cost;
        inspected += 1;
        if (next.value > best) {
            best = next.value;
            bestBox = next.index;
        }
        yield emit(
            `Open box #${next.index}: pay ${next.cost}, see value ${next.value}.`,
            3,
            new Map([[next.index, "visited"]]),
        );

        yield emit(
            `Best value is now ${best}${bestBox === null ? "" : ` (box #${bestBox})`}.`,
            4,
            new Map(bestBox === null ? [] : [[bestBox, "sorted"]]),
        );
        cursor += 1;
    }

    yield emit(
        `Done: keep the best value ${best} and pay ${costPaid}, for a net payoff of ${best - costPaid}.`,
        6,
        new Map(bestBox === null ? [] : [[bestBox, "sorted"]]),
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Opening a box costs money and reveals a value. The reservation value z is the value at which you are exactly indifferent between opening the box and walking away with z in hand. Sort boxes by z and open them while the best value you already hold is below the next z; once your best is larger, every remaining box is worth less than what you have.",
        invariants: [
            "The best value seen so far is never decreased.",
            "Every uninspected box has reservation value at most the last one inspected.",
            "The policy stops exactly when opening another box cannot improve expected net payoff.",
        ],
        correctness:
            "Weitzman showed that the reservation-value policy is optimal for independent boxes. The key exchange argument is that a box's z summarizes everything about its distribution that matters for the decision to open it: if the current best value exceeds z, the expected gain from opening is below its cost, and if it is below z, opening is worth it. Sorting by z makes the stopping rule consistent across boxes, and the resulting policy attains the dynamic-programming optimum.",
        complexityRationale:
            "Computing each reservation value is O(1) for a known distribution, sorting is O(n log n), and the inspection loop opens each box at most once, so O(n) more. Storage is the box list and the order, both O(n).",
        uses: [
            "Optimal stopping and information acquisition in economics",
            "Scheduling costly evaluations when each yields an uncertain score",
            "Deciding when to stop inspecting candidates in a hiring or search process",
        ],
        references: [
            "Weitzman, Optimal Search for the Best Alternative, Econometrica, 1979",
            "Kleinberg and Tardos, Algorithm Design, Chapter 13 on online and stochastic decisions",
        ],
        workedExample:
            "Boxes (cost, value) are (2,10), (1,4), (3,12), (2,3). Reservations are 8, 3, 9, 1. Sorted: #2 z=9, #0 z=8, #1 z=3, #3 z=1. Open #2 for 12 at cost 3, best 12 beats z=8, so stop with payoff 12 - 3 = 9.",
    },
    id: "pandora-box-search",
    name: "Pandora's Box Search",
    category: "searching",
    complexity: { time: "O(n log n)", space: "O(n)" },
    defaultInput: {
        boxes: [
            { cost: 2, value: 10 },
            { cost: 1, value: 4 },
            { cost: 3, value: 12 },
            { cost: 2, value: 3 },
        ],
    },
    visualType: "array",
    run,
    pseudocode: [
        "compute each reservation value z from E[(v - z)+] = cost",
        "sort the boxes by decreasing reservation value",
        "inspect the box with the largest z among the uninspected",
        "pay its cost and observe its value",
        "update the best value seen so far",
        "stop when the best value is at least the next reservation value",
        "done: take the best box and subtract every inspection cost",
    ],
};

export default module;
