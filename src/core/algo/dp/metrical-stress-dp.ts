/**
 * metrical-stress-dp.ts - Metrical Stress Assignment
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Metrical phonology explains word stress by grouping syllables into feet. A
 * simplified but self-contained model is used here: a word is a sequence of
 * syllables, each either light (0) or heavy (1), and it is parsed into feet of
 * one or two syllables. A one-syllable foot stresses its syllable; a
 * two-syllable foot is either a trochee (stress the first) or an iamb (stress
 * the second). A parse scores
 *
 *   sum of stressed syllable weights - footPenalty * number of feet
 *
 * and the DP maximizes this score over all parses of every prefix:
 *
 *   dp[i] = max over foot sizes s in {1, 2} of dp[i - s] + reward(i, s)
 *
 * A backtrace recovers the feet.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n)
 *   Space: O(n)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The prefix being solved is YELLOW (comparing).
 *   - The syllables of the foot under test are BLUE (active).
 *   - The chosen feet are GREEN (sorted).
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface Input {
    weights?: number[];
    footPenalty?: number;
}

const DEFAULT_WEIGHTS = [1, 0, 0, 1, 0, 1];

function makeCells(dp: number[], states: Map<string, EntityState> = new Map()): VisualEntity[] {
    return dp.map((value, index) => ({
        id: `cell-${index}`,
        type: "cell" as const,
        label: `${index}: ${value}`,
        value,
        state: states.get(String(index)) ?? "unvisited",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index },
    }));
}

function normalize(input: unknown): { weights: number[]; footPenalty: number } {
    const task = (input as Input | null) ?? {};
    const weights =
        Array.isArray(task.weights) && task.weights.length > 0
            ? task.weights.slice(0, 100).map((v) => Number(v) || 0)
            : DEFAULT_WEIGHTS;
    const footPenalty =
        typeof task.footPenalty === "number" && Number.isFinite(task.footPenalty)
            ? task.footPenalty
            : 1;
    return { weights, footPenalty };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const { weights, footPenalty } = normalize(input);
    const n = weights.length;
    const dp = new Array<number>(n + 1).fill(Number.NEGATIVE_INFINITY);
    const choice = new Array<number>(n + 1).fill(0);
    dp[0] = 0;
    let step = 0;

    yield {
        stepNumber: step,
        entities: makeCells(dp.map((v) => (Number.isFinite(v) ? v : 0))),
        edges: [],
        description: `Stress ${n} syllables with weights [${weights.join(", ")}]; foot penalty ${footPenalty}.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { syllables: n, footPenalty },
    };
    step += 1;

    for (let i = 1; i <= n; i += 1) {
        yield {
            stepNumber: step,
            entities: makeCells(
                dp.map((v) => (Number.isFinite(v) ? v : 0)),
                new Map<string, EntityState>([[String(i), "comparing"]]),
            ),
            edges: [],
            description: `Prefix of ${i} syllables: try each final foot.`,
            codeLineNumber: 1,
            layout: "grid",
            meta: { prefix: i },
        };
        step += 1;
        let best = Number.NEGATIVE_INFINITY;
        let bestSize = 0;
        for (const size of [1, 2]) {
            if (i - size < 0) continue;
            const start = i - size;
            const base = dp[start] ?? Number.NEGATIVE_INFINITY;
            if (!Number.isFinite(base)) continue;
            const stressed =
                size === 1
                    ? (weights[start] ?? 0)
                    : Math.max(weights[start] ?? 0, weights[start + 1] ?? 0);
            const reward = stressed - footPenalty;
            const candidate = base + reward;
            const active = new Map<string, EntityState>([
                [String(i), "comparing"],
                [String(start), "active"],
            ]);
            yield {
                stepNumber: step,
                entities: makeCells(
                    dp.map((v) => (Number.isFinite(v) ? v : 0)),
                    active,
                ),
                edges: [],
                description:
                    size === 1
                        ? `One-syllable foot at ${start}: ${base} + ${stressed} - ${footPenalty} = ${candidate}.`
                        : `Two-syllable foot at ${start}: ${base} + ${stressed} - ${footPenalty} = ${candidate}.`,
                codeLineNumber: size === 1 ? 2 : 3,
                layout: "grid",
                meta: { prefix: i, size, start, candidate },
            };
            step += 1;
            if (candidate > best) {
                best = candidate;
                bestSize = size;
            }
        }
        if (bestSize > 0) {
            dp[i] = best;
            choice[i] = bestSize;
            yield {
                stepNumber: step,
                entities: makeCells(
                    dp.map((v) => (Number.isFinite(v) ? v : 0)),
                    new Map<string, EntityState>([[String(i), "sorted"]]),
                ),
                edges: [],
                description: `dp[${i}] = ${best} using a ${bestSize}-syllable foot.`,
                codeLineNumber: 4,
                layout: "grid",
                meta: { prefix: i, size: bestSize, value: best },
            };
            step += 1;
        }
    }

    const feet: number[] = [];
    let cursor = n;
    while (cursor > 0) {
        const size = Math.max(1, choice[cursor] ?? 1);
        feet.unshift(size);
        cursor -= size;
    }
    const states = new Map<string, EntityState>();
    cursor = 0;
    for (const size of feet) {
        states.set(String(cursor + size), "sorted");
        cursor += size;
    }
    yield {
        stepNumber: step,
        entities: makeCells(
            dp.map((v) => (Number.isFinite(v) ? v : 0)),
            states,
        ),
        edges: [],
        description: `Best parse uses feet [${feet.join(", ")}] with score ${dp[n]}.`,
        codeLineNumber: 5,
        layout: "grid",
        meta: { score: dp[n] ?? 0, feet },
    };
}

const module: AlgorithmModule = {
    id: "metrical-stress-dp",
    name: "Metrical Stress Assignment",
    category: "dynamic-programming",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: { weights: DEFAULT_WEIGHTS, footPenalty: 1 },
    visualType: "grid",
    run,
    pseudocode: [
        "set up dp[0..n] with dp[0] <- 0",
        "for each prefix length i from 1 to n",
        "consider a one-syllable foot ending at i",
        "consider a two-syllable foot ending at i with the better of trochee or iamb",
        "dp[i] <- max over foot choices of dp[i - size] + stressed weight - footPenalty",
        "answer <- dp[n], then backtrack the feet from the end",
    ],
    education: {
        intuition:
            "Metrical stress is about rhythm: syllables group into feet, and each foot has one prominent syllable. Heavy syllables prefer to be prominent, but every foot costs something, so a long word trades fewer feet against weaker prominence. Once a prefix has been parsed, only its best score matters for extending it, which is the optimal-substructure property the DP exploits.",
        invariants: [
            "dp[i] is the best score of any complete foot parse of the first i syllables.",
            "dp[0] is zero for the empty prefix.",
            "Every transition appends exactly one foot, so the parse remains complete.",
        ],
        correctness:
            "Any parse of the first i syllables ends with a final foot of size one or two. Removing it leaves a parse of a shorter prefix whose score is at most the stored dp. Replacing that prefix with the optimal one cannot lower the total, so the recurrence considers an optimal parse for each final foot size. Maximizing over sizes gives dp[i], and induction on i proves the table; the choice array reconstructs the feet.",
        complexityRationale:
            "Each prefix tries at most two foot sizes with constant work, so the time is O(n). The score and choice arrays each hold n+1 entries, giving O(n) space.",
        uses: [
            "Computational phonology and text-to-speech prosody",
            "Poetry scansion and meter analysis",
            "A compact model of segmentation problems with pairwise rewards",
        ],
        references: [
            "Liberman and Prince, On stress and linguistic rhythm, Linguistic Inquiry, 1977",
            "Hayes, Metrical Stress Theory: Principles and Case Studies, University of Chicago Press, 1995",
        ],
        workedExample:
            "For weights [1, 0, 0, 1, 0, 1] and a foot penalty of 1, pairing syllables into three two-syllable feet scores 1 + 1 + 1 - 3 = 0, which beats stressing every syllable, whose reward is 3 but whose six feet cost 6.",
    },
};

export default module;
