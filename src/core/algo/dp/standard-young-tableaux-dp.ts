/**
 * standard-young-tableaux-dp.ts - Counting standard Young tableaux.
 *
 * A standard Young tableau fills a partition shape with 1..n so rows and
 * columns increase. Reading the cells 1, 2, ..., n builds the shape one
 * removable corner at a time. If f(mu) is the number of tableaux of
 * sub-shape mu, then
 *
 *   f(empty) = 1
 *   f(mu)    = sum over removable corners c of f(mu - c)
 *
 * Processing sub-shapes by increasing cell count makes every predecessor
 * final. The answer f(lambda) equals n! divided by the product of the hook
 * lengths, which gives an independent check.
 *
 * Time O(#sub-shapes * rows), space O(#sub-shapes).
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface Input {
    shape?: number[];
}

function subpartitions(lambda: number[]): number[][] {
    const out: number[][] = [];
    const walk = (row: number, ceiling: number, current: number[]): void => {
        if (row === lambda.length) {
            out.push([...current]);
            return;
        }
        const limit = Math.min(ceiling, lambda[row] ?? 0);
        for (let value = limit; value >= 0; value -= 1) {
            current.push(value);
            walk(row + 1, value, current);
            current.pop();
        }
    };
    walk(0, lambda[0] ?? 0, []);
    return out;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Input | null) ?? {};
    const raw = task.shape ?? [4, 3, 2, 1];
    const lambda: number[] = [];
    let ceiling = 6;
    for (const value of raw) {
        const numeric = Number(value);
        const v = Number.isFinite(numeric)
            ? Math.max(0, Math.min(ceiling, Math.floor(numeric)))
            : 0;
        lambda.push(v);
        ceiling = v;
        if (lambda.length >= 5) break;
    }
    while (lambda.length > 0 && (lambda[lambda.length - 1] ?? 0) === 0) lambda.pop();

    const shapes = subpartitions(lambda).sort((a, b) => {
        const sa = a.reduce((s, v) => s + v, 0);
        const sb = b.reduce((s, v) => s + v, 0);
        return sa === sb ? a.join(",").localeCompare(b.join(",")) : sa - sb;
    });

    const count = new Map<string, number>();
    let step = 0;
    const cells = (
        mu: number[],
        corner: [number, number] | null,
        final: boolean,
    ): VisualEntity[] => {
        const out: VisualEntity[] = [];
        for (let row = 0; row < lambda.length; row += 1) {
            for (let col = 0; col < (lambda[row] ?? 0); col += 1) {
                let state: EntityState = "idle";
                if (final) state = col < (mu[row] ?? 0) ? "sorted" : "idle";
                else if (corner && corner[0] === row && corner[1] === col) state = "comparing";
                else if (col < (mu[row] ?? 0)) state = "active";
                out.push({
                    id: `cell-${row}-${col}`,
                    type: "cell" as const,
                    label: "",
                    value: row * 10 + col,
                    state,
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: { row, col },
                });
            }
        }
        return out;
    };
    const snapshot = (
        line: number,
        description: string,
        mu: number[],
        corner: [number, number] | null,
        meta: Record<string, number | string>,
    ): VisualFrame => ({
        stepNumber: step++,
        entities: cells(mu, corner, false),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "grid",
        meta: { shape: mu.join(","), ...meta },
    });

    const empty = new Array<number>(lambda.length).fill(0);
    yield snapshot(
        0,
        `Target diagram ${lambda.join("+")} with ${lambda.reduce((s, v) => s + v, 0)} cells.`,
        empty,
        null,
        { count: 0 },
    );
    count.set(empty.join(","), 1);

    let previousSize = 0;
    for (const mu of shapes) {
        const size = mu.reduce((s, v) => s + v, 0);
        if (size !== previousSize) {
            yield snapshot(1, `${size} cells: process every sub-shape of this size.`, mu, null, {
                size,
            });
            previousSize = size;
        }
        if (size === 0) continue;

        yield snapshot(
            2,
            `Shape ${mu.join(",")} has ${size} cells; find its removable corners.`,
            mu,
            null,
            { size },
        );
        let total = 0;
        for (let row = 0; row < mu.length; row += 1) {
            const length = mu[row] ?? 0;
            const below = mu[row + 1] ?? 0;
            if (length === 0 || length === below) continue;
            const smaller = [...mu];
            smaller[row] = length - 1;
            const contribution = count.get(smaller.join(",")) ?? 0;
            total += contribution;
            yield snapshot(
                3,
                `Remove corner (${row},${length - 1}) -> ${contribution} tableaux.`,
                mu,
                [row, length - 1],
                {
                    size,
                    contribution,
                    total,
                },
            );
        }
        count.set(mu.join(","), total);
        yield snapshot(4, `f(${mu.join(",")}) = ${total} tableaux.`, mu, null, {
            size,
            count: total,
        });
    }

    const answer = count.get(lambda.join(",")) ?? 0;
    yield {
        stepNumber: step,
        entities: cells(lambda, null, true),
        edges: [],
        description: `There are ${answer} standard Young tableaux of shape ${lambda.join("+")}.`,
        codeLineNumber: 5,
        layout: "grid",
        meta: { shape: lambda.join(","), answer },
    };
}

const module: AlgorithmModule = {
    id: "standard-young-tableaux-dp",
    name: "Standard Young Tableaux (DP)",
    category: "dynamic-programming",
    complexity: { time: "O(#sub-shapes · rows)", space: "O(#sub-shapes)" },
    defaultInput: { shape: [4, 3, 2, 1] },
    visualType: "grid",
    run,
    pseudocode: [
        "set up the target Young diagram and the empty sub-shape with count one",
        "process sub-shapes in increasing number of cells",
        "for a sub-shape, list its removable corner cells",
        "each corner leads to a smaller sub-shape already counted",
        "add those counts to get the number of tableaux of this shape",
        "report the count for the full diagram as the number of standard tableaux",
    ],
    education: {
        intuition:
            "Filling a Young diagram with 1..n in increasing rows and columns is the same as growing the shape one cell at a time: the cell holding k must be a removable corner of the shape formed by cells 1..k. Therefore the number of tableaux of a shape is the sum, over its removable corners, of the number of tableaux of the shape with that corner deleted. Memoizing over all sub-shapes turns an exponential enumeration into a polynomial DP on Young's lattice.",
        invariants: [
            "f(mu) is the number of standard tableaux of sub-shape mu.",
            "The empty shape has exactly one tableau.",
            "A corner is removable only when its row is longer than the row below.",
            "Every sub-shape is processed after all shapes obtained by removing a corner.",
        ],
        correctness:
            "In any standard tableau of shape mu, the cell containing the largest entry must lie at a removable corner, since no cell below or to its right can hold a larger number. Deleting that corner leaves a standard tableau of the smaller shape, and every tableau of the smaller shape extends uniquely by placing the largest entry in the deleted corner. These cases are disjoint and exhaustive, giving the recurrence; induction on the number of cells proves it computes the exact count.",
        complexityRationale:
            "There is one state per sub-shape contained in the target diagram, and each state scans at most as many rows as the shape has. Lookup of predecessor counts is constant time via a map, so the total is O(#sub-shapes * rows) time and O(#sub-shapes) space.",
        uses: [
            "Representation theory of the symmetric group",
            "Enumerating linear extensions of a two-dimensional poset",
            "Teaching dynamic programming over a lattice of combinatorial objects",
        ],
        references: [
            "Frame, Robinson, and Thrall, The hook graphs of the symmetric group, Canadian Journal of Mathematics, 1954",
            "Stanley, Enumerative Combinatorics, Volume 2, Chapter 7",
            "Sagan, The Symmetric Group: Representations, Combinatorial Algorithms, and Symmetric Functions",
        ],
        workedExample:
            "For the staircase shape (2,1) there are two tableaux: 1 2 / 3 and 1 3 / 2. The DP removes the corner (0,1) or (1,0), adding f(1,1) = 1 and f(2) = 1. The hook-length formula agrees: 3! / (3 * 1 * 1) = 2.",
    },
};

export default module;
