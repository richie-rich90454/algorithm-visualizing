/**
 * hanoi-sort.ts – Hanoi Sort
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Hanoi sort treats the input as discs stacked on peg A in the given order and
 * sorts them with the moves of the Tower of Hanoi puzzle: one disc at a time,
 * and only onto an empty peg or a larger disc. The initial stack is allowed to
 * be out of order, but every peg touched afterward obeys the puzzle rule, so a
 * peg that ends up holding every disc is automatically sorted.
 *
 * Finding the shortest legal move sequence is a search problem over the
 * configuration graph. A breadth-first frontier visits configurations in order
 * of move count, a parent map remembers how each one was reached, and the first
 * sorted configuration dequeued is optimal.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n · 3^n) – at most 3^n peg assignments, each expanded with O(n)
 *          work to copy and encode its stacks
 *   Space: O(n · 3^n) for the frontier and parent map
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The grid has one column per peg (A, B, C) and one row per level.
 *   - A disc is a cell labeled with its size; empty levels are blank cells.
 *   - The top disc of each peg is active, the disc that just moved is swapped,
 *     and the finished peg turns sorted.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Deterministic: moves are tried in the fixed order A→B, A→C, B→A, ...
 *   - Optimal: breadth-first search returns the fewest legal moves.
 *   - The state space is exponential, which is the point of the exercise.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

/** Peg names used in captions and in the recorded move sequence. */
const PEG_NAMES = ["A", "B", "C"] as const;

/** Discs beyond this count make the exponential frontier uncomfortable. */
const MAX_DISCS = 5;

interface HanoiInput {
    discs?: number[];
}

interface State {
    stacks: number[][];
    key: string;
}

interface ParentLink {
    previous: string;
    from: number;
    to: number;
}

/** Encode the three stacks as one canonical key. */
function encode(stacks: number[][]): string {
    return stacks.map((stack) => stack.join(".")).join("|");
}

/** Copy all three peg stacks so a child state cannot mutate its parent. */
function cloneStacks(stacks: number[][]): number[][] {
    return stacks.map((stack) => [...stack]);
}

/** Read the disc sizes, clamped to a small positive range. */
function normalize(input: unknown): number[] {
    const task = (input as HanoiInput | null) ?? {};
    const raw = Array.isArray(task.discs)
        ? task.discs.map((value) => Math.max(1, Math.trunc(Number(value)) || 1))
        : [3, 1, 4, 2];
    const trimmed = raw.slice(0, MAX_DISCS);
    return trimmed.length > 0 ? trimmed : [3, 1, 4, 2];
}

/** A stack is sorted when sizes never increase from bottom to top. */
function isSortedStack(stack: number[], sizes: number[]): boolean {
    for (let i = 0; i + 1 < stack.length; i += 1) {
        const lower = sizes[stack[i] as number] ?? 0;
        const upper = sizes[stack[i + 1] as number] ?? 0;
        if (lower < upper) {
            return false;
        }
    }
    return true;
}

/** Return the single occupied peg if all discs are there and sorted, else -1. */
function goalPeg(stacks: number[][], sizes: number[]): number {
    let occupied = -1;
    for (let peg = 0; peg < stacks.length; peg += 1) {
        if ((stacks[peg] as number[]).length > 0) {
            if (occupied !== -1) {
                return -1;
            }
            occupied = peg;
        }
    }
    if (occupied === -1) {
        return -1;
    }
    return isSortedStack(stacks[occupied] as number[], sizes) ? occupied : -1;
}

/** Build one grid cell per peg level, bottom level at the largest row index. */
function makeCells(
    stacks: number[][],
    sizes: number[],
    moved: number | null,
    solved: number,
): VisualEntity[] {
    const n = sizes.length;
    const entities: VisualEntity[] = [];
    for (let peg = 0; peg < 3; peg += 1) {
        const stack = stacks[peg] ?? [];
        for (let slot = 0; slot < n; slot += 1) {
            const disc = slot < stack.length ? stack[slot] : undefined;
            const isTop = disc !== undefined && slot === stack.length - 1;
            let state: EntityState = "unvisited";
            if (disc !== undefined) {
                if (solved === peg) {
                    state = "sorted";
                } else if (disc === moved) {
                    state = "swapped";
                } else if (isTop) {
                    state = "active";
                } else {
                    state = "idle";
                }
            }
            entities.push({
                id: `peg-${peg}-slot-${slot}`,
                type: "cell",
                label: disc === undefined ? "" : String(sizes[disc] ?? 0),
                value: disc === undefined ? 0 : (sizes[disc] ?? 0),
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: n - 1 - slot, col: peg, peg, slot, disc: disc ?? -1 },
            });
        }
    }
    return entities;
}

