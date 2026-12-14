/**
 * number-of-ways-to-stay-in-same-place.ts - Count walks that return to 0.
 *
 * At every step a pointer stays, moves one slot left, or moves one slot right,
 * without leaving [0, arrLen). ways[t][p] counts the walks of length t ending
 * at p, so ways[t+1][p] = ways[t][p] + ways[t][p-1] + ways[t][p+1] with the
 * out-of-range terms dropped. The answer is ways[steps][0].
 *
 * Time O(steps * arrLen), space O(steps * arrLen).
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

type Input = { steps?: number; arrLen?: number };

function frame(
    step: number,
    ways: number[][],
    activeStep: number,
    activePos: number,
    arrLen: number,
    description: string,
    line: number,
): VisualFrame {
    const entities: VisualEntity[] = [];
    for (let t = 0; t < ways.length; t += 1) {
        for (let p = 0; p < arrLen; p += 1) {
            const value = ways[t]?.[p] ?? 0;
            entities.push({
                id: `cell-${t}-${p}`,
                type: "cell",
                label: `${value}`,
                value,
                state: (t === activeStep && p === activePos
                    ? "active"
                    : t < activeStep || (t === activeStep && p <= activePos)
                        ? "sorted"
                        : "idle") as EntityState,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: t, col: p, step: t, pos: p, value },
            });
        }
    }
    return {
        stepNumber: step,
        entities,
        edges: [],
        description,
        codeLineNumber: line,
        layout: "grid",
        meta: { rows: ways.length, cols: arrLen, steps: ways.length - 1, arrLen, ways: ways[ways.length - 1]?.[0] ?? 0 },
    };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Input | null) ?? {};
    const steps = Number.isFinite(task.steps)
        ? Math.max(0, Math.min(12, Math.floor(Number(task.steps))))
        : 4;
    const arrLen = Number.isFinite(task.arrLen)
        ? Math.max(1, Math.min(10, Math.floor(Number(task.arrLen))))
        : 3;
    const ways: number[][] = [];
    for (let t = 0; t <= steps; t += 1) ways.push(new Array<number>(arrLen).fill(0));
    ways[0]![0] = 1;
    let step = 0;

    yield frame(step++, ways, 0, 0, arrLen, `Allocate ways[0..${steps}][0..${arrLen - 1}]; ways[0][0] = 1.`, 0);

    for (let t = 0; t < steps; t += 1) {
        yield frame(step++, ways, t, -1, arrLen, `Advance from step ${t} to ${t + 1}.`, 1);
        for (let p = 0; p < arrLen; p += 1) {
            yield frame(step++, ways, t, p, arrLen, `Position p = ${p}: start with the stay move.`, 2);
            ways[t + 1]![p] = ways[t]?.[p] ?? 0;
            yield frame(step++, ways, t + 1, p, arrLen, `ways[${t + 1}][${p}] = ${ways[t + 1]?.[p]} from staying.`, 3);
            const left = p > 0 ? ways[t]?.[p - 1] ?? 0 : 0;
            const right = p + 1 < arrLen ? ways[t]?.[p + 1] ?? 0 : 0;
            ways[t + 1]![p] = (ways[t + 1]?.[p] ?? 0) + left + right;
            yield frame(
                step++,
                ways,
                t + 1,
                p,
                arrLen,
                `Add left ${left} and right ${right}: ways[${t + 1}][${p}] = ${ways[t + 1]?.[p]}.`,
                4,
            );
        }
    }

    yield frame(step, ways, steps, 0, arrLen, `After ${steps} steps there are ${ways[steps]?.[0]} ways to return to 0.`, 5);
}

const module: AlgorithmModule = {
    id: "number-of-ways-to-stay-in-same-place",
    name: "Ways to Stay in the Same Place (Dynamic Programming)",
    category: "dynamic-programming",
    complexity: { time: "O(steps × arrLen)", space: "O(steps × arrLen)" },
    defaultInput: { steps: 4, arrLen: 3 },
    visualType: "grid",
    run,
    pseudocode: [
        "allocate ways[0..steps][0..arrLen-1] and set ways[0][0] to 1",
        "for each step t from 0 to steps-1",
        "  for each position p",
        "    ways[t+1][p] ← ways[t][p] (stay)",
        "    add ways[t][p-1] and ways[t][p+1] when those positions exist",
        "report ways[steps][0] as the number of ways to return to index 0",
    ],
    education: {
        intuition:
            "Track the number of walks ending at every position after each step. A walk ending at p one step later either stayed at p, came from p - 1, or came from p + 1. Summing those three counts extends the whole table one row at a time, and the final answer is the count at position 0.",
        invariants: [
            "ways[0][0] = 1 and every other entry of row 0 is 0.",
            "Row t holds the number of walks of length t ending at each position.",
            "Every entry is a nonnegative integer, and positions outside the array are never counted.",
        ],
        correctness:
            "Every walk of length t + 1 ending at p has a unique last move: stay, from the left, or from the right. These cases are disjoint and cover all walks, so the count for p is the sum of the three predecessor counts. Induction on t shows each row is correct, and the base row is correct by definition. Hence ways[steps][0] counts exactly the walks that return to 0.",
        complexityRationale:
            "There are steps rows and arrLen positions, and each is filled with constant work, so time and space are both O(steps × arrLen). Space can be reduced to O(arrLen) by keeping only two rows.",
        uses: [
            "Counting bounded lattice walks and random-walk return paths",
            "Modeling a cursor or token that can stay, move left, or move right",
            "A clear example of rolling-row dynamic programming",
        ],
        references: [
            "Cormen, Leiserson, Rivest, and Stein, Introduction to Algorithms, Chapter 15",
            "Graham, Knuth, and Patashnik, Concrete Mathematics, lattice paths",
        ],
        workedExample:
            "With steps = 4 and arrLen = 3 the rows are [1,0,0], [1,1,0], [2,2,1], [4,5,3], and [9,12,8]. The last row's first entry is 9, the number of walks of length 4 that end at index 0.",
    },
};

export default module;
