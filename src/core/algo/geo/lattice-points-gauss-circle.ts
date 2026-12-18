/**
 * lattice-points-gauss-circle.ts – Gauss circle problem: count integer
 * lattice points with x²+y²≤r². Default r=2 gives 13 points.
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

function node(id: string, x: number, y: number, label: string, state: EntityState): VisualEntity {
    return {
        id,
        type: "node" as const,
        label,
        value: [x, y],
        state,
        x,
        y,
        width: 0,
        height: 0,
        metadata: {},
    };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { radius?: number } | null) ?? {};
    // Cap the radius so the scan stays bounded; the default is unaffected.
    const r = Math.min(Number(task.radius ?? 2), 60);
    let step = 0;
    if (!(r >= 0)) {
        yield {
            stepNumber: step,
            entities: [node("o", 0, 0, "∅", "comparing")],
            edges: [],
            description: "Radius must be ≥ 0.",
            codeLineNumber: 0,
            layout: "point",
            meta: { count: 0 },
        };
        return;
    }
    const R = Math.ceil(r);
    const inside: Array<[number, number]> = [];
    const outside: Array<[number, number]> = [];
    for (let x = -R - 1; x <= R + 1; x += 1)
        for (let y = -R - 1; y <= R + 1; y += 1) {
            (x * x + y * y <= r * r + 1e-9 ? inside : outside).push([x, y]);
        }
    const shells = new Map<number, Array<[number, number]>>();
    for (const p of inside) {
        const s = p[0] * p[0] + p[1] * p[1];
        if (!shells.has(s)) shells.set(s, []);
        shells.get(s)!.push(p);
    }
    const keys = [...shells.keys()].sort((a, b) => a - b);
    yield {
        stepNumber: step,
        entities: [node("o", 0, 0, "r=" + r, "highlight")],
        edges: [],
        description: `Start from radius ${r} and area estimate ${(Math.PI * r * r).toFixed(2)}.`,
        codeLineNumber: 0,
        layout: "point",
        meta: { radius: r },
    };
    step += 1;
    yield {
        stepNumber: step,
        entities: [node("o", 0, 0, "r=" + r, "highlight")],
        edges: [],
        description: `Scanned the bounding square: ${inside.length} point(s) inside, ${outside.length} outside.`,
        codeLineNumber: 1,
        layout: "point",
        meta: { radius: r, inside: inside.length },
    };
    step += 1;
    yield {
        stepNumber: step,
        entities: [node("o", 0, 0, "r=" + r, "highlight")],
        edges: [],
        description: `Counting lattice points with x²+y²≤${r}² (πr²≈${(Math.PI * r * r).toFixed(2)}).`,
        codeLineNumber: 2,
        layout: "point",
        meta: { radius: r },
    };
    step += 1;
    const shown: VisualEntity[] = [];
    for (let s = 0; s < keys.length && step < 10; s += 1) {
        for (const [x, y] of shells.get(keys[s]!)!)
            shown.push(node(`q-${x}-${y}`, x, y, "", "sorted"));
        yield {
            stepNumber: step,
            entities: [...shown.map((e) => ({ ...e })), node("o", 0, 0, "r=" + r, "highlight")],
            edges: [],
            description: `Shell x²+y²=${keys[s]}: ${shown.length} inside so far.`,
            codeLineNumber: 3,
            layout: "point",
            meta: { shell: keys[s], inside: shown.length },
        };
        step += 1;
    }
    yield {
        stepNumber: step,
        entities: [...shown.map((e) => ({ ...e })), node("o", 0, 0, "r=" + r, "highlight")],
        edges: [],
        description: `All shells tallied outward from the origin.`,
        codeLineNumber: 4,
        layout: "point",
        meta: { shellCount: keys.length, inside: shown.length },
    };
    step += 1;
    yield {
        stepNumber: step,
        entities: [...shown.map((e) => ({ ...e })), node("o", 0, 0, "r=" + r, "highlight")],
        edges: [],
        description: `N(${r})=${inside.length}; error vs πr² is ${(inside.length - Math.PI * r * r).toFixed(2)}.`,
        codeLineNumber: 5,
        layout: "point",
        meta: { count: inside.length, points: inside.map(([x, y]) => `${x},${y}`) },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "The Gauss circle problem asks how many integer grid points lie inside or on a circle of radius r centered at the origin. The answer is found by checking each lattice point in the bounding square and testing whether its squared distance is at most r squared.",
        invariants: [
            "A counted point has integer coordinates and x^2 + y^2 <= r^2.",
            "Points outside the square from -r to r cannot qualify.",
            "The count is symmetric under reflections across both axes.",
        ],
        correctness:
            "Enumerating every integer x and y from -r to r covers all lattice points that could lie in the disk, since any point with |x| > r or |y| > r has squared distance greater than r^2. The inequality test accepts exactly those inside or on the circle, so the total count is correct. Symmetry can be used to group points but does not change the result.",
        complexityRationale:
            "The double loop visits (2r+1)^2 candidate points, so time is O(r^2) and no persistent storage is needed, giving O(1) space.",
        uses: [
            "Studying error terms in the Gauss circle problem",
            "Counting grid cells covered by a disk in rasterization",
            "Testing integer lattice approximations in number theory",
        ],
        references: [
            "Gauss, De nexu inter multitudinem classium, 1834",
            "Titchmarsh, The Theory of the Riemann Zeta-Function, Chapter 12",
        ],
        workedExample:
            "For r = 2, the origin contributes 1 point, the axis points at distance 1 and 2 contribute 8, and the four diagonal points (+/-1, +/-1) contribute 4, for a total of 13 lattice points.",
    },

    id: "lattice-points-gauss-circle",
    name: "Lattice Points (Gauss Circle)",
    category: "geometry",
    complexity: { time: "O(r²)", space: "O(r²)" },
    defaultInput: { radius: 2 },
    visualType: "graph",
    run,
    pseudocode: [
        "start from radius r and the area estimate pi r squared",
        "scan integer grid points inside the bounding square",
        "keep points with x squared plus y squared within r squared",
        "group kept points into shells by radius squared",
        "tally shells outward from the origin",
        "done: total count N(r) approximates pi r squared",
    ],
};

export default module;
