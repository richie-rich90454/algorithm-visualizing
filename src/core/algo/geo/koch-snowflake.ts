/**
 * koch-snowflake.ts - The Koch Snowflake
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Starts with an equilateral triangle and repeatedly replaces the middle third
 * of every edge with the two other sides of a smaller equilateral triangle
 * pointing outward. After n rounds the boundary has 3 * 4^n edges, each of
 * length s / 3^n, so the perimeter is
 *
 *   P_n = 3s * (4/3)^n
 *
 * which grows without bound even though the enclosed area stays finite.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(4^n) for n rounds
 *   Space: O(4^n)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The boundary is a closed polyline of nodes joined by edges.
 *   - Newly added vertices are YELLOW (comparing) during a round.
 *   - The finished snowflake is GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The curve is continuous and closed at every round.
 *   - The perimeter diverges while the area converges.
 *   - The limit curve has Hausdorff dimension log 4 / log 3.
 */
import type {
    AlgorithmModule,
    MetaValue,
    VisualEdge,
    VisualEntity,
    VisualFrame,
} from "@/types";

type Pt = [number, number];

function toNumber(value: unknown): number {
    return typeof value === "number" && Number.isFinite(value) ? value : 0;
}

function parseInput(input: unknown): { side: number; rounds: number } {
    const task = (input as { side?: unknown; rounds?: unknown } | null) ?? {};
    const side = Math.min(Math.max(toNumber(task.side) || 4, 1), 8);
    const rounds = Math.min(Math.max(Math.round(toNumber(task.rounds) || 3), 1), 4);
    return { side, rounds };
}

function splitEdges(points: Pt[]): Pt[] {
    const out: Pt[] = [];
    for (let index = 0; index < points.length - 1; index += 1) {
        const [px = 0, py = 0] = points[index] ?? [0, 0];
        const [qx = 0, qy = 0] = points[index + 1] ?? [0, 0];
        out.push([px, py], [px + (qx - px) / 3, py + (qy - py) / 3], [
            px + (2 * (qx - px)) / 3,
            py + (2 * (qy - py)) / 3,
        ]);
    }
    out.push(points[points.length - 1] ?? [0, 0]);
    return out;
}

function kochRound(points: Pt[]): Pt[] {
    const angle = -Math.PI / 3;
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    const out: Pt[] = [];
    for (let index = 0; index < points.length - 1; index += 1) {
        const [px = 0, py = 0] = points[index] ?? [0, 0];
        const [qx = 0, qy = 0] = points[index + 1] ?? [0, 0];
        const dx = (qx - px) / 3;
        const dy = (qy - py) / 3;
        const a: Pt = [px + dx, py + dy];
        const b: Pt = [px + 2 * dx, py + 2 * dy];
        const apex: Pt = [a[0] + dx * cos - dy * sin, a[1] + dx * sin + dy * cos];
        out.push([px, py], a, apex, b);
    }
    out.push(points[points.length - 1] ?? [0, 0]);
    return out;
}

function perimeter(points: Pt[]): number {
    let total = 0;
    for (let index = 0; index < points.length - 1; index += 1) {
        const [px = 0, py = 0] = points[index] ?? [0, 0];
        const [qx = 0, qy = 0] = points[index + 1] ?? [0, 0];
        total += Math.hypot(qx - px, qy - py);
    }
    return total;
}

