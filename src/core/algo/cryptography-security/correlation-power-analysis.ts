/**
 * correlation-power-analysis.ts - Correlation Power Analysis
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A device that computes with a secret key leaks power that depends on the
 * data it handles. Correlation power analysis guesses one key byte at a time:
 * for every candidate it predicts the S-box output of each known plaintext,
 * converts that to a Hamming weight, and correlates the predictions with the
 * measured power samples. The correct candidate stands out as the peak once
 * enough traces are available. This module is a teaching model over synthetic
 * traces; it does not drive real hardware.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(256 * t) to score all candidates over t traces
 *   Space: O(t) for the traces and O(256) for the scores
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One bar per candidate key byte shows its current absolute correlation.
 *   - The leading candidate is yellow; the true key turns green at the end.
 *   - The metadata reports the traces used and the peak candidate.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/** Multiply two bytes in the AES field GF(2^8). */
function gfMultiply(a: number, b: number): number {
    let product = 0;
    let left = a & 0xff;
    let right = b & 0xff;
    for (let i = 0; i < 8; i += 1) {
        if (right & 1) product ^= left;
        const high = left & 0x80;
        left = (left << 1) & 0xff;
        if (high) left ^= 0x1b;
        right >>= 1;
    }
    return product & 0xff;
}

/** Raise a byte to a power in GF(2^8). */
function gfPower(base: number, exponent: number): number {
    let result = 1;
    let value = base & 0xff;
    let power = exponent;
    while (power > 0) {
        if (power & 1) result = gfMultiply(result, value);
        value = gfMultiply(value, value);
        power >>= 1;
    }
    return result;
}

/** Rotate a byte left by one bit. */
function rotateLeft(value: number): number {
    return ((value << 1) | (value >> 7)) & 0xff;
}

/** The AES S-box: multiplicative inverse followed by the affine transform. */
export function aesSbox(value: number): number {
    const x = value & 0xff;
    const inverse = x === 0 ? 0 : gfPower(x, 254);
    return (
        inverse ^
        rotateLeft(inverse) ^
        rotateLeft(rotateLeft(inverse)) ^
        rotateLeft(rotateLeft(rotateLeft(inverse))) ^
        rotateLeft(rotateLeft(rotateLeft(rotateLeft(inverse)))) ^
        0x63
    ) & 0xff;
}

/** Population count of a byte. */
function hammingWeight(value: number): number {
    let x = value & 0xff;
    let count = 0;
    while (x > 0) {
        count += x & 1;
        x >>= 1;
    }
    return count;
}

/** Pearson correlation of two equal-length series. */
export function pearson(xs: number[], ys: number[]): number {
    const n = Math.min(xs.length, ys.length);
    if (n === 0) return 0;
    let meanX = 0;
    let meanY = 0;
    for (let i = 0; i < n; i += 1) {
        meanX += xs[i] ?? 0;
        meanY += ys[i] ?? 0;
    }
    meanX /= n;
    meanY /= n;
    let covariance = 0;
    let varianceX = 0;
    let varianceY = 0;
    for (let i = 0; i < n; i += 1) {
        const dx = (xs[i] ?? 0) - meanX;
        const dy = (ys[i] ?? 0) - meanY;
        covariance += dx * dy;
        varianceX += dx * dx;
        varianceY += dy * dy;
    }
    if (varianceX === 0 || varianceY === 0) return 0;
    return covariance / Math.sqrt(varianceX * varianceY);
}

/** Small deterministic generator used to build the default traces. */
function lcg(seed: number): () => number {
    let state = seed >>> 0;
    return () => {
        state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
        return state / 0x100000000;
    };
}

/** Normalize an optional user-supplied S-box. */
function resolveSbox(input: number[] | undefined): number[] {
    if (Array.isArray(input) && input.length === 256) {
        return input.map((value) => Math.min(255, Math.max(0, Math.round(Number(value)) || 0)));
    }
    return Array.from({ length: 256 }, (_, value) => aesSbox(value));
}

/** Bars for all 256 candidates with their current score. */
function makeBars(
    scores: number[],
    top: number,
    correct: number,
    finalState: boolean,
): VisualEntity[] {
    return scores.map((score, candidate) => {
        let state: EntityState = "idle";
        if (finalState && candidate === correct) {
            state = "sorted";
        } else if (candidate === top) {
            state = "comparing";
        }
        return {
            id: `candidate-${candidate}`,
            type: "bar" as const,
            label: score.toFixed(3),
            value: score,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { candidate, score },
        };
    });
}

