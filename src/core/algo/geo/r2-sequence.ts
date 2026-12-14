/**
 * r2-sequence.ts - The R2 Low-Discrepancy Sequence
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Generates an infinite sequence of points in the unit square that fills space
 * far more evenly than random sampling. Let rho be the plastic constant, the
 * real root of
 *
 *   rho^3 = rho + 1,   rho = 1.324717957244746...
 *
 * and set a1 = 1/rho, a2 = 1/rho^2. The n-th point is
 *
 *   x_n = frac(0.5 + n*a1)
 *   y_n = frac(0.5 + n*a2)
 *
 * The two step sizes are incommensurate, so the orbit never repeats and its
 * discrepancy decays like O((log N)/N).
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(1) per point
 *   Space: O(1) per point
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The unit square is drawn as four corner nodes joined by edges.
 *   - Each new sample is a node; earlier samples stay visible.
 *   - The current sample is YELLOW (comparing), the rest are BLUE (visited).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Every coordinate lies in [0, 1).
 *   - The sequence is deterministic and has no random seed.
 *   - The plastic constant is the smallest Pisot number greater than one.
 */
import type {
    AlgorithmModule,
    MetaValue,
    VisualEdge,
    VisualEntity,
    VisualFrame,
} from "@/types";

function toNumber(value: unknown): number {
    return typeof value === "number" && Number.isFinite(value) ? value : 0;
}

function parseInput(input: unknown): { count: number } {
    const task = (input as { count?: unknown } | null) ?? {};
    const count = Math.round(toNumber(task.count)) || 48;
    return { count: Math.min(Math.max(count, 4), 80) };
}

/** Newton's method for the plastic constant. */
function plasticConstant(): number {
    let x = 1.3;
    for (let iteration = 0; iteration < 24; iteration += 1) {
        const value = x * x * x - x - 1;
        const slope = 3 * x * x - 1;
        if (Math.abs(slope) < 1e-12) break;
        x -= value / slope;
    }
    return x;
}

function fract(value: number): number {
    return value - Math.floor(value);
}

