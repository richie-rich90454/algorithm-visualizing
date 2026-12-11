/**
 * highly-composite-numbers.ts - Collect numbers that set a divisor-count record.
 *
 * A highly composite number has more divisors than every smaller positive
 * integer. Scanning upward, counting divisors of each n, and keeping the
 * running maximum yields the sequence 1, 2, 4, 6, 12, 24, ...
 *
 *   Time:  O(N sqrt(N)) for the scan up to the last record N
 *   Space: O(1) beyond the records
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

function divisorCount(n: number): number {
    let count = 0;
    for (let d = 1; d * d <= n; d += 1) {
        if (n % d !== 0) continue;
        count += d === n / d ? 1 : 2;
    }
    return count;
}

function makeBars(records: number[], states: Map<number, EntityState> = new Map()): VisualEntity[] {
    return records.map((value, index) => ({
        id: `record-${index}`,
        type: "bar" as const,
        label: String(value),
        value,
        state: states.get(index) ?? "sorted",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index, value, divisors: divisorCount(value) },
    }));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { count?: number } | null) ?? {};
    const requested = typeof task.count === "number" ? Math.trunc(task.count) : 8;
    const wanted = Math.max(1, Math.min(12, requested));

    const records: number[] = [];
    let best = 0;
    let step = 0;
    let n = 1;

    const frame = (
        description: string,
        codeLineNumber: number,
        meta: VisualFrame["meta"] = {},
        states: Map<number, EntityState> = new Map(),
    ): VisualFrame => ({
        stepNumber: step,
        entities: makeBars(records, states),
        edges: [],
        description,
        codeLineNumber,
        layout: "array",
        meta: { best, records: records.slice(), count: records.length, ...meta },
    });

    yield frame("Start with a best divisor count of zero and no records.", 0);
    step += 1;

    while (records.length < wanted) {
        yield frame(`Examine n = ${n}.`, 1, { n });
        step += 1;

        const divisors = divisorCount(n);
        yield frame(`${n} has ${divisors} divisor(s); the best so far is ${best}.`, 2, {
            n,
            divisors,
        });
        step += 1;

        if (divisors > best) {
            const previous = best;
            best = divisors;
            records.push(n);
            const states = new Map<number, EntityState>([[records.length - 1, "highlight"]]);
            yield frame(`${divisors} beats ${previous}, so record ${n}.`, 3, {
                n,
                divisors,
                record: n,
            }, states);
            step += 1;
        } else {
            yield frame(`${divisors} does not beat ${best}, so keep looking.`, 4, { n, divisors });
            step += 1;
        }

        n += 1;
    }

    const finalStates = new Map<number, EntityState>();
    for (let i = 0; i < records.length; i += 1) finalStates.set(i, "sorted");
    yield frame(
        `First ${wanted} highly composite number(s): [${records.join(", ")}].`,
        5,
        { result: records.slice() },
        finalStates,
    );
}

const module: AlgorithmModule = {
    id: "highly-composite-numbers",
    name: "Highly Composite Numbers",
    category: "math",
    complexity: { time: "O(N sqrt(N))", space: "O(k)" },
    defaultInput: { count: 8 },
    visualType: "array",
    run,
    pseudocode: [
        "start with the best divisor count at zero and an empty list",
        "examine each integer n in increasing order",
        "count how many divisors n has",
        "if the count beats the best so far, n is highly composite: record it",
        "otherwise keep looking",
        "stop when the requested number of records is found",
    ],
    education: {
        intuition:
            "Some numbers pack in an unusual number of divisors. A highly composite number is a new record holder: no smaller number has as many divisors. Because the property is defined by a running maximum, one upward scan that counts divisors and remembers the best is enough to generate the sequence.",
        invariants: [
            "The best count equals the maximum divisor count over all integers examined so far.",
            "Every recorded number has a strictly larger divisor count than the one before it.",
            "No unexamined number can change an existing record, since records only grow.",
        ],
        correctness:
            "When n is examined, every smaller number has already been examined, so comparing d(n) with the stored best is exactly the test for a record. Appending n only when it wins keeps the list sorted and strictly increasing in divisor count. The scan covers all positive integers in order, so the first k records are precisely the first k highly composite numbers.",
        complexityRationale:
            "Divisor counting by trial division to the square root costs O(sqrt(n)) per integer. The records are sparse, so with the last record at N the scan costs O(N sqrt(N)) time and the list holds O(k) entries.",
        uses: [
            "Constructing dense divisor tables",
            "Choosing moduli with many small factors",
            "Recreational number theory and OEIS sequence A002182",
        ],
        references: [
            "Ramanujan, Highly Composite Numbers, Proceedings of the London Mathematical Society, 1915",
            "OEIS Foundation, Sequence A002182, Highly Composite Numbers",
        ],
        workedExample:
            "The first records are 1 with 1 divisor, 2 with 2, 4 with 3, 6 with 4, and 12 with 6; each beats every smaller number.",
    },
};

export default module;
