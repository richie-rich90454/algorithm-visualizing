/**
 * brahmagupta-cyclic-quadrilateral-area.ts - Brahmagupta's Formula
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Computes the area of a cyclic quadrilateral from its four side lengths:
 *
 *   s    = (a + b + c + d) / 2
 *   area = sqrt((s - a)(s - b)(s - c)(s - d))
 *
 * It generalizes Heron's formula from triangles to cyclic quadrilaterals,
 * where all four vertices lie on one circle.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(1)
 *   Space: O(1)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The four vertices are nodes on a common circle, joined by edges that
 *     carry their side lengths.
 *   - The side being folded into the product is YELLOW (comparing).
 *   - The finished quadrilateral is GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - A cyclic quadrilateral has opposite angles summing to 180 degrees.
 *   - The maximum-area quadrilateral with given sides is cyclic.
 */
import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

function cyclicVertices(sides: number[]): Array<[number, number]> {
    const [a = 0, b = 0, c = 0, d = 0] = sides;
    const s = (a + b + c + d) / 2;
    const product = Math.max(1e-9, (s - a) * (s - b) * (s - c) * (s - d));
    const radius =
        0.25 * Math.sqrt(Math.max(0, ((a * b + c * d) * (a * c + b * d) * (a * d + b * c)) / product));
    const points: Array<[number, number]> = [];
    let angle = 0;
    for (const side of sides) {
        points.push([radius * Math.cos(angle), radius * Math.sin(angle)]);
        angle += 2 * Math.asin(Math.min(1, side / (2 * radius || 1)));
    }
    return points;
}

function makeNodes(points: Array<[number, number]>): VisualEntity[] {
    return points.map(([x, y], index) => ({
        id: `q-${index}`,
        type: "node" as const,
        label: `V${index}`,
        value: [x, y],
        state: "unvisited" as const,
        x: x * 30,
        y: -y * 30,
        width: 0,
        height: 0,
        metadata: { index },
    }));
}

function makeEdges(sides: number[], states: Map<number, EntityState> = new Map()): VisualEdge[] {
    return sides.map((side, index) => ({
        id: `e-${index}`,
        sourceId: `q-${index}`,
        targetId: `q-${(index + 1) % sides.length}`,
        label: String(side),
        state: states.get(index) ?? "idle",
        directed: false,
    }));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { sides?: number[] } | null) ?? {};
    const sides = task.sides && task.sides.length === 4 ? task.sides : [3, 4, 5, 6];
    const [a = 0, b = 0, c = 0, d = 0] = sides;
    const points = cyclicVertices(sides);
    const nodes = makeNodes(points);
    const s = (a + b + c + d) / 2;
    let step = 0;
    yield {
        stepNumber: step,
        entities: nodes.map((e) => ({ ...e })),
        edges: makeEdges(sides),
        description: `Cyclic quadrilateral with sides ${sides.join(", ")}.`,
        codeLineNumber: 0,
        layout: "point",
        meta: { sides },
    };
    step += 1;
    yield {
        stepNumber: step,
        entities: nodes.map((e) => ({ ...e })),
        edges: makeEdges(sides),
        description: `Semiperimeter s = (${a} + ${b} + ${c} + ${d}) / 2 = ${s}.`,
        codeLineNumber: 1,
        layout: "point",
        meta: { s },
    };
    step += 1;
    let product = 1;
    const factors = [s - a, s - b, s - c, s - d];
    for (let i = 0; i < factors.length; i += 1) {
        product *= factors[i] ?? 0;
        yield {
            stepNumber: step,
            entities: nodes.map((e) => ({ ...e })),
            edges: makeEdges(sides, new Map([[i, "comparing"]])),
            description: `Multiply by (s - side ${i}) = ${(factors[i] ?? 0).toFixed(4)}; product ${product.toFixed(4)}.`,
            codeLineNumber: 2,
            layout: "point",
            meta: { s, product },
        };
        step += 1;
    }
    const area = Math.sqrt(Math.max(0, product));
    yield {
        stepNumber: step,
        entities: nodes.map((e) => ({ ...e })),
        edges: makeEdges(sides),
        description: `Area = sqrt(${product.toFixed(4)}) = ${area.toFixed(4)}.`,
        codeLineNumber: 3,
        layout: "point",
        meta: { product, area },
    };
    step += 1;
    yield {
        stepNumber: step,
        entities: nodes.map((e) => ({ ...e, state: "sorted" as EntityState })),
        edges: makeEdges(
            sides,
            new Map<number, EntityState>(sides.map((_, i) => [i, "sorted" as EntityState])),
        ),
        description: `Done: cyclic quadrilateral area ${area.toFixed(4)}.`,
        codeLineNumber: 4,
        layout: "point",
        meta: { answer: area },
    };
}

const module: AlgorithmModule = {
    id: "brahmagupta-cyclic-quadrilateral-area",
    name: "Brahmagupta Cyclic Quadrilateral Area",
    category: "geometry",
    complexity: { time: "O(1)", space: "O(1)" },
    defaultInput: { sides: [3, 4, 5, 6] },
    visualType: "point",
    run,
    pseudocode: [
        "start from the four side lengths a, b, c, d",
        "semiperimeter s <- (a + b + c + d) / 2",
        "product <- (s - a)(s - b)(s - c)(s - d)",
        "area <- sqrt(product)",
        "done: area of the cyclic quadrilateral",
    ],
    education: {
        intuition:
            "Heron's formula computes a triangle's area from its three sides. A cyclic quadrilateral behaves like two triangles glued along a diagonal whose length is fixed by the circle condition, so the same semiperimeter trick extends to four sides. The product of the four deficits from the semiperimeter is exactly the squared area.",
        invariants: [
            "All four vertices lie on one circle, so opposite angles sum to 180 degrees.",
            "The semiperimeter is half the perimeter.",
            "Each factor (s - side) is non-negative for a valid cyclic quadrilateral.",
        ],
        correctness:
            "Split the cyclic quadrilateral along a diagonal into two triangles sharing that diagonal. Applying the law of cosines with opposite angles that sum to 180 degrees lets the diagonal cancel, leaving the area squared equal to the product of the four semiperimeter deficits. Taking the square root recovers the area. For a degenerate quadrilateral, one factor vanishes and the area is zero, as expected.",
        complexityRationale:
            "The formula performs a fixed number of additions, multiplications, and one square root, so time and space are constant.",
        uses: [
            "Computing land areas from measured boundary lengths",
            "Estimating the area of roughly circular plots",
            "A classical identity in geometry competitions",
        ],
        references: [
            "Brahmagupta, Brahmasphutasiddhanta, 628",
            "Coxeter and Greitzer, Geometry Revisited",
        ],
        workedExample:
            "For sides 3, 4, 5, 6 the semiperimeter is 9 and the product is 6*5*4*3 = 360, so the area is the square root of 360, about 18.9737.",
    },
};

export default module;
