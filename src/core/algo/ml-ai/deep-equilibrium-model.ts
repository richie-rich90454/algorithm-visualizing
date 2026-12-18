/**
 * deep-equilibrium-model.ts - Deep Equilibrium Model Fixed-Point Solver
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A deep equilibrium model replaces a stack of explicit layers with the
 * solution of a fixed-point equation. For an input injection x and a weight
 * matrix W, the hidden state z satisfies z = tanh(W z + x). Instead of
 * unrolling a fixed depth, the solver iterates this map until the residual
 * between successive states falls below a tolerance, and gradients are later
 * obtained by implicit differentiation at the fixed point. The memory cost is
 * constant in the effective depth because only the equilibrium state is kept.
 *
 * This module runs the forward fixed-point iteration on a two-dimensional
 * state so the whole trajectory fits on the plane.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(k * d^2) for k iterations and d state dimensions
 *   Space: O(k * d) for the drawn trajectory, O(d^2) for the weights
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Each iterate is a node at its state coordinates.
 *   - The newest iterate is yellow, earlier ones blue, the fixed point green.
 *   - Edges connect consecutive iterates; meta carries residuals.
 */

import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

interface DeqInput {
    start?: number[];
    injection?: number[];
    weights?: number[][];
    maxIterations?: number;
    tolerance?: number;
}

function matVec(weights: number[][], z: number[]): number[] {
    return [0, 1].map(
        (row) => (weights[row]?.[0] ?? 0) * (z[0] ?? 0) + (weights[row]?.[1] ?? 0) * (z[1] ?? 0),
    );
}

function tanhVec(values: number[]): number[] {
    return values.map((value) => Math.tanh(value));
}

function norm(values: number[]): number {
    return Math.sqrt(values.reduce((sum, value) => sum + value * value, 0));
}

/** Build the trajectory nodes plus connecting edges. */
function makeEntities(
    path: number[][],
    states: Map<number, EntityState>,
): { entities: VisualEntity[]; edges: VisualEdge[] } {
    const entities: VisualEntity[] = path.map((point, index) => ({
        id: `z-${index}`,
        type: "node" as const,
        label: `${index}`,
        value: [point[0] ?? 0, point[1] ?? 0],
        state: states.get(index) ?? "visited",
        x: (point[0] ?? 0) * 120,
        y: (point[1] ?? 0) * 120,
        width: 0,
        height: 0,
        metadata: { iterate: index, z0: point[0] ?? 0, z1: point[1] ?? 0 },
    }));
    const edges: VisualEdge[] = [];
    for (let i = 1; i < path.length; i += 1) {
        edges.push({
            id: `step-${i}`,
            sourceId: `z-${i - 1}`,
            targetId: `z-${i}`,
            label: "",
            state: "path",
            directed: true,
        });
    }
    return { entities, edges };
}

