/**
 * cyclic-cellular-automaton.ts - Cyclic Cellular Automaton
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Each cell holds one of N phases arranged in a cycle. At every tick a cell
 * looks at its neighbors and advances to the next phase only if at least one
 * neighbor already holds that next phase; otherwise it waits. A cell can never
 * skip a phase, so a phase boundary sweeps through the grid like a wave. On a
 * finite torus the waves collide, curl, and settle into rotating spirals. This
 * is the cyclic automaton studied by Fisch, Gravner, and Griffeath.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(steps * rows * cols * neighbors)
 *   Space: O(rows * cols) for the two grids
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One cell per grid position, labeled with its phase.
 *   - Colors cycle with the phase so the spiral arms are visible.
 *   - meta carries the step, the phase grid, and the advance/hold counts.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Every phase change is +1 modulo N.
 *   - A cell advances only when a neighbor already holds the next phase.
 *   - All cells update simultaneously from the previous grid.
 *   - Deterministic for a fixed seed and step count.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

interface Task {
    rows: number;
    cols: number;
    states: number;
    steps: number;
    seed: number;
}

const DEFAULT_TASK: Task = { rows: 14, cols: 18, states: 6, steps: 36, seed: 90210 };
const PALETTE: EntityState[] = [
    "idle",
    "active",
    "comparing",
    "swapped",
    "sorted",
    "pivot",
    "visited",
    "path",
    "highlight",
    "error",
    "unvisited",
];

function clampInt(value: unknown, fallback: number, min: number, max: number): number {
    const n = typeof value === "number" && Number.isFinite(value) ? Math.trunc(value) : fallback;
    return Math.max(min, Math.min(max, n));
}

function normalize(input: unknown): Task {
    const task = (input as Partial<Task> | null) ?? {};
    return {
        rows: clampInt(task.rows, DEFAULT_TASK.rows, 4, 30),
        cols: clampInt(task.cols, DEFAULT_TASK.cols, 4, 30),
        states: clampInt(task.states, DEFAULT_TASK.states, 3, 11),
        steps: clampInt(task.steps, DEFAULT_TASK.steps, 1, 120),
        seed: Number.isFinite(Number(task.seed)) ? Number(task.seed) >>> 0 : DEFAULT_TASK.seed,
    };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const { rows, cols, states, steps, seed } = normalize(input);
    let lcg = seed;
    const next = (): number => {
        lcg = (Math.imul(1664525, lcg) + 1013904223) >>> 0;
        return lcg;
    };

    let grid: number[] = Array.from({ length: rows * cols }, () => next() % states);
    let step = 0;

    const frame = (
        description: string,
        line: number,
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const entities: VisualEntity[] = grid.map((phase, index) => {
            const row = Math.floor(index / cols);
            const col = index % cols;
            return {
                id: `cell-${row}-${col}`,
                type: "cell",
                label: String(phase),
                value: phase,
                state: PALETTE[phase % PALETTE.length] as EntityState,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row, col, phase },
            };
        });
        return {
            stepNumber: step++,
            entities,
            edges: [],
            description,
            codeLineNumber: line,
            layout: "grid",
            meta: {
                rows,
                cols,
                states,
                grid: [...grid],
                ...extra,
            },
        };
    };

    yield frame(`Seed a ${rows} by ${cols} torus with phases 0 … ${states - 1}.`, 0);

    let totalAdvanced = 0;
    for (let s = 0; s < steps; s += 1) {
        yield frame(`Step ${s + 1}: read every cell and its 8 neighbors.`, 1);

        const nextGrid = grid.slice();
        let advanced = 0;
        for (let row = 0; row < rows; row += 1) {
            for (let col = 0; col < cols; col += 1) {
                const index = row * cols + col;
                const phase = grid[index] as number;
                const target = (phase + 1) % states;
                let seesTarget = false;
                for (let dr = -1; dr <= 1 && !seesTarget; dr += 1) {
                    for (let dc = -1; dc <= 1; dc += 1) {
                        if (dr === 0 && dc === 0) continue;
                        const r = (row + dr + rows) % rows;
                        const c = (col + dc + cols) % cols;
                        if (grid[r * cols + c] === target) {
                            seesTarget = true;
                            break;
                        }
                    }
                }
                if (seesTarget) {
                    nextGrid[index] = target;
                    advanced += 1;
                }
            }
        }
        totalAdvanced += advanced;

        yield frame(
            `${advanced} cell(s) see the next phase next door and advance; ${rows * cols - advanced} hold.`,
            2,
        );
        grid = nextGrid;
        yield frame(`Write all ${rows * cols} new phases at once from the old grid.`, 3);
    }

    yield frame(`Step budget of ${steps} exhausted after ${totalAdvanced} phase changes.`, 4);
    yield frame(
        `Done: ${totalAdvanced} changes made the phases curl into rotating waves.`,
        5,
        { totalAdvanced },
    );
}

const module: AlgorithmModule = {
    id: "cyclic-cellular-automaton",
    name: "Cyclic Cellular Automaton",
    category: "game",
    complexity: { time: "O(steps * rows * cols * neighbors)", space: "O(rows * cols)" },
    defaultInput: { ...DEFAULT_TASK },
    visualType: "grid",
    run,
    pseudocode: [
        "fill the grid with seeded states 0 … N-1",
        "for each step: for every cell, if a neighbor is in state (s + 1) mod N, advance",
        "otherwise keep the current state",
        "write all new states at once from the previous grid",
        "repeat until the step budget is exhausted",
        "done: the phases organize into rotating spiral waves",
    ],
    education: {
        intuition:
            "Think of each phase as a color that can only move by being copied to a neighbor one step ahead in the cycle. A cell surrounded by the next color flips, so the boundary between colors travels. Because no color can overtake the one after it, the fronts wrap around each other and form spirals instead of dying out.",
        invariants: [
            "A cell's phase changes only from s to (s + 1) mod N.",
            "A cell advances only if a neighbor already holds (s + 1) mod N.",
            "All cells read the previous grid, never a partially updated one.",
            "The phase multiset is not conserved, but every phase stays in 0 … N-1.",
        ],
        correctness:
            "The update rule is applied to a copy of the grid, so each cell sees exactly the state from the previous tick, matching the simultaneous definition of the automaton. The neighbor test is a direct translation of the rule, and the torus wrapping keeps every cell with exactly eight neighbors. Hence the simulated sequence equals the mathematical cyclic automaton for the same seed and step count.",
        complexityRationale:
            "Each step visits rows times cols cells and checks at most eight neighbors, so a step costs O(rows * cols). Two grids of that size are stored, and the displayed frames copy the grid, giving O(rows * cols) space per frame.",
        uses: [
            "Modeling excitable media, waves, and self-organization",
            "Generative texture and pattern design",
            "Studying spiral defects and phase singularities",
            "Teaching synchronous cellular automata",
        ],
        references: [
            "R. Fisch, J. Gravner, and D. Griffeath, Cyclic Cellular Automata in Two Dimensions, in Spatial Stochastic Processes, Birkhäuser, 1991",
            "D. Griffeath, Cyclic cellular automata, lecture notes, 1998",
            "S. Wolfram, A New Kind of Science, Wolfram Media, 2002",
        ],
        workedExample:
            "With N = 4 a cell in phase 2 that touches a phase 3 neighbor becomes 3, while a phase 2 cell with only 0 and 1 neighbors waits. After one tick the 3-region has grown by one layer, so its boundary moves one cell per step until opposing fronts meet and curl.",
    },
};

export default module;
