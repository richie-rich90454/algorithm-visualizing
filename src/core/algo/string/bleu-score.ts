/**
 * bleu-score.ts - BLEU Score for Generated Text.
 *
 * BLEU compares a candidate sentence with one or more references. For each
 * n-gram order it counts how many candidate n-grams also occur in a reference,
 * clipping each count to the reference's count so repeats cannot inflate the
 * precision, and averages the log precisions geometrically. A brevity penalty
 * discourages suspiciously short candidates.
 *
 *   Time:  O(k·m) for k n-gram orders and m candidate tokens
 *   Space: O(m) for the n-gram counts
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";
import { makeCharacters } from "./string-util";

const MAX_ORDER = 4;

function tokenize(text: string): string[] {
    return text
        .toLowerCase()
        .split(/\s+/)
        .filter((token) => token.length > 0);
}

function ngrams(tokens: string[], n: number): string[] {
    const out: string[] = [];
    for (let i = 0; i + n <= tokens.length; i += 1) out.push(tokens.slice(i, i + n).join(" "));
    return out;
}

function counts(items: string[]): Map<string, number> {
    const out = new Map<string, number>();
    for (const item of items) out.set(item, (out.get(item) ?? 0) + 1);
    return out;
}

interface OrderResult {
    n: number;
    total: number;
    clipped: number;
    precision: number;
}

interface BleuResult {
    orders: OrderResult[];
    brevity: number;
    score: number;
    candidateLength: number;
    referenceLength: number;
}

function bleu(candidateText: string, referenceTexts: string[]): BleuResult {
    const candidate = tokenize(candidateText);
    const references = referenceTexts.map(tokenize);
    const orders: OrderResult[] = [];
    for (let n = 1; n <= MAX_ORDER; n += 1) {
        const candidateGrams = ngrams(candidate, n);
        const candidateCounts = counts(candidateGrams);
        const maxReference = new Map<string, number>();
        for (const reference of references) {
            for (const [gram, count] of counts(ngrams(reference, n))) {
                maxReference.set(gram, Math.max(maxReference.get(gram) ?? 0, count));
            }
        }
        let clipped = 0;
        for (const [gram, count] of candidateCounts) {
            clipped += Math.min(count, maxReference.get(gram) ?? 0);
        }
        orders.push({
            n,
            total: candidateGrams.length,
            clipped,
            precision: candidateGrams.length === 0 ? 0 : clipped / candidateGrams.length,
        });
    }

    const referenceLength =
        references.length === 0
            ? 0
            : references
                  .map((reference) => reference.length)
                  .sort((a, b) => Math.abs(a - candidate.length) - Math.abs(b - candidate.length) || a - b)[0]!;
    const brevity =
        candidate.length === 0
            ? 0
            : candidate.length > referenceLength
              ? 1
              : Math.exp(1 - referenceLength / candidate.length);
    const usable = orders.every((order) => order.precision > 0);
    const score = usable
        ? brevity * Math.exp(orders.reduce((sum, order) => sum + Math.log(order.precision), 0) / MAX_ORDER)
        : 0;
    return {
        orders,
        brevity,
        score,
        candidateLength: candidate.length,
        referenceLength,
    };
}

function makeText(text: string, states: Map<number, EntityState> = new Map()): VisualEntity[] {
    return makeCharacters(text).map((entity) => {
        const index = Number(entity.metadata["index"]);
        return { ...entity, state: states.get(index) ?? "idle" };
    });
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { candidate?: string; references?: unknown } | null) ?? {};
    const candidate = typeof task.candidate === "string" ? task.candidate : "the cat sat on the mat";
    const references = Array.isArray(task.references)
        ? task.references.filter((item): item is string => typeof item === "string")
        : ["the cat sat on a mat"];
    const result = bleu(candidate, references);
    const display = `${candidate} | ${references.join(" / ")}`;

    let step = 0;
    const frame = (
        description: string,
        codeLineNumber: number,
        highlight: number,
        meta: VisualFrame["meta"] = {},
    ): VisualFrame => {
        const states = new Map<number, EntityState>();
        for (let i = 0; i < highlight; i += 1) states.set(i, "comparing");
        return {
            stepNumber: step,
            entities: makeText(display, states),
            edges: [],
            description,
            codeLineNumber,
            layout: "text",
            meta: {
                brevity: result.brevity,
                bleu: result.score,
                ...meta,
            },
        };
    };

    yield frame(
        `Tokenize the candidate (${result.candidateLength} tokens) and ${references.length} reference(s).`,
        0,
        0,
        { candidateLength: result.candidateLength, referenceLength: result.referenceLength },
    );
    step += 1;

    for (const order of result.orders) {
        yield frame(
            `n=${order.n}: ${order.total} candidate ${order.n}-gram(s).`,
            1,
            order.n,
            { n: order.n, total: order.total },
        );
        step += 1;
        yield frame(
            `n=${order.n}: clip to the reference counts, keeping ${order.clipped}.`,
            2,
            order.n,
            { n: order.n, clipped: order.clipped },
        );
        step += 1;
        yield frame(
            `p${order.n} = ${order.clipped} / ${order.total} = ${order.precision.toFixed(4)}.`,
            3,
            order.n,
            { n: order.n, precision: Number(order.precision.toFixed(4)) },
        );
        step += 1;
    }

    const zero = result.orders.find((order) => order.precision === 0);
    yield frame(
        zero === undefined
            ? "Every precision is positive, so the geometric mean is defined."
            : `p${zero.n} is zero, so the score collapses to zero.`,
        4,
        0,
        { zeroOrder: zero?.n ?? null },
    );
    step += 1;

    const mean =
        result.orders.reduce((sum, order) => sum + (order.precision > 0 ? Math.log(order.precision) : 0), 0) /
        MAX_ORDER;
    const geometricMean = zero === undefined ? Math.exp(mean) : 0;
    yield frame(`Geometric mean of the four precisions = ${geometricMean.toFixed(4)}.`, 5, 0, {
        geometricMean: Number(geometricMean.toFixed(4)),
    });
    step += 1;

    yield frame(
        result.candidateLength === 0
            ? "The candidate is empty, so the brevity penalty is 0."
            : result.candidateLength > result.referenceLength
              ? `Candidate length ${result.candidateLength} exceeds reference ${result.referenceLength}: brevity penalty is 1.`
              : `Brevity penalty = exp(1 - ${result.referenceLength}/${result.candidateLength}) = ${result.brevity.toFixed(4)}.`,
        6,
        0,
        { brevity: Number(result.brevity.toFixed(4)) },
    );
    step += 1;

    yield frame(`Done: BLEU = ${result.score.toFixed(4)}.`, 7, display.length, {
        bleu: result.score,
    });
}

const module: AlgorithmModule = {
    id: "bleu-score",
    name: "BLEU Score",
    category: "string",
    complexity: { time: "O(k·m)", space: "O(m)" },
    defaultInput: { candidate: "the cat sat on the mat", references: ["the cat sat on a mat"] },
    visualType: "text",
    run,
    pseudocode: [
        "split the candidate and each reference into tokens",
        "for n ← 1 to 4, count every n-gram of the candidate",
        "for each n-gram, clip its count to the largest count in any reference",
        "p_n ← clipped count / total candidate n-grams",
        "if any p_n is 0, the score is 0",
        "geometric mean ← exp(mean of the logarithms of p_n)",
        "brevity penalty ← 1 if the candidate is long enough, else exp(1 - r / c)",
        "done: BLEU ← brevity penalty × geometric mean",
    ],
    education: {
        intuition:
            "A good generated sentence should reuse the words and short phrases of a human reference, and it should not be shorter than the reference by much. BLEU measures both: it scores the fraction of the candidate's n-grams that appear in a reference, takes a geometric mean across n-gram sizes, and multiplies by a brevity penalty.",
        invariants: [
            "A clipped n-gram count is at most its count in the candidate and at most its count in any reference.",
            "Each precision lies in [0, 1] and the brevity penalty lies in (0, 1].",
            "The final score is 0 whenever any n-gram order has precision 0.",
        ],
        correctness:
            "Clipping removes repeats that a reference does not support, so the precision cannot be inflated by repeating a phrase. The geometric mean rewards a candidate only when it matches at every order, which is stricter than an arithmetic mean. The brevity penalty is exactly 1 once the candidate is at least as long as the effective reference, and decays exponentially below it. Multiplying the two gives the standard BLEU value.",
        complexityRationale:
            "Four n-gram orders are processed; for order n, building the candidate and reference counts is linear in the number of tokens. With k = 4 fixed, the total is O(k·m) time. The count maps hold at most m n-grams, so space is O(m).",
        uses: [
            "Evaluating machine translation output",
            "Evaluating image captioning and text generation",
            "Comparing paraphrases in a quick, reproducible way",
        ],
        references: [
            "Papineni, Roukos, Ward, and Zhu, BLEU: a Method for Automatic Evaluation of Machine Translation, 2002",
            "Post, A Call for Clarity in Reporting BLEU Scores, 2018",
        ],
        workedExample:
            'For candidate "the cat sat on the mat" and reference "the cat sat on a mat", p1 = 5/6, p2 = 3/5, p3 = 2/4, p4 = 1/3. Their geometric mean is about 0.537, and the lengths are equal so the brevity penalty is 1, giving BLEU ≈ 0.537.',
    },
};

export default module;
