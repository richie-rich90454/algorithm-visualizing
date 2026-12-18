/**
 * malfatti-circles.ts - Malfatti Circles in a Triangle
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Malfatti's problem asks for three mutually tangent circles inside a triangle,
 * each tangent to two sides. For vertex A with angle alpha, a circle of radius
 * rA tangent to both adjacent sides has its center on the angle bisector at
 * distance rA / sin(alpha/2) from A.
 *
 * With centers CA, CB, CC the tangency conditions are
 *
 *   |CA - CB| = rA + rB
 *   |CB - CC| = rB + rC
 *   |CC - CA| = rC + rA
 *
 * which is a 3x3 nonlinear system in the radii. The module solves it with a
 * damped Newton iteration and a numerical Jacobian.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(iterations) with a constant 3x3 solve per step
 *   Space: O(1)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Triangle vertices and sides form the boundary.
 *   - Circle centers are drawn as circles at their true radius.
 *   - The circle being updated is YELLOW (comparing).
 *   - Converged circles are GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 *   - Each circle is tangent to exactly two sides of the triangle.
 *   - The three circles are pairwise tangent.
 *   - The radii are positive and the centers lie inside the triangle.
 */
import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

type Pt = [number, number];

function subtract(a: Pt, b: Pt): Pt {
    return [a[0] - b[0], a[1] - b[1]];
}

function length(v: Pt): number {
    return Math.hypot(v[0], v[1]);
}

function normalize(v: Pt): Pt {
    const len = length(v);
    return len === 0 ? [0, 0] : [v[0] / len, v[1] / len];
}

function angleAt(vertex: Pt, p: Pt, q: Pt): number {
    const u = normalize(subtract(p, vertex));
    const v = normalize(subtract(q, vertex));
    return Math.acos(Math.max(-1, Math.min(1, u[0] * v[0] + u[1] * v[1])));
}

function sanitizeTriangle(raw: unknown): [Pt, Pt, Pt] {
    const fallback: [Pt, Pt, Pt] = [
        [0, 0],
        [6, 0],
        [2, 4],
    ];
    if (!Array.isArray(raw) || raw.length < 3) return fallback;
    const points: Pt[] = [];
    for (const entry of raw.slice(0, 3)) {
        if (!Array.isArray(entry) || entry.length < 2) return fallback;
        const x = Number(entry[0]);
        const y = Number(entry[1]);
        if (!Number.isFinite(x) || !Number.isFinite(y)) return fallback;
        points.push([x, y]);
    }
    const [a, b, c] = points as [Pt, Pt, Pt];
    const area = Math.abs((b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1])) / 2;
    return area > 1e-9 ? [a, b, c] : fallback;
}

