/**
 * hommel-procedure.ts - The Hommel Multiple-Testing Procedure
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Hommel's procedure controls the family-wise error rate while rejecting at
 * least as many hypotheses as Holm in most configurations, and it is uniformly
 * more powerful than Hochberg in general. After sorting the p-values it looks
 * for the largest j such that p at position m - j + k exceeds k alpha / j for
 * every k from 1 to j. If such a j exists, every hypothesis with p at most
 * alpha / j is rejected; if none exists, every hypothesis is rejected. The
 * procedure is a step-up method, so it examines the largest p-values first.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(m^2) in the worst case, O(m log m) for the sort
 *   Space: O(m) for the sorted p-values
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One bar per hypothesis shows its p-value.
 *   - Hypotheses under test are yellow; rejected ones are green.
 *   - Frames spell out each j, its k-by-k checks, and the final threshold.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface HommelInput {
    pValues?: number[];
    alpha?: number;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as HommelInput | null) ?? {};
    const raw = task.pValues ?? [0.001, 0.008, 0.03, 0.04, 0.2];
    const alpha = typeof task.alpha === "number" ? task.alpha : 0.05;
    const m = raw.length;
    const sortedP = [...raw].sort((a, b) => a - b);
    const sortedIndex = raw
        .map((value, index) => ({ value, index }))
        .sort((a, b) => a.value - b.value || a.index - b.index)
        .map((entry) => entry.index);
    const rejected = new Set<number>();
    let step = 0;
    let passedJ = 0;
    let threshold = alpha;

    const snap = (
        description: string,
        line: number,
        currentJ: number,
        checks: boolean[],
        extra: Record<string, number | boolean | number[] | boolean[]>,
    ): VisualFrame => {
        const entities: VisualEntity[] = sortedIndex.map((original, rank) => {
            const state: EntityState = rejected.has(original)
                ? "sorted"
                : currentJ > 0 && rank >= m - currentJ
                  ? "comparing"
                  : "idle";
            return {
                id: `hyp-${original}`,
                type: "bar" as const,
                label: `H${original + 1}: ${(raw[original] ?? 0).toFixed(4)}`,
                value: raw[original] ?? 0,
                state,
                x: rank * 52,
                y: 0,
                width: 44,
                height: Math.max(0.02, raw[original] ?? 0) * 500,
                metadata: { hypothesis: original, rank, rejected: rejected.has(original) },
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
                alpha,
                m,
                j: currentJ,
                sortedP: [...sortedP],
                thresholds: currentJ > 0 ? sortedP.map((_, k) => ((k + 1) * alpha) / currentJ) : [],
                checks: [...checks],
                passed: checks.every(Boolean) && checks.length > 0,
                threshold,
                rejected: [...rejected].sort((a, b) => a - b),
                ...extra,
            },
        };
    };

    yield snap(`Read ${m} p-values and alpha = ${alpha}.`, 0, 0, [], {});
    step += 1;
    yield snap("Sort the p-values in ascending order.", 1, 0, [], { sortedP: [...sortedP] });
    step += 1;

    for (let j = m; j >= 1; j -= 1) {
        yield snap(`Test j = ${j} from ${m} down to 1.`, 2, j, [], {});
        step += 1;

        const checks = Array.from({ length: j }, (_, index) => {
            const k = index + 1;
            const p = sortedP[m - j + k - 1] ?? 0;
            return p > (k * alpha) / j;
        });
        yield snap(
            `For j = ${j}: compare p(${m - j + 1}) through p(${m}) with k alpha / j.`,
            3,
            j,
            checks,
            {},
        );
        step += 1;

        const passed = checks.every(Boolean);
        yield snap(`j = ${j} ${passed ? "passes" : "fails"} every check.`, 4, j, checks, {});
        step += 1;

        if (passed) {
            passedJ = j;
            threshold = alpha / j;
            sortedP.forEach((p, rank) => {
                if (p <= threshold) {
                    rejected.add(sortedIndex[rank] ?? rank);
                }
            });
            yield snap(
                `Stop at j = ${j}: reject every hypothesis with p at most ${threshold.toFixed(5)}.`,
                5,
                j,
                checks,
                {},
            );
            step += 1;
            break;
        }
    }

    if (passedJ === 0) {
        threshold = alpha;
        sortedP.forEach((p, rank) => {
            if (p <= alpha) {
                rejected.add(sortedIndex[rank] ?? rank);
            }
        });
        yield snap(
            `No j passed, so reject every hypothesis with p at most alpha = ${alpha}.`,
            5,
            0,
            [],
            {},
        );
        step += 1;
    }

    yield snap(`Done: ${rejected.size} of ${m} hypotheses rejected.`, 6, passedJ, [], { final: true });
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Testing many hypotheses at once inflates the chance of a false alarm, so a multiple-testing procedure must trade rejections against that risk. Holm walks down from the smallest p-value with shrinking thresholds. Hommel instead asks, for each possible count j, whether the top j p-values are all comfortably above their scaled thresholds; the largest such j determines a single cutoff that can reject more hypotheses than Holm.",
        invariants: [
            "The rejected set is always a prefix of the sorted p-values.",
            "The threshold alpha / j is never larger than alpha.",
            "For j = 1 the procedure always passes, because p at m is compared with alpha.",
        ],
        correctness:
            "The closed-testing view of Hommel is that the intersection of any subset of the hypotheses is rejected exactly when some Hommel condition for that subset holds, and the shortcut conditions over j compute the closed test without enumerating all subsets. The family-wise error rate is controlled at alpha because the test of the full intersection rejects with probability at most alpha under the global null. Because the decision for each hypothesis depends only on a prefix of sorted p-values, the rejected set is a prefix.",
        complexityRationale:
            "Sorting costs O(m log m). The loop over j can examine up to 1 + 2 + ... + m checks in the worst case, which is O(m^2), and it stores one array of m p-values, so the space is O(m).",
        uses: [
            "Post-hoc analysis after an omnibus test",
            "Genomics screens with thousands of hypotheses",
            "Controlling false alarms across many A/B experiments",
        ],
        references: [
            "Hommel, A Stagewise Rejective Multiple Test Procedure Based on a Modified Bonferroni Test, Biometrika 1988",
            "Holm, A Simple Sequentially Rejective Multiple Test Procedure, Scandinavian Journal of Statistics 1979",
        ],
        workedExample:
            "For p = (0.001, 0.008, 0.03, 0.04, 0.2) and alpha 0.05, j = 5 fails because 0.001 is not above 0.01, and j = 4 fails because 0.008 is not above 0.0125. For j = 3 the comparisons are 0.03 > 0.0167, 0.04 > 0.0333, and 0.2 > 0.05, all true. The cutoff is 0.05 / 3 = 0.0167, so the first two hypotheses are rejected.",
    },
    id: "hommel-procedure",
    name: "Hommel Procedure",
    category: "statistics-probability",
    complexity: { time: "O(m^2)", space: "O(m)" },
    defaultInput: { pValues: [0.001, 0.008, 0.03, 0.04, 0.2], alpha: 0.05 },
    visualType: "array",
    run,
    pseudocode: [
        "read the m p-values and the significance level alpha",
        "sort the p-values in ascending order",
        "for j from m down to one",
        "check whether p at m minus j plus k exceeds k alpha over j for every k",
        "stop at the first j whose checks all pass",
        "reject every hypothesis with p at most alpha over j",
        "done: report the rejected hypotheses",
    ],
};

export default module;
