/**
 * linear-probing-search.ts - Hash Search with Linear Probing
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A hash table with open addressing stores keys directly in an array of slots.
 * Insertion hashes a key to a home slot; if that slot is taken, it walks to the
 * next slot, wrapping around, until an empty one appears. Lookup follows the
 * same walk and stops at the first empty slot, which proves the key is absent
 * because every key on its probe path would have been placed before that gap.
 *
 * Linear probing is the simplest probe sequence and the one that creates
 * primary clustering: occupied runs grow and every key landing inside a run
 * extends it. That cost is visible in the visualization, where the walk is
 * shown one slot at a time.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(1) average insert and search at a low load factor; O(n) worst
 *          case when the table is nearly full
 *   Space: O(m) for a table of m slots
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Bars are table slots; an empty slot shows the empty label.
 *   - The slot under inspection is YELLOW (comparing).
 *   - Occupied slots are GREEN (sorted); a successful match is PURPLE (pivot).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - No links or extra nodes: all state lives in the slot array.
 *   - Deleting needs a tombstone or a backward-shift repair; this module only
 *     inserts and searches.
 *   - Performance degrades sharply past roughly 70 percent occupancy.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const DEFAULT_INPUT = {
    size: 11,
    inserts: [22, 12, 33, 45, 56, 78],
    target: 45,
};

function makeBars(
    table: (number | null)[],
    states: Map<number, EntityState> = new Map(),
): VisualEntity[] {
    return table.map((slot, index) => ({
        id: `slot-${index}`,
        type: "bar" as const,
        label: slot === null ? "empty" : String(slot),
        value: slot === null ? "empty" : slot,
        state: states.get(index) ?? (slot === null ? "idle" : "sorted"),
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index, occupied: slot !== null },
    }));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { size?: number; inserts?: number[]; target?: number } | null) ?? {};
    const size =
        typeof task.size === "number" && task.size > 0 ? Math.trunc(task.size) : DEFAULT_INPUT.size;
    const inserts = Array.isArray(task.inserts)
        ? task.inserts
              .filter((value): value is number => typeof value === "number")
              .map((value) => Math.trunc(value))
        : DEFAULT_INPUT.inserts;
    const target = typeof task.target === "number" ? Math.trunc(task.target) : DEFAULT_INPUT.target;

    const table: (number | null)[] = new Array<number | null>(size).fill(null);
    let step = 0;
    let probes = 0;
    let foundIndex = -1;

    const frame = (
        description: string,
        line: number,
        states: Map<number, EntityState> = new Map(),
        extra: Record<string, number> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: makeBars(table, states),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "array",
        meta: {
            size,
            occupied: table.filter((slot) => slot !== null).length,
            probes,
            foundIndex,
            target,
            ...extra,
        },
    });

    yield frame("Empty hash table - insert keys first, then search.", 0);
    step += 1;

    // Insertion phase.
    for (const key of inserts) {
        let index = ((key % size) + size) % size;
        yield frame(
            `Insert ${key}: home slot is ${key} mod ${size} = ${index}.`,
            1,
            new Map<number, EntityState>([[index, "comparing"]]),
            { key, index },
        );
        step += 1;

        let guard = 0;
        while (table[index] !== null && guard < size) {
            const occupant = table[index] as number;
            yield frame(
                `Slot ${index} holds ${occupant} - probe the next slot.`,
                2,
                new Map<number, EntityState>([[index, "comparing"]]),
                { key, index },
            );
            step += 1;
            index = (index + 1) % size;
            guard += 1;
        }

        if (guard >= size) {
            yield frame(`Table is full - ${key} cannot be inserted.`, 3, new Map(), { key });
            step += 1;
            continue;
        }

        table[index] = key;
        yield frame(
            `Place ${key} in slot ${index}.`,
            3,
            new Map<number, EntityState>([[index, "sorted"]]),
            { key, index },
        );
        step += 1;
    }

    // Search phase.
    let index = ((target % size) + size) % size;
    probes = 0;
    yield frame(
        `Search for ${target}: home slot is ${index}.`,
        4,
        new Map<number, EntityState>([[index, "comparing"]]),
        { index },
    );
    step += 1;

    let guard = 0;
    while (table[index] !== null && guard < size) {
        probes += 1;
        const occupant = table[index] as number;
        yield frame(
            `Probe ${probes}: slot ${index} holds ${occupant}.`,
            5,
            new Map<number, EntityState>([[index, "comparing"]]),
            { index, occupant },
        );
        step += 1;

        if (occupant === target) {
            foundIndex = index;
            yield frame(
                `Slot ${index} equals ${target} - match found.`,
                6,
                new Map<number, EntityState>([[index, "pivot"]]),
                { index },
            );
            step += 1;
            break;
        }

        yield frame(
            `${occupant} is not ${target} - advance to slot ${(index + 1) % size}.`,
            6,
            new Map<number, EntityState>([[index, "highlight"]]),
            { index, occupant },
        );
        step += 1;
        index = (index + 1) % size;
        guard += 1;
    }

    if (foundIndex >= 0) {
        yield frame(
            `Done: ${target} found at slot ${foundIndex} after ${probes} probe(s).`,
            7,
            new Map<number, EntityState>([[foundIndex, "pivot"]]),
            { index: foundIndex },
        );
    } else if (table[index] === null) {
        yield frame(
            `Done: ${target} is absent - slot ${index} is empty after ${probes} probe(s).`,
            7,
            new Map<number, EntityState>([[index, "error"]]),
            { index },
        );
    } else {
        yield frame(
            `Done: ${target} is absent - the table is full after ${probes} probe(s).`,
            7,
            new Map<number, EntityState>([[index, "error"]]),
            { index },
        );
    }
}

/** The Linear Probing Search module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Hash the key to a home slot and, if it is taken, keep stepping one slot to the right. Lookup repeats the same walk: a match means success, an empty slot means the key was never inserted, because insertion would have stopped there first.",
        invariants: [
            "Every stored key sits at or after its home slot along the probe path.",
            "No empty slot lies between a key's home slot and the key itself.",
            "The search visits slots in exactly the insertion probe order.",
        ],
        correctness:
            "Insertion places a key in the first empty slot on its probe path. Therefore, for any stored key, all slots from its home position to its location are occupied. A lookup follows the same path; if the key is present it must be encountered before the first empty slot. Reaching an empty slot therefore proves absence. This is the standard open-addressing argument.",
        complexityRationale:
            "Under uniform hashing and load factor alpha < 1, the expected probe count is about 1/(1 - alpha) for a miss and roughly (1 + 1/(1 - alpha)) / 2 for a hit, so operations are O(1) at low load. In the worst case, a cluster can span the whole table, giving O(n) per operation. The table itself needs O(m) space.",
        uses: [
            "Small, cache-friendly hash maps",
            "Symbol tables in interpreters and compilers",
            "Teaching clustering and load-factor effects",
        ],
        references: [
            "Knuth, The Art of Computer Programming, Vol. 3, Section 6.4",
            "Cormen, Leiserson, Rivest, and Stein, Introduction to Algorithms, 4th ed., Chapter 11",
        ],
        workedExample:
            "With m = 11 insert 22, 12, 33, 45, 56, 78: 22 goes to slot 0, 12 to 1, 33 collides at 0 and 1 then takes 2, 45 takes 3, 56 takes 4, and 78 takes 5. Searching for 45 starts at 1, sees 12 then 33, and finds 45 at slot 3.",
    },
    id: "linear-probing-search",
    name: "Linear Probing Search",
    category: "searching",
    complexity: { time: "O(1) average, O(n) worst", space: "O(m)" },
    defaultInput: DEFAULT_INPUT,
    visualType: "array",
    run,
    pseudocode: [
        "start: create m empty slots; h(k) = k mod m",
        "for each key k: i ← h(k)",
        "while slot i is occupied: i ← (i + 1) mod m",
        "place k in slot i",
        "search for t: i ← h(t); probes ← 0",
        "while slot i is occupied: probes ← probes + 1",
        "if slot i = t: return i; else i ← (i + 1) mod m",
        "done: return the match index, or -1 on an empty slot",
    ],
};

export default module;
