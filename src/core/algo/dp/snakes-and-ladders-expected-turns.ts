/**
 * snakes-and-ladders-expected-turns.ts - Expected Turns in Snakes and Ladders.
 *
 * A token starts at square 0 and rolls a fair six-sided die. It moves forward,
 * takes any ladder or snake on the landing square, and finishes on reaching the
 * goal. The expected number of turns E[s] satisfies, for s below the goal,
 *
 *   E[s] = 1 + (1/6) * sum over d = 1..6 of E[land(s + d)],
 *
 * where land clamps to the goal and applies a jump. Because snakes create
 * back edges, the equations are cyclic, so the values are computed by
 * Gauss-Seidel value iteration until the largest update is tiny.
 *
 * Time O(iterations * squares), space O(squares).
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/** A board layout: the goal square and every snake or ladder. */
export interface Board {
    goal: number;
    jumps: Map<number, number>;
}

/**
 * Build the deterministic board for a given side length.
 *
 * @param size Number of squares per side.
 * @returns The goal and jump table.
 */
export function buildBoard(size: number): Board {
    const goal = size * size - 1;
    const jumps = new Map<number, number>();
    if (size === 5) {
        jumps.set(2, 7);
        jumps.set(6, 11);
        jumps.set(13, 19);
        jumps.set(9, 3);
        jumps.set(17, 8);
        jumps.set(21, 14);
        return { goal, jumps };
    }
    const span = Math.max(2, Math.floor(size * 1.4));
    const used = new Set<number>([0, goal]);
    const place = (from: number, to: number): void => {
        if (
            from <= 0 ||
            from >= goal ||
            to <= 0 ||
            to >= goal ||
            from === to ||
            used.has(from) ||
            used.has(to)
        ) {
            return;
        }
        jumps.set(from, to);
        used.add(from);
        used.add(to);
    };
    place(2, 2 + span);
    place(Math.floor(goal * 0.2), Math.floor(goal * 0.2) + span);
    place(Math.floor(goal * 0.4), Math.floor(goal * 0.4) + span);
    place(Math.floor(goal * 0.35), Math.floor(goal * 0.35) - span);
    place(Math.floor(goal * 0.6), Math.floor(goal * 0.6) - span);
    place(Math.floor(goal * 0.85), Math.floor(goal * 0.85) - span);
    return { goal, jumps };
}

function makeCells(
    board: Board,
    values: number[],
    states: Map<number, EntityState> = new Map(),
): VisualEntity[] {
    const cells: VisualEntity[] = [];
    for (let square = 0; square <= board.goal; square += 1) {
        const jump = board.jumps.get(square);
        cells.push({
            id: `cell-${square}`,
            type: "cell" as const,
            label: (values[square] ?? 0).toFixed(2),
            value: values[square] ?? 0,
            state: states.get(square) ?? (jump !== undefined ? "highlight" : "idle"),
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { square, jump: jump ?? -1 },
        });
    }
    return cells;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { size?: number } | null) ?? {};
    const size =
        typeof task.size === "number" && Number.isFinite(task.size)
            ? Math.max(3, Math.min(7, Math.floor(task.size)))
            : 5;
    const board = buildBoard(size);
    const { goal, jumps } = board;
    const values = new Array<number>(goal + 1).fill(0);
    const tolerance = 1e-12;
    const maxIterations = 400;

    let step = 0;
    const frame = (
        line: number,
        states: Map<number, EntityState>,
        description: string,
        meta: Record<string, number | boolean> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: makeCells(board, values, states),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "grid",
        meta,
    });

    yield frame(0, new Map([[0, "sorted"]]), `Start at square 0 of a ${size} by ${size} board; the goal is ${goal}.`, {
        size,
        goal,
    });

    let iterations = 0;
    let delta = Infinity;
    while (iterations < maxIterations && delta > tolerance) {
        const show = iterations < 45 || iterations % 10 === 0;
        if (iterations === 0) {
            yield frame(1, new Map(), "Repeat the relaxation sweep until the largest change is below tolerance.", {
                size,
                goal,
            });
        }
        if (show) {
            yield frame(2, new Map(), `Sweep ${iterations + 1}: recompute every square from its six outcomes.`, {
                size,
                goal,
                iteration: iterations + 1,
                delta,
            });
        }
        delta = 0;
        let worst = -1;
        for (let square = 0; square < goal; square += 1) {
            let sum = 0;
            for (let die = 1; die <= 6; die += 1) {
                let land = Math.min(goal, square + die);
                if (land < goal) {
                    const jump = jumps.get(land);
                    if (jump !== undefined) land = jump;
                }
                sum += values[land] ?? 0;
            }
            const next = 1 + sum / 6;
            const change = Math.abs(next - (values[square] ?? 0));
            if (change > delta) {
                delta = change;
                worst = square;
            }
            values[square] = next;
        }
        iterations += 1;
        if (show) {
            yield frame(
                3,
                new Map([[worst, "comparing"]]),
                `Updated all squares; the largest change was ${delta.toExponential(2)} at square ${worst}.`,
                { size, goal, iteration: iterations, delta },
            );
        }
    }

    yield frame(4, new Map(), `Largest remaining change ${delta.toExponential(2)}; stop when it is below ${tolerance}.`, {
        size,
        goal,
        iterations,
        delta,
        converged: delta <= tolerance,
    });
    yield frame(5, new Map([[0, "sorted"]]), `Expected turns from the start is about ${(values[0] ?? 0).toFixed(4)}.`, {
        size,
        goal,
        iterations,
        expected: values[0] ?? 0,
    });
}

