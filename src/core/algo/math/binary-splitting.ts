/**
 * binary-splitting.ts - Binary Splitting for the Series of e.
 *
 * Evaluates sum 1/k! by recursively halving the term range. Each half returns
 * an exact numerator, denominator, and partial numerator as big integers, so
 * only one final division is inexact. This is the technique used to compute
 * constants such as pi and e to millions of digits.
 *
 *   Time:  O(n log n) big-integer work for n terms
 *   Space: O(n log n) for the recursion and the integers
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/** Exact representation of a partial sum as T / Q. */
interface Triple {
    P: bigint;
    Q: bigint;
    T: bigint;
}

const DEFAULT_TERMS = 16;

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { terms?: number } | null) ?? {};
    const terms = Math.max(
        2,
        Math.min(24, typeof task.terms === "number" ? Math.trunc(task.terms) : DEFAULT_TERMS),
    );
    let step = 0;

    const termBars = (
        lo: number,
        hi: number,
        mid: number,
        states: Map<number, EntityState> = new Map(),
    ): VisualEntity[] => {
        const bars: VisualEntity[] = [];
        for (let k = 0; k < terms; k += 1) {
            let state: EntityState = "idle";
            if (k >= lo && k < hi) state = "comparing";
            if (k === mid) state = "pivot";
            state = states.get(k) ?? state;
            bars.push({
                id: `bar-${k}`,
                type: "bar" as const,
                label: String(k),
                value: k + 1,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { index: k },
            });
        }
        return bars;
    };

    const frame = (
        codeLineNumber: number,
        description: string,
        lo: number,
        hi: number,
        mid: number,
        meta: VisualFrame["meta"] = {},
        states: Map<number, EntityState> = new Map(),
    ): VisualFrame => ({
        stepNumber: step++,
        entities: termBars(lo, hi, mid, states),
        edges: [],
        description,
        codeLineNumber,
        layout: "array",
        meta: { terms, lo, hi, depth: 0, ...meta },
    });

    yield frame(
        0,
        `Evaluate the first ${terms} terms of e = sum 1/k! by splitting the range.`,
        0,
        terms,
        -1,
    );

    function* solve(
        lo: number,
        hi: number,
        depth: number,
    ): Generator<VisualFrame, Triple, unknown> {
        if (hi - lo === 1) {
            const q = lo === 0 ? BigInt(1) : BigInt(lo);
            yield frame(
                1,
                `Base case: term ${lo} contributes P = 1, Q = ${q}, T = 1.`,
                lo,
                hi,
                -1,
                { P: "1", Q: q.toString(), T: "1", depth },
                new Map([[lo, "active" as EntityState]]),
            );
            return { P: BigInt(1), Q: q, T: BigInt(1) };
        }

        const mid = Math.floor((lo + hi) / 2);
        yield frame(1, `Split [${lo}, ${hi}) at ${mid}.`, lo, hi, mid, { depth });

        yield frame(2, `Solve the left half [${lo}, ${mid}).`, lo, mid, -1, { depth });
        const left = yield* solve(lo, mid, depth + 1);

        yield frame(3, `Solve the right half [${mid}, ${hi}).`, mid, hi, -1, { depth });
        const right = yield* solve(mid, hi, depth + 1);

        const P = left.P * right.P;
        const Q = left.Q * right.Q;
        const T = left.T * right.Q + left.P * right.T;
        yield frame(
            4,
            `Merge: Q = ${Q.toString()} and T = ${T.toString()}.`,
            lo,
            hi,
            mid,
            { depth, P: P.toString(), Q: Q.toString(), T: T.toString() },
            new Map([
                [mid - 1, "sorted" as EntityState],
                [mid, "sorted" as EntityState],
            ]),
        );
        return { P, Q, T };
    }

    const result = yield* solve(0, terms, 0);

    yield {
        stepNumber: step,
        entities: termBars(0, terms, -1, new Map<number, EntityState>([[terms - 1, "sorted"]])),
        edges: [],
        description: `Done: e is approximately ${(Number(result.T) / Number(result.Q)).toFixed(10)} as T / Q.`,
        codeLineNumber: 5,
        layout: "array",
        meta: {
            terms,
            numerator: result.T.toString(),
            denominator: result.Q.toString(),
            value: Number(result.T) / Number(result.Q),
        },
    };
}

/** The binary splitting module. */
const module: AlgorithmModule = {
    id: "binary-splitting",
    name: "Binary Splitting for e",
    category: "math",
    complexity: { time: "O(n log^2 n)", space: "O(n log n)" },
    defaultInput: { terms: DEFAULT_TERMS },
    visualType: "array",
    run,
    pseudocode: [
        "start with the term range [0, n) for the series of e",
        "split the range at the midpoint (a single term returns P, Q and T directly)",
        "compute the left half recursively",
        "compute the right half recursively",
        "merge: Q = QL * QR and T = TL * QR + PL * TR",
        "done: report e as T / Q",
    ],
    education: {
        intuition:
            "Adding fractions one at a time keeps a huge common denominator alive for every step. Binary splitting instead builds a balanced tree: two halves are summed exactly and combined once, so the expensive big-integer multiplications happen at every level with operands of balanced size.",
        invariants: [
            "For every interval, T / Q equals the exact partial sum over that interval.",
            "Q is the product of the denominators of the terms in the interval.",
            "P is the product of the numerators, which the merge needs to weight the right half.",
        ],
        correctness:
            "For a single term the identity T / Q = 1/q holds by construction. If the left interval represents TL / QL and the right represents TR / QR, then TL/QL + TR/QR = (TL * QR + PL * TR) / (QL * QR) because the right half's terms carry the left denominator product. Induction over the recursion tree therefore gives the exact sum, and the final T / Q is e truncated after n terms.",
        complexityRationale:
            "The recursion has O(n) nodes. At each level the big integers have O(log n!) bits, and balanced multiplication costs O(M(b)) for b bits, so the total is O(M(n log n) log n), stated here as O(n log^2 n) with schoolbook bounds. The exact integers dominate the space.",
        uses: [
            "High-precision computation of e, pi, and other constants",
            "Fast hypergeometric series evaluation in computer algebra",
            "Certified rational arithmetic before a final rounding",
        ],
        references: [
            "Borwein and Bailey, Mathematics by Experiment, Chapter 3",
            "Bach and Shallit, Algorithmic Number Theory, Section 10.2",
        ],
        workedExample:
            "For the first three terms, the bases are 1/1, 1/1, and 1/2. Merging the first two gives T = 1*1 + 1*1 = 2 over Q = 1. Merging that with 1/2 gives T = 2*2 + 1*1 = 5 over Q = 2, so 5/2 = 2.5 = 1 + 1 + 1/2.",
    },
};

export default module;
