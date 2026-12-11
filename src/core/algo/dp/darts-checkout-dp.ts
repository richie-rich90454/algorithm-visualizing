/**
 * darts-checkout-dp.ts - Minimum-Dart Checkout.
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A player finishes a darts leg by reaching exactly zero with a final double
 * (or the double bull). Let dp[s] be the fewest darts that finish a score s:
 *
 *   dp[0] = 0
 *   dp[s] = min over darts d <= s of
 *             1                       if d = s and d is a double,
 *             1 + dp[s - d]           if d < s.
 *
 * Scores of 1 stay unreachable because no double can clear them. Recording the
 * dart that attains each minimum reconstructs one checkout.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(target * darts)
 *   Space: O(target)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The score being solved is YELLOW (comparing).
 *   - The score it reads is BLUE (active).
 *   - The checkout path is GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Every score reads a smaller score, so the table fills left to right.
 *   - The last dart of every reconstructed checkout is a double.
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface Dart {
    value: number;
    label: string;
    double: boolean;
}

function board(): Dart[] {
    const darts: Dart[] = [];
    for (let n = 1; n <= 20; n += 1) {
        darts.push({ value: n, label: `S${n}`, double: false });
        darts.push({ value: 2 * n, label: `D${n}`, double: true });
        darts.push({ value: 3 * n, label: `T${n}`, double: false });
    }
    darts.push({ value: 25, label: "25", double: false });
    darts.push({ value: 50, label: "D25", double: true });
    return darts.sort((a, b) => a.value - b.value || Number(a.double) - Number(b.double));
}

function makeCells(
    values: number[],
    states: Map<number, EntityState> = new Map(),
): VisualEntity[] {
    return values.map((v, i) => ({
        id: `cell-${i}`,
        type: "cell" as const,
        label: Number.isFinite(v) ? String(v) : "\u221e",
        value: Number.isFinite(v) ? v : -1,
        state: states.get(i) ?? "idle",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { score: i },
    }));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { target?: number } | null) ?? {};
    const target = Math.max(2, Math.min(80, Math.floor(task.target ?? 41)));
    // shortcut: a standard steel-tip board with double-out only, upgrade for soft-tip boards or bogey rules.
    const darts = board();
    const dp = new Array<number>(target + 1).fill(Number.POSITIVE_INFINITY);
    dp[0] = 0;
    const pick: Array<Dart | null> = new Array<Dart | null>(target + 1).fill(null);

    let step = 0;
    yield {
        stepNumber: step,
        entities: makeCells(dp),
        edges: [],
        description: `Checkout ${target}: dp[0] = 0, every other score starts unreachable.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { target },
    };
    step += 1;

    for (let s = 1; s <= target; s += 1) {
        yield {
            stepNumber: step,
            entities: makeCells(dp, new Map([[s, "comparing"]])),
            edges: [],
            description: `Solve score ${s}.`,
            codeLineNumber: 1,
            layout: "grid",
            meta: { s },
        };
        step += 1;
        yield {
            stepNumber: step,
            entities: makeCells(dp, new Map([[s, "comparing"]])),
            edges: [],
            description: `Consider every dart worth at most ${s}.`,
            codeLineNumber: 2,
            layout: "grid",
            meta: { s },
        };
        step += 1;

        let best = Number.POSITIVE_INFINITY;
        let bestDart: Dart | null = null;
        for (const dart of darts) {
            if (dart.value > s) break;
            if (dart.value === s) {
                if (dart.double && best > 1) {
                    best = 1;
                    bestDart = dart;
                }
                continue;
            }
            const rest = dp[s - dart.value] ?? Number.POSITIVE_INFINITY;
            if (Number.isFinite(rest) && rest + 1 < best) {
                best = rest + 1;
                bestDart = dart;
            }
        }
        dp[s] = best;
        pick[s] = bestDart;
        const clear = darts.find((d) => d.value === s && d.double);
        if (clear) {
            yield {
                stepNumber: step,
                entities: makeCells(dp, new Map([[s, "sorted"]])),
                edges: [],
                description: `${s} is itself a double (${clear.label}), so one dart finishes it.`,
                codeLineNumber: 3,
                layout: "grid",
                meta: { s, dart: clear.label },
            };
            step += 1;
        }
        yield {
            stepNumber: step,
            entities: makeCells(dp, new Map([[s, bestDart ? "sorted" : "unvisited"]])),
            edges: [],
            description: Number.isFinite(best)
                ? `dp[${s}] = ${best}${bestDart ? ` via ${bestDart.label}` : ""}.`
                : `dp[${s}] has no checkout.`,
            codeLineNumber: 4,
            layout: "grid",
            meta: { s, best: Number.isFinite(best) ? best : -1 },
        };
        step += 1;
        if (s === 1) {
            yield {
                stepNumber: step,
                entities: makeCells(dp, new Map([[1, "error"]])),
                edges: [],
                description: "Score 1 cannot be finished by a double, so it stays unreachable.",
                codeLineNumber: 5,
                layout: "grid",
                meta: { s },
            };
            step += 1;
        }
    }

    const path = new Map<number, EntityState>();
    const labels: string[] = [];
    let remaining = target;
    if (Number.isFinite(dp[target])) {
        while (remaining > 0) {
            const dart = pick[remaining];
            if (!dart) break;
            path.set(remaining, "sorted");
            remaining -= dart.value;
            path.set(remaining, "sorted");
            labels.push(dart.label);
            yield {
                stepNumber: step,
                entities: makeCells(dp, new Map(path)),
                edges: [],
                description: `Throw ${dart.label}, leaving ${remaining}.`,
                codeLineNumber: 6,
                layout: "grid",
                meta: { remaining },
            };
            step += 1;
        }
    }

    yield {
        stepNumber: step,
        entities: makeCells(dp, new Map(path)),
        edges: [],
        description: Number.isFinite(dp[target])
            ? `Checkout ${target} = ${labels.join(" + ")} in ${dp[target]} darts.`
            : `Score ${target} has no double-out checkout.`,
        codeLineNumber: 6,
        layout: "grid",
        meta: { answer: Number.isFinite(dp[target]) ? dp[target]! : -1, checkout: labels.join(" ") },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Finishing a darts leg is a shortest-path problem on scores. Each dart is an edge that subtracts its value, and the final edge must be a double. The DP solves scores in increasing order because a dart always leads to a smaller score.",
        invariants: [
            "dp[s] is the minimum number of darts that finish exactly s with a double.",
            "dp[0] is zero and dp[1] is unreachable.",
            "Every recorded dart keeps the remaining score nonnegative.",
        ],
        correctness:
            "Take any optimal checkout of s. Its first dart is either the finishing double (when d = s) or a dart d < s followed by an optimal checkout of s - d. The recurrence considers both cases and keeps the minimum, so by induction it equals the true optimum. Following the recorded darts reproduces a checkout of that length.",
        complexityRationale:
            "Each of the target scores scans a constant board of 62 darts, costing O(target * darts) time. The score table and dart choices use O(target) space.",
        uses: [
            "Darts training software that suggests a checkout",
            "Teaching shortest paths on a line of states",
            "The same recurrence as minimum coin change with a final-throw rule",
        ],
        references: [
            "Cormen et al., Introduction to Algorithms, Chapter 15",
            "Professional darts checkout tables (double-out rule)",
        ],
        workedExample:
            "For 41 the table finds 41 = 1 + D20, so dp[41] = 2: throw a single 1, then double 20. The double 20 is required because the last dart must be a double.",
    },
    id: "darts-checkout-dp",
    name: "Minimum-Dart Checkout",
    category: "dynamic-programming",
    complexity: { time: "O(target·darts)", space: "O(target)" },
    defaultInput: { target: 41 },
    visualType: "grid",
    run,
    pseudocode: [
        "set up dp[0] <- 0 and every other score to infinity",
        "for each score s from 1 to target",
        "consider every dart d worth at most s",
        "a dart that clears the score counts as one only when it is a double or bull",
        "otherwise dp[s] <- min(dp[s], 1 + dp[s-d]) and record d",
        "score 1 stays unreachable because no double can finish it",
        "answer <- dp[target] with the recorded darts traced back",
    ],
};

export default module;
