/**
 * erdos-gallai.ts – The Erdős–Gallai Graphical Sequence Test
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Given a list of nonnegative integers, decide whether some simple undirected
 * graph has exactly those degrees. The Erdős–Gallai theorem says the answer is
 * yes exactly when the sum is even and, after sorting d_1 ≥ … ≥ d_n,
 *
 *     Σ_{i≤k} d_i ≤ k(k−1) + Σ_{i>k} min(d_i, k)   for every k = 1..n.
 *
 * This is a direct characterization, not a constructive reduction: the module
 * evaluates the inequalities and reports the first one that fails. Havel–Hakimi
 * instead repeatedly removes a vertex and reduces the sequence, so the two
 * algorithms reach the same decision by different mechanisms.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n^2) – n inequalities with a sum each
 *   Space: O(n)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The first k degrees are BLUE (active) and the rest are ORANGE
 *     (unvisited).
 *   - The bar whose value is being capped by min(d_i, k) is HIGHLIGHTED.
 *   - A failing inequality turns RED (error); a successful sequence turns
 *     GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The test is necessary and sufficient, so it never rejects a real graph.
 *   - A sequence with an odd sum is always rejected.
 *   - Any degree above n − 1 is impossible in a simple graph on n vertices.
 */

import type { AlgorithmModule, MetaValue, VisualEntity, VisualFrame } from "@/types";

interface ErdosGallaiInput {
    degrees?: number[];
}

const DEFAULT_DEGREES = [4, 3, 2, 2, 1];