/**
 * Koch snowflake generator.
 *
 * @param input `{ side?: number, rounds?: number }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const { side, rounds } = parseInput(input);
    const height = (side * Math.sqrt(3)) / 2;
    const scale = Math.min(90, 320 / side);
    const A: Pt = [0, 0];
    const B: Pt = [side, 0];
    const C: Pt = [side / 2, height];
    let points: Pt[] = [A, B, C, A];
    let step = 0;

    const snapshot = (
        line: number,
        polyline: Pt[],
        description: string,
        meta: Record<string, MetaValue> = {},
        fresh = -1,
    ): VisualFrame => {
        const entities: VisualEntity[] = polyline.map((point, index) => ({
            id: `k-${index}`,
            type: "node",
            label: "",
            value: point,
            state: index === fresh ? "comparing" : "idle",
            x: point[0] * scale,
            y: -point[1] * scale,
            width: 0,
            height: 0,
            metadata: { x: Number(point[0].toFixed(6)), y: Number(point[1].toFixed(6)) },
        }));
        const edges: VisualEdge[] = [];
        for (let index = 0; index < polyline.length - 1; index += 1) {
            edges.push({
                id: `ke-${index}`,
                sourceId: `k-${index}`,
                targetId: `k-${index + 1}`,
                label: "",
                state: "idle",
                directed: false,
            });
        }
        return {
            stepNumber: step++,
            entities,
            edges,
            description,
            codeLineNumber: line,
            layout: "point",
            meta,
        };
    };

    yield snapshot(0, points, `Start with an equilateral triangle of side ${side}.`, {
        side,
        segments: 3,
    });

    for (let round = 1; round <= rounds; round += 1) {
        const split = splitEdges(points);
        yield snapshot(
            1,
            split,
            `Round ${round}: split every edge into three equal parts.`,
            { round, segments: split.length - 1 },
        );
        const next = kochRound(points);
        yield snapshot(
            2,
            next,
            `Round ${round}: replace each middle third with two sides of an outward triangle.`,
            { round, segments: next.length - 1 },
        );
        points = next;
        yield snapshot(
            3,
            points,
            `Round ${round} complete: ${points.length - 1} edges, perimeter ${perimeter(points).toFixed(4)}.`,
            {
                round,
                segments: points.length - 1,
                perimeter: Number(perimeter(points).toFixed(6)),
                edgeLength: Number((side / 3 ** round).toFixed(9)),
            },
            points.length - 2,
        );
    }

    const finalPerimeter = perimeter(points);
    yield snapshot(
        4,
        points,
        `After ${rounds} rounds: ${points.length - 1} edges and perimeter ${finalPerimeter.toFixed(4)} = 3*${side}*(4/3)^${rounds}.`,
        {
            rounds,
            segments: points.length - 1,
            perimeter: Number(finalPerimeter.toFixed(6)),
            expected: Number((3 * side * (4 / 3) ** rounds).toFixed(6)),
        },
    );
    yield snapshot(5, points, "Done: the snowflake boundary.", {
        rounds,
        segments: points.length - 1,
    });
}

/** The Koch snowflake module, registered with the engine. */
const module: AlgorithmModule = {
    id: "koch-snowflake",
    name: "Koch Snowflake",
    category: "geometry",
    complexity: { time: "O(4^n)", space: "O(4^n)" },
    defaultInput: { side: 4, rounds: 3 },
    visualType: "point",
    run,
    pseudocode: [
        "start with an equilateral triangle",
        "for each edge, split it into three equal parts",
        "replace the middle part with two sides of an equilateral triangle built outward",
        "repeat for the new edges, one round at a time",
        "after n rounds there are 3 * 4^n edges and perimeter 3s(4/3)^n",
        "done: the snowflake boundary",
    ],
    education: {
        intuition:
            "The Koch construction is a feedback loop on the boundary. Every straight piece is replaced by a bumpy piece that is longer by a factor of 4/3, so the boundary keeps gaining length at every scale. The enclosed region barely grows, which is why a finite area ends up wrapped in an infinite perimeter.",
        invariants: [
            "The polyline is closed and continuous after every round.",
            "All edges in one round have the same length, s / 3^n.",
            "The number of edges is exactly 3 * 4^n.",
        ],
        correctness:
            "Initially there are 3 edges of length s. Each round replaces one edge by four edges of one third the length, so edge count multiplies by 4 and length per edge divides by 3. Induction gives 3 * 4^n edges of length s / 3^n, hence perimeter 3s(4/3)^n. The replacement keeps the endpoints of every edge fixed and adds points on the outside, so the curve stays closed and contains the previous one.",
        complexityRationale:
            "Round n contains 3 * 4^n edges, and the generator stores every vertex, so both time and space are dominated by the geometric growth of the polyline.",
        uses: [
            "Demonstrating fractal dimension and self-similarity",
            "Antenna and material designs that exploit long boundaries",
            "Computer graphics exercises on recursive subdivision",
        ],
        references: [
            "Koch, 'Sur une courbe continue sans tangente', Archiv for Mathematik og Naturvidenskab (1904)",
            "Mandelbrot, The Fractal Geometry of Nature (1982)",
            "Falconer, Fractal Geometry: Mathematical Foundations and Applications (2003)",
        ],
        workedExample:
            "With s = 4: round 0 has 3 edges and perimeter 12. Round 1 has 12 edges of length 4/3 and perimeter 16. Round 2 has 48 edges of length 4/9 and perimeter 64/3 = 21.3333. Round 3 has 192 edges of length 4/27 and perimeter 28.4444.",
    },
};

export default module;
