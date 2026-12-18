import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/**
 * langford-pairing - a Langford pairing of order n.
 * Two copies of each k are placed so that exactly k numbers sit between them.
 * A deterministic backtracking search tries the largest k first.
 * Time exponential in the worst case, space O(n) for the line and the recursion.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const t = (input as { n?: number } | null) ?? {};
    const n = Math.max(2, Math.min(7, typeof t.n === "number" ? Math.trunc(t.n) : 3));

    const length = 2 * n;
    const line = new Array<number>(length).fill(0);
    let step = 0;
    let nodes = 0;
    let solutions = 0;
    let result: number[] = [];
    const FRAME_LIMIT = 4990;
    const NODE_LIMIT = 200000;

    function* capFrames<T, R>(gen: Generator<T, R, unknown>): Generator<T, R, unknown> {
        let emitted = 0;
        let next = gen.next();
        while (!next.done) {
            if (emitted < FRAME_LIMIT) {
                emitted += 1;
                yield next.value;
            }
            next = gen.next();
        }
        return next.value;
    }

    const frame = (
        lineNumber: number,
        description: string,
        active: number[] = [],
        done = false,
    ): VisualFrame => {
        const shown = done && result.length > 0 ? result : line;
        const activeSet = new Set(active);
        const entities: VisualEntity[] = shown.map((value, index) => {
            const state: EntityState = done
                ? value === 0
                    ? "unvisited"
                    : "sorted"
                : activeSet.has(index)
                  ? "comparing"
                  : value === 0
                    ? "unvisited"
                    : "sorted";
            return {
                id: `cell-0-${index}`,
                type: "cell" as const,
                label: value === 0 ? "·" : `${value}`,
                value: value === 0 ? 0 : value,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: 0, col: index },
            };
        });
        return {
            stepNumber: step,
            entities,
            edges: [],
            description,
            codeLineNumber: lineNumber,
            layout: "grid",
            meta: { n, line: [...shown], nodes, solutions, found: result.length > 0 },
        };
    };

    yield frame(0, `Start with an empty line of ${length} slots for two copies of 1..${n}.`);
    step += 1;

    function* search(k: number): Generator<VisualFrame, boolean, unknown> {
        nodes += 1;
        if (nodes > NODE_LIMIT) return false;
        if (k === 0) {
            solutions += 1;
            result = [...line];
            yield frame(1, `Complete pairing: ${result.join(" ")}.`);
            step += 1;
            return true;
        }

        const gap = k + 1;
        for (let i = 0; i + gap < length; i += 1) {
            if (line[i] !== 0 || line[i + gap] !== 0) continue;

            yield frame(2, `k = ${k}: slots ${i} and ${i + gap} are free.`, [i, i + gap]);
            step += 1;

            line[i] = k;
            line[i + gap] = k;
            yield frame(3, `Place ${k} at ${i} and ${i + gap}.`, [i, i + gap]);
            step += 1;

            yield frame(4, `Solve the rest for k = ${k - 1}.`, [i, i + gap]);
            step += 1;

            const found = yield* search(k - 1);

            line[i] = 0;
            line[i + gap] = 0;
            yield frame(5, `Remove both copies of ${k}.`, [i, i + gap]);
            step += 1;

            if (found) {
                yield frame(6, "A pairing exists, so return true.");
                step += 1;
                return true;
            }
        }
        return false;
    }

    yield* capFrames(search(n));
    const found = result.length > 0;
    step = Math.min(step, FRAME_LIMIT + 1);
    yield frame(
        7,
        found ? `Done: ${result.join(" ")}.` : `Done: no pairing exists for n = ${n}.`,
        [],
        true,
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Langford pairing is a puzzle: write two 1s, two 2s, ..., two ns in a row so that the two ks have exactly k numbers between them. The constraint couples positions across the whole line, so the natural approach is to place the largest number in every legal spot, recurse, and undo when the rest cannot be completed.",
        invariants: [
            "Every placed value appears exactly twice, at distance k + 1.",
            "Slots holding a placed value are never overwritten.",
            "After an undo the line is exactly as it was before that placement.",
        ],
        correctness:
            "The search tries every legal position for the current k before giving up. If a completion exists for a placement, the recursive call finds one by the same argument applied to k - 1. Since all placements are tried, returning false means no completion exists for this prefix, and undoing restores the previous state exactly. Thus the first true returned to the top level comes with a recorded valid pairing.",
        complexityRationale:
            "The search tree branches over O(n) positions at each of n levels, so the worst case is exponential. The line has 2n slots and the recursion is n deep, so the working storage is linear in n, not counting the recorded frames.",
        uses: [
            "Recreational combinatorics and puzzle solving",
            "Teaching backtracking with undo",
            "Benchmarking constraint propagation heuristics",
        ],
        references: [
            "Langford, Problem, The Mathematical Gazette, 1958",
            "Martin, Langford's Problem, 2001",
            "Sloane, OEIS A014552, number of Langford pairings",
        ],
        workedExample:
            "For n = 3 the line 3 1 2 1 2 3 works: the 3s are four apart, the 2s are three apart, and the 1s are two apart. Pairings exist exactly when n is congruent to 0 or 3 modulo 4.",
    },
    id: "langford-pairing",
    name: "Langford Pairing",
    category: "math",
    complexity: { time: "O(exponential)", space: "O(n)" },
    defaultInput: { n: 3 },
    visualType: "grid",
    run,
    pseudocode: [
        "start with an empty line of length 2n and k = n",
        "if k = 0, a complete pairing is found, so return true",
        "for each free position i with i + k + 1 also free:",
        "place both copies of k",
        "solve the rest for k - 1",
        "remove both copies",
        "if the recursion succeeded, return true",
        "done: return the pairing or report that none exists",
    ],
};

export default module;