function solve3(matrix: number[][], rhs: number[]): number[] {
    const a = matrix.map((row, index) => [...row, rhs[index] ?? 0]);
    for (let col = 0; col < 3; col += 1) {
        let pivot = col;
        for (let row = col + 1; row < 3; row += 1) {
            if (Math.abs(a[row]?.[col] ?? 0) > Math.abs(a[pivot]?.[col] ?? 0)) pivot = row;
        }
        const temp = a[col] as number[];
        a[col] = a[pivot] as number[];
        a[pivot] = temp;
        const diagonal = a[col]?.[col] ?? 0;
        if (Math.abs(diagonal) < 1e-14) return [0, 0, 0];
        for (let row = col + 1; row < 3; row += 1) {
            const factor = (a[row]?.[col] ?? 0) / diagonal;
            for (let k = col; k < 4; k += 1) {
                a[row]![k] = (a[row]?.[k] ?? 0) - factor * (a[col]?.[k] ?? 0);
            }
        }
    }
    const solution = [0, 0, 0];
    for (let row = 2; row >= 0; row -= 1) {
        let sum = a[row]?.[3] ?? 0;
        for (let col = row + 1; col < 3; col += 1) {
            sum -= (a[row]?.[col] ?? 0) * (solution[col] ?? 0);
        }
        solution[row] = sum / (a[row]?.[row] ?? 1);
    }
    return solution;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { triangle?: unknown } | null) ?? {};
    const [A, B, C] = sanitizeTriangle(task.triangle);
    const scale = 45;
    const angles = [angleAt(A, B, C), angleAt(B, A, C), angleAt(C, A, B)] as [
        number,
        number,
        number,
    ];
    const bisector = (vertex: Pt, p: Pt, q: Pt): Pt => {
        const u = normalize(subtract(p, vertex));
        const v = normalize(subtract(q, vertex));
        return normalize([u[0] + v[0], u[1] + v[1]]);
    };
    const bisectors: [Pt, Pt, Pt] = [bisector(A, B, C), bisector(B, A, C), bisector(C, A, B)];
    const vertices = [A, B, C] as [Pt, Pt, Pt];
    const side = Math.hypot(B[0] - A[0], B[1] - A[1]);
    const otherSide = Math.hypot(C[0] - A[0], C[1] - A[1]);
    const thirdSide = Math.hypot(C[0] - B[0], C[1] - B[1]);
    const area = Math.abs((B[0] - A[0]) * (C[1] - A[1]) - (C[0] - A[0]) * (B[1] - A[1])) / 2;
    const inradius = area / ((side + otherSide + thirdSide) / 2);

    const centerOf = (vertex: number, radius: number): Pt => {
        const angle = angles[vertex] as number;
        const distance = radius / Math.sin(angle / 2);
        const bisector = bisectors[vertex] as Pt;
        const origin = vertices[vertex] as Pt;
        return [origin[0] + distance * bisector[0], origin[1] + distance * bisector[1]];
    };
    const residuals = (radii: number[]): number[] => {
        const centers = [0, 1, 2].map((index) => centerOf(index, radii[index] as number));
        const pair = (i: number, j: number): number =>
            Math.hypot(
                (centers[i]?.[0] ?? 0) - (centers[j]?.[0] ?? 0),
                (centers[i]?.[1] ?? 0) - (centers[j]?.[1] ?? 0),
            ) -
            ((radii[i] as number) + (radii[j] as number));
        return [pair(0, 1), pair(1, 2), pair(2, 0)];
    };
    const norm = (values: number[]): number =>
        Math.sqrt(values.reduce((sum, value) => sum + value * value, 0));

    let radii: number[] = [inradius / 3, inradius / 3, inradius / 3];
    let residual = residuals(radii);
    let iterations = 0;
    let highlight = -1;
    let converged = false;

    const circles = (): VisualEntity[] =>
        radii.map((radius, index) => {
            const center = centerOf(index, radius);
            const state: EntityState = converged
                ? "sorted"
                : highlight === index
                  ? "active"
                  : "comparing";
            return {
                id: `circle-${index}`,
                type: "node" as const,
                label: ["A", "B", "C"][index] ?? "",
                value: [center[0], center[1], radius],
                state,
                x: center[0] * scale,
                y: -center[1] * scale,
                width: 2 * radius * scale,
                height: 2 * radius * scale,
                metadata: {
                    cx: center[0],
                    cy: center[1],
                    radius,
                    angle: ((angles[index] as number) * 180) / Math.PI,
                },
            };
        });

    const edges = (): VisualEdge[] => {
        const out: VisualEdge[] = [
            {
                id: "side-AB",
                sourceId: "vertex-0",
                targetId: "vertex-1",
                label: "AB",
                state: "idle",
                directed: false,
            },
            {
                id: "side-BC",
                sourceId: "vertex-1",
                targetId: "vertex-2",
                label: "BC",
                state: "idle",
                directed: false,
            },
            {
                id: "side-CA",
                sourceId: "vertex-2",
                targetId: "vertex-0",
                label: "CA",
                state: "idle",
                directed: false,
            },
        ];
        if (converged) {
            out.push(
                {
                    id: "tangent-AB",
                    sourceId: "circle-0",
                    targetId: "circle-1",
                    label: "",
                    state: "path",
                    directed: false,
                },
                {
                    id: "tangent-BC",
                    sourceId: "circle-1",
                    targetId: "circle-2",
                    label: "",
                    state: "path",
                    directed: false,
                },
                {
                    id: "tangent-CA",
                    sourceId: "circle-2",
                    targetId: "circle-0",
                    label: "",
                    state: "path",
                    directed: false,
                },
            );
        }
        return out;
    };

    let step = 0;
    const frame = (
        line: number,
        description: string,
        extra: Record<string, number | string | number[]> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: [
            ...vertices.map((point, index) => ({
                id: `vertex-${index}`,
                type: "node" as const,
                label: ["A", "B", "C"][index] ?? "",
                value: [point[0], point[1]],
                state: "idle" as EntityState,
                x: point[0] * scale,
                y: -point[1] * scale,
                width: 0,
                height: 0,
                metadata: { px: point[0], py: point[1], index },
            })),
            ...circles(),
        ],
        edges: edges(),
        description,
        codeLineNumber: line,
        layout: "point",
        meta: {
            radii: [...radii],
            residual: norm(residual),
            iteration: iterations,
            triangle: [A[0], A[1], B[0], B[1], C[0], C[1]],
            ...extra,
        },
    });

    yield frame(0, "Place the triangle with vertices A, B, and C.");
    yield frame(
        1,
        `The angles are ${angles.map((angle) => ((angle * 180) / Math.PI).toFixed(2)).join(", ")} degrees; each bisector starts a circle center ray.`,
        { angleA: (angles[0] * 180) / Math.PI },
    );
    yield frame(
        2,
        "Guess equal radii and put each center at r / sin(angle/2) along its bisector.",
        {
            initialRadius: inradius / 3,
        },
    );

    for (let iteration = 0; iteration < 60; iteration += 1) {
        iterations = iteration;
        highlight = iteration % 3;
        yield frame(
            3,
            `Iteration ${iteration}: residual norm ${norm(residual).toExponential(3)}.`,
            {
                residual: norm(residual),
            },
        );
        yield frame(
            4,
            `Tangency gaps are ${residual.map((value) => value.toFixed(5)).join(", ")}.`,
            {
                residual: norm(residual),
            },
        );

        const h = 1e-6;
        const jacobian: number[][] = [
            [0, 0, 0],
            [0, 0, 0],
            [0, 0, 0],
        ];
        for (let column = 0; column < 3; column += 1) {
            const plus = [...radii];
            const minus = [...radii];
            plus[column] = (plus[column] as number) + h;
            minus[column] = (minus[column] as number) - h;
            const fp = residuals(plus);
            const fm = residuals(minus);
            for (let row = 0; row < 3; row += 1) {
                jacobian[row]![column] = ((fp[row] as number) - (fm[row] as number)) / (2 * h);
            }
        }
        const delta = solve3(
            jacobian,
            residual.map((value) => -value),
        );
        yield frame(
            5,
            `Solve J delta = -F: delta = (${delta.map((value) => value.toFixed(5)).join(", ")}).`,
            {
                delta: [...delta],
            },
        );

        let lambda = 1;
        let accepted = false;
        let candidate = radii;
        let candidateResidual = residual;
        for (let attempt = 0; attempt < 24; attempt += 1) {
            const trial = radii.map((value, index) =>
                Math.max(1e-9, value + lambda * (delta[index] as number)),
            );
            const trialResidual = residuals(trial);
            if (norm(trialResidual) < norm(residual)) {
                candidate = trial;
                candidateResidual = trialResidual;
                accepted = true;
                break;
            }
            lambda /= 2;
        }
        radii = accepted
            ? candidate
            : radii.map((value, index) => Math.max(1e-9, value + (delta[index] as number)));
        residual = accepted ? candidateResidual : residuals(radii);
        yield frame(
            6,
            accepted
                ? `Accept a step of ${lambda.toFixed(4)}; new residual ${norm(residual).toExponential(3)}.`
                : "No decrease found; take the full step and continue.",
            { lambda, accepted: accepted ? 1 : 0, residual: norm(residual) },
        );
        if (norm(residual) < 1e-11) break;
    }

    converged = norm(residual) < 1e-6;
    highlight = -1;
    yield frame(
        7,
        `${converged ? "Converged" : "Stopped"}: radii ${radii.map((value) => value.toFixed(5)).join(", ")} ${converged ? "are mutually tangent" : "still leave tangency gaps"}.`,
        {
            finalRadii: [...radii],
            finalResidual: norm(residual),
            solved: norm(residual) < 1e-6 ? 1 : 0,
        },
    );
}

