/**
 * golomb-ruler.ts - Find the shortest Golomb ruler with n marks.
 *
 * A Golomb ruler is a set of marks whose pairwise distances are all distinct.
 * The search places marks left to right, keeps the set of distances already
 * used, and prunes any branch whose length cannot beat the best ruler found.
 *
 *   Time:  exponential in the number of marks (backtracking)
 *   Space: O(n^2) for the distance set and the marks
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const FRAME_LIMIT = 4990;

function* capFrames<T>(gen: Generator<T, void, unknown>): Generator<T, number, unknown> {
    let emitted = 0;
    for (const frame of gen) {
        if (emitted < FRAME_LIMIT) {
            emitted += 1;
            yield frame;
        }
    }
    return emitted;
}

function makeMarks(
    marks: number[],
    candidate: number | null,
    states: Map<number, EntityState> = new Map(),
): VisualEntity[] {
    const values = candidate === null ? marks : [...marks, candidate];
    return values.map((value, index) => ({
        id: `mark-${index}`,
        type: "bar" as const,
        label: String(value),
        value,
        state:
            states.get(index) ??
            (candidate !== null && index === values.length - 1 ? "comparing" : "sorted"),
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index, mark: value },
    }));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { marks?: number } | null) ?? {};
    const requested = typeof task.marks === "number" ? Math.trunc(task.marks) : 5;
    const n = Math.max(2, Math.min(6, requested));

    const marks: number[] = [0];
    const distances = new Set<number>();
    let best: number[] | null = null;
    let bestLength = Number.POSITIVE_INFINITY;
    let step = 0;
    let attempts = 0;
    let pruned = 0;

    const frame = (
        candidate: number | null,
        states: Map<number, EntityState>,
        description: string,
        codeLineNumber: number,
        meta: VisualFrame["meta"] = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: makeMarks(marks, candidate, states),
        edges: [],
        description,
        codeLineNumber,
        layout: "array",
        meta: {
            marks: marks.slice(),
            distances: [...distances].sort((a, b) => a - b),
            best: best ? best.slice() : null,
            bestLength: Number.isFinite(bestLength) ? bestLength : null,
            attempts,
            pruned,
            ...meta,
        },
    });

    yield frame(null, new Map(), `Build a Golomb ruler with ${n} marks, starting at zero.`, 0);
    step += 1;

    function* search(): Generator<VisualFrame, void, unknown> {
        if (marks.length === n) {
            const length = marks[marks.length - 1] as number;
            if (length < bestLength) {
                bestLength = length;
                best = marks.slice();
                yield frame(
                    null,
                    new Map(),
                    `Complete ruler [${marks.join(", ")}] has length ${length}: a new best.`,
                    4,
                );
                step += 1;
            }
            return;
        }

        const last = marks[marks.length - 1] as number;
        for (let next = last + 1; next + (n - marks.length - 1) < bestLength; next += 1) {
            attempts += 1;
            yield frame(next, new Map(), `Try mark ${next} after ${last}.`, 1);
            step += 1;

            const added: number[] = [];
            let conflict = -1;
            for (const mark of marks) {
                const distance = next - mark;
                yield frame(
                    next,
                    new Map([[marks.length, "comparing"]]),
                    `Distance ${next} - ${mark} = ${distance}.`,
                    2,
                    { distance, from: mark, to: next },
                );
                step += 1;
                if (distances.has(distance) || added.includes(distance)) {
                    conflict = distance;
                    break;
                }
                added.push(distance);
            }

            if (conflict >= 0) {
                pruned += 1;
                yield frame(
                    next,
                    new Map([[marks.length, "error"]]),
                    `Distance ${conflict} is already used, so reject mark ${next}.`,
                    3,
                    { conflict },
                );
                step += 1;
                continue;
            }

            for (const distance of added) distances.add(distance);
            marks.push(next);
            yield frame(
                next,
                new Map(),
                `Accept mark ${next}; ${added.length} new distance(s) recorded.`,
                4,
                { added: added.slice() },
            );
            step += 1;

            yield* search();

            marks.pop();
            for (const distance of added) distances.delete(distance);
            yield frame(null, new Map(), `Undo mark ${next} and try the next candidate.`, 1);
            step += 1;
        }
    }

    const shown = yield* capFrames(search());

    const result = best ?? [0];
    const finalStates = new Map<number, EntityState>();
    for (let i = 0; i < result.length; i += 1) finalStates.set(i, "sorted");
    yield {
        stepNumber: 1 + shown,
        entities: makeMarks(result, null, finalStates),
        edges: [],
        description: `Shortest ruler found: [${result.join(", ")}] with length ${bestLength}.`,
        codeLineNumber: 4,
        layout: "array",
        meta: {
            result: result.slice(),
            optimal: Number.isFinite(bestLength) ? bestLength : null,
            attempts,
            pruned,
        },
    };
}

const module: AlgorithmModule = {
    id: "golomb-ruler",
    name: "Golomb Ruler",
    category: "math",
    complexity: { time: "O(b^n)", space: "O(n^2)" },
    defaultInput: { marks: 5 },
    visualType: "array",
    run,
    pseudocode: [
        "place the first mark at zero with no differences yet",
        "try the next mark after the last one, but keep the ruler shorter than the best; undo it afterwards",
        "measure the new distances from the candidate to every placed mark",
        "reject the candidate when any distance already exists",
        "otherwise add the distances, recurse, and remember a completed ruler if it is shortest; done: return the shortest ruler",
    ],
    education: {
        intuition:
            "A Golomb ruler is a set of marks with no repeated pairwise distance, like a ruler whose every measurement is unique. Because marks are placed in increasing order, adding one mark only creates distances to the marks already there. Backtracking explores placements, and once a complete ruler exists its length bounds every remaining branch.",
        invariants: [
            "The distance set contains exactly the pairwise distances among the placed marks.",
            "Marks are strictly increasing, so every new distance is positive.",
            "The best length never increases, so any branch longer than it cannot improve the answer.",
        ],
        correctness:
            "A candidate is accepted only when all of its distances to the existing marks are new, so every accepted ruler has distinct distances. The search tries every increasing sequence within the current bound, and the bound is a valid best ruler, so pruning only discards branches that cannot be shorter. When the search finishes, the recorded best is the minimum over all complete rulers.",
        complexityRationale:
            "The number of increasing mark sequences grows exponentially with the number of marks, so the running time is exponential in the worst case, written as O(b^n) for a branching factor b. The distance set and the marks hold at most O(n^2) and O(n) entries.",
        uses: [
            "Designing radio antenna arrays with minimal redundancy",
            "Placement problems that need distinct pairwise spacings",
            "Teaching backtracking with a strong bound",
        ],
        references: [
            "Golomb, How to Number a Graph, in Graph Theory and Computing, Academic Press, 1972",
            "Dimitromanolakis, Analysis of the Golomb Ruler and the Sidon Set Problems, thesis, TU Crete, 2002",
        ],
        workedExample:
            "With five marks the shortest ruler has length 11, for example [0, 1, 4, 9, 11], whose ten pairwise distances 1, 3, 8, 10, 4, 9, 11, 5, 7, 2 are all different.",
    },
};

export default module;
