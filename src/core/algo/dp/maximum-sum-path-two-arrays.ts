/**
 * maximum-sum-path-two-arrays.ts - Maximum sum path in two arrays
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Two sorted arrays a and b are given. A path starts at index 0 of either
 * array, moves only to the right inside the current array, and may switch to
 * the other array at a value common to both. The value at a switch is counted
 * once. The goal is the largest possible total.
 *
 * The two-pointer scan keeps a running sum for each array. When the current
 * values match, the better running sum is added together with the shared
 * value, and both running sums reset.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n + m)
 *   Space: O(n + m) for the displayed table
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Row 0 shows a, row 1 shows b.
 *   - The two current elements are YELLOW (comparing).
 *   - A shared element is PINK (highlight) and then GREEN (sorted).
 *   - Consumed elements fade to the idle state.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The scan never moves both pointers except at a shared value.
 *   - Resetting the sums at a switch prevents counting a prefix twice.
 *   - The answer equals the best of all switch choices.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

function makeCells(
    a: number[],
    b: number[],
    i: number,
    j: number,
    common: Set<number>,
    states: Map<string, EntityState> = new Map(),
): VisualEntity[] {
    const cells: VisualEntity[] = [];
    const width = Math.max(a.length, b.length);
    const rows = [a, b];
    for (let row = 0; row < 2; row += 1) {
        const values = rows[row] ?? [];
        for (let col = 0; col < width; col += 1) {
            const value = values[col];
            if (value === undefined) continue;
            const pointer = row === 0 ? i : j;
            let state: EntityState = states.get(`${row},${col}`) ?? "idle";
            if (state === "idle") {
                if (col < pointer) state = "visited";
                else if (col === pointer) state = common.has(value) ? "highlight" : "comparing";
            }
            cells.push({
                id: `cell-${row}-${col}`,
                type: "cell",
                label: String(value),
                value,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row, col, value },
            });
        }
    }
    return cells;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { a?: number[]; b?: number[] } | null) ?? {};
    const a = [...(Array.isArray(task.a) ? task.a : [2, 4, 5, 8, 10])].slice(0, 200);
    const b = [...(Array.isArray(task.b) ? task.b : [4, 6, 8, 9])].slice(0, 200);
    const common = new Set(a.filter((value) => b.includes(value)));

    let i = 0;
    let j = 0;
    let sumA = 0;
    let sumB = 0;
    let answer = 0;
    let step = 0;

    const frame = (
        description: string,
        line: number,
        states: Map<string, EntityState>,
        meta: Record<string, number | string | boolean>,
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeCells(a, b, i, j, common, states),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "grid",
        meta: { i, j, sumA, sumB, answer, ...meta },
    });

    yield frame("Set up both pointers and running sums.", 0, new Map(), {});

    while (i < a.length && j < b.length) {
        const av = a[i] as number;
        const bv = b[j] as number;
        yield frame(`Compare a[${i}] = ${av} with b[${j}] = ${bv}.`, 1, new Map(), {});
        if (av < bv) {
            sumA += av;
            i += 1;
            yield frame(
                `a[${i - 1}] is smaller, so add it to sumA = ${sumA}.`,
                2,
                new Map([[`0,${i - 1}`, "visited"]]),
                {},
            );
        } else if (av > bv) {
            sumB += bv;
            j += 1;
            yield frame(
                `b[${j - 1}] is smaller, so add it to sumB = ${sumB}.`,
                3,
                new Map([[`1,${j - 1}`, "visited"]]),
                {},
            );
        } else {
            answer += Math.max(sumA, sumB) + av;
            yield frame(
                `Shared value ${av}: answer += max(${sumA}, ${sumB}) + ${av} = ${answer}.`,
                4,
                new Map([
                    [`0,${i}`, "sorted"],
                    [`1,${j}`, "sorted"],
                ]),
                { shared: av },
            );
            sumA = 0;
            sumB = 0;
            i += 1;
            j += 1;
        }
    }

    while (i < a.length) {
        sumA += a[i] as number;
        i += 1;
    }
    yield frame(
        i < a.length ? "Continue through a." : `No elements remain in a; sumA = ${sumA}.`,
        5,
        new Map(),
        {},
    );

    while (j < b.length) {
        sumB += b[j] as number;
        j += 1;
    }
    yield frame(
        j < b.length ? "Continue through b." : `No elements remain in b; sumB = ${sumB}.`,
        6,
        new Map(),
        {},
    );

    answer += Math.max(sumA, sumB);
    yield frame(`Answer = ${answer} from the best switch choices.`, 7, new Map(), {});

    if (a.length === 0 && b.length === 0) {
        yield frame("Both arrays are empty, so the best path sum is 0.", 7, new Map(), {
            answer: 0,
        });
    }
}

const module: AlgorithmModule = {
    id: "maximum-sum-path-two-arrays",
    name: "Maximum Sum Path in Two Arrays",
    category: "dynamic-programming",
    complexity: { time: "O(n + m)", space: "O(n + m)" },
    defaultInput: { a: [2, 4, 5, 8, 10], b: [4, 6, 8, 9] },
    visualType: "grid",
    run,
    pseudocode: [
        "set up pointers i <- 0, j <- 0, sums sumA <- 0, sumB <- 0, answer <- 0",
        "while both arrays have elements",
        "if a[i] < b[j]: sumA <- sumA + a[i]; i <- i + 1",
        "else if a[i] > b[j]: sumB <- sumB + b[j]; j <- j + 1",
        "else: answer <- answer + max(sumA, sumB) + a[i]; reset sums; i++; j++",
        "add the remaining elements of a to sumA",
        "add the remaining elements of b to sumB",
        "answer <- answer + max(sumA, sumB)",
    ],
    education: {
        intuition:
            "Think of the two sorted arrays as two parallel roads with a few shared intersections. You drive right along one road, and at a shared value you may switch roads. Because everything to the left of a shared value is behind you, the best total up to that point is the larger of the two running sums, and the shared value itself is counted once.",
        invariants: [
            "sumA and sumB contain the totals since the last switch, one per array.",
            "All elements before i in a and before j in b have been accounted for.",
            "The answer already includes every shared value that has been passed.",
        ],
        correctness:
            "Between two consecutive shared values the path must stay in one array, so the best contribution of that stretch is whichever array sum is larger. At a shared value both stretches end at the same element, which is counted once, and the choice of which stretch was better is independent of the future. Greedily taking the maximum at each shared value is therefore optimal by induction over the shared values.",
        complexityRationale:
            "Each pointer moves forward only, so the while loops touch every element once for O(n + m) time. The displayed table stores O(n + m) cells.",
        uses: [
            "Merging two sorted streams with a shared cost",
            "Selecting the better of two data sources at common checkpoints",
            "A two-pointer warm-up for interval and segment problems",
        ],
        references: [
            "Cormen et al., Introduction to Algorithms, two-pointer techniques",
            "GeeksforGeeks, Maximum sum path in two arrays",
        ],
        workedExample:
            "With a = [2,4,5,8,10] and b = [4,6,8,9], the shared values are 4 and 8. The best path is 2 + 4 from a, then 6 + 8 from b, then 10 from a, for a total of 30.",
    },
};

export default module;
