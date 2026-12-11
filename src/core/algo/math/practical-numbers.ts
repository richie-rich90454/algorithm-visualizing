/**
 * practical-numbers.ts - Decide whether every value up to sigma(n) is a sum of divisors.
 *
 * A number is practical when each integer from 1 to the sum of its divisors can
 * be written as a sum of distinct divisors. Sorting the divisors and tracking
 * the covered range [0, covered] decides this greedily: a divisor larger than
 * covered + 1 leaves a hole, otherwise it extends the range.
 *
 *   Time:  O(sqrt(n) + d(n)) to list and scan the divisors
 *   Space: O(d(n)) for the divisors
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

function divisorsOf(n: number): number[] {
    const out: number[] = [];
    for (let d = 1; d * d <= n; d += 1) {
        if (n % d !== 0) continue;
        out.push(d);
        if (d !== n / d) out.push(n / d);
    }
    return out.sort((a, b) => a - b);
}

function makeBars(
    divisors: number[],
    current: number,
    states: Map<number, EntityState> = new Map(),
): VisualEntity[] {
    return divisors.map((value, index) => ({
        id: `divisor-${index}`,
        type: "bar" as const,
        label: String(value),
        value,
        state: states.get(index) ?? (index === current ? "comparing" : "idle"),
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index, divisor: value },
    }));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { n?: number } | null) ?? {};
    const requested = typeof task.n === "number" && Number.isFinite(task.n) ? Math.trunc(task.n) : 12;
    const n = Math.max(1, Math.min(10000, requested));

    const divisors = divisorsOf(n);
    const sigma = divisors.reduce((sum, d) => sum + d, 0);
    let covered = 0;
    let practical = true;
    let gap = 0;
    let step = 0;

    const frame = (
        current: number,
        states: Map<number, EntityState>,
        description: string,
        codeLineNumber: number,
        meta: VisualFrame["meta"] = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: makeBars(divisors, current, states),
        edges: [],
        description,
        codeLineNumber,
        layout: "array",
        meta: { n, covered, sigma, practical, divisors: divisors.slice(), ...meta },
    });

    yield frame(-1, new Map(), `Classify ${n} as practical or not.`, 0);
    step += 1;

    yield frame(-1, new Map(), `Divisors of ${n}: [${divisors.join(", ")}]; sigma is ${sigma}.`, 1, {
        sigma,
    });
    step += 1;

    for (let i = 0; i < divisors.length; i += 1) {
        const d = divisors[i] as number;
        const settled = new Map<number, EntityState>();
        for (let k = 0; k < i; k += 1) settled.set(k, "sorted");
        settled.set(i, "comparing");

        yield frame(i, settled, `Take divisor ${d}; the covered range is [0, ${covered}].`, 2, {
            divisor: d,
        });
        step += 1;

        if (d > covered + 1) {
            gap = covered + 1;
            practical = false;
            yield frame(
                i,
                new Map([[i, "error"]]),
                `${d} is greater than ${covered} + 1, so ${gap} cannot be formed: a gap.`,
                3,
                { divisor: d, gap },
            );
            step += 1;
            break;
        }

        yield frame(
            i,
            new Map([[i, "comparing"]]),
            `${d} is at most ${covered} + 1, so it bridges the range with no gap.`,
            3,
            { divisor: d, noGap: true },
        );
        step += 1;

        covered += d;
        yield frame(
            i,
            new Map([[i, "sorted"]]),
            `${d} fits, so every value up to ${covered} is now reachable.`,
            4,
            { divisor: d },
        );
        step += 1;
    }

    const finalStates = new Map<number, EntityState>();
    for (let i = 0; i < divisors.length; i += 1) finalStates.set(i, practical ? "sorted" : "error");
    yield frame(
        -1,
        finalStates,
        practical
            ? `No gap was found, so ${n} is practical and covers every value up to ${sigma}.`
            : `${n} is not practical because ${gap} is missing from the sums.`,
        5,
        { gap: practical ? null : gap },
    );
}

const module: AlgorithmModule = {
    id: "practical-numbers",
    name: "Practical Numbers",
    category: "math",
    complexity: { time: "O(sqrt(n) + d(n) log d(n))", space: "O(d(n))" },
    defaultInput: { n: 12 },
    visualType: "array",
    run,
    pseudocode: [
        "list the divisors of n in increasing order",
        "start with the covered range [0, 0]",
        "take the next divisor d",
        "when d is greater than covered + 1, a gap exists and n is not practical",
        "otherwise extend the covered range by d",
        "n is practical when every divisor is absorbed without a gap",
    ],
    education: {
        intuition:
            "Practical numbers are the ones whose divisors are rich enough to build every value up to their sum. If the divisors seen so far already cover a contiguous range and the next divisor is no larger than one past that range, it bridges the gap and extends coverage. A divisor that jumps too far leaves an unreachable value behind.",
        invariants: [
            "After processing some divisors, every value from 0 to covered is a sum of distinct processed divisors.",
            "The covered value equals the sum of the divisors processed so far.",
            "Divisors are processed in increasing order, so no later divisor is smaller than a skipped one.",
        ],
        correctness:
            "The invariant is established for the empty set (only 0 is reachable) and preserved when d is at most covered + 1: every value in the old range is reachable, and adding d reaches the old range shifted by d, which overlaps or touches it, so the union is contiguous. If d exceeds covered + 1 then covered + 1 cannot be formed by any subset, because every unprocessed divisor is at least d and every processed subset sums to at most covered. Hence the greedy test is exact.",
        complexityRationale:
            "Trial division up to the square root lists the divisors in O(sqrt(n)) time, sorting them costs O(d(n) log d(n)), and the coverage scan is linear in the number of divisors. Storage is the sorted divisor list.",
        uses: [
            "Studying Egyptian fraction representations",
            "Constructing complete sequences for coin systems",
            "Number theory exercises on divisor structure",
        ],
        references: [
            "Srinivasan, On Practical Numbers, Proceedings of the Indian Academy of Sciences, 1948",
            "Stewart, Sums of Distinct Divisors, American Journal of Mathematics, 1954",
        ],
        workedExample:
            "For 12 the divisors are 1, 2, 3, 4, 6, 12. Coverage grows 1, 3, 6, 10, 16, 28 = sigma(12), with no gap, so 12 is practical.",
    },
};

export default module;
