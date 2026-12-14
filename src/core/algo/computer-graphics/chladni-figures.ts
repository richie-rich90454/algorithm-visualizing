/**
 * chladni-figures.ts - Chladni Figures
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Sprinkle sand on a metal plate and bow its edge: the plate vibrates in one
 * of its standing-wave modes and the sand dances away from the moving regions,
 * collecting where the plate is still. Those still curves are the nodal lines,
 * where the displacement is zero. For a square plate the displacement of mode
 * (m, n) is
 *
 *   z(x, y) = sin(m·π·x)·sin(n·π·y) + sin(n·π·x)·sin(m·π·y)
 *
 * and a point is nodal when |z| falls below a small tolerance. Sweeping several
 * mode pairs shows how the pattern gains lobes as m and n grow.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(modes * resolution²)
 *   Space: O(resolution²)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One cell per sample point, labeled with |z|.
 *   - Nodal cells (|z| < tolerance) are GREEN (sorted); others shade by |z|.
 *   - meta carries the mode, the field matrix, and the nodal count.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - z is zero along every line where either sine factor vanishes.
 *   - Swapping m and n leaves z unchanged (the plate is square).
 *   - The field is bounded by 2 in absolute value.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

interface Task {
    resolution: number;
    modes: Array<[number, number]>;
    tolerance: number;
}

const DEFAULT_TASK: Task = {
    resolution: 14,
    modes: [
        [1, 2],
        [2, 3],
        [3, 4],
        [4, 5],
    ],
    tolerance: 0.12,
};

function clampInt(value: unknown, fallback: number, min: number, max: number): number {
    const n = Number.isFinite(Number(value)) ? Math.trunc(Number(value)) : fallback;
    return Math.max(min, Math.min(max, n));
}

function normalize(input: unknown): Task {
    const task = (input as Partial<Task> | null) ?? {};
    const resolution = clampInt(task.resolution, DEFAULT_TASK.resolution, 8, 24);
    const tolerance = Number.isFinite(Number(task.tolerance))
        ? Math.max(0.01, Math.min(0.5, Number(task.tolerance)))
        : DEFAULT_TASK.tolerance;
    let modes: Array<[number, number]> = DEFAULT_TASK.modes.map((mode) => [...mode] as [number, number]);
    if (Array.isArray(task.modes)) {
        const parsed = (task.modes as unknown[])
            .slice(0, 6)
            .map((pair): [number, number] => {
                const p = Array.isArray(pair) ? pair : [];
                return [clampInt(p[0], 1, 1, 12), clampInt(p[1], 2, 1, 12)];
            });
        if (parsed.length > 0) modes = parsed;
    }
    return { resolution, modes, tolerance };
}

const round3 = (value: number): number => Number(value.toFixed(3));

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const { resolution, modes, tolerance } = normalize(input);
    let field: number[][] = [];
    let nodal: boolean[][] = [];
    let mode: [number, number] = modes[0] as [number, number];
    let phase = 0;
    let step = 0;

    const frame = (description: string, line: number, extra: Record<string, MetaValue> = {}): VisualFrame => {
        const entities: VisualEntity[] = [];
        for (let row = 0; row < resolution; row += 1) {
            for (let col = 0; col < resolution; col += 1) {
                const value = field[row]?.[col] ?? 0;
                const magnitude = Math.abs(value);
                const isNodal = nodal[row]?.[col] ?? false;
                let state: EntityState = "idle";
                if (isNodal) state = "sorted";
                else if (magnitude > 0.7) state = "highlight";
                else if (magnitude > 0.2) state = "unvisited";
                entities.push({
                    id: `cell-${row}-${col}`,
                    type: "cell",
                    label: round3(magnitude).toFixed(2),
                    value: round3(value),
                    state,
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: { row, col, nodal: isNodal, magnitude: round3(magnitude) },
                });
            }
        }
        return {
            stepNumber: step++,
            entities,
            edges: [],
            description,
            codeLineNumber: line,
            layout: "grid",
            meta: {
                resolution,
                mode: [mode[0], mode[1]],
                tolerance,
                phase,
                field: field.map((row) => row.map(round3)),
                nodalCount: nodal.flat().filter(Boolean).length,
                ...extra,
            },
        };
    };

    yield frame(`A square plate with ${modes.length} mode pair(s) to sweep.`, 0);

    for (const current of modes) {
        mode = current;
        const [m, n] = mode;
        field = Array.from({ length: resolution }, () => Array.from({ length: resolution }, () => 0));
        nodal = Array.from({ length: resolution }, () => Array.from({ length: resolution }, () => false));

        phase = 1;
        yield frame(`Mode (${m}, ${n}): sample the plate on a ${resolution} by ${resolution} grid.`, 1);

        for (let row = 0; row < resolution; row += 1) {
            for (let col = 0; col < resolution; col += 1) {
                const x = (col + 0.5) / resolution;
                const y = (row + 0.5) / resolution;
                const pmx = Math.sin(m * Math.PI * x);
                const pmy = Math.sin(m * Math.PI * y);
                const pnx = Math.sin(n * Math.PI * x);
                const pny = Math.sin(n * Math.PI * y);
                field[row]![col] = pmx * pny + pnx * pmy;
            }
        }
        phase = 2;
        yield frame(`Evaluate z(x, y) = sin(mπx)sin(nπy) + sin(nπx)sin(mπy).`, 2);

        for (let row = 0; row < resolution; row += 1) {
            for (let col = 0; col < resolution; col += 1) {
                nodal[row]![col] = Math.abs(field[row]?.[col] ?? 0) < tolerance;
            }
        }
        phase = 3;
        yield frame(`Mark a point nodal when |z| < ${tolerance}.`, 3);

        phase = 4;
        yield frame(`Draw the sand on the nodal lines and shade the rest by |z|.`, 4);
    }

    yield frame(`Done: swept ${modes.length} mode(s); each nodal set is the Chladni figure.`, 5);
}

const module: AlgorithmModule = {
    id: "chladni-figures",
    name: "Chladni Figures",
    category: "computer-graphics",
    complexity: { time: "O(modes * resolution^2)", space: "O(resolution^2)" },
    defaultInput: {
        resolution: DEFAULT_TASK.resolution,
        modes: DEFAULT_TASK.modes.map((mode) => [...mode]),
        tolerance: DEFAULT_TASK.tolerance,
    },
    visualType: "grid",
    run,
    pseudocode: [
        "choose a square plate and a list of mode pairs (m, n)",
        "for each mode: sample the plate on a grid",
        "z(x, y) ← sin(mπx)·sin(nπy) + sin(nπx)·sin(mπy)",
        "a point is nodal when |z| is below a tolerance",
        "draw the nodal lines as sand and shade by |z|",
        "done: the nodal lines form the Chladni figure",
    ],
    education: {
        intuition:
            "A vibrating plate has regions that move a lot and lines that barely move at all. Sand is shaken off the moving regions and settles on the still lines, so what you see is the zero set of the standing-wave shape. Higher modes add more lobes and a finer mesh of nodal curves.",
        invariants: [
            "z is exactly zero wherever sin(m·π·x), sin(n·π·x), sin(m·π·y), or sin(n·π·y) vanishes.",
            "Swapping m and n leaves z unchanged because the plate is square.",
            "|z| ≤ 2 because each product is at most 1 in absolute value.",
            "The nodal set only grows as the tolerance grows.",
        ],
        correctness:
            "The field is evaluated directly from the closed-form mode shape at each sample point, so the displayed values equal the mathematical displacement up to rounding. A cell is classified nodal exactly when its sampled magnitude is below the tolerance, which is the discretized definition of the nodal set. Because the formula is symmetric in m and n, the mode swap invariance holds pointwise.",
        complexityRationale:
            "Each mode evaluates the formula once per sample, so the total work is modes times resolution squared. The field and the nodal mask each hold resolution-squared entries, and each frame copies them, so space is O(resolution²).",
        uses: [
            "Visualizing vibration modes of plates and membranes",
            "Acoustic and instrument design",
            "Generative pattern and texture art",
            "Teaching standing waves, eigenvalues, and nodal sets",
        ],
        references: [
            "E. Chladni, Entdeckungen über die Theorie des Klanges, Weidmann, 1787",
            "M. D. Waller, Chladni Figures: A Study in Symmetry, G. Bell and Sons, 1961",
            "L. Meirovitch, Fundamentals of Vibrations, McGraw-Hill, 2001",
        ],
        workedExample:
            "For mode (1, 2) at the plate center x = y = 0.5: sin(π/2)·sin(π) + sin(π)·sin(π/2) = 1·0 + 0·1 = 0, so the center is nodal. At x = 0.25, y = 0.25: sin(π/4)·sin(π/2) + sin(π/2)·sin(π/4) = 0.707 + 0.707 = 1.414, an antinode.",
    },
};

export default module;
