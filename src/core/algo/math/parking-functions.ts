/**
 * parking-functions.ts - Enumerate and count parking functions.
 *
 * A sequence (a_1, ..., a_n) with 1 <= a_i <= n is a parking function when its
 * sorted version b_1 <= ... <= b_n satisfies b_i <= i for every i. Equivalently,
 * n cars with these preferences all park on a one-way street of n spaces. The
 * number of parking functions is (n+1)^(n-1), a fact proved by Pollak's circle
 * argument.
 *
 *   Time:  O(n^n * n log n) to enumerate every sequence
 *   Space: O(n) beyond the emitted frames
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

function cell(row: number, col: number, label: string, value: number, state: EntityState = "idle"): VisualEntity {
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

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { n?: number } | null) ?? {};
    const n = Math.max(1, Math.min(4, typeof task.n === "number" ? Math.trunc(task.n) : 3));
    const total = n ** n;
    const formula = (n + 1) ** (n - 1);

    let step = 0;
    let current: number[] = [];
    let sorted: number[] = [];
    let pass = false;
    let evaluated = false;
    let count = 0;

    const frame = (description: string, codeLineNumber: number, meta: VisualFrame["meta"] = {}): VisualFrame => {
        const entities: VisualEntity[] = [];
        for (let j = 0; j < n; j += 1) {
            const preference = current[j];
            entities.push(cell(0, j, preference === undefined ? "" : `${preference}`, preference ?? 0, "comparing"));
            const value = sorted[j];
            if (value === undefined) {
                entities.push(cell(1, j, "", 0, "idle"));
            } else {
                entities.push(cell(1, j, `${value}`, value, value <= j + 1 ? "sorted" : "error"));
            }
        }
        const verdict = evaluated ? (pass ? "parking" : "rejected") : "pending";
        entities.push(cell(2, 0, verdict, pass ? 1 : 0, evaluated && pass ? "sorted" : "idle"));
        entities.push(cell(2, 1, `count ${count}`, count, "highlight"));
        return {
            stepNumber: step,
            entities,
            edges: [],
            description,
            codeLineNumber,
            layout: "grid",
            meta: {
                n,
                sequence: current.slice(),
                sorted: sorted.slice(),
                isParkingFunction: pass,
                count,
                formula,
                ...meta,
            },
        };
    };

    yield frame(`Test every preference sequence of length ${n} against the parking condition.`, 0);
    step += 1;

    for (let code = 0; code < total; code += 1) {
        let rest = code;
        current = new Array<number>(n);
        for (let j = n - 1; j >= 0; j -= 1) {
            current[j] = (rest % n) + 1;
            rest = Math.floor(rest / n);
        }
        sorted = [];
        evaluated = false;
        yield frame(`Candidate ${code + 1} of ${total}: (${current.join(", ")}).`, 1);
        step += 1;

        sorted = [...current].sort((a, b) => a - b);
        yield frame(`Sorted preferences: (${sorted.join(", ")}).`, 2);
        step += 1;

        pass = sorted.every((value, position) => value <= position + 1);
        evaluated = true;
        yield frame(
            pass
                ? "Every sorted preference satisfies b_i <= i, so this is a parking function."
                : "Some sorted preference exceeds its position, so this is not a parking function.",
            3,
        );
        step += 1;

        if (pass) {
            count += 1;
            yield frame(`Accept it; the running count is now ${count}.`, 4);
            step += 1;
        }

        if (code < total - 1) {
            yield frame("Advance to the next sequence.", 5);
            step += 1;
        }
    }

    yield frame(`Done: ${count} parking functions, which matches (n+1)^(n-1) = ${formula}.`, 6, { total, formula });
}

const module: AlgorithmModule = {
    id: "parking-functions",
    name: "Parking Functions",
    category: "math",
    complexity: { time: "O(n^n · n log n)", space: "O(n)" },
    defaultInput: { n: 3 },
    visualType: "grid",
    run,
    pseudocode: [
        "set up n cars, n spaces, and a running count of zero",
        "take the next preference sequence from the n^n possibilities",
        "sort its preferences into nondecreasing order",
        "check b_i <= i at every position i",
        "if the check passes for all i, it is a parking function; add one to the count",
        "if sequences remain, go back to step 1",
        "done: the count equals (n+1)^(n-1)",
    ],
    education: {
        intuition:
            "Imagine n cars entering a one-way street with n spaces, each driver heading for a preferred space and taking the first free one at or after it. A preference list is a parking function exactly when every car manages to park. Sorting the preferences exposes the same condition: the i-th smallest preference must be at most i, because at least i cars want one of the first i spaces.",
        invariants: [
            "After the first t candidates, the count equals the number of parking functions among them.",
            "The sorted list is a permutation of the original preferences, so testing it is equivalent to testing the sequence.",
            "A sequence is accepted exactly when b_i <= i holds for every position i.",
        ],
        correctness:
            "The greedy parking process succeeds if and only if the sorted condition holds: if some b_i > i then the i cars with the i smallest preferences all want spaces beyond the first i, which cannot hold i cars, so one fails. Conversely, when b_i <= i for all i, processing cars from smallest preference to largest always finds a free space. The enumeration visits each of the n^n sequences once, so the final count is exact.",
        complexityRationale:
            "There are n^n sequences, each sorted in O(n log n) and checked in O(n), giving the stated time. Only the current sequence, its sorted copy, and a counter are stored, so auxiliary space is O(n).",
        uses: [
            "Counting labeled trees through the parking-function bijection",
            "Studying hashing and linear probing occupancy",
            "Teaching greedy arguments and bijective proofs in combinatorics",
        ],
        references: [
            "Konheim and Weiss, An Occupancy Discipline and Applications, SIAM Journal on Applied Mathematics 14 (1966)",
            "Stanley, Enumerative Combinatorics, Volume 2, on parking functions",
            "Pollak's circle argument, as presented in Riordan, Ballots and trees, 1969",
        ],
        workedExample:
            "For n = 3 there are 27 sequences. The sequence (2, 1, 2) sorts to (1, 2, 2), and 1 <= 1, 2 <= 2, 2 <= 3, so it parks. The sequence (3, 3, 1) sorts to (1, 3, 3): the second value 3 exceeds 2, so two cars want only the last two spaces and one is left out. Exactly 16 sequences park, which equals (3+1)^(3-1) = 16.",
    },
};

export default module;
