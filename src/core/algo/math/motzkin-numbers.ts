/**
 * motzkin-numbers.ts - Motzkin Numbers via the Motzkin Triangle.
 *
 * M(n) counts lattice paths from (0,0) to (n,0) that use steps (1,1), (1,-1),
 * and (1,0) and never dip below height zero. The triangle T[n][k] counts such
 * paths of length n ending at height k, with
 *   T[n][k] = T[n-1][k-1] + T[n-1][k] + T[n-1][k+1],
 * and the Motzkin number is the height-zero entry M(n) = T[n][0].
 *
 *   Time:  O(n^2)
 *   Space: O(n^2)
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

function table(
    n: number,
    values: number[][],
    row: number,
    col: number,
    done: boolean,
): VisualEntity[] {
    const cells: VisualEntity[] = [];
    for (let i = 0; i <= n; i += 1) {
        for (let j = 0; j <= n; j += 1) {
            let state: EntityState = "idle";
            if (i === row && j === col) state = "comparing";
            else if (done && j <= i) state = "sorted";
            else if (j <= i && values[i]![j]! > 0) state = "visited";
            cells.push({
                id: `cell-${i}-${j}`,
                type: "cell" as const,
                label: j <= i ? `${values[i]![j]}` : "",
                value: j <= i ? values[i]![j]! : 0,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: i, col: j },
            });
        }
    }
    return cells;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { n?: number } | null) ?? {};
    const n = typeof task.n === "number" ? Math.max(0, Math.min(20, Math.trunc(task.n))) : 10;

    const t: number[][] = Array.from({ length: n + 1 }, () => new Array(n + 1).fill(0));
    t[0]![0] = 1;
    const motzkin: number[] = [1];
    let step = 0;

    yield {
        stepNumber: step,
        entities: table(n, t, 0, 0, false),
        edges: [],
        description: `Seed the Motzkin triangle with T(0,0) = 1; the first Motzkin number is 1.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { n, i: 0, k: 0, value: 1, motzkin: motzkin.slice() },
    };
    step += 1;

    for (let i = 1; i <= n; i += 1) {
        yield {
            stepNumber: step,
            entities: table(n, t, i, -1, false),
            edges: [],
            description: `Row ${i}: fill heights 0 through ${i} from the previous row.`,
            codeLineNumber: 1,
            layout: "grid",
            meta: { n, i, motzkin: motzkin.slice() },
        };
        step += 1;

        for (let k = 0; k <= i; k += 1) {
            const fromUp = k > 0 ? t[i - 1]![k - 1]! : 0;
            const fromFlat = t[i - 1]![k]!;
            const fromDown = t[i - 1]![k + 1] ?? 0;
            t[i]![k] = fromUp + fromFlat + fromDown;
            yield {
                stepNumber: step,
                entities: table(n, t, i, k, false),
                edges: [],
                description: `T(${i},${k}) = ${fromUp} + ${fromFlat} + ${fromDown} = ${t[i]![k]}.`,
                codeLineNumber: 2,
                layout: "grid",
                meta: { n, i, k, value: t[i]![k]!, motzkin: motzkin.slice() },
            };
            step += 1;
        }

        motzkin.push(t[i]![0]!);
        yield {
            stepNumber: step,
            entities: table(n, t, i, 0, false),
            edges: [],
            description: `Motzkin number M(${i}) = T(${i},0) = ${t[i]![0]}.`,
            codeLineNumber: 3,
            layout: "grid",
            meta: { n, i, value: t[i]![0]!, motzkin: motzkin.slice() },
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: table(n, t, -1, -1, true),
        edges: [],
        description: `Done: M(0..${n}) = [${motzkin.join(", ")}].`,
        codeLineNumber: 4,
        layout: "grid",
        meta: { n, motzkin: motzkin.slice() },
    };
}

const module: AlgorithmModule = {
    id: "motzkin-numbers",
    name: "Motzkin Numbers",
    category: "math",
    complexity: { time: "O(n^2)", space: "O(n^2)" },
    defaultInput: { n: 10 },
    visualType: "grid",
    run,
    pseudocode: [
        "create the triangle T and set T[0][0] = 1",
        "for length i = 1 to n:",
        "T[i][k] = T[i-1][k-1] + T[i-1][k] + T[i-1][k+1] for every height k",
        "the Motzkin number M(i) is the height-zero entry T[i][0]",
        "done: list M(0) through M(n)",
    ],
    education: {
        intuition:
            "A Motzkin path takes flat, up, and down steps without ever going below the ground. Grouping paths by their current height gives a triangle: a path of length i at height k must have come from height k-1, k, or k+1 one step earlier. The first column of the triangle therefore counts the paths that return to the ground.",
        invariants: [
            "T(i,k) is zero for k > i, since a path cannot rise faster than one per step.",
            "Every entry is the sum of the three entries above it, clipped at the row boundary.",
            "The first column equals the Motzkin number for that length.",
        ],
        correctness:
            "Each Motzkin path of length i ending at height k has a unique last step, which is flat, up, or down, and removing it leaves a valid path of length i-1 ending at k, k-1, or k+1 respectively. The three cases are disjoint and exhaustive, so the recurrence counts every path exactly once. Induction on i therefore gives the correct triangle, and reading column zero gives the Motzkin numbers.",
        complexityRationale:
            "The triangle has about n^2/2 entries and each is computed with three lookups and two additions, so the time is O(n^2). Keeping the full triangle for display costs O(n^2) space, though only the previous row is needed for the numbers themselves.",
        uses: [
            "Counting unary-binary trees and other combinatorial structures",
            "Counting paths with level steps in probability models",
            "Teaching constrained lattice-path dynamic programming",
        ],
        references: [
            "Motzkin, Relations Between Hypersurface Cross Ratios and a Combinatorial Formula, 1948",
            "Stanley, Enumerative Combinatorics, Volume 2, Exercise 6.36",
        ],
        workedExample:
            "For n = 4 the triangle's first column is 1, 1, 2, 4, 9. The nine paths of length four include the all-flat path, and eight others that climb and return without ever going negative.",
    },
};

export default module;
