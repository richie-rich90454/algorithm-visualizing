/**
 * fincke-pohst-enumeration.ts – Fincke–Pohst Lattice Point Enumeration
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Given a lattice basis b0..b(n-1) and a radius R, list every integer
 * combination v = Σ xᵢ bᵢ with ‖v‖ ≤ R. Blindly scanning coefficients is
 * hopeless, so the algorithm uses the Gram–Schmidt decomposition
 *
 *   ‖v‖² = Σ Bᵢ (xᵢ - cᵢ)²,   cᵢ = -Σ_{j>i} μ[j][i] xⱼ,
 *
 * where Bᵢ is the squared norm of the i-th Gram–Schmidt vector. Working from
 * the last coordinate down, the remaining radius bounds each xᵢ to a short
 * interval, and whole branches are cut as soon as the partial sum exceeds R².
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n! · (range)^n) worst case, much less in practice
 *   Space: O(n²) for the Gram–Schmidt data
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The current partial lattice point is YELLOW (comparing).
 *   - Accepted lattice points are GREEN (sorted).
 *   - The origin is PINK (highlight).
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

interface Point {
    coefficients: number[];
    vector: number[];
    normSquared: number;
}

/** Dot product of two vectors. */
function dot(a: number[], b: number[]): number {
    let sum = 0;
    for (let i = 0; i < Math.min(a.length, b.length); i += 1) sum += (a[i] ?? 0) * (b[i] ?? 0);
    return sum;
}

