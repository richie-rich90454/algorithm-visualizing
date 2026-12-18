/**
 * queue-reconstruction-by-height.ts - Reconstruct a Queue by Height
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Each person is described by a height h and a number k: exactly k people in
 * front of them are at least as tall. Rebuild the original queue.
 *
 * The elegant solution sorts by height descending (ties by k ascending) and
 * then inserts each person at index k of the growing result. Tall people are
 * placed first, so when a shorter person is inserted, every person already in
 * the result is at least as tall: inserting at k automatically leaves exactly
 * k of them in front. Later, even shorter people cannot change that count.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n^2) for the insertion sort and insertions shown here; O(n log n)
 *          with a comparison sort plus a balanced sequence
 *   Space: O(n) for the sorted copy and the output
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The person being compared or inserted is YELLOW (comparing).
 *   - A person shifted during the sort is PINK (highlight).
 *   - The growing reconstructed queue is PURPLE (pivot) around the insertion.
 *   - The finished queue is GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The input pairs are preserved exactly; nothing is invented.
 *   - Invalid k values are clamped to the current queue length.
 *   - For a solvable input the reconstructed queue is unique.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface Person {
    height: number;
    k: number;
}

const DEFAULT_INPUT: number[][] = [
    [7, 0],
    [4, 4],
    [7, 1],
    [5, 0],
    [6, 1],
    [5, 2],
];

/** Coerce one entry into a person, or null when it has no usable pair. */
function toPerson(entry: unknown): Person | null {
    if (Array.isArray(entry) && entry.length >= 2) {
        const height = entry[0];
        const k = entry[1];
        if (
            typeof height === "number" &&
            typeof k === "number" &&
            Number.isFinite(height) &&
            Number.isFinite(k)
        ) {
            return { height: Math.trunc(height), k: Math.max(0, Math.trunc(k)) };
        }
        return null;
    }
    if (entry && typeof entry === "object") {
        const record = entry as { height?: unknown; h?: unknown; k?: unknown };
        const height = typeof record.height === "number" ? record.height : record.h;
        const k = record.k;
        if (
            typeof height === "number" &&
            typeof k === "number" &&
            Number.isFinite(height) &&
            Number.isFinite(k)
        ) {
            return { height: Math.trunc(height), k: Math.max(0, Math.trunc(k)) };
        }
    }
    return null;
}

/** Negative when a belongs before b: taller first, then smaller k. */
function comparePeople(a: Person, b: Person): number {
    if (a.height !== b.height) return b.height - a.height;
    return a.k - b.k;
}

function makeBars(people: Person[], states: Map<number, EntityState> = new Map()): VisualEntity[] {
    return people.map((person, index) => ({
        id: `bar-${index}`,
        type: "bar" as const,
        label: `${person.height}/${person.k}`,
        value: { height: person.height, k: person.k },
        state: states.get(index) ?? "idle",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index, height: person.height, k: person.k },
    }));
}