/** The Hanoi sort generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const sizes = normalize(input);
    const n = sizes.length;

    let step = 0;
    let expanded = 0;
    let generated = 0;
    let seenCount = 1;
    let solved = -1;
    let current: number[][] = [Array.from({ length: n }, (_, index) => index), [], []];
    let moved: number | null = null;
    let frontier = 0;

    const frame = (
        codeLineNumber: number,
        description: string,
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeCells(current, sizes, moved, solved),
        edges: [],
        description,
        codeLineNumber,
        layout: "grid",
        meta: { discs: n, expanded, generated, seen: seenCount, frontier, ...extra },
    });

    yield frame(0, `Placing ${n} disc(s) on peg A in the given order – the start state.`);

    const startKey = encode(current);
    const queue: State[] = [{ stacks: cloneStacks(current), key: startKey }];
    const seen = new Set<string>([startKey]);
    const parent = new Map<string, ParentLink>();
    frontier = 1;

    yield frame(1, "Frontier initialized with the start state.");

    let head = 0;
    let goalKey: string | null = null;

    while (head < queue.length) {
        const state = queue[head] as State;
        head += 1;
        expanded += 1;
        frontier = queue.length - head;
        current = state.stacks;
        moved = null;

        yield frame(
            2,
            `Examining configuration ${expanded} with ${frontier} state(s) still waiting.`,
        );

        const peg = goalPeg(current, sizes);
        if (peg >= 0) {
            solved = peg;
            goalKey = state.key;
            yield frame(
                3,
                `Peg ${PEG_NAMES[peg]} holds every disc in sorted order – the stack is sorted.`,
            );
            break;
        }

        const base = state.stacks;
        for (let from = 0; from < 3; from += 1) {
            for (let to = 0; to < 3; to += 1) {
                if (from === to) {
                    continue;
                }
                const source = base[from] as number[];
                if (source.length === 0) {
                    continue;
                }
                const disc = source[source.length - 1] as number;
                const destination = base[to] as number[];
                const destinationTop =
                    destination.length > 0 ? destination[destination.length - 1] : undefined;
                if (
                    destinationTop !== undefined &&
                    (sizes[destinationTop] ?? 0) < (sizes[disc] ?? 0)
                ) {
                    continue;
                }

                const child = cloneStacks(base);
                (child[from] as number[]).pop();
                (child[to] as number[]).push(disc);
                const childKey = encode(child);
                if (seen.has(childKey)) {
                    continue;
                }

                seen.add(childKey);
                seenCount += 1;
                generated += 1;
                frontier = queue.length - head;
                parent.set(childKey, { previous: state.key, from, to });
                queue.push({ stacks: child, key: childKey });

                current = child;
                moved = disc;
                yield frame(
                    4,
                    `Moving disc ${sizes[disc] ?? 0} from peg ${PEG_NAMES[from]} to peg ${PEG_NAMES[to]}.`,
                );
            }
        }
    }

    const path: string[] = [];
    if (goalKey !== null) {
        let key = goalKey;
        while (key !== startKey) {
            const link = parent.get(key);
            if (link === undefined) {
                break;
            }
            path.push(`${PEG_NAMES[link.from]}→${PEG_NAMES[link.to]}`);
            key = link.previous;
        }
        path.reverse();
    }

    frontier = queue.length - head;
    moved = null;
    yield frame(5, `Done: the shortest legal sequence takes ${path.length} move(s).`, {
        moves: path.length,
        path,
        goalPeg: solved,
    });
}

/** The Hanoi Sort module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Tower of Hanoi rules only let a disc rest on an empty peg or a larger disc. Any peg that holds every disc is therefore sorted, so sorting becomes finding the shortest legal move sequence from the given stack to such a peg. Breadth-first search explores configurations by move count and stops at the first sorted one.",
        invariants: [
            "Every configuration in the frontier is reached by a legal move sequence.",
            "Parent links form a shortest-path tree rooted at the start configuration.",
            "Every occupied peg except possibly the initial one is ordered largest to smallest from bottom to top.",
        ],
        correctness:
            "Breadth-first search dequeues configurations in nondecreasing move count, so the first dequeued configuration that satisfies the goal has a shortest move sequence. A goal configuration is a single peg holding all discs, and because legal placement only stacks a disc on an equal or larger one, that stack is sorted. Following parent links from the goal yields the sequence, and reversing it gives the moves in order.",
        complexityRationale:
            "Each disc is on one of three pegs, so there are at most 3^n configurations. Each expansion tries at most six moves and copies and encodes O(n) entries, giving O(n · 3^n) time. The frontier and parent map hold O(3^n) configurations, each with O(n) stored entries, giving O(n · 3^n) space. Capturing every frame multiplies both by a constant factor.",
        uses: [
            "Teaching state-space search on a graph with a known exponential size",
            "Analyzing the Tower of Hanoi configuration graph",
            "Puzzle solvers that must respect movement constraints",
        ],
        references: [
            "Édouard Lucas, Récréations Mathématiques, 1883 – the Tower of Hanoi puzzle",
            "Hinz, Klavžar, Milutinović, and Urošević, The Tower of Hanoi – Myths and Maths, Birkhäuser, 2013",
            "David Morgan-Mar, Hanoi Sort, dangermouse.net/esoteric/hanoisort.html",
        ],
        workedExample:
            "For discs [2, 1] stacked on A with 2 at the bottom, the configuration is already a sorted peg, so the search stops after zero moves. For [1, 2] the top disc 1 is smaller than 2, so peg A is already valid too; the first state is sorted as well. An out-of-order stack such as [2, 1, 3] must be rearranged: the search lifts the discs onto empty pegs until one peg can hold the whole sorted tower.",
    },
    id: "hanoi-sort",
    name: "Hanoi Sort",
    category: "sorting",
    complexity: { time: "O(n · 3^n)", space: "O(n · 3^n)" },
    defaultInput: { discs: [3, 1, 4, 2] },
    visualType: "grid",
    run,
    pseudocode: [
        "place the discs on peg A in the given order; this is the start state",
        "enqueue the start state and mark it as seen",
        "while the queue is not empty: dequeue the next state",
        "if one peg holds every disc in sorted order: stop",
        "for each legal move: place a disc on an empty or larger top disc and enqueue the unseen state",
        "done: follow parent links backward for the shortest move sequence",
    ],
};

export default module;