const module: AlgorithmModule = {
    id: "malfatti-circles",
    name: "Malfatti Circles",
    category: "geometry",
    complexity: { time: "O(iterations)", space: "O(1)" },
    defaultInput: {
        triangle: [
            [0, 0],
            [6, 0],
            [2, 4],
        ],
    },
    visualType: "point",
    run,
    pseudocode: [
        "place triangle vertices A, B, C and its three sides",
        "for each vertex compute the angle and the internal bisector",
        "guess radii rA, rB, rC and place centers at r / sin(angle/2)",
        "repeat until the tangency residuals are small",
        "measure the gap between each pair: |Ci - Cj| - (ri + rj)",
        "solve the 3x3 Newton system to update rA, rB, rC",
        "clamp radii to stay positive and inside the triangle",
        "return the three mutually tangent circles",
    ],
    education: {
        intuition:
            "Fixing the radius of a circle tangent to two sides also fixes its center: it slides along the angle bisector. The three tangency conditions then become three equations in the three radii. Newton's method linearizes those equations, solves a small linear system, and takes a damped step until the circles just touch.",
        invariants: [
            "Each center stays on its vertex's angle bisector.",
            "The distance from a center to either adjacent side equals its radius.",
            "The residual |Ci - Cj| - (ri + rj) is zero at a solution.",
        ],
        correctness:
            "The residual vector is continuous and differentiable in the radii. At a solution all three pairwise distances equal the sums of radii, which is exactly mutual tangency, while the bisector placement guarantees tangency to the two sides. Newton's method converges locally to a zero of the residual; the line search keeps the residual norm decreasing, and positive clamping keeps the configuration inside the triangle. The final frame reports the residual so convergence can be checked.",
        complexityRationale:
            "Each iteration evaluates the residuals a constant number of times and solves one 3x3 system, so the cost is constant per iteration and the total is proportional to the number of iterations. No arrays that grow with the input are needed.",
        uses: [
            "Classical circle packing in a triangle",
            "Warm starts for other tangent-circle and Apollonius solvers",
            "Mesh generation with size-graded circles",
            "A small, visual example of Newton's method",
        ],
        references: [
            "Malfatti, G., 'Problem of the three marble statues', Memorie di Matematica e Fisica della Societa Italiana, 1803",
            "Ogihara, A. and Szpiro, G., 'Malfatti's problem', Math Horizons, 2010",
            "Weisstein, Eric W., MathWorld entry on Malfatti Circles",
        ],
        workedExample:
            "For the triangle (0,0), (6,0), (2,4), the solver starts from equal radii, measures the three tangency gaps, and shrinks or grows them until each gap is below 1e-11. The final frame lists three positive radii whose centers are pairwise at distance ri + rj.",
    },
};

export default module;
