/**
 * van-der-waerden-number.ts - Find the smallest N forcing a monochromatic
 * arithmetic progression of length k under any r-coloring of {1, ..., N}.
 *
 * The search colors positions one at a time and prunes as soon as a color
 * completes a monochromatic progression ending at the current position. If a
 * coloring of {1, ..., N} exists the search moves to N + 1; the first N with no
 * coloring is the van der Waerden number W(k, r) = 9 for k = 3, r = 2.
 *
 *   Time:  O(r^N) in the worst case, with heavy pruning
 *   Space: O(N) for the coloring and the recursion
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

function cell(
    row: number,
    col: number,
    label: string,
    value: number,
    state: EntityState = "idle",
): VisualEntity {
    return {
        id: `cell-${row}-${col}`,
        type: "cell" as const,
        label,
        value,
        state,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { row, col },
    };
}

function colorState(color: number): EntityState {
    if (color === 0) return "idle";
    if (color === 1) return "sorted";
    if (color === 2) return "active";
    return "comparing";
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { k?: number; colors?: number } | null) ?? {};
    const k = Math.max(2, Math.min(4, typeof task.k === "number" ? Math.trunc(task.k) : 3));
    const colors = Math.max(
        2,
        Math.min(3, typeof task.colors === "number" ? Math.trunc(task.colors) : 2),
    );
    const maxN = 25;
    const budget = 200000;

    let step = 0;
    let nodes = 0;
    let aborted = false;
    let n = 1;
    let coloring: number[] = [];
    let W = 0;
    let certificate: number[] = [];

    const frame = (
        description: string,
        codeLineNumber: number,
        meta: VisualFrame["meta"] = {},
    ): VisualFrame => {
        const entities: VisualEntity[] = coloring.map((color, index) =>
            cell(0, index, `${index + 1}`, color, colorState(color)),
        );
        entities.push(cell(1, 0, `N=${n}`, n, "highlight"));
        entities.push(cell(1, 1, `nodes=${nodes}`, nodes, "idle"));
        return {
            stepNumber: step,
            entities,
            edges: [],
            description,
            codeLineNumber,
            layout: "grid",
            meta: { k, colors, n, coloring: coloring.slice(), W, nodes, aborted, ...meta },
        };
    };

    const completesProgression = (position: number): boolean => {
        const color = coloring[position];
        for (let gap = 1; position - (k - 1) * gap >= 0; gap += 1) {
            let same = true;
            for (let t = 1; t < k; t += 1) {
                if (coloring[position - t * gap] !== color) {
                    same = false;
                    break;
                }
            }
            if (same) return true;
        }
        return false;
    };

    function* search(position: number): Generator<VisualFrame, boolean, unknown> {
        if (position === n) return true;
        for (let color = 1; color <= colors; color += 1) {
            if (nodes >= budget) {
                aborted = true;
                return false;
            }
            nodes += 1;
            coloring[position] = color;
            yield frame(`Try color ${color} at position ${position + 1}.`, 3);
            step += 1;

            if (completesProgression(position)) {
                yield frame(
                    `Position ${position + 1} closes a monochromatic progression, so undo it.`,
                    4,
                );
                step += 1;
                coloring[position] = 0;
                continue;
            }

            if (yield* search(position + 1)) return true;
            if (aborted) return false;
            coloring[position] = 0;
            yield frame(`No completion under position ${position + 1}; backtrack.`, 4);
            step += 1;
        }
        return false;
    }

    yield frame(
        `Find the smallest N such that every ${colors}-coloring of 1..N has a monochromatic progression of length ${k}.`,
        0,
    );
    step += 1;
    yield frame("Start with N = 1.", 1);
    step += 1;

    for (n = 1; n <= maxN; n += 1) {
        coloring = new Array<number>(n).fill(0);
        yield frame(`Try to color the numbers 1 through ${n}.`, 2);
        step += 1;

        const found = yield* search(0);
        if (aborted) break;

        if (found) {
            certificate = coloring.slice();
            yield frame(`A valid coloring of 1..${n} exists, so increase N.`, 5);
            step += 1;
        } else {
            W = n;
            yield frame(
                `No coloring of 1..${n} avoids a monochromatic progression, so W = ${n}.`,
                6,
            );
            step += 1;
            break;
        }
    }

    if (aborted) {
        yield frame(
            `Search budget exhausted after ${nodes} assignments; the best proven bound is ${n}.`,
            7,
            {
                aborted: true,
            },
        );
    } else if (W === 0) {
        yield frame(
            `Done: no N up to ${maxN} forces a progression, so W(${k}, ${colors}) is not determined here.`,
            7,
            {
                undetermined: true,
            },
        );
    } else {
        yield frame(`Done: W(${k}, ${colors}) = ${W}.`, 7, { certificate });
    }
}

const module: AlgorithmModule = {
    id: "van-der-waerden-number",
    name: "Van der Waerden Number",
    category: "math",
    complexity: { time: "O(r^N)", space: "O(N)" },
    defaultInput: { k: 3, colors: 2 },
    visualType: "grid",
    run,
    pseudocode: [
        "fix the progression length k and the number of colors r",
        "start with N = 1",
        "try to color the numbers 1 through N without a monochromatic progression",
        "assign a color to the next uncolored number",
        "if this completes a monochromatic progression, undo the color and try another",
        "if some coloring of 1..N exists, increase N and repeat",
        "if no coloring of 1..N exists, then W(k, r) = N",
        "done: report W(k, r)",
    ],
    education: {
        intuition:
            "Van der Waerden's theorem says that no matter how you paint the integers with finitely many colors, some color contains arithmetic progressions of every length. The number W(k, r) measures how far you must go before a progression of length k is unavoidable. The search tries to delay the inevitable: it looks for a coloring of 1..N with no monochromatic progression, and the first N where that becomes impossible is the answer.",
        invariants: [
            "Every fully assigned prefix kept so far is free of a monochromatic progression.",
            "The pruning test only rejects a color when a progression ending at the current position is complete, which can never become valid later.",
            "If a coloring of 1..N exists, then one exists for every smaller length by restriction.",
        ],
        correctness:
            "The backtracking search explores every r-coloring of 1..N unless it prunes one, and a pruned branch already contains a monochromatic progression that extending it cannot remove. Therefore the search returns a coloring exactly when a valid one exists. Scanning N upward, the first N with no valid coloring is by definition the smallest length that forces a progression, which is W(k, r).",
        complexityRationale:
            "There are r^N colorings to consider in the worst case, and pruning only removes branches, so the search is exponential in N with a factor O(k) per assignment for the progression test. The coloring and recursion depth are O(N).",
        uses: [
            "Extremal combinatorics and Ramsey-type bounds",
            "Benchmarking constraint search with symmetry-heavy pruning",
            "Teaching backtracking with a mathematically meaningful cutoff",
        ],
        references: [
            "van der Waerden, Beweis einer Baudetschen Vermutung, Nieuw Archief voor Wiskunde 15 (1927)",
            "Chvatal, Some unknown van der Waerden numbers, in Combinatorial Structures and their Applications, 1970",
            "Landman and Robertson, Ramsey Theory on the Integers, American Mathematical Society",
        ],
        workedExample:
            "For k = 3 and r = 2, the coloring 0 0 1 0 1 1 0 1 of 1..8 has no monochromatic three-term progression. Any 2-coloring of 1..9 does, for example because the first five numbers already force it, so W(3, 2) = 9.",
    },
};

export default module;