/** The deep equilibrium generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as DeqInput | null) ?? {};
    let z = (task.start ?? [0.5, -0.5]).slice(0, 2);
    while (z.length < 2) {
        z.push(0);
    }
    const x = (task.injection ?? [0.3, 0.2]).slice(0, 2);
    while (x.length < 2) {
        x.push(0);
    }
    const weights = task.weights ?? [
        [0.6, 0.2],
        [0.1, -0.4],
    ];
    // shortcut: iterations are capped so a non-contracting map cannot run away, raise the cap if larger models are ever needed
    const maxIterations =
        typeof task.maxIterations === "number"
            ? Math.min(1000, Math.max(1, Math.floor(task.maxIterations)))
            : 20;
    const tolerance = typeof task.tolerance === "number" ? task.tolerance : 1e-4;

    const path: number[][] = [z.slice()];
    let residual = Infinity;
    let converged = false;
    let step = 0;

    const first = makeEntities(path, new Map([[0, "active" as EntityState]]));
    yield {
        stepNumber: step,
        entities: first.entities,
        edges: first.edges,
        description: `Deep equilibrium model: solve z = tanh(W z + x) from (${z[0]}, ${z[1]}) with tolerance ${tolerance}.`,
        codeLineNumber: 0,
        layout: "point",
        meta: { z0: z[0], z1: z[1], residual, iteration: 0, converged },
    };
    step += 1;

    for (let t = 0; t < maxIterations && !converged; t += 1) {
        yield {
            stepNumber: step,
            entities: makeEntities(path, new Map([[path.length - 1, "active" as EntityState]]))
                .entities,
            edges: makeEntities(path, new Map()).edges,
            description: `Iteration ${t + 1}: start from z = (${(z[0] ?? 0).toFixed(4)}, ${(z[1] ?? 0).toFixed(4)}).`,
            codeLineNumber: 1,
            layout: "point",
            meta: { z0: z[0], z1: z[1], residual, iteration: t },
        };
        step += 1;

        const affine = matVec(weights, z).map((value, i) => value + (x[i] ?? 0));
        const next = tanhVec(affine);
        path.push(next.slice());
        const states = new Map<number, EntityState>([[path.length - 1, "active" as EntityState]]);
        const view = makeEntities(path, states);
        yield {
            stepNumber: step,
            entities: view.entities,
            edges: view.edges,
            description: `Pre-activation (${affine[0]?.toFixed(4)}, ${affine[1]?.toFixed(4)}) maps to z_next = (${(next[0] ?? 0).toFixed(4)}, ${(next[1] ?? 0).toFixed(4)}).`,
            codeLineNumber: 2,
            layout: "point",
            meta: {
                z0: next[0],
                z1: next[1],
                a0: affine[0],
                a1: affine[1],
                residual,
                iteration: t + 1,
            },
        };
        step += 1;

        residual = norm([(next[0] ?? 0) - (z[0] ?? 0), (next[1] ?? 0) - (z[1] ?? 0)]);
        yield {
            stepNumber: step,
            entities: view.entities,
            edges: view.edges,
            description: `Residual ||z_next - z|| = ${residual.toFixed(8)}.`,
            codeLineNumber: 3,
            layout: "point",
            meta: { z0: next[0], z1: next[1], residual, iteration: t + 1 },
        };
        step += 1;

        converged = residual < tolerance;
        z = next;
        const updateStates = new Map<number, EntityState>([
            [path.length - 1, converged ? ("sorted" as EntityState) : ("active" as EntityState)],
        ]);
        const updated = makeEntities(path, updateStates);
        yield {
            stepNumber: step,
            entities: updated.entities,
            edges: updated.edges,
            description: converged
                ? `Residual below tolerance; fixed point reached at (${(z[0] ?? 0).toFixed(5)}, ${(z[1] ?? 0).toFixed(5)}).`
                : `Set z = z_next and continue; residual is still above tolerance.`,
            codeLineNumber: 4,
            layout: "point",
            meta: { z0: z[0], z1: z[1], residual, iteration: t + 1, converged },
        };
        step += 1;
    }

    const finalStates = new Map<number, EntityState>([[path.length - 1, "sorted" as EntityState]]);
    const final = makeEntities(path, finalStates);
    yield {
        stepNumber: step,
        entities: final.entities,
        edges: final.edges,
        description: converged
            ? `Done: fixed point (${(z[0] ?? 0).toFixed(6)}, ${(z[1] ?? 0).toFixed(6)}) with residual ${residual.toExponential(3)}.`
            : `Done after ${maxIterations} iterations without convergence; residual ${residual.toExponential(3)}.`,
        codeLineNumber: 5,
        layout: "point",
        meta: {
            z0: z[0],
            z1: z[1],
            residual,
            iteration: path.length - 1,
            converged,
            fixedPoint: true,
        },
    };
}

/** The deep equilibrium module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "A very deep network applied to the same input tends to settle into a stable state. A deep equilibrium model takes that idea literally: define the layer implicitly as the state that does not change when the layer is applied, then solve for it. The forward pass is a simple iteration, and the effective depth is however many steps the solver needs, which is why memory does not grow with depth.",
        invariants: [
            "Every iterate lies in the image of tanh, so each coordinate is between minus one and one.",
            "The residual is nonnegative and is zero exactly at a fixed point.",
            "When the spectral radius of W times the tanh derivative is below one, the iteration is a contraction and the fixed point is unique.",
            "The final state satisfies z = tanh(W z + x) up to the tolerance.",
        ],
        correctness:
            "The map f(z) = tanh(W z + x) is Lipschitz with constant at most the spectral norm of W because tanh has derivative at most one. When that norm is below one, Banach's fixed-point theorem guarantees a unique fixed point and geometric convergence of the iteration from any start. At termination the residual is below the requested tolerance, so the reported state is an approximate fixed point. The trajectory is deterministic because every operation is a fixed sequence of arithmetic on the input.",
        complexityRationale:
            "Each iteration multiplies a d by d matrix by a d vector, which is O(d^2), and k iterations give O(k d^2) time. The module keeps every iterate for drawing, which is O(k d) space, while the model itself needs only O(d) state and O(d^2) weights.",
        uses: [
            "Memory-efficient deep networks with implicit depth",
            "Fixed-point layers in diffusion and sequence models",
            "Equilibrium formulations in economics and control",
        ],
        references: [
            "Bai, Kolter, and Koltun, Deep Equilibrium Models, NeurIPS, 2019",
            "Bai, Kolter, and Koltun, Multiscale Deep Equilibrium Models, NeurIPS, 2020",
            "Elman, Finding Structure in Time, Cognitive Science, 1990",
        ],
        workedExample:
            "With W = [[0.6, 0.2], [0.1, -0.4]], x = (0.3, 0.2), and start (0.5, -0.5), the first iterate is tanh((0.5, -0.25) + x) = tanh(0.8, -0.05) = (0.664, -0.050). The residual is about 0.48, and because the spectral radius of W is about 0.62 the residual roughly multiplies by that factor each step, reaching 1e-4 in about twenty iterations.",
    },
    id: "deep-equilibrium-model",
    name: "Deep Equilibrium Model (DEQ)",
    category: "ml-ai",
    complexity: { time: "O(k * d^2)", space: "O(k * d)" },
    defaultInput: {
        start: [0.5, -0.5],
        injection: [0.3, 0.2],
        weights: [
            [0.6, 0.2],
            [0.1, -0.4],
        ],
        maxIterations: 20,
        tolerance: 1e-4,
    },
    visualType: "point",
    run,
    pseudocode: [
        "read injection x, weights W, start z, and tolerance",
        "repeat for at most the iteration budget",
        "compute pre-activation a = W z + x and next state z_next = tanh(a)",
        "measure the residual as the norm of z_next minus z",
        "set z = z_next and stop when the residual is below tolerance",
        "done: report the fixed point and final residual",
    ],
};

export default module;
