/**
 * zero-one-principle.ts – 0-1 Principle (Sorting Network Check)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A comparator network is a fixed sequence of compare-and-swap operations on
 * wires. It sorts every input if and only if it sorts every input made only of
 * zeros and ones. That is the 0-1 principle, and it turns an impossible check
 * over all n! orderings into an easy check over 2^n binary strings. This module
 * runs every binary input through a bubble network and verifies the output is
 * nondecreasing.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(2^n · C) for C comparators
 *   Space: O(n) beyond the output frames
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Each wire is a bar labeled 0 or 1.
 *   - The two wires touched by the current comparator are YELLOW (comparing).
 *   - A pair that had to be exchanged flashes RED (swapped).
 *   - A verified output turns GREEN (sorted); a bad boundary turns RED (error).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Sound and complete: passing 2^n cases proves the network sorts all
 *     inputs, and a failing case is a concrete counterexample.
 *   - The bubble network used here is a valid sorting network.
 *   - The check is exponential, so it is a proof technique for small n.
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/** Build a bubble-sort comparator network on n wires. */
export function buildComparators(n: number): Array<[number, number]> {
    const comparators: Array<[number, number]> = [];
    for (let pass = 0; pass < n - 1; pass += 1) {
        for (let i = 0; i < n - 1 - pass; i += 1) {
            comparators.push([i, i + 1]);
        }
    }
    return comparators;
}

/** Apply a comparator network to a value array, returning a new array. */
export function applyNetwork(values: number[], comparators: Array<[number, number]>): number[] {
    const out = [...values];
    for (const [i, j] of comparators) {
        const a = out[i] as number;
        const b = out[j] as number;
        if (a > b) {
            out[i] = b;
            out[j] = a;
        }
    }
    return out;
}

function makeBars(bits: number[], states: Map<number, EntityState> = new Map()): VisualEntity[] {
    return bits.map((bit, wire) => ({
        id: `bar-${wire}`,
        type: "bar" as const,
        label: String(bit),
        value: bit,
        state: states.get(wire) ?? "idle",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { wire },
    }));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { n?: number } | null) ?? {};
    const requested = typeof task.n === "number" ? Math.floor(task.n) : 6;
    const n = requested >= 2 && requested <= 8 ? requested : 6;
    const comparators = buildComparators(n);
    const total = 1 << n;

    let step = 0;
    let valid = true;
    const bits: number[] = new Array(n).fill(0);

    const frame = (
        states: Map<number, EntityState>,
        description: string,
        line: number,
        extra: Record<string, number | string | boolean> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: makeBars(bits, states),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "array",
        meta: { n, comparators: comparators.length, total, valid, ...extra },
    });

    yield frame(
        new Map(),
        `Checking a ${comparators.length}-comparator network on ${n} wires against all ${total} binary inputs.`,
        0,
    );
    step += 1;

    for (let mask = 0; mask < total; mask += 1) {
        for (let wire = 0; wire < n; wire += 1) {
            bits[wire] = (mask >> (n - 1 - wire)) & 1;
        }

        yield frame(new Map(), `Input ${bits.join("")} (case ${mask + 1} of ${total}).`, 1);
        step += 1;

        yield frame(new Map(), "Routing this input through the comparators.", 2);
        step += 1;

        for (let c = 0; c < comparators.length; c += 1) {
            const [top, bottom] = comparators[c] as [number, number];
            const beforeTop = bits[top] as number;
            const beforeBottom = bits[bottom] as number;
            const swapped = beforeTop > beforeBottom;
            if (swapped) {
                bits[top] = beforeBottom;
                bits[bottom] = beforeTop;
            }
            const states = new Map<number, EntityState>([
                [top, swapped ? "swapped" : "comparing"],
                [bottom, swapped ? "swapped" : "comparing"],
            ]);
            yield frame(
                states,
                `Comparator ${c + 1}: wires ${top},${bottom} → ${Math.min(beforeTop, beforeBottom)},${Math.max(beforeTop, beforeBottom)}.`,
                3,
                { comparator: c + 1 },
            );
            step += 1;
        }

        let sortedOutput = true;
        let badBoundary = -1;
        for (let wire = 1; wire < n; wire += 1) {
            if ((bits[wire - 1] as number) > (bits[wire] as number)) {
                sortedOutput = false;
                badBoundary = wire;
                break;
            }
        }
        if (!sortedOutput) {
            valid = false;
        }

        const checkStates = new Map<number, EntityState>();
        for (let wire = 0; wire < n; wire += 1) {
            checkStates.set(wire, "sorted");
        }
        if (badBoundary >= 0) {
            checkStates.set(badBoundary - 1, "error");
            checkStates.set(badBoundary, "error");
        }
        yield frame(
            checkStates,
            sortedOutput
                ? `Output ${bits.join("")} is nondecreasing.`
                : `Output ${bits.join("")} is not sorted – counterexample at wires ${badBoundary - 1},${badBoundary}.`,
            4,
            { caseIndex: mask },
        );
        step += 1;
    }

    yield frame(
        new Map(),
        valid
            ? `Done: all ${total} binary inputs passed, so the network sorts every input.`
            : "Done: a binary counterexample exists, so the network is not a sorting network.",
        5,
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Comparator networks only compare and exchange values, so their behavior is monotone: if an input is already sorted in the sense that one wire is always at least another, raising values never makes the output less sorted. The smallest interesting values are 0 and 1. If a network ever fails, threshold that failing input at one of its values to build a 0-1 input that fails too. So passing every 0-1 input is enough to prove the network sorts everything.",
        invariants: [
            "A comparator outputs the smaller value on the upper wire and the larger on the lower wire.",
            "The multiset of values on the wires never changes during the network.",
            "If every 0-1 input is sorted, every input is sorted.",
        ],
        correctness:
            "Suppose the network fails on some input a with positions p, q where the output has a[p] > a[q]. Threshold the input at a[q]: map values ≤ a[q] to 0 and the rest to 1. Comparators are monotone, so the thresholded output still has 1 at p and 0 at q, which is a failing 0-1 input. Contrapositively, if all 2^n binary inputs pass, no input can fail.",
        complexityRationale:
            "There are 2^n binary inputs and each passes through C comparators, so the check costs O(2^n · C) time. Only n wire values and the current output frame are stored, so space is O(n) apart from the emitted frames.",
        uses: [
            "Verifying small sorting networks exhaustively",
            "Teaching why sorting-network proofs reduce to binary inputs",
            "Testing comparator networks generated by evolutionary search",
        ],
        references: [
            "Knuth, The Art of Computer Programming, Vol. 3, Section 5.3.4",
            "Batcher, Sorting Networks and Their Applications, AFIPS 1968",
            "CLRS, Introduction to Algorithms, Chapter 8 (comparison lower bounds)",
        ],
        workedExample:
            "For n = 3 use comparators (0,1), (1,2), (0,1) on input 100. After (0,1): 010; after (1,2): 001; after (0,1): 001. Trying all eight binary inputs leaves every output nondecreasing, so by the 0-1 principle the network sorts any three values.",
    },
    id: "zero-one-principle",
    name: "0-1 Principle",
    category: "sorting",
    complexity: { time: "O(2^n · C)", space: "O(n)" },
    defaultInput: { n: 6 },
    visualType: "array",
    run,
    pseudocode: [
        "start: fix a comparator network over n wires",
        "enumerate every 0-1 input of length n",
        "route the input through each comparator in order",
        "each comparator writes min to the top wire and max to the bottom",
        "check the output is nondecreasing; a failure is a counterexample",
        "done: all 2^n inputs passed, so the network sorts every input",
    ],
};

export default module;
