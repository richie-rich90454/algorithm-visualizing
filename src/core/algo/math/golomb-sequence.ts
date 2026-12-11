/**
 * golomb-sequence.ts - Generate Golomb's self-describing sequence.
 *
 * The sequence g is nondecreasing, starts with 1, and satisfies the fixed
 * point g(n) = the number of times n occurs. It begins 1, 2, 2, 3, 3, 4, 4, 4,
 * 5, 5, 5, 6, ... and is generated with the recurrence
 * g(n+1) = 1 + g(n + 1 - g(g(n))), which only reads terms already computed.
 * A count of each value would also reveal it, but the recurrence needs no
 * bookkeeping beyond the sequence itself.
 *
 *   Time:  O(count)
 *   Space: O(count)
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/**
 * Bars for the first `length` terms.
 *
 * @param g The sequence, 1-indexed with a dummy at 0.
 * @param length How many terms to display.
 * @param states Optional 1-based position to state overrides.
 * @returns Bar entities.
 */
function makeBars(g: number[], length: number, states: Map<number, EntityState> = new Map()): VisualEntity[] {
    const out: VisualEntity[] = [];
    for (let position = 1; position <= length; position += 1) {
        const value = g[position] ?? 0;
        out.push({
            id: `bar-${position}`,
            type: "bar" as const,
            label: String(value),
            value,
            state: states.get(position) ?? "idle",
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { index: position },
        });
    }
    return out;
}

/**
 * The Golomb sequence generator.
 *
 * @param input `{ count }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { count?: number } | null) ?? {};
    const count = Math.max(1, Math.min(60, typeof task.count === "number" ? Math.trunc(task.count) : 20));

    const g = new Array<number>(count + 1).fill(0);
    g[1] = 1;
    let step = 0;

    const frame = (
        codeLineNumber: number,
        description: string,
        length: number,
        states: Map<number, EntityState>,
        meta: VisualFrame["meta"] = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeBars(g, length, states),
        edges: [],
        description,
        codeLineNumber,
        layout: "array",
        meta: { count, terms: g.slice(1, length + 1), ...meta },
    });

    yield frame(0, "Seed the sequence with g(1) = 1.", 1, new Map([[1, "active"]]), { n: 1 });

    for (let n = 1; n < count; n += 1) {
        yield frame(1, `Compute position ${n + 1} from the terms already known.`, n, new Map([[n, "comparing"]]), { n });
        const gn = g[n] ?? 1;
        const inner = g[gn] ?? 1;
        yield frame(2, `g(${n}) = ${gn}, so look up g(g(${n})) = g(${gn}) = ${inner}.`, n, new Map([
            [n, "comparing"],
            [gn, "highlight"],
            [inner, "active"],
        ]), { n, gn, inner });
        const index = n + 1 - inner;
        const next = 1 + (g[index] ?? 0);
        yield frame(3, `g(${n + 1}) = 1 + g(${n + 1} - ${inner}) = 1 + g(${index}) = ${next}.`, n, new Map([
            [index, "active"],
            [n + 1, "comparing"],
        ]), { n, gn, inner, next });
        g[n + 1] = next;
        yield frame(4, `Append ${next} at position ${n + 1}.`, n + 1, new Map([[n + 1, "sorted"]]), { n, next });
    }

    yield frame(5, `Done: the first ${count} terms are ${g.slice(1, count + 1).join(", ")}.`, count, new Map(), {
        terms: g.slice(1, count + 1),
    });
}

/** The Golomb sequence module. */
const module: AlgorithmModule = {
    id: "golomb-sequence",
    name: "Golomb Sequence",
    category: "math",
    complexity: { time: "O(count)", space: "O(count)" },
    defaultInput: { count: 20 },
    visualType: "array",
    run,
    pseudocode: [
        "set g(1) = 1 and store the sequence in an array",
        "for each position n from 1 to count - 1",
        "look up the inner index g(g(n))",
        "set g(n+1) = 1 + g(n+1 - g(g(n)))",
        "append the new term to the sequence",
        "done: report the first count terms",
    ],
    education: {
        intuition:
            "Golomb's sequence describes itself: the value g(n) says how many times n appears. That makes it look circular, but the recurrence only ever reads indices at most n, so building left to right is enough. The sequence grows slowly, roughly like the golden ratio raised to a power, so it is long and full of repeats.",
        invariants: [
            "The sequence is nondecreasing and every value v appears exactly g(v) times once its run is complete.",
            "All indices read by the recurrence are at most n, so they are already computed.",
            "g(1) = 1 and no value is ever skipped.",
        ],
        correctness:
            "The fixed-point property uniquely determines the sequence. Assuming the prefix up to n is correct, g(n) is the run length of the current value and g(g(n)) is the position where that run starts, so n + 1 - g(g(n)) is the previous run length index. Adding one gives the next term. Induction therefore reproduces the unique self-describing sequence.",
        complexityRationale:
            "Each of the count - 1 iterations does a constant number of array reads and one write, so time is linear. The array holds count + 1 entries, so space is O(count) apart from the frames.",
        uses: [
            "Recreational mathematics and self-referential sequences",
            "Teaching fixed-point and run-length constructions",
            "Test data with slowly growing repeated values",
        ],
        references: [
            "Golomb, Problem 5404, American Mathematical Monthly 77 (1970)",
            "OEIS A001462, Golomb's sequence",
        ],
        workedExample:
            "Starting from g(1) = 1: g(2) = 1 + g(2 - g(g(1))) = 1 + g(1) = 2. Then g(3) = 1 + g(3 - g(g(2))) = 1 + g(1) = 2. The first three terms are 1, 2, 2, so 1 appears once and 2 appears twice, as the sequence claims about itself.",
    },
};

export default module;
