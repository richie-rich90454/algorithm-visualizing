/**
 * aliquot-sequence.ts – Aliquot Sequence
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The aliquot sequence of n repeatedly replaces a value by the sum of its
 * proper divisors, s(x) = σ(x) - x. If the sequence reaches 1 or 0 it stops;
 * if a value repeats it has entered a cycle. Fixed points are perfect numbers,
 * two-cycles are amicable pairs, and longer cycles are sociable numbers. The
 * 220 → 284 → 220 cycle is the classic amicable pair.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(k√v) for k terms with values up to v
 *   Space: O(k) for the stored sequence
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The sequence so far is drawn as bars, oldest first.
 *   - The value being expanded is YELLOW (comparing).
 *   - The freshly appended term is PINK (highlight).
 *   - A repeated term closes the cycle in RED (error); a terminal 1 or 0 is GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - s(x) scans only divisors d ≤ √x, pairing each with x/d.
 *   - A repeat proves the sequence is periodic from that point on.
 *   - The step limit keeps pathological seeds bounded.
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const DEFAULT_SEED = 220;
const MAX_TERMS = 40;

function makeBars(values: number[], states: Map<number, EntityState> = new Map()): VisualEntity[] {
    return values.map((value, index) => ({
        id: `bar-${index}`,
        type: "bar" as const,
        label: String(value),
        value,
        state: states.get(index) ?? "idle",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index },
    }));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const seed = typeof input === "number" && Number.isFinite(input) ? Math.floor(input) : DEFAULT_SEED;
    const terms: number[] = [Math.max(0, seed)];

    let step = 0;
    let divisorFrames = 0;
    let ending = "step limit";

    const frame = (
        states: Map<number, EntityState>,
        description: string,
        line: number,
        extra: Record<string, number | string | boolean | number[]> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: makeBars(terms, states),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "array",
        meta: { length: terms.length, divisorFrames, ...extra },
    });

    yield frame(new Map(), `Start the aliquot sequence at ${terms[0]}.`, 0);
    step += 1;

    while (terms.length < MAX_TERMS) {
        const x = terms[terms.length - 1] as number;
        yield frame(new Map([[terms.length - 1, "comparing"]]), `Expand x = ${x}: sum its proper divisors.`, 1);
        step += 1;

        let sum = 0;
        for (let d = 1; d * d <= x; d += 1) {
            if (x % d !== 0) {
                continue;
            }
            const other = x / d;
            if (d !== x) {
                sum += d;
            }
            if (other !== d && other !== x) {
                sum += other;
            }
            divisorFrames += 1;
            yield frame(
                new Map([[terms.length - 1, "comparing"]]),
                `Divisor pair (${d}, ${other}) → running sum ${sum}.`,
                2,
                { divisor: d, cofactor: other, sum },
            );
            step += 1;
        }

        const repeated = terms.includes(sum);
        const terminal = sum <= 1;
        terms.push(sum);

        if (repeated || terminal) {
            ending = repeated ? "cycle" : "termination";
            const states = new Map<number, EntityState>();
            for (let i = 0; i < terms.length - 1; i += 1) {
                states.set(i, repeated ? "error" : "sorted");
            }
            states.set(terms.length - 1, repeated ? "error" : "sorted");
            yield frame(
                states,
                repeated
                    ? `s(${x}) = ${sum} already appeared – the sequence is in a cycle.`
                    : `s(${x}) = ${sum} ≤ 1 – the sequence terminates.`,
                3,
                { sum, ending },
            );
            step += 1;
            break;
        }

        yield frame(
            new Map([[terms.length - 1, "highlight"]]),
            `Append ${sum} and continue from it.`,
            4,
            { sum },
        );
        step += 1;
    }

    const finalStates = new Map<number, EntityState>();
    for (let i = 0; i < terms.length; i += 1) {
        finalStates.set(i, ending === "cycle" ? "error" : "sorted");
    }
    yield frame(
        finalStates,
        `Done after ${terms.length} term(s): ${ending}.`,
        5,
        { ending, sequence: [...terms] },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Take a number, add up its proper divisors, and feed the result back in. Most seeds eventually reach 1, but some land in a loop: a perfect number maps to itself, an amicable pair swaps forever, and sociable numbers cycle with a longer period. Detecting a repeat is enough to know the rest of the sequence will repeat too.",
        invariants: [
            "Every term after the first is the proper-divisor sum of the term before it.",
            "Once a value repeats, the sequence is eventually periodic from the first occurrence.",
            "The divisor sum is computed from complete divisor pairs (d, x/d).",
        ],
        correctness:
            "The scan over d ≤ √x visits each divisor pair exactly once: d is the smaller factor and x/d the larger, and the pair is counted only when d² ≤ x. Excluding x itself leaves exactly the proper divisors. If a sum has been seen before, the sequence returns to an earlier state, so by determinism it will repeat forever. If the sum is 1 or 0, the next proper-divisor sum is 0 and the sequence is finished.",
        complexityRationale:
            "Expanding a value x costs O(√x) trial divisions. With k values of size at most v, the total is O(k√v). The sequence and its cycle check use O(k) space, and the step limit caps k.",
        uses: [
            "Finding amicable and sociable number cycles",
            "Illustrating perfect numbers",
            "Exploring open questions such as whether every aliquot sequence is bounded",
        ],
        references: [
            "OEIS A001065 – sum of proper divisors",
            "OEIS A003416 – aliquot sequence for 276",
            "Guy, Unsolved Problems in Number Theory, aliquot sequences",
        ],
        workedExample:
            "Start at 220. Proper divisors sum to 1+2+4+5+10+11+20+22+44+55+110 = 284. The proper divisors of 284 sum to 1+2+4+71+142 = 220, which repeats, so the sequence is 220, 284, 220 and the pair is amicable.",
    },
    id: "aliquot-sequence",
    name: "Aliquot Sequence",
    category: "math",
    complexity: { time: "O(k√v)", space: "O(k)" },
    defaultInput: DEFAULT_SEED,
    visualType: "array",
    run,
    pseudocode: [
        "start with the seed value n",
        "repeat: compute the proper divisor sum of x by scanning d ≤ √x",
        "add each divisor pair (d, x/d), excluding x itself",
        "if the sum repeats or is ≤ 1: stop (cycle or termination)",
        "append the sum and continue from it",
        "done: report the sequence and its ending",
    ],
};

export default module;
