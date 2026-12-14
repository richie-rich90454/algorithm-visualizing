/**
 * inventory-sequence.ts - The self-referential inventory sequence.
 *
 * Each round lists how many times 0, 1, 2, ... have appeared so far and
 * appends those counts. The round stops as soon as a count is zero, then the
 * next round starts again from 0. The sequence therefore describes its own
 * contents.
 *
 *   Time:  O(k^2) for k appended terms with a count array
 *   Space: O(k) for the sequence and the counts
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const ROW_WIDTH = 12;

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
    const task = (input as { terms?: number } | null) ?? {};
    const requested = typeof task.terms === "number" && Number.isFinite(task.terms) ? Math.trunc(task.terms) : 24;
    const terms = Math.max(1, Math.min(200, requested));
    const sequence: number[] = [0];
    const counts: number[] = [1];
    let step = 0;

    const frame = (description: string, line: number, current: number, appended: number, meta: VisualFrame["meta"] = {}): VisualFrame => {
        const entities: VisualEntity[] = [];
        sequence.forEach((value, index) => {
            let state: EntityState = "idle";
            if (index === appended) state = "active";
            else if (value === current) state = "comparing";
            else state = "sorted";
            entities.push(cell(Math.floor(index / ROW_WIDTH), index % ROW_WIDTH, String(value), state));
        });
        return {
            stepNumber: step,
            entities,
            edges: [],
            description,
            codeLineNumber: line,
            layout: "grid",
            meta: { value: current, count: counts[current] ?? 0, length: sequence.length, counts: counts.slice(0, current + 2), ...meta },
        };
    };

    yield frame("Start the sequence with a single zero.", 0, 0, 0, { sequence: sequence.slice() });
    step += 1;

    while (sequence.length < terms) {
        let value = 0;
        yield frame("Begin a new round at value zero.", 1, value, -1);
        step += 1;
        while (sequence.length < terms) {
            const count = counts[value] ?? 0;
            yield frame(`Count ${count} occurrence(s) of ${value} so far.`, 2, value, -1);
            step += 1;

            sequence.push(count);
            counts[value] = count + 1;
            yield frame(`Append ${count} to the sequence.`, 3, value, sequence.length - 1);
            step += 1;

            if (count === 0) {
                yield frame("A zero count closes the round.", 4, value, sequence.length - 1);
                step += 1;
                break;
            }
            yield frame(`Move on to value ${value + 1}.`, 5, value + 1, sequence.length - 1);
            step += 1;
            value += 1;
        }
    }

    yield frame(`Done: the first ${sequence.length} terms are [${sequence.join(", ")}].`, 6, 0, -1, { sequence: sequence.slice() });
}

const module: AlgorithmModule = {
    id: "inventory-sequence",
    name: "Inventory Sequence",
    category: "math",
    complexity: { time: "O(k)", space: "O(k)" },
    defaultInput: { terms: 24 },
    visualType: "grid",
    run,
    pseudocode: [
        "start the sequence with a single zero",
        "begin a round at value zero",
        "count how often the current value appears so far",
        "append that count",
        "if the count is zero, end the round",
        "otherwise advance to the next value",
        "done: the sequence has the requested length",
    ],
    education: {
        intuition:
            "The sequence is a running inventory of itself. In each round it walks the values 0, 1, 2, ... and writes down how many copies of each value the sequence already contains. The first missing value produces a zero, which marks the end of the round, and the next round starts the inventory over with the updated counts.",
        invariants: [
            "After every append, counts[v] equals the number of occurrences of v in the sequence.",
            "A round ends exactly on the first value whose count was zero.",
            "The sequence grows by one term per append and never becomes empty.",
        ],
        correctness:
            "Maintaining the count array incrementally is equivalent to recounting the whole sequence, because appending a value changes only that value's count. The round prints the true inventory in increasing order and stops at the first zero, which is precisely the definition of the sequence. Induction over appends shows that the generated prefix always matches the definition.",
        complexityRationale:
            "Keeping an explicit count array makes each append constant time, and exactly k terms are appended, so the total is O(k). The count array and the sequence both hold at most k entries, giving O(k) space. Recounting the sequence from scratch each time would instead cost O(k^2), which the visual highlights make easy to imagine.",
        uses: [
            "Recreational mathematics and OEIS-style sequence exploration",
            "Teaching self-referential definitions and incremental counting",
            "Exercising hash-map or array count maintenance",
        ],
        references: [
            "OEIS Foundation, sequence A342585, the inventory sequence",
            "Sloane, N. J. A. and Arno, S. The Encyclopedia of Integer Sequences, Academic Press, 1995",
        ],
        workedExample:
            "Start with 0. The inventory of the sequence is one 0, so append 1, then append 0 for the missing value 1: 0, 1, 0. Now there are two 0s and one 1, so the next round appends 2, 1, 0. The following round gives 3, 2, 1, 0, and the pattern continues.",
    },
};

export default module;