const module: AlgorithmModule = {
    id: "snakes-and-ladders-expected-turns",
    name: "Snakes and Ladders Expected Turns",
    category: "dynamic-programming",
    complexity: { time: "O(iterations * squares)", space: "O(squares)" },
    defaultInput: { size: 5 },
    visualType: "grid",
    run,
    pseudocode: [
        "initialize E[s] <- 0 for every square, with E[goal] <- 0",
        "repeat until the largest change is below tolerance",
        "  for each square s below the goal: average E over the six dice outcomes after jumps",
        "  set E[s] <- 1 + average and record the largest change",
        "  stop early when the largest change is small enough",
        "report E[start] as the expected number of turns",
    ],
    education: {
        intuition:
            "From a square you roll one of six outcomes with equal probability, so your expected remaining turns is one plus the average of the expectations of the six landing squares. Ladders send you to a square with fewer remaining turns and snakes send you back to one with more. Because jumps can point backward, the equations for different squares reference each other, so the values are relaxed repeatedly until they stop changing.",
        invariants: [
            "E[goal] stays zero because the game is over there.",
            "Every sweep sets each E[s] to 1 plus the average over its six successors.",
            "With Gauss-Seidel updates, a value used later in the same sweep is already the newest one.",
            "The largest change is nonincreasing in the limit and converges to zero on this finite chain.",
        ],
        correctness:
            "The expected remaining turns satisfy the Bellman equations E = 1 + P E for every transient square, where P is the one-step transition matrix of the Markov chain. This is a contraction on the transient states when iterations are discounted by the probability of not finishing, and the chain finishes with probability one, so the fixed point is unique and value iteration converges to it from any start. Each sweep applies the Bellman operator exactly, so the converged table is the exact expected number of turns.",
        complexityRationale:
            "One sweep touches each of the O(size^2) squares and examines six dice outcomes, so a sweep costs O(squares). The number of sweeps depends on how close the chain is to the goal; each stored table is O(squares).",
        uses: [
            "Board-game analysis and house-edge estimation",
            "Teaching cyclic dynamic programming and value iteration",
            "General Markov-chain expected hitting times",
        ],
        references: [
            "Bellman, Dynamic Programming, Princeton University Press, 1957",
            "Norris, Markov Chains, Cambridge University Press, expected hitting times",
            "Sutton and Barto, Reinforcement Learning, value iteration",
        ],
        workedExample:
            "On a tiny board with goal 2, suppose square 1 has expectation 1 and square 2 is the goal. Then E[0] = 1 + (E[1] + E[2])/6 + ... where rolls past the goal clamp to 0, so E[0] = 1 + (E[1] + 5*0)/6. With E[1] = 1 this gives about 1.17 turns, matching the intuition that one roll usually finishes.",
    },
};

export default module;
