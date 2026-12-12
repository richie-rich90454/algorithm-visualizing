/**
 * krichevsky-trofimov-estimator.ts - Sequential KT Probability Estimator
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The Krichevsky-Trofimov (KT) estimator predicts the next bit with the rule
 * P(1) = (a + 1/2) / (a + b + 1) and P(0) = (b + 1/2) / (a + b + 1), where a
 * and b are the ones and zeros seen so far. It is the predictive form of a
 * Beta(1/2, 1/2) prior, the Jeffreys prior for a Bernoulli source. Encoding a
 * string with these probabilities costs -log2 P bits, and KT is minimax: its
 * redundancy over the best constant model is at most (1/2) log2 n + O(1).
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) for n bits
 *   Space: O(1) aside from the displayed counters
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - A grid shows the running counts a and b, the two predicted probabilities,
 *     the latest surprise, and the cumulative code length.
 *   - The final frame reports the KT probability of the whole string.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

interface Task {
    bits?: number[] | string;
}

function cell(row: number, col: number, label: string, value: number, state: EntityState): VisualEntity {
    return {
        id: `cell-${row}-${col}`,
        type: "cell" as const,
        label,
        value,
        state,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { row, col },
    };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Task | null) ?? {};
    const raw = task.bits;
    const bits: number[] = (
        typeof raw === "string"
            ? [...raw].map((ch) => (ch === "1" ? 1 : 0))
            : Array.isArray(raw)
              ? raw.map((value) => (Number(value) ? 1 : 0))
              : [1, 0, 1, 1, 0, 0, 1]
    ).slice(0, 16);
    if (bits.length === 0) bits.push(0);

    let a = 0;
    let b = 0;
    let codeLength = 0;
    let probability = 1;
    let lastSurprise = 0;
    let step = 0;

    const frame = (
        description: string,
        codeLineNumber: number,
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const p1 = (a + 0.5) / (a + b + 1);
        const p0 = (b + 0.5) / (a + b + 1);
        return {
            stepNumber: step++,
            entities: [
                cell(0, 0, `a=${a}`, a, "idle"),
                cell(0, 1, `b=${b}`, b, "idle"),
                cell(1, 0, `P1=${p1.toFixed(3)}`, p1, "comparing"),
                cell(1, 1, `P0=${p0.toFixed(3)}`, p0, "comparing"),
                cell(2, 0, `surprise=${lastSurprise.toFixed(3)}`, lastSurprise, "highlight"),
                cell(2, 1, `L=${codeLength.toFixed(3)}`, codeLength, "highlight"),
            ],
            edges: [],
            description,
            codeLineNumber,
            layout: "grid",
            meta: {
                family: "krichevsky-trofimov",
                a,
                b,
                p1: Number(p1.toFixed(6)),
                p0: Number(p0.toFixed(6)),
                codeLength: Number(codeLength.toFixed(6)),
                probability: Number(probability.toPrecision(12)),
                ...extra,
            },
        };
    };

    yield frame(`Input bit string ${bits.join("")} of length ${bits.length}.`, 0);
    yield frame("Start with counts a = 0 ones and b = 0 zeros.", 1);

    for (let index = 0; index < bits.length; index += 1) {
        const bit = bits[index] ?? 0;
        const p1 = (a + 0.5) / (a + b + 1);
        const p0 = (b + 0.5) / (a + b + 1);
        yield frame(
            `Before bit ${index + 1}: predict P(1) = ${p1.toFixed(3)} and P(0) = ${p0.toFixed(3)}.`,
            2,
            { index, bit },
        );

        const pBit = bit === 1 ? p1 : p0;
        lastSurprise = -Math.log2(pBit);
        codeLength += lastSurprise;
        probability *= pBit;
        yield frame(
            `Observed ${bit}: surprise -log2(${pBit.toFixed(3)}) = ${lastSurprise.toFixed(3)}; total ${codeLength.toFixed(3)} bits.`,
            3,
            { index, bit },
        );

        if (bit === 1) a += 1;
        else b += 1;
        yield frame(`Update counts to a = ${a}, b = ${b}.`, 4, { index, bit });
    }

    yield frame("Every bit processed; stop the sequential loop.", 5);
    yield frame(
        `Done: KT probability ${probability.toPrecision(6)}, code length ${codeLength.toFixed(3)} bits.`,
        6,
        { total: codeLength },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "When little data has arrived, a plain frequency estimate is unreliable: after one heads you would assign tails probability zero. KT adds a half-count to each outcome, which behaves like having already seen half a one and half a zero. This is exactly the predictive distribution of a Beta(1/2, 1/2) prior and gives the smallest worst-case extra cost among all universal estimators for binary sequences.",
        invariants: [
            "The predictions P(1) and P(0) always sum to one.",
            "Counts a and b equal the number of ones and zeros seen so far.",
            "The cumulative code length equals minus the base-two log of the KT probability.",
        ],
        correctness:
            "Multiplying the sequential factors gives P = Gamma(a + 1/2) Gamma(b + 1/2) / (Gamma(1/2)^2 n!), the closed-form KT probability. Each factor is a valid conditional probability, so the product is a probability distribution over all 2^n strings summing to one. The redundancy bound follows from the Jeffreys-prior analysis of universal coding.",
        complexityRationale:
            "The generator touches each bit once, updating two counters and a running product, so time is O(n). It stores only constant-size state aside from the frames, so space is O(1).",
        uses: [
            "Universal source coding and the context-tree weighting method",
            "Online compression with adaptive context models",
            "Bayesian smoothing for sparse binary counts",
        ],
        references: [
            "Krichevsky and Trofimov, The performance of universal encoding, IEEE Transactions on Information Theory, 1981",
            "Willems, Shtarkov, and Tjalkens, The context-tree weighting method, IEEE Transactions on Information Theory, 1995",
            "Cover and Thomas, Elements of Information Theory, Chapter 13",
        ],
        workedExample:
            "For the string 1011 the predictions are 1/2 for the first one, then 1/4 for the zero when a = 1 and b = 0, then 1/2 for the second one when a = b = 1, then 5/8 for the last one. Multiplying 1/2 * 1/4 * 1/2 * 5/8 gives 5/128, so the code length is log2(128/5) = 4.678 bits.",
    },
    id: "krichevsky-trofimov-estimator",
    name: "Krichevsky-Trofimov Estimator",
    category: "information-theory",
    complexity: { time: "O(n)", space: "O(1)" },
    defaultInput: { bits: [1, 0, 1, 1, 0, 0, 1] },
    visualType: "grid",
    run,
    pseudocode: [
        "input: bit string of length n",
        "start with counts a = 0 (ones) and b = 0 (zeros)",
        "before each bit predict P(1) = (a+1/2)/(a+b+1) and P(0) = (b+1/2)/(a+b+1)",
        "observe the bit and add -log2 P(bit) to the code length",
        "increment the count of the observed bit",
        "repeat for every remaining bit",
        "done: total code length and KT probability",
    ],
};

export default module;
