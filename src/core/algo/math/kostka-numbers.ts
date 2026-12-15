/**
 * kostka-numbers.ts - Count semistandard Young tableaux with a dynamic program.
 *
 * The Kostka number K(lambda, mu) counts the ways to fill the shape lambda
 * with mu_1 ones, mu_2 twos, and so on, so that rows weakly increase and
 * columns strictly increase. Filling values in order, the cells holding values
 * at most v always form a subpartition of lambda, and each new value adds a
 * horizontal strip. The program counts paths through those subpartitions.
 *
 *   Time:  O(k * s^2) for k values and s subpartitions
 *   Space: O(s) for the count table
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const DEFAULT_SHAPE = [3, 2];
const DEFAULT_CONTENT = [2, 2, 1];

function sizeOf(partition: number[]): number {
    return partition.reduce((total, part) => total + part, 0);
}

function subpartitions(shape: number[]): number[][] {
    const out: number[][] = [];
    const current: number[] = [];
    const walk = (index: number, previous: number): void => {
        if (index === shape.length) {
            out.push(current.slice());
            return;
        }
        const upper = Math.min(previous, shape[index] ?? 0);
        for (let value = upper; value >= 0; value -= 1) {
            current.push(value);
            walk(index + 1, value);
            current.pop();
        }
    };
    walk(0, Number.MAX_SAFE_INTEGER);
    return out;
}

function isHorizontalStrip(larger: number[], smaller: number[]): boolean {
    for (let row = 0; row < larger.length; row += 1) {
        if ((smaller[row] ?? 0) > (larger[row] ?? 0)) return false;
        if (row > 0 && (larger[row] ?? 0) > (smaller[row - 1] ?? 0)) return false;
    }
    return true;
}

function clean(raw: unknown, fallback: number[]): number[] {
    if (!Array.isArray(raw)) return fallback.slice();
    const parts = raw
        .map((value) => Math.trunc(Number(value)))
        .filter((value) => Number.isFinite(value) && value > 0);
    parts.sort((a, b) => b - a);
    return parts.length > 0 ? parts : fallback.slice();
}

function cell(row: number, col: number, label: string, state: EntityState): VisualEntity {
    return {
        id: `cell-${row}-${col}`,
        type: "cell",
        label,
        value: label,
        state,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { row, col },
    };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { shape?: unknown; content?: unknown } | null) ?? {};
    let shape = clean(task.shape, DEFAULT_SHAPE);
    let content = clean(task.content, DEFAULT_CONTENT);
    if (sizeOf(shape) !== sizeOf(content) || sizeOf(shape) > 12 || shape.length > 5 || content.length > 8) {
        shape = DEFAULT_SHAPE.slice();
        content = DEFAULT_CONTENT.slice();
    }

    const states = subpartitions(shape);
    const zero = new Array<number>(shape.length).fill(0);
    let dp = new Map<string, number>([[zero.join(","), 1]]);
    let value = 0;
    let larger: number[] = zero.slice();
    let smaller: number[] = zero.slice();
    let ways = 1;
    let step = 0;

    const frame = (description: string, line: number, extra: VisualFrame["meta"] = {}): VisualFrame => {
        const entities: VisualEntity[] = [];
        for (let row = 0; row < shape.length; row += 1) {
            for (let col = 0; col < (shape[row] ?? 0); col += 1) {
                const inSmaller = col < (smaller[row] ?? 0);
                const inStrip = !inSmaller && col < (larger[row] ?? 0);
                const state: EntityState = inStrip ? "active" : inSmaller ? "sorted" : "idle";
                entities.push(cell(row, col, inStrip ? "new" : inSmaller ? "filled" : "", state));
            }
        }
        entities.push(cell(shape.length, 0, `value ${value}`, "highlight"));
        entities.push(cell(shape.length, 1, `ways ${ways}`, "comparing"));
        return {
            stepNumber: step,
            entities,
            edges: [],
            description,
            codeLineNumber: line,
            layout: "grid",
            meta: {
                shape: shape.slice(),
                content: content.slice(),
                value,
                from: larger.join(","),
                to: smaller.join(","),
                ways,
                table: Object.fromEntries(dp),
                ...extra,
            },
        };
    };

    yield frame(`List the ${states.length} subpartitions of the shape ${shape.join("+")}.`, 0);
    step += 1;
    yield frame("Start with one way to have no cells filled.", 1);
    step += 1;

    for (value = 1; value <= content.length; value += 1) {
        const multiplicity = content[value - 1] ?? 0;
        const next = new Map<string, number>();
        yield frame(`Place ${multiplicity} cell(s) holding value ${value}.`, 2);
        step += 1;

        for (const [key, count] of dp) {
            const from = key.split(",").map(Number);
            larger = from;
            smaller = from;
            ways = count;
            yield frame(`From subpartition ${key} with ${count} way(s).`, 3);
            step += 1;

            for (const to of states) {
                if (sizeOf(to) - sizeOf(from) !== multiplicity) continue;
                if (!isHorizontalStrip(to, from)) continue;
                larger = to;
                smaller = from;
                const sum = (next.get(to.join(",")) ?? 0) + count;
                next.set(to.join(","), sum);
                ways = sum;
                yield frame(`Add a horizontal strip to reach ${to.join(",")}, now ${sum} way(s).`, 4);
                step += 1;
            }
        }

        dp = next;
        larger = shape;
        smaller = shape;
        ways = dp.get(shape.join(",")) ?? 0;
        yield frame(`Add the new counts into the table for value ${value}.`, 5);
        step += 1;
        yield frame(`Replace the table: ${dp.size} reachable subpartition(s).`, 6);
        step += 1;
    }

    yield frame(`Done: K(${shape.join("+")}, ${content.join("+")}) = ${dp.get(shape.join(",")) ?? 0}.`, 7, {
        result: dp.get(shape.join(",")) ?? 0,
    });
}

const module: AlgorithmModule = {
    id: "kostka-numbers",
    name: "Kostka Numbers",
    category: "math",
    complexity: { time: "O(k * s^2)", space: "O(s)" },
    defaultInput: { shape: [3, 2], content: [2, 2, 1] },
    visualType: "grid",
    run,
    pseudocode: [
        "list every subpartition of the shape",
        "start with one way for the empty subpartition",
        "for each value in the content",
        "for each reachable subpartition",
        "choose a smaller subpartition differing by a horizontal strip",
        "add the ways of the larger one to the smaller one",
        "replace the table with the new counts",
        "done: the count for the full shape is the Kostka number",
    ],
    education: {
        intuition:
            "A semistandard tableau is built value by value. After placing every 1, the filled cells form a subpartition of the target shape; after placing the 1s and 2s they form a larger subpartition, and the new cells form a horizontal strip, meaning at most one new cell per column. Counting these chains of subpartitions is much easier than filling cells one at a time.",
        invariants: [
            "Every table entry counts chains that end at one subpartition.",
            "Consecutive subpartitions differ by exactly the multiplicity of the current value.",
            "The difference of consecutive subpartitions is always a horizontal strip.",
        ],
        correctness:
            "Each semistandard tableau maps to exactly one chain: the subpartition after value v is the set of cells holding values at most v. Rows weakly increasing and columns strictly increasing are exactly the statement that each difference is a horizontal strip. Conversely every strip chain rebuilds a unique tableau by writing v in the new cells of stage v. The dynamic program sums over all such chains, so its entry for the full shape equals K(lambda, mu).",
        complexityRationale:
            "Let s be the number of subpartitions of the shape and k the number of distinct values. Each value scans at most s reachable states and compares each against s states, so one stage costs O(s^2) and all stages cost O(k s^2). Only two tables of size s are alive at once, giving O(s) space in addition to the stored states.",
        uses: [
            "Representation theory of symmetric groups and Schur functions",
            "Counting contingency tables with fixed margins",
            "Testing combinatorial identities against brute force",
        ],
        references: [
            "Stanley, R. P. Enumerative Combinatorics, Vol. 2, Cambridge University Press, 1999",
            "Fulton, W. Young Tableaux, Cambridge University Press, 1997",
            "Macdonald, I. G. Symmetric Functions and Hall Polynomials, Oxford, 1995",
        ],
        workedExample:
            "For shape 3+2 and content 2+2+1 there are two tableaux: the first row 1 1 2 over the second row 2 3, and the first row 1 1 3 over the second row 2 2. Both rows weakly increase, both columns strictly increase, and each uses two 1s, two 2s, and one 3, so K(3+2, 2+2+1) = 2.",
    },
};

export default module;
