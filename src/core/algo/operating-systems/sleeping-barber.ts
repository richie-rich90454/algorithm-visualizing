/**
 * sleeping-barber.ts - The Sleeping Barber
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A barbershop has one barber and a fixed number of waiting chairs. A customer
 * who finds a free chair sits and wakes the barber; a customer who finds every
 * chair taken leaves. The barber cuts one head of hair at a time and, when the
 * waiting room is empty, goes back to sleep. The simulation advances one
 * arrival at a time and finishes any haircut still in progress at the end.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(a) for a arrivals plus the haircut ticks
 *   Space: O(c) for c chairs and the frame log
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 *   - One cell per waiting chair shows its occupant or a dash.
 *   - A barber cell shows whether he is cutting, idle, or asleep.
 *   - Metadata tracks served, turned away, and the waiting queue.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface BarberInput {
    chairs?: number;
    arrivals?: number[];
    cutTicks?: number;
}

interface BarberSetup {
    chairs: number;
    arrivals: number[];
    cutTicks: number;
}

/** Read and clamp the shop configuration. */
function normalize(input: unknown): BarberSetup {
    const task = (input as BarberInput | null) ?? {};
    const chairs = Math.max(0, Math.min(8, Math.floor(task.chairs ?? 2)));
    const cutTicks = Math.max(1, Math.floor(task.cutTicks ?? 2));
    const arrivals = Array.isArray(task.arrivals)
        ? task.arrivals.map((value, index) => Math.floor(Number(value) || index + 1)).slice(0, 16)
        : [1, 2, 3, 4, 5, 6, 7, 8];
    return { chairs, arrivals, cutTicks };
}

/** Build the chair cells and the barber cell. */
function makeCells(
    chairs: number,
    waiting: number[],
    busy: boolean,
    remaining: number,
): VisualEntity[] {
    const entities: VisualEntity[] = [];
    for (let index = 0; index < chairs; index += 1) {
        const occupant = waiting[index];
        const state: EntityState = occupant === undefined ? "idle" : "active";
        entities.push({
            id: `chair-${index}`,
            type: "cell" as const,
            label: occupant === undefined ? "-" : String(occupant),
            value: occupant ?? -1,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { row: 0, col: index, occupant: occupant ?? -1 },
        });
    }
    entities.push({
        id: "barber",
        type: "cell" as const,
        label: busy ? `cutting:${remaining}` : waiting.length > 0 ? "awake" : "asleep",
        value: busy ? remaining : 0,
        state: busy ? "comparing" : "idle",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { row: 1, col: 0, busy, remaining },
    });
    return entities;
}

/** The sleeping barber generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const { chairs, arrivals, cutTicks } = normalize(input);
    const waiting: number[] = [];
    let busy = false;
    let remaining = 0;
    let served = 0;
    let turnedAway = 0;
    let step = 0;

    const frame = (codeLineNumber: number, description: string): VisualFrame => ({
        stepNumber: step++,
        entities: makeCells(chairs, waiting, busy, remaining),
        edges: [],
        description,
        codeLineNumber,
        layout: "grid",
        meta: {
            rows: 2,
            cols: chairs + 1,
            waiting: [...waiting],
            busy,
            remaining,
            served,
            turnedAway,
        },
    });

    yield frame(
        0,
        `Shop opens with ${chairs} waiting chair(s) and ${cutTicks} tick(s) per haircut.`,
    );

    for (const customer of arrivals) {
        yield frame(1, `Customer ${customer} arrives.`);
        if (busy) {
            remaining -= 1;
            if (remaining === 0) {
                busy = false;
                served += 1;
                yield frame(5, `Haircut finished; customer leaves. Served ${served}.`);
            }
        }
        if (waiting.length < chairs) {
            waiting.push(customer);
            yield frame(
                2,
                `Customer ${customer} takes a chair; ${waiting.length} of ${chairs} occupied.`,
            );
        } else {
            turnedAway += 1;
            yield frame(
                3,
                `No chair free; customer ${customer} leaves. Turned away ${turnedAway}.`,
            );
        }
        if (!busy && waiting.length > 0) {
            const next = waiting.shift() as number;
            busy = true;
            remaining = cutTicks;
            yield frame(4, `Barber takes customer ${next} and starts cutting.`);
        }
    }

    while (busy || waiting.length > 0) {
        if (busy) {
            remaining -= 1;
            if (remaining === 0) {
                busy = false;
                served += 1;
                yield frame(5, `Haircut finished during closing; served ${served}.`);
            }
        }
        if (!busy && waiting.length > 0) {
            const next = waiting.shift() as number;
            busy = true;
            remaining = cutTicks;
            yield frame(4, `Barber takes customer ${next} from the closing queue.`);
        }
    }

    yield frame(6, "No customers remain, so the barber goes back to sleep.");
    yield frame(7, `Done. Served ${served}, turned away ${turnedAway}.`);
}

/** The sleeping barber module. */
const module: AlgorithmModule = {
    id: "sleeping-barber",
    name: "Sleeping Barber",
    category: "operating-systems",
    complexity: { time: "O(a)", space: "O(c)" },
    defaultInput: { chairs: 2, arrivals: [1, 2, 3, 4, 5, 6, 7, 8], cutTicks: 2 },
    visualType: "grid",
    run,
    pseudocode: [
        "initialize the chairs, the barber state, and the counters",
        "for each arriving customer",
        "if a chair is free, seat the customer and wake the barber",
        "otherwise turn the customer away because the shop is full",
        "when the barber is awake, take one waiting customer",
        "cut the hair and let that customer leave",
        "if no customers wait, the barber goes back to sleep",
        "done: report served and turned-away customers",
    ],
    education: {
        intuition:
            "The barber is a server that sleeps when there is no work, and the chairs are a bounded buffer. An arriving customer either deposits work in the buffer and wakes the server, or is dropped when the buffer is full. The barber drains the buffer one customer at a time and sleeps again when it empties.",
        invariants: [
            "The waiting queue never holds more customers than there are chairs.",
            "The barber is busy only while a haircut is in progress.",
            "Every arrival is either seated eventually or turned away exactly once.",
        ],
        correctness:
            "Each arrival is handled by one branch: if a chair is free it is enqueued, otherwise it is counted as turned away. The barber is started whenever the queue is nonempty and he is idle, and a haircut always decrements a positive tick counter, so every seated customer is eventually served. Because the queue only grows on a seat and shrinks on a service, served plus turned away equals the number of arrivals.",
        complexityRationale:
            "Each arrival and each haircut tick does constant work, and there are O(a) arrivals plus at most O(a) ticks of cutting, so the time is O(a). The waiting queue is bounded by the chair count c, giving O(c) working space.",
        uses: [
            "Modeling a bounded producer-consumer queue with a sleeping server",
            "Teaching semaphore and condition-variable synchronization",
            "Sizing waiting rooms in service systems",
        ],
        references: [
            "Dijkstra, Cooperating Sequential Processes, 1965",
            "Silberschatz, Galvin, and Gagne, Operating System Concepts, Chapter on Synchronization",
        ],
        workedExample:
            "With two chairs and haircuts that take two arrivals, the first customer is seated and starts a haircut. The next arrivals fill both chairs, so a later customer is turned away. Finishing a haircut frees the barber for the next seated customer, and the closing loop clears everyone who was waiting.",
    },
};

export default module;
