/**
 * iterative-width.ts – Iterative Width Search
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Iterative width is a planning search that prunes by *novelty* instead of by
 * heuristic value. A state's novelty is the smallest k such that some set of k
 * facts in the state has never appeared together in any earlier state. IW(w)
 * expands only states with novelty at most w, breadth first. Starting with
 * w = 1 and increasing the bound until the full state width is reached makes
 * the search complete, while small bounds keep the explored set tiny.
 *
 * The demo runs IW on a 2x2 sliding puzzle, where a fact is "this tile is in
 * this position" and a move slides the blank.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(states * 2^width) per width level in the worst case
 *   Space: O(states * width) for the queue, parents, and tuple tables
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The board being expanded is shown as bars, one per tile.
 *   - The blank is YELLOW (comparing).
 *   - The tile moved on the previous step is PINK (highlight).
 *   - The goal check turns every tile GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Increasing the width can only admit more states.
 *   - At width equal to the number of facts the search is plain BFS.
 *   - Novelty pruning never removes the first state that contains a tuple.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const DEFAULT_INPUT = { start: [3, 2, 0, 1], goal: [0, 1, 2, 3] };

function makeBars(board: number[], states: Map<number, EntityState> = new Map()): VisualEntity[] {
    return board.map((tile, index) => ({
        id: `bar-${index}`,
        type: "bar" as const,
        label: tile === 0 ? "·" : String(tile),
        value: tile,
        state: states.get(index) ?? (tile === 0 ? "comparing" : "idle"),
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index, tile },
    }));
}

function neighbors(board: number[]): number[][] {
    const blank = board.indexOf(0);
    const result: number[][] = [];
    const candidates = [blank - 2, blank + 2, blank - 1, blank + 1];
    for (const next of candidates) {
        if (next < 0 || next >= board.length) continue;
        if (Math.abs(next - blank) === 1 && Math.floor(next / 2) !== Math.floor(blank / 2))
            continue;
        const copy = [...board];
        [copy[blank], copy[next]] = [copy[next] as number, copy[blank] as number];
        result.push(copy);
    }
    return result;
}

function subsets(items: number[], size: number): number[][] {
    if (size === 0) return [[]];
    if (items.length < size) return [];
    const [head, ...rest] = items as [number, ...number[]];
    return [...subsets(rest, size - 1).map((combo) => [head, ...combo]), ...subsets(rest, size)];
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { start?: number[]; goal?: number[] } | null) ?? {};
    const valid = (board: unknown): board is number[] =>
        Array.isArray(board) &&
        board.length === 4 &&
        board.every((value) => Number.isInteger(value) && value >= 0 && value < 4) &&
        new Set(board).size === 4;
    const start = valid(task.start) ? [...task.start] : [...DEFAULT_INPUT.start];
    const goal = valid(task.goal) ? [...task.goal] : [...DEFAULT_INPUT.goal];
    const atomOf = (position: number, tile: number): number => position * 4 + tile;
    const maskOf = (board: number[]): number =>
        board.reduce((mask, tile, position) => mask | (1 << atomOf(position, tile)), 0);
    const initial = maskOf(start);
    const target = maskOf(goal);

    let step = 0;
    let solved = false;
    let plan: number[][] = [];
    let finalWidth = 0;

    yield {
        stepNumber: step,
        entities: makeBars(start),
        edges: [],
        description: `Sliding puzzle from ${start.join("")} to ${goal.join("")}.`,
        codeLineNumber: 0,
        layout: "array",
        meta: { width: 0, solved: false },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeBars(start),
        edges: [],
        description: `Facts are tile-position pairs; the start has ${start.length} of them.`,
        codeLineNumber: 1,
        layout: "array",
        meta: { width: 0, solved: false },
    };
    step += 1;

    for (let width = 1; width <= start.length && !solved; width += 1) {
        finalWidth = width;
        yield {
            stepNumber: step,
            entities: makeBars(start),
            edges: [],
            description: `Trying width ${width}.`,
            codeLineNumber: 2,
            layout: "array",
            meta: { width, solved: false },
        };
        step += 1;

        const queue: number[] = [initial];
        const seen = new Set<number>([initial]);
        const parent = new Map<number, number>();
        const boards = new Map<number, number[]>([[initial, [...start]]]);
        const tuples: Array<Set<string>> = Array.from(
            { length: width + 1 },
            () => new Set<string>(),
        );

        yield {
            stepNumber: step,
            entities: makeBars(start),
            edges: [],
            description: `Queue seeded with the start state at width ${width}.`,
            codeLineNumber: 3,
            layout: "array",
            meta: { width, frontier: queue.length, solved: false },
        };
        step += 1;

        while (queue.length > 0 && !solved) {
            const state = queue.shift() as number;
            const board = boards.get(state) as number[];
            const atoms = board
                .map((tile, position) => atomOf(position, tile))
                .sort((a, b) => a - b);

            let novelty = width + 1;
            outer: for (let size = 1; size <= width; size += 1) {
                for (const combo of subsets(atoms, size)) {
                    if (!(tuples[size] as Set<string>).has(combo.join(","))) {
                        novelty = size;
                        break outer;
                    }
                }
            }

            yield {
                stepNumber: step,
                entities: makeBars(board),
                edges: [],
                description: `Pop ${board.join("")}: novelty ${novelty === width + 1 ? ">" + width : novelty}.`,
                codeLineNumber: 4,
                layout: "array",
                meta: { width, novelty, frontier: queue.length, solved: false },
            };
            step += 1;

            if (novelty > width) {
                yield {
                    stepNumber: step,
                    entities: makeBars(board),
                    edges: [],
                    description: `Novelty ${novelty} exceeds width ${width}; discard.`,
                    codeLineNumber: 4,
                    layout: "array",
                    meta: { width, novelty, frontier: queue.length, solved: false },
                };
                step += 1;
                continue;
            }

            for (let size = 1; size <= width; size += 1) {
                for (const combo of subsets(atoms, size)) {
                    (tuples[size] as Set<string>).add(combo.join(","));
                }
            }
            yield {
                stepNumber: step,
                entities: makeBars(board),
                edges: [],
                description: `Record all fact tuples of ${board.join("")} as seen.`,
                codeLineNumber: 5,
                layout: "array",
                meta: { width, novelty, frontier: queue.length, solved: false },
            };
            step += 1;

            if (state === target) {
                solved = true;
                const reversed: number[][] = [];
                let node = state;
                for (;;) {
                    reversed.push(boards.get(node) as number[]);
                    if (node === initial) break;
                    node = parent.get(node) as number;
                }
                plan = reversed.reverse();
                yield {
                    stepNumber: step,
                    entities: makeBars(
                        board,
                        new Map<number, EntityState>(
                            board.map((_, index) => [index, "sorted"] as [number, EntityState]),
                        ),
                    ),
                    edges: [],
                    description: `Goal reached at width ${width}; stop and return the plan.`,
                    codeLineNumber: 6,
                    layout: "array",
                    meta: { width, novelty, solved: true, planLength: plan.length },
                };
                step += 1;
                break;
            }

            for (const next of neighbors(board)) {
                const nextMask = maskOf(next);
                yield {
                    stepNumber: step,
                    entities: makeBars(next),
                    edges: [],
                    description: `Legal move to ${next.join("")}${seen.has(nextMask) ? " (already seen)" : ""}.`,
                    codeLineNumber: 7,
                    layout: "array",
                    meta: { width, frontier: queue.length, solved: false, next: next.join("") },
                };
                step += 1;
                if (!seen.has(nextMask)) {
                    seen.add(nextMask);
                    parent.set(nextMask, state);
                    boards.set(nextMask, next);
                    queue.push(nextMask);
                }
            }
        }
    }

    yield {
        stepNumber: step,
        entities: makeBars(plan.length > 0 ? (plan[plan.length - 1] as number[]) : start),
        edges: [],
        description: solved
            ? `Done: a plan of ${plan.length - 1} move${plan.length - 1 === 1 ? "" : "s"} found at width ${finalWidth}.`
            : "Done: no plan exists.",
        codeLineNumber: 8,
        layout: "array",
        meta: { width: finalWidth, solved, planLength: Math.max(0, plan.length - 1), plan },
    };
}

const module: AlgorithmModule = {
    id: "iterative-width",
    name: "Iterative Width Search",
    category: "searching",
    complexity: { time: "O(states * 2^width)", space: "O(states * width)" },
    defaultInput: DEFAULT_INPUT,
    visualType: "array",
    run,
    pseudocode: [
        "start with the initial board and goal board",
        "turn each board into a set of tile-position facts",
        "for width from 1 up to the number of facts:",
        "put the initial state in a first-in-first-out queue",
        "pop a state, compute its novelty, and discard it if the novelty exceeds the width",
        "otherwise record all its fact tuples as seen",
        "if the state is the goal, stop and return the plan",
        "expand every legal move and enqueue the successors",
        "done: report the plan or that none exists",
    ],
    education: {
        intuition:
            "Duplicate work in a search often comes from states that look new but contain only already-explored combinations. Novelty measures exactly that: how large a freshly combined set of facts a state contains. Expanding only low-novelty states explores a small, structured core first; raising the bound gradually recovers the full search without ever repeating earlier work.",
        invariants: [
            "A state is expanded only if its novelty is at most the current width.",
            "Every fact tuple of an expanded state is recorded before its successors are generated.",
            "The first state containing a tuple is expanded, so pruning never loses a shortest path to that tuple.",
        ],
        correctness:
            "For width w the search is a breadth-first traversal restricted to states with novelty at most w. At width equal to the number of facts every state has novelty at most w, so the restriction is vacuous and the search is plain BFS, which is complete. Since widths are tried in increasing order and the final width is the full state size, a solution is found whenever one exists, and any returned path consists of legal moves from the start to the goal.",
        complexityRationale:
            "Each expanded state generates all subsets of its facts up to the current width, at most 2^w of them, and stores them in hash sets. The queue and parent tables hold at most one entry per reachable state, giving the stated space bound.",
        uses: [
            "Satisficing planning where heuristics are expensive",
            "Puzzle and game solving with strong symmetry",
            "Teaching novelty-based pruning in search",
        ],
        references: [
            "Lipovetzky and Geffner, Width and Serialization of Classical Planning Problems, ECAI 2012",
            "Lipovetzky and Geffner, Best-First Width Search: Exploration and Exploitation in Classical Planning, AAAI 2017",
        ],
        workedExample:
            "On the 2x2 puzzle from 3201 to 0123, width 1 quickly discards states whose four facts have all been seen alone. Width 2 admits states containing a new pair, which is enough to reach the goal with a short plan.",
    },
};

export default module;
