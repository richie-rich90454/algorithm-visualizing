/**
 * wave-equation-finite-difference.ts – 1D Wave Equation (Explicit Scheme)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The vibrating string satisfies u_tt = c² u_xx with u(0) = u(1) = 0. Replacing
 * both derivatives by centered differences gives the explicit leapfrog update
 *
 *     u[i]^{n+1} = 2u[i]^n − u[i]^{n−1} + r² (u[i+1]^n − 2u[i]^n + u[i−1]^n)
 *
 * where r = c dt / dx is the Courant number. The scheme is stable exactly when
 * r ≤ 1, and the discrete energy is conserved for every stable choice.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(steps · nx)
 *   Space: O(nx) for the three live rows
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Bars follow the displacement, positive upward and negative downward.
 *   - The interior being updated is BLUE (active).
 *   - The fixed endpoints are YELLOW (pivot) when the boundary is enforced.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Courant number r ≤ 1 is necessary for stability.
 *   - The discrete energy is constant to machine precision.
 */

import type { AlgorithmModule, VisualEntity, VisualFrame } from "@/types";

/** Read and clamp the parameters. */
function readInput(input: unknown): { nx: number; r: number; steps: number } {
    const task = (input as { nx?: number; r?: number; steps?: number } | null) ?? {};
    const nx = Math.max(11, Math.min(201, Number.isInteger(task.nx) ? (task.nx as number) : 41));
    const r = Math.max(0.05, Math.min(1, typeof task.r === "number" && Number.isFinite(task.r) ? task.r : 0.5));
    const steps = Math.max(1, Math.min(400, Number.isInteger(task.steps) ? (task.steps as number) : 60));
    return { nx, r, steps };
}

/**
 * The wave-equation generator.
 *
 * @param input `{ nx, r, steps }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const { nx, r, steps } = readInput(input);
    const dx = 1 / (nx - 1);
    const dt = r * dx;
    const c = 1;

    let previous = new Array<number>(nx).fill(0);
    let current = new Array<number>(nx).fill(0);
    for (let i = 1; i < nx - 1; i += 1) {
        current[i] = Math.sin(Math.PI * i * dx);
    }
    for (let i = 1; i < nx - 1; i += 1) {
        const left = current[i - 1] ?? 0;
        const self = current[i] ?? 0;
        const right = current[i + 1] ?? 0;
        previous[i] = self + 0.5 * r * r * (right - 2 * self + left);
    }

    let step = 0;
    let time = 0;

    const energy = (): number => {
        let kinetic = 0;
        let potential = 0;
        for (let i = 0; i < nx; i += 1) {
            const velocity = ((current[i] ?? 0) - (previous[i] ?? 0)) / dt;
            kinetic += 0.5 * velocity * velocity;
        }
        for (let i = 0; i < nx - 1; i += 1) {
            const now = ((current[i + 1] ?? 0) - (current[i] ?? 0)) / dx;
            const before = ((previous[i + 1] ?? 0) - (previous[i] ?? 0)) / dx;
            potential += 0.5 * now * before;
        }
        return kinetic + potential;
    };

    const makeBars = (boundaryFrame: boolean): VisualEntity[] =>
        current.map((value, i) => {
            const edge = i === 0 || i === nx - 1;
            return {
                id: `bar-${i}`,
                type: "bar" as const,
                label: value.toFixed(3),
                value,
                state: boundaryFrame && edge ? "pivot" : edge ? "idle" : Math.abs(value) > 0.005 ? "active" : "idle",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { index: i, x: Number((i * dx).toFixed(6)), edge },
            };
        });

    const frame = (description: string, line: number, boundaryFrame = false, extra: Record<string, number | string | boolean> = {}): VisualFrame => ({
        stepNumber: step,
        entities: makeBars(boundaryFrame),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "array",
        meta: {
            nx,
            courant: r,
            time: Number(time.toFixed(6)),
            maxAbs: Number(Math.max(...current.map((value) => Math.abs(value))).toFixed(6)),
            energy: energy(),
            u: current.map((value) => Number(value.toFixed(8))),
            ...extra,
        },
    });

    yield frame(`Discretize the string into ${nx} points with dx = ${dx.toFixed(4)} and dt = ${dt.toFixed(6)}.`, 0);
    step += 1;
    yield frame("Start from sin(πx) at rest and take one zero-velocity half step.", 1);
    step += 1;

    for (let n = 1; n <= steps; n += 1) {
        yield frame(`Time step ${n}.`, 2);
        step += 1;

        const next = new Array<number>(nx).fill(0);
        for (let i = 1; i < nx - 1; i += 1) {
            const left = current[i - 1] ?? 0;
            const self = current[i] ?? 0;
            const right = current[i + 1] ?? 0;
            const before = previous[i] ?? 0;
            next[i] = 2 * self - before + r * r * (right - 2 * self + left);
        }
        previous = current;
        current = next;
        time = n * dt;
        yield frame(`Update every interior point from its neighbors and two previous rows.`, 3);
        step += 1;

        current[0] = 0;
        current[nx - 1] = 0;
        yield frame("Hold both endpoints at zero.", 4);
        step += 1;
    }

    yield frame(`Done: waveform at t = ${time.toFixed(4)}.`, 5, false, { complete: true });
}

/** The Wave Equation module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "A point of the string is pulled toward the average of its neighbors, just like a spring, while its own momentum carries it forward. The leapfrog formula is exactly that balance written with three time rows: the future depends on the present, the past, and the curvature of the present.",
        invariants: [
            "The endpoints stay at zero for every time step.",
            "The discrete energy is constant for r ≤ 1.",
            "The update is linear, so superposed initial shapes evolve independently.",
        ],
        correctness:
            "Taylor expansion gives u_tt = (u^{n+1} − 2u^n + u^{n−1})/dt² + O(dt²) and u_xx = (u_{i+1} − 2u_i + u_{i−1})/dx² + O(dx²). Substituting both into the wave equation yields the update, so the scheme is consistent and its local error is O(dt² + dx²). Von Neumann analysis shows stability exactly when r ≤ 1, and Lax equivalence then gives convergence.",
        complexityRationale:
            "Each time step touches nx points with constant work, so the total is O(steps · nx). Only three rows of length nx are needed, plus the stored frames.",
        uses: [
            "Simulating strings, membranes, and acoustic waves",
            "Teaching explicit finite differences and the CFL condition",
            "A testbed for stability analysis",
        ],
        references: [
            "LeVeque, Finite Difference Methods for Ordinary and Partial Differential Equations",
            "Strikwerda, Finite Difference Schemes and Partial Differential Equations",
        ],
        workedExample:
            "With nx = 41, r = 0.5, and sin(πx) at rest, the exact solution is sin(πx) cos(πt). After 32 steps the numerical waveform tracks it closely, and the discrete energy stays constant throughout.",
    },
    id: "wave-equation-finite-difference",
    name: "Wave Equation (Finite Difference)",
    category: "math",
    complexity: { time: "O(steps·nx)", space: "O(nx)" },
    defaultInput: { nx: 41, r: 0.5, steps: 60 },
    visualType: "array",
    run,
    pseudocode: [
        "discretize space into nx points with spacing dx and choose dt so r = c dt / dx is at most 1",
        "set u[0] from the initial shape and u[1] from one zero-velocity step",
        "for each time step n",
        "for each interior point i, combine the two previous rows and the neighbors",
        "keep both endpoints fixed at zero",
        "done: the final waveform",
    ],
};

export default module;
