/**
 * metaballs.ts - Metaballs
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Metaballs are an implicit surface: each ball contributes a smooth scalar
 * field that falls off with distance, and the visible shape is the region
 * where the summed field crosses a threshold. Because the fields add, nearby
 * balls blend into one rounded blob instead of keeping hard circular edges.
 *
 * For a cell center c and a ball with center b and radius r the contribution
 * is r^2 / (|c - b|^2 + eps). The small eps keeps the field finite at the exact
 * center. After every ball is added, a cell is inside when its field reaches
 * the threshold.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(W * H * B) for a W x H grid and B balls
 *   Space: O(W * H) for the field grid
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One grid cell per sample point, labeled with its rounded field value.
 *   - Cells touched by the current ball are YELLOW (highlight).
 *   - Cells above the threshold after the final pass are GREEN (sorted).
 *   - meta carries the field matrix, the inside count, and the field range.
 *
 * ---------------------------------------------------------------------------
 * Properties
 *   - The field is nonnegative and increases as a ball is added.
 *   - Adding a ball never turns an inside cell into an outside cell.
 *   - A cell exactly at a ball center receives r^2 / eps from that ball.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

interface Ball {
    x: number;
    y: number;
    r: number;
}

interface Task {
    width: number;
    height: number;
    balls: Ball[];
    threshold: number;
}

const DEFAULT_TASK: Task = {
    width: 12,
    height: 10,
    balls: [
        { x: 3, y: 3, r: 2.2 },
        { x: 7.5, y: 4, r: 2 },
        { x: 5, y: 7, r: 1.6 },
    ],
    threshold: 1,
};

const EPSILON = 0.25;

function cloneDefaults(): Task {
    return {
        width: DEFAULT_TASK.width,
        height: DEFAULT_TASK.height,
        balls: DEFAULT_TASK.balls.map((ball) => ({ ...ball })),
        threshold: DEFAULT_TASK.threshold,
    };
}

function normalize(input: unknown): Task {
    const task = (input as Partial<Task> | null) ?? {};
    const width = Number.isFinite(Number(task.width)) ? Math.max(2, Math.min(32, Math.trunc(Number(task.width)))) : DEFAULT_TASK.width;
    const height = Number.isFinite(Number(task.height)) ? Math.max(2, Math.min(32, Math.trunc(Number(task.height)))) : DEFAULT_TASK.height;
    const balls = Array.isArray(task.balls)
        ? (task.balls as Array<Partial<Ball>>)
              .slice(0, 8)
              .map((ball, index) => ({
                  x: Number.isFinite(Number(ball.x)) ? Number(ball.x) : DEFAULT_TASK.balls[index % 3]!.x,
                  y: Number.isFinite(Number(ball.y)) ? Number(ball.y) : DEFAULT_TASK.balls[index % 3]!.y,
                  r: Number.isFinite(Number(ball.r)) ? Math.max(0.2, Number(ball.r)) : DEFAULT_TASK.balls[index % 3]!.r,
              }))
        : [];
    const threshold = Number.isFinite(Number(task.threshold)) ? Math.max(0.01, Number(task.threshold)) : DEFAULT_TASK.threshold;
    return {
        width,
        height,
        balls: balls.length > 0 ? balls : DEFAULT_TASK.balls.map((ball) => ({ ...ball })),
        threshold,
    };
}

const round3 = (value: number): number => Number(value.toFixed(3));

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const { width, height, balls, threshold } = normalize(input);
    const field: number[][] = Array.from({ length: height }, () => Array.from({ length: width }, () => 0));
    const inside: boolean[][] = Array.from({ length: height }, () => Array.from({ length: width }, () => false));
    let active: Array<[number, number]> = [];
    let step = 0;

    const frame = (
        description: string,
        line: number,
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const activeSet = new Set(active.map(([row, col]) => `${row},${col}`));
        const entities: VisualEntity[] = [];
        for (let row = 0; row < height; row += 1) {
            for (let col = 0; col < width; col += 1) {
                const value = field[row]?.[col] ?? 0;
                let state: EntityState = "idle";
                if (activeSet.has(`${row},${col}`)) state = "highlight";
                else if (inside[row]?.[col]) state = "sorted";
                entities.push({
                    id: `cell-${row}-${col}`,
                    type: "cell",
                    label: round3(value).toFixed(2),
                    value: round3(value),
                    state,
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: { row, col, inside: inside[row]?.[col] ?? false },
                });
            }
        }
        const flat = field.flat();
        return {
            stepNumber: step++,
            entities,
            edges: [],
            description,
            codeLineNumber: line,
            layout: "grid",
            meta: {
                width,
                height,
                threshold,
                field: field.map((row) => row.map(round3)),
                insideCount: inside.flat().filter(Boolean).length,
                min: round3(Math.min(...flat)),
                max: round3(Math.max(...flat)),
                ...extra,
            },
        };
    };

    yield frame(`Read a ${width} x ${height} grid, ${balls.length} ball(s), and threshold ${threshold}.`, 0);
    yield frame("Initialize every cell of the field to zero.", 1);

    for (let b = 0; b < balls.length; b += 1) {
        const ball = balls[b] as Ball;
        active = [];
        let updated = 0;
        for (let row = 0; row < height; row += 1) {
            for (let col = 0; col < width; col += 1) {
                const dx = col + 0.5 - ball.x;
                const dy = row + 0.5 - ball.y;
                const contribution = (ball.r * ball.r) / (dx * dx + dy * dy + EPSILON);
                field[row]![col] = (field[row]?.[col] ?? 0) + contribution;
                updated += 1;
                if (contribution >= 0.1) active.push([row, col]);
            }
        }
        yield frame(
            `Ball ${b} at (${ball.x}, ${ball.y}) with radius ${ball.r} updates ${updated} cell(s), strongly weighting ${active.length}.`,
            2,
            { ball: b, contribution: round3((ball.r * ball.r) / EPSILON) },
        );
    }

    active = [];
    yield frame(`All balls are added; compare every field value with the threshold ${threshold}.`, 3);

    for (let row = 0; row < height; row += 1) {
        for (let col = 0; col < width; col += 1) {
            inside[row]![col] = (field[row]?.[col] ?? 0) >= threshold;
        }
    }
    yield frame(`Mark a cell inside when its field is at least ${threshold}; outside otherwise.`, 4);

    const count = inside.flat().filter(Boolean).length;
    yield frame(
        `Done: ${count} of ${width * height} cells are inside, covering area ${count} in cell units.`,
        5,
        { area: count },
    );
}

const module: AlgorithmModule = {
    id: "metaballs",
    name: "Metaballs",
    category: "computer-graphics",
    complexity: { time: "O(W*H*B)", space: "O(W*H)" },
    defaultInput: cloneDefaults(),
    visualType: "grid",
    run,
    pseudocode: [
        "read the grid size, the balls, and the threshold",
        "set field(cell) ← 0 for every cell",
        "for each ball b and cell c: field(c) ← field(c) + r_b² / (d(c, b)² + eps)",
        "after all balls, compare each field value with the threshold",
        "mark a cell inside when field ≥ threshold, outside otherwise",
        "done: report the inside cells, their area, and the field range",
    ],
    education: {
        intuition:
            "Each ball paints a soft hill of influence that is tall at its center and fades with distance. Summing the hills means two nearby balls reinforce each other, and the level set where the sum crosses a threshold bulges into a single smooth shape. Lowering the threshold grows the shape; raising it shrinks and splits it.",
        invariants: [
            "The field is nonnegative because every contribution is nonnegative.",
            "Adding a ball can only increase a cell's field.",
            "The inside set is exactly the set of cells whose field reaches the threshold.",
        ],
        correctness:
            "The field is computed as the exact finite sum of the per-ball kernels at every cell center, so it equals the implicit function it represents. A cell is classified inside exactly when that sum is at least the threshold, which is the definition of the level set. Since each kernel is positive and finite, the sum is finite everywhere and the classification is well defined.",
        complexityRationale:
            "Every ball visits every cell once, giving W * H * B kernel evaluations. The field grid holds W * H numbers, and the per-ball active list holds at most W * H pairs, so space is O(W * H).",
        uses: [
            "Modeling blobby organic shapes and fluids",
            "Implicit surface blending in rendering and modeling",
            "Soft-body and particle visual effects",
            "Teaching scalar fields and level sets",
        ],
        references: [
            "J. F. Blinn, A Generalization of Algebraic Surface Drawing, ACM Transactions on Graphics 1 (1982)",
            "K. Perlin and E. M. Hoffert, Hypertexture, SIGGRAPH 1989",
            "W. Lorensen and H. Cline, Marching Cubes: A High Resolution 3D Surface Construction Algorithm, SIGGRAPH 1987",
        ],
        workedExample:
            "At a cell one unit from a ball with radius 2 the contribution is 4 / (1 + 0.25) = 3.2, well above a threshold of 1. At three units it is 4 / (9 + 0.25) = 0.43, below the threshold. Two balls each contributing 0.6 blend into an inside cell even though neither alone reaches the threshold.",
    },
};

export default module;
