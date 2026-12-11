/**
 * schroder-numbers.ts - Large Schroder Numbers.
 *
 * A Schroder path goes from (0,0) to (n,n) with steps east (1,0), north
 * (0,1), and diagonal (1,1), never dropping below the main diagonal. The large
 * Schroder number S(n) counts these paths and also plane trees with n+1 leaves
 * whose internal nodes have at least two children.
 *
 *   S(0) = 1,
 *   S(n) = S(n-1) + sum over k = 0..n-1 of S(k) * S(n-1-k).
 *
 * Time O(n^2), space O(n).
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

function makeBars(values: number[], states: Map<number, EntityState> = new Map()): VisualEntity[] {
    return values.map((value, index) => ({
        id: `bar-${index}`,
        type: "bar" as const,
        label: String(value),
        value,
        state: states.get(index) ?? "idle",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index },
    }));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { n?: number } | null) ?? {};
    const n =
        typeof task.n === "number" && Number.isFinite(task.n)
            ? Math.max(0, Math.min(12, Math.floor(task.n)))
            : 7;

    const values = new Array<number>(n + 1).fill(0);
    values[0] = 1;
    let step = 0;

    const frame = (
        line: number,
        states: Map<number, EntityState>,
        description: string,
        meta: Record<string, number> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeBars(values, states),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "array",
        meta,
    });

    yield frame(0, new Map([[0, "comparing"]]), "Start with S(0) = 1, the empty path.", { n });

    for (let m = 1; m <= n; m += 1) {
        yield frame(1, new Map([[m - 1, "sorted"]]), `Compute S(${m}) from the earlier entries.`, {
            n,
            index: m,
        });
        let total = values[m - 1] ?? 0;
        yield frame(2, new Map([[m - 1, "active"]]), `Start total at S(${m - 1}) = ${total}.`, {
            n,
            index: m,
            total,
        });
        for (let k = 0; k < m; k += 1) {
            yield frame(
                3,
                new Map([
                    [k, "comparing"],
                    [m - 1 - k, "comparing"],
                ]),
                `Split term ${k + 1}: pair S(${k}) with S(${m - 1 - k}).`,
                { n, index: m, k },
            );
            const product = (values[k] ?? 0) * (values[m - 1 - k] ?? 0);
            total += product;
            yield frame(
                4,
                new Map([
                    [k, "active"],
                    [m - 1 - k, "active"],
                ]),
                `Add ${values[k]} * ${values[m - 1 - k]} = ${product}; total = ${total}.`,
                { n, index: m, k, total },
            );
        }
        values[m] = total;
        yield frame(5, new Map([[m, "sorted"]]), `S(${m}) = ${total} Schroder paths.`, {
            n,
            index: m,
            value: total,
        });
    }

    yield frame(6, new Map([[n, "sorted"]]), `Done: S(${n}) = ${values[n]}.`, {
        n,
        value: values[n] ?? 0,
    });
}

const module: AlgorithmModule = {
    id: "schroder-numbers",
    name: "Schroder Numbers",
    category: "dynamic-programming",
    complexity: { time: "O(n^2)", space: "O(n)" },
    defaultInput: { n: 7 },
    visualType: "array",
    run,
    pseudocode: [
        "set S[0] <- 1",
        "for n from 1 to target",
        "  start total <- S[n-1] for the leading-step term",
        "  for k from 0 to n-1",
        "    total <- total + S[k] * S[n-1-k]",
        "  set S[n] <- total",
        "report S[target] as the number of Schroder paths",
    ],
    education: {
        intuition:
            "Look at where a Schroder path first touches the diagonal again. Either it takes one diagonal step, or it makes a nonempty excursion above the diagonal and then returns. The excursion splits into a first part ending one level up and an independent remaining path, which gives the convolution. Summing over the split point produces the recurrence.",
        invariants: [
            "S[k] is final for every k < n before S[n] is computed.",
            "Each convolution term S[k] * S[n-1-k] pairs two independent subpaths.",
            "S[n] counts paths that stay weakly above the diagonal.",
        ],
        correctness:
            "Every Schroder path from (0,0) to (n,n) either is the single diagonal step from (n-1,n-1) or has a first return to the diagonal. Decompose at that first return into an irreducible excursion and a remaining Schroder path. The excursion is a Schroder path one level up with a final step, giving the S(k) * S(n-1-k) split. These cases are disjoint and exhaustive, so the recurrence counts each path exactly once.",
        complexityRationale:
            "Computing S(n) sums n products, so the total work is 1 + 2 + ... + n = O(n^2). The one-dimensional table of final values uses O(n) space.",
        uses: [
            "Counting plane trees with a minimum branching factor",
            "Lattice-path enumeration in combinatorics",
            "Warm-up for convolution recurrences solved by prefix sums",
        ],
        references: [
            "OEIS A006318, Large Schroder numbers",
            "Stanley, Enumerative Combinatorics, Volume 2, Schroder paths",
            "Kreher and Stinson, Combinatorial Algorithms, path counting",
        ],
        workedExample:
            "For n = 3: S(0) = 1, S(1) = 1 + 1 = 2, S(2) = 2 + (1*2 + 2*1) = 6, and S(3) = 6 + (1*6 + 2*2 + 6*1) = 22. These are the 22 Schroder paths from (0,0) to (3,3) above the diagonal.",
    },
};

export default module;