/** The correlation power analysis generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            plaintexts?: number[];
            traces?: number[];
            sbox?: number[];
            secretKey?: number;
        } | null) ?? {};
    const secretKey = Number.isFinite(Number(task.secretKey))
        ? Math.min(255, Math.max(0, Math.round(Number(task.secretKey))))
        : 0x2b;
    const rng = lcg(0x51ed);
    const plaintexts = Array.isArray(task.plaintexts) && task.plaintexts.length > 0
        ? task.plaintexts.map((value) => Math.min(255, Math.max(0, Math.round(Number(value)) || 0)))
        : Array.from({ length: 32 }, () => Math.floor(rng() * 256));
    const sbox = resolveSbox(task.sbox);
    const traces = Array.isArray(task.traces)
        ? task.traces.map((value) => Number(value) || 0)
        : plaintexts.map((plaintext) => {
              const signal = hammingWeight(sbox[(plaintext ^ secretKey) & 0xff] ?? 0);
              return signal + (rng() - 0.5) * 0.8;
          });
    const count = Math.min(plaintexts.length, traces.length);
    const scores = Array.from({ length: 256 }, () => 0);
    const base = {
        traces: count,
        secretKey,
        candidates: 256,
        topCandidate: 0,
        topCorrelation: 0,
        correctCorrelation: 0,
        recovered: 0,
    };

    yield {
        stepNumber: 0,
        entities: makeBars(scores, 0, secretKey, false),
        edges: [],
        description: `Collected ${count} power trace(s) for known plaintexts; the secret key byte is hidden from the attack.`,
        codeLineNumber: 0,
        layout: "array",
        meta: { ...base, phase: "collect" },
    };

    yield {
        stepNumber: 1,
        entities: makeBars(scores, 0, secretKey, false),
        edges: [],
        description: "Scoring all 256 candidate key bytes in parallel.",
        codeLineNumber: 1,
        layout: "array",
        meta: { ...base, phase: "candidates" },
    };

    const firstPlaintext = plaintexts[0] ?? 0;
    const predictions = Array.from({ length: 256 }, (_, candidate) => sbox[(firstPlaintext ^ candidate) & 0xff] ?? 0);
    yield {
        stepNumber: 2,
        entities: predictions.map((prediction, candidate) => ({
            id: `candidate-${candidate}`,
            type: "bar" as const,
            label: String(prediction),
            value: prediction,
            state: candidate === secretKey ? ("pivot" as EntityState) : ("idle" as EntityState),
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { candidate, prediction },
        })),
        edges: [],
        description: `For the first plaintext, each candidate predicts a different S-box output.`,
        codeLineNumber: 2,
        layout: "array",
        meta: { ...base, phase: "predict" },
    };

    const weights = predictions.map((prediction) => hammingWeight(prediction));
    yield {
        stepNumber: 3,
        entities: weights.map((weight, candidate) => ({
            id: `candidate-${candidate}`,
            type: "bar" as const,
            label: String(weight),
            value: weight,
            state: candidate === secretKey ? ("pivot" as EntityState) : ("idle" as EntityState),
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { candidate, weight },
        })),
        edges: [],
        description: "The predicted S-box outputs become Hamming weights, the model of the leaked power.",
        codeLineNumber: 3,
        layout: "array",
        meta: { ...base, phase: "weight" },
    };

    let step = 4;
    for (let used = 1; used <= count; used += 1) {
        const seenTraces = traces.slice(0, used);
        for (let candidate = 0; candidate < 256; candidate += 1) {
            const predicted = plaintexts
                .slice(0, used)
                .map((plaintext) => hammingWeight(sbox[(plaintext ^ candidate) & 0xff] ?? 0));
            scores[candidate] = Math.abs(pearson(predicted, seenTraces));
        }
        let top = 0;
        for (let candidate = 1; candidate < 256; candidate += 1) {
            if ((scores[candidate] ?? 0) > (scores[top] ?? 0)) top = candidate;
        }
        yield {
            stepNumber: step,
            entities: makeBars(scores, top, secretKey, false),
            edges: [],
            description: `After ${used} trace(s) the leading candidate is ${top} with correlation ${(scores[top] ?? 0).toFixed(3)}.`,
            codeLineNumber: 4,
            layout: "array",
            meta: {
                ...base,
                phase: "correlate",
                tracesUsed: used,
                topCandidate: top,
                topCorrelation: scores[top] ?? 0,
                correctCorrelation: scores[secretKey] ?? 0,
                recovered: top,
            },
        };
        step += 1;
    }

    let top = 0;
    for (let candidate = 1; candidate < 256; candidate += 1) {
        if ((scores[candidate] ?? 0) > (scores[top] ?? 0)) top = candidate;
    }
    yield {
        stepNumber: step,
        entities: makeBars(scores, top, secretKey, false),
        edges: [],
        description: `Ranking by absolute correlation puts ${top} at the peak with ${(scores[top] ?? 0).toFixed(3)}.`,
        codeLineNumber: 5,
        layout: "array",
        meta: {
            ...base,
            phase: "rank",
            topCandidate: top,
            topCorrelation: scores[top] ?? 0,
            correctCorrelation: scores[secretKey] ?? 0,
            recovered: top,
        },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeBars(scores, top, secretKey, true),
        edges: [],
        description: `Done: recovered key byte ${top} (0x${top.toString(16).padStart(2, "0")}); the true byte is ${secretKey}.`,
        codeLineNumber: 6,
        layout: "array",
        meta: {
            ...base,
            phase: "done",
            topCandidate: top,
            topCorrelation: scores[top] ?? 0,
            correctCorrelation: scores[secretKey] ?? 0,
            recovered: top,
            correct: top === secretKey,
        },
    };
}

/** The correlation power analysis module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Guess one key byte, predict what the chip computes for each known plaintext, and turn that prediction into a Hamming weight. If the guess is right the predicted weights track the measured power; if it is wrong they do not. Trying all 256 guesses and keeping the best correlation recovers the byte, and repeating for each byte recovers the key.",
        invariants: [
            "Every candidate is scored with the same set of traces.",
            "The predicted leakage depends only on the plaintext, the candidate, and the S-box.",
            "Adding a trace can only refine the scores; earlier traces are never discarded.",
        ],
        correctness:
            "For the correct candidate the predicted Hamming weight is a noisy version of the true leakage, so their correlation is high. For a wrong candidate the prediction is essentially independent of the measured leakage, so its correlation concentrates near zero. With enough independent traces the correct candidate's correlation exceeds every wrong one with high probability, which is why the argument of the maximum is the key estimate.",
        complexityRationale:
            "Each trace update scores 256 candidates, and scoring one candidate costs O(t) over t traces, so the total is O(256 * t) per update or O(256 * t^2) if all prefixes are rescored. Only the trace list and the 256 scores are stored.",
        uses: [
            "Evaluating the side-channel resistance of hardware and software",
            "Certification testing of smart cards and embedded devices",
            "Motivating masking and hiding countermeasures",
        ],
        references: [
            "Brier, Clavier, and Olivier, Correlation Power Analysis with a Leakage Model, CHES 2004",
            "Kocher, Jaffe, and Jun, Differential Power Analysis, CRYPTO 1999",
            "Mangard, Oswald, and Popp, Power Analysis Attacks, Springer",
        ],
        workedExample:
            "With the AES S-box, plaintext 0x00, and secret byte 0x2B, the true intermediate is S(0x2B) = 0xF1 with Hamming weight 5. A candidate equal to 0x2B predicts 5 for this trace, while most wrong candidates predict a different weight, so their correlation with the power samples stays near zero.",
    },
    id: "correlation-power-analysis",
    name: "Correlation Power Analysis",
    category: "cryptography-security",
    complexity: { time: "O(256 * t)", space: "O(t)" },
    defaultInput: { secretKey: 43 },
    visualType: "array",
    run,
    pseudocode: [
        "collect one power sample for each encryption of a known plaintext",
        "for each of the two hundred fifty-six candidate key bytes",
        "predict the S-box output of plaintext xor candidate for every trace",
        "convert each prediction to its Hamming weight",
        "correlate the predicted weights with the measured power",
        "rank candidates by absolute correlation; the peak is the key guess",
        "done: report the recovered key byte and its correlation",
    ],
};

export default module;
