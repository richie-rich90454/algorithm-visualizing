/**
 * clifford-attractor.ts - Clifford Strange Attractor
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The Clifford map is a pair of coupled trigonometric recurrences:
 *
 *   x' = sin(a·y) + c·cos(a·x)
 *   y' = sin(b·x) + d·cos(b·y)
 *
 * Starting from a single point and iterating thousands of times, the orbit
 * never repeats yet stays inside a bounded region. Plotted as a point cloud it
 * reveals a filigree "strange attractor": a fractal set that nearby orbits are
 * drawn toward. Small changes to a, b, c, or d reshape it completely.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(iterations)
 *   Space: O(iterations) for the plotted points
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One node per iterated point, placed in the plane and mirrored to screen y.
 *   - Points are revealed in batches so the attractor builds up over time.
 *   - meta carries the parameters, bounds, and the latest point.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The orbit is bounded because sine and cosine lie in [-1, 1].
 *   - The map is deterministic: the same parameters give the same points.
 *   - The point cloud is independent of the starting point after many steps.
 */

import type { AlgorithmModule, MetaValue, VisualEntity, VisualFrame } from "@/types";

interface Task {
    a: number;
    b: number;
    c: number;
    d: number;
    iterations: number;
    batches: number;
}

const DEFAULT_TASK: Task = { a: -1.4, b: 1.6, c: 1.0, d: 0.7, iterations: 1200, batches: 24 };
const SCALE = 70;

function normalize(input: unknown): Task {
    const task = (input as Partial<Task> | null) ?? {};
    const num = (value: unknown, fallback: number, min: number, max: number): number =>
        Number.isFinite(Number(value)) ? Math.max(min, Math.min(max, Number(value))) : fallback;
    return {
        a: num(task.a, DEFAULT_TASK.a, -3, 3),
        b: num(task.b, DEFAULT_TASK.b, -3, 3),
        c: num(task.c, DEFAULT_TASK.c, -3, 3),
        d: num(task.d, DEFAULT_TASK.d, -3, 3),
        iterations: Math.trunc(num(task.iterations, DEFAULT_TASK.iterations, 100, 3000)),
        batches: Math.trunc(num(task.batches, DEFAULT_TASK.batches, 4, 60)),
    };
}

const round4 = (value: number): number => Number(value.toFixed(4));

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const { a, b, c, d, iterations, batches } = normalize(input);
    let x = 1;
    let y = 1;
    const points: Array<[number, number]> = [];
    let step = 0;
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;

    const frame = (description: string, line: number, extra: Record<string, MetaValue> = {}): VisualFrame => {
        const entities: VisualEntity[] = points.map(([px, py], index) => ({
            id: `p-${index}`,
            type: "node",
            label: "",
            value: [round4(px), round4(py)],
            state: "sorted",
            x: round4(px * SCALE),
            y: round4(-py * SCALE),
            width: 2,
            height: 2,
            metadata: { index, x: round4(px), y: round4(py) },
        }));
        return {
            stepNumber: step++,
            entities,
            edges: [],
            description,
            codeLineNumber: line,
            layout: "point",
            meta: {
                a,
                b,
                c,
                d,
                iterations,
                pointCount: points.length,
                bounds: [round4(minX), round4(maxX), round4(minY), round4(maxY)],
                lastPoint: [round4(x), round4(y)],
                ...extra,
            },
        };
    };

    yield frame(`Start at (1, 1) with a=${a}, b=${b}, c=${c}, d=${d}.`, 0);

    const perBatch = Math.ceil(iterations / batches);
    let inBatch = 0;
    let batch = 0;
    for (let i = 0; i < iterations; i += 1) {
        const nx = Math.sin(a * y) + c * Math.cos(a * x);
        const ny = Math.sin(b * x) + d * Math.cos(b * y);
        x = nx;
        y = ny;
        points.push([x, y]);
        minX = Math.min(minX, x);
        maxX = Math.max(maxX, x);
        minY = Math.min(minY, y);
        maxY = Math.max(maxY, y);
        inBatch += 1;

        if (inBatch === perBatch || i === iterations - 1) {
            const line = 1 + (batch % 3);
            const phase =
                line === 1
                    ? `x ← sin(a·y) + c·cos(a·x)`
                    : line === 2
                      ? `y ← sin(b·x) + d·cos(b·y)`
                      : `plot each iterated point`;
            yield frame(`Batch ${batch + 1}: ${phase} (${points.length} points so far).`, line);
            batch += 1;
            inBatch = 0;
        }
    }

    yield frame(
        `The cloud fills the box x ∈ [${round4(minX)}, ${round4(maxX)}], y ∈ [${round4(minY)}, ${round4(maxY)}].`,
        4,
    );
    yield frame(`Done: ${points.length} points trace the Clifford attractor.`, 5, {
        bounds: [round4(minX), round4(maxX), round4(minY), round4(maxY)],
    });
}

const module: AlgorithmModule = {
    id: "clifford-attractor",
    name: "Clifford Strange Attractor",
    category: "computer-graphics",
    complexity: { time: "O(iterations)", space: "O(iterations)" },
    defaultInput: { ...DEFAULT_TASK },
    visualType: "point",
    run,
    pseudocode: [
        "start at (x, y) = (1, 1) with parameters a, b, c, d",
        "x ← sin(a·y) + c·cos(a·x)",
        "y ← sin(b·x) + d·cos(b·y)",
        "plot the point (x, y) and repeat",
        "accumulate many points to reveal the attractor",
        "done: the points trace the Clifford attractor",
    ],
    education: {
        intuition:
            "Each step is a smooth-but-folded map: sine and cosine bend the plane back over itself, so a single starting point is stretched and folded until its orbit densely fills a thin fractal set. Plotting the orbit is like watching one thread trace the shape of the whole attractor.",
        invariants: [
            "Every coordinate stays in [-(1+|c|), 1+|c|] for x and [-(1+|d|), 1+|d|] for y.",
            "The sequence is fully determined by the parameters and the start point.",
            "The plotted set is a subset of the forward orbit of (1, 1).",
        ],
        correctness:
            "The loop assigns x and y to the exact right-hand sides of the two recurrences using the previous pair, so each plotted point is the true image of the last under the Clifford map. Bounding follows from |sin| ≤ 1 and |cos| ≤ 1, which gives |x'| ≤ 1 + |c| and |y'| ≤ 1 + |d|. Determinism follows because every operation is a pure floating-point function of the previous state.",
        complexityRationale:
            "One iteration performs a constant number of trigonometric operations and appends one point, so n iterations cost O(n) time and store O(n) points. Each frame copies the accumulated cloud, which is also linear in the point count.",
        uses: [
            "Generative art and procedural textures",
            "Visualizing chaotic dynamics and fractal sets",
            "Teaching iterated maps and sensitive dependence",
            "Backgrounds and motion-graphics elements",
        ],
        references: [
            "P. Clifford and R. Entwisle, The attractors of the Clifford map, 1992",
            "J. Sprott, Chaos and Time-Series Analysis, Oxford University Press, 2003",
            "H.-O. Peitgen, H. Jürgens, and D. Saupe, Chaos and Fractals, Springer, 2004",
        ],
        workedExample:
            "With a = -1.4, b = 1.6, c = 1.0, d = 0.7 and start (1, 1): x' = sin(-1.4) + cos(-1.4) ≈ -0.985 + 0.170 = -0.815 and y' = sin(1.6) + 0.7·cos(1.6) ≈ 0.9996 - 0.020 = 0.980. The next iterate feeds (-0.815, 0.980) back into the same formulas.",
    },
};

export default module;