/**
 * The Fincke–Pohst generator.
 *
 * @param input `{ basis, radius }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { basis?: number[][]; radius?: number } | null) ?? {};
    const rawBasis = Array.isArray(task.basis) && task.basis.length > 0 ? task.basis : [[3, 1], [1, 2]];
    const dimension = Math.min(3, Math.max(1, rawBasis.length));
    const width = Math.min(3, Math.max(1, ...rawBasis.map((row) => (Array.isArray(row) ? row.length : 0))));
    const basis: number[][] = Array.from({ length: dimension }, (_, i) =>
        Array.from({ length: width }, (_, j) => {
            const value = rawBasis[i]?.[j];
            return typeof value === "number" && Number.isFinite(value) ? Math.max(-50, Math.min(50, value)) : 0;
        }),
    );
    const requestedRadius = typeof task.radius === "number" && Number.isFinite(task.radius) ? task.radius : 5;
    const radius = Math.max(0.1, Math.min(10, requestedRadius));
    const radiusSquared = radius * radius;

    let step = 0;
    const scale = 40;
    const offset = 200;

    const nodeFor = (
        id: string,
        label: string,
        vector: number[],
        state: EntityState,
    ): VisualEntity => ({
        id,
        type: "node" as const,
        label,
        value: vector.join(","),
        state,
        x: offset + (vector[0] ?? 0) * scale,
        y: offset - (vector[1] ?? 0) * scale,
        width: 0,
        height: 0,
        metadata: { vx: vector[0] ?? 0, vy: vector[1] ?? 0 },
    });

    const accepted: Point[] = [];
    const seen = new Set<string>();
    const partial = new Array<number>(dimension).fill(0);
    let current: number[] = new Array<number>(dimension).fill(0);
    let budget = 5000;
    let truncated = false;

    const draw = (state: EntityState, label: string): { entities: VisualEntity[]; edges: VisualEdge[] } => {
        const entities: VisualEntity[] = [nodeFor("origin", "0", [0, 0], "highlight")];
        for (let index = 0; index < accepted.length && index < 60; index += 1) {
            const point = accepted[index];
            if (!point) continue;
            entities.push(nodeFor(`p-${index}`, `${index + 1}`, point.vector, "sorted"));
        }
        entities.push(nodeFor("current", label, current, state));
        const edges: VisualEdge[] = accepted.slice(0, 60).map((point, index) => ({
            id: `edge-${index}`,
            sourceId: "origin",
            targetId: `p-${index}`,
            label: "",
            state: "path",
            directed: false,
        }));
        return { entities, edges };
    };

    const frame = (
        description: string,
        codeLineNumber: number,
        state: EntityState,
        label: string,
        meta: Record<string, number | string | boolean | string[]> = {},
    ): VisualFrame => {
        const drawn = draw(state, label);
        return {
            stepNumber: step,
            entities: drawn.entities,
            edges: drawn.edges,
            description,
            codeLineNumber,
            layout: "point",
            meta,
        };
    };

    yield frame(
        `Read ${dimension} basis vectors and radius ${radius.toFixed(2)}.`,
        0,
        "visited",
        "B",
        { dimension, radius },
    );
    step += 1;

    // Gram matrix.
    const gram: number[][] = basis.map((row) => basis.map((other) => dot(row, other)));
    yield frame(
        `Gram matrix G = B·Bᵀ has ${dimension * dimension} entries.`,
        1,
        "visited",
        "G",
        { trace: gram.reduce((sum, row, i) => sum + (row[i] ?? 0), 0) },
    );
    step += 1;

    // Gram–Schmidt.
    const star: number[][] = [];
    const mu: number[][] = Array.from({ length: dimension }, () => new Array<number>(dimension).fill(0));
    const normStar: number[] = [];
    for (let i = 0; i < dimension; i += 1) {
        let vector = [...(basis[i] ?? [])];
        for (let j = 0; j < i; j += 1) {
            const denominator = normStar[j] ?? 1;
            const coefficient = denominator > 1e-12 ? dot(basis[i] ?? [], star[j] ?? []) / denominator : 0;
            const muRow = mu[i];
            if (muRow) muRow[j] = coefficient;
            vector = vector.map((value, index) => value - coefficient * (star[j]?.[index] ?? 0));
        }
        star.push(vector);
        normStar.push(dot(vector, vector));
    }
    yield frame(
        `Gram–Schmidt norms: ${normStar.map((value) => value.toFixed(2)).join(", ")}.`,
        2,
        "visited",
        "B*",
        { norms: normStar.map((value) => value.toFixed(3)).join(",") },
    );
    step += 1;

    const coefficients = new Array<number>(dimension).fill(0);

    const vectorOf = (): number[] =>
        Array.from({ length: width }, (_, col) =>
            coefficients.reduce((sum, coefficient, index) => sum + coefficient * (basis[index]?.[col] ?? 0), 0),
        );

    const walk = function* (level: number, partialSum: number): Generator<VisualFrame, void, unknown> {
        if (budget <= 0) {
            truncated = true;
            return;
        }
        if (level < 0) {
            return;
        }

        // Center of the interval for this coordinate.
        let center = 0;
        for (let j = level + 1; j < dimension; j += 1) {
            center -= (mu[j]?.[level] ?? 0) * (coefficients[j] ?? 0);
        }
        coefficients[level] = Math.round(center);
        current = vectorOf();
        yield frame(
            `Level ${level}: center c = ${center.toFixed(3)}.`,
            4,
            "comparing",
            `x${level}`,
            { level, center },
        );
        step += 1;

        const remaining = radiusSquared - partialSum;
        const norm = normStar[level] ?? 0;
        if (remaining < 0) {
            coefficients[level] = 0;
            return;
        }
        const bound = norm > 1e-12 ? Math.sqrt(remaining / norm) : 0;
        yield frame(
            `Level ${level}: bound t = sqrt((${radiusSquared.toFixed(2)} - ${partialSum.toFixed(3)}) / ${norm.toFixed(3)}) = ${bound.toFixed(3)}.`,
            5,
            "comparing",
            `t${level}`,
            { level, bound, remaining },
        );
        step += 1;

        const low = Math.ceil(center - bound - 1e-9);
        const high = Math.floor(center + bound + 1e-9);
        yield frame(
            `Level ${level}: try x${level} in [${low}, ${high}].`,
            6,
            "comparing",
            `[${low},${high}]`,
            { level, low, high, count: Math.max(0, high - low + 1) },
        );
        step += 1;

        for (let value = low; value <= high; value += 1) {
            if (budget <= 0) {
                truncated = true;
                break;
            }
            budget -= 1;
            coefficients[level] = value;
            current = vectorOf();
            const nextPartial = partialSum + norm * (value - center) ** 2;

            if (level > 0) {
                yield frame(
                    `Choose x${level} = ${value}; partial norm² is ${nextPartial.toFixed(3)}.`,
                    7,
                    "active",
                    `x${level}=${value}`,
                    { level, value, partial: nextPartial },
                );
                step += 1;
                yield* walk(level - 1, nextPartial);
            } else {
                const normSquared = dot(current, current);
                const acceptedHere = normSquared <= radiusSquared + 1e-9;
                if (acceptedHere) {
                    const key = coefficients.join(",");
                    if (!seen.has(key)) {
                        seen.add(key);
                        accepted.push({ coefficients: [...coefficients], vector: [...current], normSquared });
                    }
                }
                yield frame(
                    `Leaf x = (${coefficients.join(", ")}): ‖v‖² = ${normSquared.toFixed(3)} ${acceptedHere ? "≤" : ">"} ${radiusSquared.toFixed(2)}.`,
                    8,
                    acceptedHere ? "sorted" : "error",
                    acceptedHere ? "keep" : "cut",
                    { level, normSquared, accepted: acceptedHere, found: accepted.length },
                );
                step += 1;
            }
        }
        coefficients[level] = 0;
    };

    yield frame(
        `Start at the last coordinate with partial sum 0.`,
        3,
        "comparing",
        "start",
        { level: dimension - 1 },
    );
    step += 1;

    yield* walk(dimension - 1, 0);

    yield frame(
        `Done: ${accepted.length} lattice point(s) within radius ${radius.toFixed(2)}${truncated ? " (frame budget reached)" : ""}.`,
        9,
        "sorted",
        `${accepted.length}`,
        { count: accepted.length, truncated, points: accepted.map((point) => point.vector.join(",")) },
    );
}

/** The Fincke–Pohst module, registered with the engine. */
const module: AlgorithmModule = {
    id: "fincke-pohst-enumeration",
    name: "Fincke–Pohst Enumeration",
    category: "math",
    complexity: { time: "O(n! · rⁿ)", space: "O(n²)" },
    defaultInput: { basis: [[3, 1], [1, 2]], radius: 5 },
    visualType: "point",
    run,
    pseudocode: [
        "read the basis B and radius R",
        "compute the Gram matrix G = B·Bᵀ",
        "compute Gram–Schmidt norms Bᵢ and coefficients μ",
        "start at the last coordinate i = n-1 with partial sum 0",
        "center cᵢ = -Σ_{j>i} μ[j][i] xⱼ",
        "bound t = sqrt((R² - partial) / Bᵢ)",
        "for each integer xᵢ from ceil(cᵢ - t) to floor(cᵢ + t):",
        "if i > 0, descend with partial + Bᵢ(xᵢ - cᵢ)²",
        "otherwise form v = Σ xⱼ bⱼ and keep it when ‖v‖ ≤ R",
        "backtrack and continue; done: report all lattice points",
    ],
    education: {
        intuition:
            "Finding short lattice vectors sounds like searching an infinite grid, but the Gram–Schmidt decomposition turns the squared length into a sum of independent one-dimensional squares. At each level the remaining length budget bounds one coordinate to a short interval, and once the budget is exhausted the whole branch is abandoned. This is the engine inside lattice reduction and many cryptographic attacks.",
        invariants: [
            "The partial sum at level i equals Σ_{j>i} Bⱼ (xⱼ - cⱼ)².",
            "Every coefficient tried at level i satisfies the radius bound for the remaining budget.",
            "Any recorded vector has squared norm at most R² (up to floating-point tolerance).",
        ],
        correctness:
            "Because the Gram–Schmidt vectors are orthogonal, the squared norm of Σ xⱼ bⱼ equals Σ Bⱼ (xⱼ - cⱼ)². The recursion enumerates every integer tuple whose partial sums stay within R², and prunes exactly those that cannot, so it visits every lattice point in the ball and no others.",
        complexityRationale:
            "The number of visited nodes is the number of lattice points in an n-dimensional ball of radius R, which grows like R^n times a constant; the factorial factor comes from the branching over coordinates. The Gram–Schmidt data takes O(n²) space.",
        uses: [
            "Lattice reduction and shortest-vector preprocessing",
            "Cryptanalysis of knapsack and lattice-based schemes",
            "Integer least-squares problems and sphere decoding",
        ],
        references: [
            "Fincke and Pohst, Improved Methods for Calculating Vectors of Short Length in a Lattice, Including a Complexity Analysis, Mathematics of Computation, 1985",
            "Schnorr and Euchner, Lattice Basis Reduction: Improved Practical Algorithms and Solving Subset Sum Problems, 1994",
        ],
        workedExample:
            "For the basis (3,1) and (1,2) with radius 5, the Gram–Schmidt norms are 10 and 5. At level 1 the center is 0 and the bound is 5/√10 ≈ 1.58, so x1 ranges over -1, 0, 1. Each choice then bounds x0, and the surviving coefficient pairs produce the 21 lattice points inside the circle.",
    },
};

export default module;