/**
 * R2 sequence generator.
 *
 * @param input `{ count?: number }` - how many points to emit.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const { count } = parseInput(input);
    const rho = plasticConstant();
    const a1 = 1 / rho;
    const a2 = 1 / (rho * rho);
    const scale = 320;
    const corners: Array<[number, number]> = [
        [0, 0],
        [1, 0],
        [1, 1],
        [0, 1],
    ];
    const entities: VisualEntity[] = corners.map((point, index) => ({
        id: `corner-${index}`,
        type: "node",
        label: "",
        value: point,
        state: "idle",
        x: point[0] * scale,
        y: -point[1] * scale,
        width: 0,
        height: 0,
        metadata: { x: point[0], y: point[1] },
    }));
    const edges: VisualEdge[] = corners.map((_, index) => ({
        id: `border-${index}`,
        sourceId: `corner-${index}`,
        targetId: `corner-${(index + 1) % 4}`,
        label: "",
        state: "idle",
        directed: false,
    }));
    let step = 0;

    const snapshot = (
        line: number,
        description: string,
        meta: Record<string, MetaValue> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: entities.map((entity) => ({ ...entity })),
        edges: edges.map((edge) => ({ ...edge })),
        description,
        codeLineNumber: line,
        layout: "point",
        meta,
    });

    yield snapshot(
        0,
        `Solve rho^3 = rho + 1 by Newton's method: rho = ${rho.toFixed(12)}.`,
        { rho: Number(rho.toFixed(12)), residual: Number((rho ** 3 - rho - 1).toExponential(3)) },
    );
    yield snapshot(
        1,
        `Step sizes a1 = 1/rho = ${a1.toFixed(6)} and a2 = 1/rho^2 = ${a2.toFixed(6)}.`,
        { a1: Number(a1.toFixed(12)), a2: Number(a2.toFixed(12)) },
    );

    for (let index = 0; index < count; index += 1) {
        if (index === 0) {
            yield snapshot(2, "For n = 0, 1, 2, ... generate one point at a time.", {
                count,
            });
        }
        const x = fract(0.5 + index * a1);
        const y = fract(0.5 + index * a2);
        if (index === 0) {
            yield snapshot(
                3,
                `n = 0: x = frac(0.5) = ${x.toFixed(6)}, y = frac(0.5) = ${y.toFixed(6)}.`,
                { x: Number(x.toFixed(12)), y: Number(y.toFixed(12)) },
            );
        }
        entities.forEach((entity) => {
            if (entity.id.startsWith("r-")) entity.state = "visited";
        });
        entities.push({
            id: `r-${index}`,
            type: "node",
            label: "",
            value: [x, y],
            state: "comparing",
            x: x * scale,
            y: -y * scale,
            width: 0,
            height: 0,
            metadata: { x: Number(x.toFixed(12)), y: Number(y.toFixed(12)), index },
        });
        yield snapshot(4, `Plot point ${index} at (${x.toFixed(6)}, ${y.toFixed(6)}).`, {
            index,
            x: Number(x.toFixed(12)),
            y: Number(y.toFixed(12)),
        });
    }

    yield snapshot(5, `Done: ${count} points spread across the unit square.`, {
        count,
        rho: Number(rho.toFixed(12)),
    });
}

/** The R2 sequence module, registered with the engine. */
const module: AlgorithmModule = {
    id: "r2-sequence",
    name: "R2 Low-Discrepancy Sequence",
    category: "geometry",
    complexity: { time: "O(1) per point", space: "O(1) per point" },
    defaultInput: { count: 48 },
    visualType: "point",
    run,
    pseudocode: [
        "rho <- real root of x^3 = x + 1 (the plastic constant)",
        "a1 <- 1/rho, a2 <- 1/rho^2",
        "for n = 0, 1, 2, ...",
        "  x <- frac(0.5 + n*a1), y <- frac(0.5 + n*a2)",
        "  plot (x, y) inside the unit square",
        "done: the points cover the square evenly with low discrepancy",
    ],
    education: {
        intuition:
            "A good sample set should avoid both gaps and clumps. The R2 sequence uses two irrational step sizes that are algebraically linked by the plastic constant, so the two coordinates never fall into a short repeating pattern. Each new point lands in the largest remaining hole, on average, which is why the set looks evenly spread at every prefix length.",
        invariants: [
            "Every coordinate is the fractional part of a real number, hence in [0, 1).",
            "The sequence depends only on n, so any prefix can be regenerated exactly.",
            "rho satisfies rho^3 = rho + 1 and is larger than one.",
        ],
        correctness:
            "The fractional-part map sends n to n*a modulo one, an irrational rotation on the torus because 1, a1, a2 are rationally independent (they are powers of the cubic plastic constant). Such rotations are uniquely ergodic, so the empirical distribution converges to the uniform distribution. The explicit error bound for Kronecker sequences in dimension two is O((log N)^2 / N), and the sharper R2 analysis gives O((log N)/N) for the star discrepancy.",
        complexityRationale:
            "Each point costs two multiplications, two additions, and two floor operations. No state beyond the counter is needed, so time and space per point are constant.",
        uses: [
            "Quasi-Monte Carlo integration and rendering",
            "Even dithering and blue-noise-like sampling",
            "Initializing sensors, particles, or parameter sweeps without clustering",
        ],
        references: [
            "Roberts, 'The Unreasonable Effectiveness of Quasirandom Sequences', blog article (2018)",
            "Martin, 'The Plastic Number', The Mathematical Gazette (2001)",
            "Niederreiter, Random Number Generation and Quasi-Monte Carlo Methods (1992)",
        ],
        workedExample:
            "With rho = 1.324718, a1 = 0.7548777 and a2 = 0.5698403. For n = 0 the point is (0.5, 0.5). For n = 1 it is (0.2548777, 0.0698403), and for n = 2 it is (0.0097554, 0.6396806). The first few points already occupy three different corners of the square.",
    },
};

export default module;