/**
 * The Erdős–Gallai generator.
 *
 * @param input `{ degrees }` – the candidate degree sequence.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as ErdosGallaiInput | null) ?? {};
    const raw = task.degrees ?? DEFAULT_DEGREES;
    const sequence = raw.map((value) =>
        Math.max(0, Math.floor(Number.isFinite(value) ? value : 0)),
    );
    sequence.sort((a, b) => b - a);
    const n = sequence.length;

    let step = 0;
    const snap = (
        description: string,
        line: number,
        extra: Record<string, MetaValue> = {},
        options: { activeCount?: number; error?: number; final?: "yes" | "no" } = {},
    ): VisualFrame => {
        const entities: VisualEntity[] = sequence.map((value, i) => ({
            id: `bar-${i}`,
            type: "bar",
            label: String(value),
            value,
            state:
                options.final === "yes"
                    ? "sorted"
                    : options.final === "no"
                      ? "error"
                      : i === options.error
                        ? "error"
                        : i < (options.activeCount ?? 0)
                          ? "active"
                          : "unvisited",
            x: i * 44,
            y: 0,
            width: 30,
            height: value * 22,
            metadata: { index: i, degree: value },
        }));
        return {
            stepNumber: step++,
            entities,
            edges: [],
            description,
            codeLineNumber: line,
            layout: "array",
            meta: { n, degrees: [...sequence], ...extra },
        };
    };

    yield snap("Read the degree sequence and sort it in nonincreasing order.", 0, {
        degrees: [...sequence],
    });

    const total = sequence.reduce((sum, value) => sum + value, 0);
    const inRange = sequence.every((value) => value >= 0 && value <= n - 1);
    const even = total % 2 === 0;
    yield snap(
        inRange
            ? even
                ? `The sum ${total} is even and every degree fits in 0..${n - 1}.`
                : `The sum ${total} is odd, so no graph can realize it.`
            : `Some degree lies outside 0..${n - 1}, which is impossible.`,
        1,
        { total, even, inRange },
        even && inRange ? {} : { final: "no" },
    );
    if (!even || !inRange) {
        yield snap(
            "Done – the sequence is not graphical.",
            6,
            { graphical: false },
            { final: "no" },
        );
        return;
    }

    let graphical = true;
    for (let k = 1; k <= n; k += 1) {
        yield snap(`Check the inequality for k = ${k}.`, 2, { k }, { activeCount: k });

        const left = sequence.slice(0, k).reduce((sum, value) => sum + value, 0);
        yield snap(`The left side is ${left}.`, 3, { k, left }, { activeCount: k });

        const capped = sequence.map((value, i) => (i < k ? value : Math.min(value, k)));
        const right =
            k * (k - 1) + sequence.slice(k).reduce((sum, value) => sum + Math.min(value, k), 0);
        yield snap(
            `The right side is ${k}·${k - 1} + Σ min(d_i, ${k}) = ${right}.`,
            4,
            {
                k,
                left,
                right,
                capped,
            },
            { activeCount: k },
        );

        if (left > right) {
            graphical = false;
            yield snap(
                `left = ${left} > right = ${right}, so the sequence fails.`,
                5,
                {
                    k,
                    left,
                    right,
                },
                { error: k - 1, final: "no" },
            );
            break;
        }
        yield snap(
            `left = ${left} ≤ right = ${right}; continue.`,
            5,
            { k, left, right },
            {
                activeCount: k,
            },
        );
    }

    yield snap(
        graphical
            ? "Done – every inequality holds, so the sequence is graphical."
            : "Done – the sequence is not graphical.",
        6,
        { graphical },
        { final: graphical ? "yes" : "no" },
    );
}

/** The Erdős–Gallai module, registered with the engine. */
const module: AlgorithmModule = {
    id: "erdos-gallai",
    name: "Erdős–Gallai Test",
    category: "graph",
    complexity: { time: "O(n^2)", space: "O(n)" },
    defaultInput: { degrees: DEFAULT_DEGREES },
    visualType: "array",
    run,
    pseudocode: [
        "read the degree sequence d and sort it descending",
        "if any degree is negative, above n − 1, or the sum is odd: return not graphical",
        "for k ← 1 to n:",
        "  left ← d_1 + … + d_k",
        "  right ← k(k − 1) + Σ_{i>k} min(d_i, k)",
        "  if left > right: return not graphical",
        "return graphical",
    ],
    education: {
        intuition:
            "Split the k highest-degree vertices from the rest. Those k vertices can absorb at most k(k−1) edges among themselves, and each outside vertex can send at most min(d_i, k) edges into them. If the k vertices demand more than that, no graph can satisfy them. Erdős and Gallai proved that checking this for every k is also sufficient.",
        invariants: [
            "The sequence stays sorted in nonincreasing order throughout.",
            "left is the exact demand of the k largest degrees.",
            "right is the exact maximum number of edge ends available to them.",
        ],
        correctness:
            "The inequality is necessary: edges inside the top-k set contribute twice to left and at most k(k−1) in total, while edges leaving the set are capped by both the residual degree and k. The Erdős–Gallai theorem states that these necessary conditions are also sufficient, so the sequence is graphical exactly when none of them fails. The loop checks every k, so the reported flag is exact.",
        complexityRationale:
            "Sorting is O(n log n). Each of the n iterations sums O(n) terms to form left and right, so the loop dominates with O(n^2). Only the sequence and a few O(n) arrays are stored.",
        uses: [
            "Validating inputs for graph generators",
            "Network reconstruction from degree data",
            "Pruning search branches in graph enumeration",
            "Teaching graphic-sequence characterizations",
        ],
        references: [
            'P. Erdős and T. Gallai, "Graphs with prescribed degrees of vertices", Matematikai Lapok, 1960',
            'V. Havel, "A remark on the existence of finite graphs", Časopis Pěst. Mat., 1955',
            "D. B. West, Introduction to Graph Theory, Prentice Hall, 2001",
        ],
        workedExample:
            "For d = (4, 3, 2, 2, 1) the sum is 12. At k = 1: left 4, right 0 + min(3,1)+min(2,1)+min(2,1)+min(1,1) = 4, so it passes. At k = 2: left 7, right 2 + min(2,2)+min(2,2)+min(1,2) = 7. At k = 3: left 9, right 6 + 2 + 1 = 9. All later inequalities hold, so the sequence is graphical.",
    },
};

export default module;