/**
 * The Queue Reconstruction generator.
 *
 * @param input An array of [height, k] pairs or { height, k } objects.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const source = Array.isArray(input) ? input : DEFAULT_INPUT;
    const people: Person[] = source
        .map((entry) => toPerson(entry))
        .filter((entry): entry is Person => entry !== null);

    let step = 0;
    let comparisons = 0;

    const frame = (
        values: Person[],
        states: Map<number, EntityState>,
        description: string,
        line: number,
        extra: Record<string, number> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: makeBars(values, states),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "array",
        meta: { comparisons, ...extra },
    });

    yield frame(
        people,
        new Map(),
        "Queue reconstruction starts with the people in arbitrary order.",
        0,
    );
    step += 1;

    // ------------------------------------------------------------------
    // Phase 1: insertion sort by height descending, then k ascending.
    // ------------------------------------------------------------------
    for (let i = 1; i < people.length; i += 1) {
        const key = people[i] as Person;
        let j = i - 1;
        while (j >= 0) {
            const left = people[j] as Person;
            comparisons += 1;
            yield frame(
                people,
                new Map<number, EntityState>([
                    [j, "comparing"],
                    [i, "pivot"],
                ]),
                `Comparing ${left.height}/${left.k} with ${key.height}/${key.k}.`,
                1,
            );
            step += 1;
            if (comparePeople(left, key) <= 0) {
                break;
            }
            people[j + 1] = left;
            yield frame(
                people,
                new Map<number, EntityState>([
                    [j, "highlight"],
                    [j + 1, "highlight"],
                ]),
                `Shifting ${left.height}/${left.k} right.`,
                1,
            );
            step += 1;
            j -= 1;
        }
        people[j + 1] = key;
    }

    // ------------------------------------------------------------------
    // Phase 2: insert each person at index k.
    // ------------------------------------------------------------------
    const output: Person[] = [];
    for (let i = 0; i < people.length; i += 1) {
        const person = people[i] as Person;
        yield frame(
            people,
            new Map<number, EntityState>([[i, "comparing"]]),
            `Taking ${person.height}/${person.k} next.`,
            2,
            { placed: output.length, total: people.length },
        );
        step += 1;
        const at = Math.min(person.k, output.length);
        output.splice(at, 0, person);
        yield frame(
            output,
            new Map<number, EntityState>([[at, "pivot"]]),
            `Inserting ${person.height}/${person.k} at position ${at}.`,
            3,
            { placed: output.length, total: people.length },
        );
        step += 1;
        yield frame(
            output,
            new Map<number, EntityState>(),
            `${output.length} of ${people.length} placed; continuing.`,
            4,
            { placed: output.length, total: people.length },
        );
        step += 1;
    }

    yield frame(
        output,
        new Map<number, EntityState>(
            output.map((_, index) => [index, "sorted"] as [number, EntityState]),
        ),
        `Done: ${output.length} person(s) reconstructed.`,
        5,
        { placed: output.length, total: people.length },
    );
}

const module: AlgorithmModule = {
    id: "queue-reconstruction-by-height",
    name: "Queue Reconstruction by Height",
    category: "sorting",
    complexity: { time: "O(n log n)", space: "O(n)" },
    defaultInput: DEFAULT_INPUT,
    visualType: "array",
    run,
    pseudocode: [
        "start with the people",
        "sort by height descending, breaking ties by k ascending",
        "take the next person in that order",
        "insert the person at position k in the output",
        "repeat until everyone is placed",
        "done: every person has exactly k taller or equal people before them",
    ],
    education: {
        intuition:
            "Tall people do not care where shorter people stand, so place the tallest first. When a shorter person is inserted at index k, all people already placed are at least as tall, so exactly k of them end up in front. Shorter people inserted later cannot break the count.",
        invariants: [
            "The output contains exactly the people processed so far.",
            "Every placed person already has the correct number of taller-or-equal people in front.",
            "The sort order is height descending, then k ascending.",
        ],
        correctness:
            "Insert the people in sorted order. At insertion time every person in the output is at least as tall as the newcomer, so putting them at index k gives exactly k taller-or-equal people ahead. Later insertions are of shorter people, and they never count as taller for an earlier person, so earlier counts stay correct. All people are placed and every constraint holds.",
        complexityRationale:
            "The insertion sort is O(n^2) and each splice into an array is O(n), so the animation is O(n^2). A comparison sort plus a balanced sequence brings it to O(n log n). The sorted copy and the output each hold n people.",
        uses: [
            "Reconstructing ordered records from count constraints",
            "Teaching exchange arguments and stable sorting",
            "Building sequences from prefix statistics",
        ],
        references: [
            "Knuth, The Art of Computer Programming, Vol. 3, Section 5.2 (insertion and stable sorting)",
            "Kleinberg and Tardos, Algorithm Design, Chapter 4 (exchange arguments)",
        ],
        workedExample:
            "Sort [[7,0],[4,4],[7,1],[5,0],[6,1],[5,2]] to [[7,0],[7,1],[6,1],[5,0],[5,2],[4,4]]. Inserting at k gives [7,0], then [7,0],[7,1], then [7,0],[6,1],[7,1], then [5,0],[7,0],[6,1],[7,1], then [5,0],[7,0],[5,2],[6,1],[7,1], and finally [5,0],[7,0],[5,2],[6,1],[4,4],[7,1].",
    },
};

export default module;
