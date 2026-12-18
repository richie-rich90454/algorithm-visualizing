import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";
function C(
    r: number,
    c: number,
    label: string,
    value: number,
    state: EntityState = "idle",
): VisualEntity {
    return {
        id: `cell-${r}-${c}`,
        type: "cell" as const,
        label,
        value,
        state,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { row: r, col: c },
    };
}
/**
 * addition-chain-brauer-star – Star Addition Chain.
 * Each term uses the previous one: a_k = a_{k-1} + a_j.
 * Binary method: double the latest value, add 1 for each set bit.
 * Default 15 via [1,2,3,6,7,14,15], length 6. Time O(log e).
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const t = (input as { e?: number } | null) ?? {};
    const e = typeof t.e === "number" ? Math.trunc(t.e) : 15;
    let step = 0;
    if (!(e >= 1)) {
        yield {
            stepNumber: 0,
            entities: [C(0, 0, "bad?", 0, "highlight")],
            edges: [],
            description: `Degenerate (needs e >= 1).`,
            codeLineNumber: 0,
            layout: "grid",
            meta: { step },
        };
        return;
    }
    // Binary method: every step is last + (last or 1), so the chain is always a star chain.
    const steps: Array<[number, number, number]> = [];
    const bits = e.toString(2);
    let cur = 1;
    for (let i = 1; i < bits.length; i += 1) {
        steps.push([cur, cur, cur * 2]);
        cur *= 2;
        if (bits[i] === "1") {
            steps.push([cur, 1, cur + 1]);
            cur += 1;
        }
    }
    const have = [1];
    yield {
        stepNumber: step,
        entities: [C(0, 0, "1", 1, "sorted")],
        edges: [],
        description: `Chain for ${e} starts [1].`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { step },
    };
    step += 1;
    for (const [u, w, s] of steps) {
        if (!have.includes(u) || !have.includes(w)) break;
        yield {
            stepNumber: step,
            entities: have.map((x, i) =>
                C(0, i, `${x}`, x, i === have.length - 1 ? "comparing" : "sorted"),
            ),
            edges: [],
            description: `Pick u = ${u} and w = ${w} from the chain.`,
            codeLineNumber: 1,
            layout: "grid",
            meta: { step },
        };
        step += 1;
        have.push(s);
        yield {
            stepNumber: step,
            entities: have.map((x, i) =>
                C(0, i, `${x}`, x, i === have.length - 1 ? "comparing" : "sorted"),
            ),
            edges: [],
            description: `${s} = ${u} + ${w} (uses previous ${u}).`,
            codeLineNumber: 2,
            layout: "grid",
            meta: { step },
        };
        step += 1;
        if (s === e) break;
    }
    const last = have[have.length - 1] as number;
    const valid =
        last === e &&
        have.every(
            (x, i) =>
                i === 0 ||
                have
                    .slice(0, i)
                    .some((u) => have.slice(0, i).some((w) => u + w === x && u === have[i - 1])),
        );
    yield {
        stepNumber: step,
        entities: have.map((x, i) => C(0, i, `${x}`, x, valid ? "sorted" : "highlight")),
        edges: [],
        description: valid
            ? `Star check passed: every entry reuses the previous element.`
            : `Star check failed: chain [${have}] is not a star chain.`,
        codeLineNumber: 3,
        layout: "grid",
        meta: { chain: have, valid },
    };
    step += 1;
    yield {
        stepNumber: step,
        entities: have.map((x, i) => C(0, i, `${x}`, x, "sorted")),
        edges: [],
        description: valid
            ? `Star chain [${have}] reaches ${e} in ${have.length - 1} mults.`
            : `Chain [${have}] – stopping honestly.`,
        codeLineNumber: 4,
        layout: "grid",
        meta: { chain: have, valid },
    };
}
const module: AlgorithmModule = {
    education: {
        intuition:
            "An addition chain builds a target exponent e starting from 1, where every new value is the sum of two earlier values. The Brauer star variant restricts each step to reuse the most recently added element, giving a star-shaped dependency. Each link corresponds to one multiplication when computing a power a^e.",
        invariants: [
            "The chain starts at 1 and every later entry is the sum of two earlier entries.",
            "In a star chain the largest element takes part in every subsequent sum.",
            "The number of links equals the multiplications needed to reach a^e.",
        ],
        correctness:
            "Each chain entry is a sum of earlier exponents, so by induction it is reachable with that many additions. Since a^u times a^w equals a^(u+w), walking the chain computes a^e with one multiplication per link. The binary method doubles the latest value and adds 1 for every set bit, so it always reaches e and every step reuses the previous element, making it a valid star chain.",
        complexityRationale:
            "The binary method walks the O(log e) bits of e, appending at most two values per bit, so time and space are both O(log e) over the visualization domain. Each candidate step appends one value and records it as a cell.",
        uses: [
            "Minimizing multiplications in modular exponentiation",
            "Designing low-cost arithmetic circuits for fixed exponents",
            "Teaching the link between addition chains and powers",
        ],
        references: [
            "Knuth, The Art of Computer Programming, Vol. 2, Section 4.6.3",
            "Scholz, Uber die Erzeugung einiger Potenzreste (1937)",
        ],
        workedExample:
            "For e = 15 (binary 1111) the chain is 1, 2, 3, 6, 7, 14, 15: each bit doubles the latest value and each 1-bit adds 1. Every new value adds the previous element to an earlier one, so a^15 needs six multiplications.",
    },
    id: "addition-chain-brauer-star",
    name: "Addition Chain (Brauer Star)",
    category: "math",
    complexity: { time: "O(log e)", space: "O(log e)" },
    defaultInput: { e: 15 },
    visualType: "grid",
    run,
    pseudocode: [
        "start with chain [1] for exponent e",
        "pick u from the chain and w ≤ u",
        "append s ← u + w to the chain",
        "check that every step reuses the previous element (star shape)",
        "done: shortest star chain reaches a^e",
    ],
};
export default module;
