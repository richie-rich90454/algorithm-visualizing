/**
 * typical-sampling.ts - Typical Sampling
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Typical sampling keeps the tokens whose information content is closest to
 * the entropy of the distribution. A token is typical when its surprisal,
 * minus the log of its probability, is near the average surprisal H. The
 * method sorts tokens by the distance between surprisal and entropy, keeps the
 * smallest distances until their probability mass reaches tau, and
 * renormalizes. This avoids both the flat tail of many low-probability tokens
 * and the over-concentration of greedy or low-temperature decoding.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n log n) for n candidate tokens (dominated by sorting)
 *   Space: O(n) for the probabilities, scores, and the kept set
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One bar per token shows the current quantity: probability, surprisal,
 *     score, or renormalized probability.
 *   - The token being processed is yellow; kept tokens are green.
 *   - Bars are reordered in sorted order to show the selection frontier.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

interface TypicalInput {
    weights?: number[];
    tau?: number;
}

const LETTERS = ["A", "B", "C", "D", "E", "F", "G", "H", "I", "J", "K", "L"];

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as TypicalInput | null) ?? {};
    const weights = task.weights ?? [30, 22, 18, 12, 8, 5, 3, 2];
    const tau = typeof task.tau === "number" ? Math.min(1, Math.max(0, task.tau)) : 0.9;
    const n = weights.length;
    const total = weights.reduce((a, b) => a + b, 0) || 1;
    const probabilities = weights.map((w) => Math.max(w, 0) / total);
    const entropy = -probabilities.reduce((sum, p) => (p > 0 ? sum + p * Math.log(p) : sum), 0);
    const surprisal = probabilities.map((p) => -Math.log(Math.max(p, 1e-12)));
    const scores = surprisal.map((s) => Math.abs(s - entropy));
    const order = probabilities
        .map((_, index) => index)
        .sort((a, b) => (scores[a] ?? 0) - (scores[b] ?? 0) || a - b);
    const kept: number[] = [];
    let cumulative = 0;
    for (const index of order) {
        kept.push(index);
        cumulative += probabilities[index] ?? 0;
        if (cumulative >= tau) {
            break;
        }
    }
    const keptMass = cumulative;
    const renormalized = probabilities.map((p, index) =>
        kept.includes(index) ? p / Math.max(keptMass, 1e-12) : 0,
    );
    let step = 0;

    const snap = (
        description: string,
        line: number,
        values: number[],
        sequence: number[],
        keptSet: number[],
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const entities: VisualEntity[] = sequence.map((token, position) => {
            const value = values[token] ?? 0;
            const state: EntityState = keptSet.includes(token)
                ? "sorted"
                : position === 0
                  ? "comparing"
                  : "idle";
            return {
                id: `token-${token}`,
                type: "bar" as const,
                label: `${LETTERS[token] ?? token}: ${value.toFixed(4)}`,
                value,
                state,
                x: position * 52,
                y: 0,
                width: 44,
                height: Math.max(0, value) * 320,
                metadata: { token, position, kept: keptSet.includes(token) },
            };
        });
        return {
            stepNumber: step,
            entities,
            edges: [],
            description,
            codeLineNumber: line,
            layout: "array",
            meta: {
                tau,
                tokens: n,
                entropy,
                probabilities: [...probabilities],
                surprisal: [...surprisal],
                scores: [...scores],
                order: [...order],
                kept: [...keptSet],
                keptMass,
                ...extra,
            },
        };
    };

    const natural = probabilities.map((_, index) => index);
    yield snap(`Read ${n} token weights and the target mass tau = ${tau}.`, 0, weights, natural, []);
    step += 1;
    yield snap("Normalize the weights into a probability distribution.", 1, probabilities, natural, []);
    step += 1;
    yield snap(`Entropy H = ${entropy.toFixed(4)} measures the average surprisal.`, 2, probabilities, natural, []);
    step += 1;
    yield snap("Measure each token's surprisal as minus the log of its probability.", 3, surprisal, natural, []);
    step += 1;
    yield snap("Set each score to the distance between surprisal and entropy.", 4, scores, natural, []);
    step += 1;
    yield snap("Sort tokens by score, closest to the entropy first.", 5, scores, order, []);
    step += 1;
    yield snap(
        `Keep the smallest scores until the cumulative mass reaches ${tau}: kept mass ${keptMass.toFixed(4)}.`,
        6,
        probabilities,
        order,
        kept,
        { prefixMass: order.map((token) => probabilities[token] ?? 0) },
    );
    step += 1;
    yield snap("Renormalize the kept probabilities into a sampling distribution.", 7, renormalized, order, kept, {
        keptProbability: keptMass,
    });
    step += 1;
    yield snap(
        `Done: ${kept.length} of ${n} tokens form the typical set with mass ${keptMass.toFixed(4)}.`,
        8,
        renormalized,
        order,
        kept,
        { final: true },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Odd text tends to have low probability, but so does a lot of perfectly ordinary text, because a language model spreads mass over many plausible continuations. Typical sampling asks each token how surprising it is compared with the distribution as a whole. Tokens whose surprisal is close to the entropy are the ones that carry a typical amount of information, so keeping them avoids both the bland head and the incoherent tail.",
        invariants: [
            "The score of every token is nonnegative because it is an absolute distance.",
            "Kept tokens form a prefix of the order sorted by score.",
            "The kept mass is at least tau unless every token was kept.",
            "The renormalized probabilities over the kept set sum to one.",
        ],
        correctness:
            "The entropy is the expectation of surprisal under the distribution, so a token with score zero has exactly average information. Sorting by score and taking the shortest prefix whose mass reaches tau selects the most typical tokens until the mass target is met. Dividing by the kept mass makes the restricted distribution sum to one by construction. Ties are broken by token index, so the set is uniquely defined and the procedure is deterministic.",
        complexityRationale:
            "Entropy and scores each scan the n probabilities once, and the selection sorts n items, which costs O(n log n) time. Storing the probability, surprisal, and score arrays takes O(n) space.",
        uses: [
            "Controlling diversity in language model decoding",
            "Sampling from highly skewed categorical distributions",
            "A teaching example of information-theoretic truncation",
        ],
        references: [
            "Meister, Pieler, Strijbosch, and Cotterell, Typical Decoding for Natural Language Generation, ACL 2023",
            "Shannon, A Mathematical Theory of Communication, Bell System Technical Journal 1948",
        ],
        workedExample:
            "For the distribution (0.5, 0.25, 0.25) the entropy is 1.0397 bits. The surprisals are 0.693, 1.386, and 1.386, so the scores are 0.347, 0.347, and 0.347 in natural units. All three tokens are equally typical, and with tau 0.9 the first two tokens already supply 0.75, so the third is added to cross the target.",
    },
    id: "typical-sampling",
    name: "Typical Sampling",
    category: "ml-ai",
    complexity: { time: "O(n log n)", space: "O(n)" },
    defaultInput: { weights: [30, 22, 18, 12, 8, 5, 3, 2], tau: 0.9 },
    visualType: "array",
    run,
    pseudocode: [
        "read the token weights and the target mass tau",
        "normalize the weights into probabilities",
        "compute the entropy of the distribution",
        "measure each token's surprisal as minus the log of its probability",
        "set each token's score to the distance between its surprisal and the entropy",
        "sort the tokens by score from smallest to largest",
        "keep tokens until their cumulative mass reaches tau",
        "renormalize the kept probabilities",
        "done: sample from the typical set",
    ],
};

export default module;
