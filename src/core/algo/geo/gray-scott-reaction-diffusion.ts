/**
 * gray-scott-reaction-diffusion.ts – Gray-Scott reaction-diffusion
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The Gray-Scott model simulates two chemicals U and V that diffuse and
 * react on a grid:
 *
 *   ∂u/∂t = Du ∇²u − u·v² + F·(1 − u)
 *   ∂v/∂t = Dv ∇²v + u·v² − (F + K)·v
 *
 * The term u·v² converts U into V, F feeds fresh U, and K drains V. Depending
 * on F and K the field settles into spots, stripes, worms, or dies out. The
 * discrete Laplacian is the periodic 5-point stencil
 *
 *   ∇²f(r,c) = f(r−1,c) + f(r+1,c) + f(r,c−1) + f(r,c+1) − 4·f(r,c)
 *
 * and time advances with explicit Euler steps.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(S · N) for S steps on N cells
 *   Space: O(N) for the two fields and two buffers
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Low V cells are GRAY (unvisited).
 *   - Growing V cells turn BLUE, then YELLOW, then GREEN as V rises.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The periodic Laplacian sums to zero over the grid.
 *   - With F = K = 0 and v = 0 the total of u is conserved.
 *   - A uniform field u = 1, v = 0 is a fixed point.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

type Field = number[][];

/**
 * Build the grid cells for one frame.
 *
 * @param u The U field.
 * @param v The V field.
 * @returns Cell entities with row and column metadata.
 */
function makeCells(u: Field, v: Field): VisualEntity[] {
    const cells: VisualEntity[] = [];
    for (let row = 0; row < u.length; row += 1) {
        for (let col = 0; col < (u[row]?.length ?? 0); col += 1) {
            const uValue = u[row]?.[col] ?? 0;
            const vValue = v[row]?.[col] ?? 0;
            let state: EntityState = "unvisited";
            if (vValue >= 0.4) {
                state = "sorted";
            } else if (vValue >= 0.2) {
                state = "comparing";
            } else if (vValue >= 0.05) {
                state = "active";
            }
            cells.push({
                id: `cell-${row}-${col}`,
                type: "cell" as const,
                label: vValue.toFixed(2),
                value: vValue,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row, col, u: uValue, v: vValue },
            });
        }
    }
    return cells;
}

/**
 * The Gray-Scott generator.
 *
 * @param input `{ size, steps, F, K, Du, Dv, dt, v0 }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            size?: number;
            steps?: number;
            F?: number;
            K?: number;
            Du?: number;
            Dv?: number;
            dt?: number;
            v0?: number;
        } | null) ?? {};
    const size = Math.max(4, Math.min(32, Math.round(Number(task.size ?? 12))));
    const steps = Math.max(1, Math.min(64, Math.round(Number(task.steps ?? 18))));
    const F = Number.isFinite(task.F) ? Number(task.F) : 0.035;
    const K = Number.isFinite(task.K) ? Number(task.K) : 0.065;
    const Du = Number.isFinite(task.Du) ? Number(task.Du) : 0.16;
    const Dv = Number.isFinite(task.Dv) ? Number(task.Dv) : 0.08;
    const dt = Math.max(0, Math.min(1, Number.isFinite(task.dt) ? Number(task.dt) : 1));
    const hasV0 = Number.isFinite(task.v0);

    let u: Field = Array.from({ length: size }, () => new Array<number>(size).fill(1));
    let v: Field = Array.from({ length: size }, () =>
        new Array<number>(size).fill(hasV0 ? Number(task.v0) : 0),
    );
    if (!hasV0) {
        const mid = Math.floor(size / 2);
        for (let r = mid - 2; r <= mid + 2; r += 1) {
            for (let c = mid - 2; c <= mid + 2; c += 1) {
                const rr = (r + size) % size;
                const cc = (c + size) % size;
                if (u[rr] && v[rr]) {
                    u[rr][cc] = 0.5;
                    v[rr][cc] = 0.25;
                }
            }
        }
    }

    const laplacian = (field: Field, row: number, col: number): number => {
        const center = field[row]?.[col] ?? 0;
        const up = field[(row - 1 + size) % size]?.[col] ?? 0;
        const down = field[(row + 1) % size]?.[col] ?? 0;
        const left = field[row]?.[(col - 1 + size) % size] ?? 0;
        const right = field[row]?.[(col + 1) % size] ?? 0;
        return up + down + left + right - 4 * center;
    };

    const totalsOf = (
        fieldU: Field,
        fieldV: Field,
    ): { totalU: number; totalV: number; maxV: number } => {
        let totalU = 0;
        let totalV = 0;
        let maxV = 0;
        for (let r = 0; r < size; r += 1) {
            for (let c = 0; c < size; c += 1) {
                totalU += fieldU[r]?.[c] ?? 0;
                const value = fieldV[r]?.[c] ?? 0;
                totalV += value;
                maxV = Math.max(maxV, value);
            }
        }
        return { totalU, totalV, maxV };
    };
    const totals = (): { totalU: number; totalV: number; maxV: number } => totalsOf(u, v);

    let step = 0;
    const frame = (
        line: number,
        description: string,
        meta: Record<string, number | string | boolean>,
        fields?: { u: Field; v: Field },
    ): VisualFrame => ({
        stepNumber: step,
        entities: makeCells(fields?.u ?? u, fields?.v ?? v),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "grid",
        meta,
    });

    yield frame(0, `Initialize a ${size}×${size} field with F = ${F}, K = ${K}.`, {
        size,
        F,
        K,
        ...totals(),
    });
    step += 1;

    for (let t = 0; t < steps; t += 1) {
        yield frame(1, `Time step ${t + 1} of ${steps}.`, { step: t, ...totals() });
        step += 1;

        const lapU: Field = [];
        const lapV: Field = [];
        let maxLap = 0;
        for (let r = 0; r < size; r += 1) {
            const rowU: number[] = [];
            const rowV: number[] = [];
            for (let c = 0; c < size; c += 1) {
                const lu = laplacian(u, r, c);
                const lv = laplacian(v, r, c);
                rowU.push(lu);
                rowV.push(lv);
                maxLap = Math.max(maxLap, Math.abs(lu), Math.abs(lv));
            }
            lapU.push(rowU);
            lapV.push(rowV);
        }
        if (t === 0) {
            yield frame(2, "Diffuse u and v with the discrete Laplacian.", { maxLap, ...totals() });
            step += 1;
        }

        let maxReaction = 0;
        const nextU: Field = [];
        const nextV: Field = [];
        for (let r = 0; r < size; r += 1) {
            const rowU: number[] = [];
            const rowV: number[] = [];
            for (let c = 0; c < size; c += 1) {
                const uu = u[r]?.[c] ?? 0;
                const vv = v[r]?.[c] ?? 0;
                const reaction = uu * vv * vv;
                maxReaction = Math.max(maxReaction, reaction);
                rowU.push(reaction);
                rowV.push(reaction);
            }
            nextU.push(rowU);
            nextV.push(rowV);
        }
        if (t === 0) {
            yield frame(3, "Apply the reaction u·v².", { maxReaction, ...totals() });
            step += 1;
        }

        for (let r = 0; r < size; r += 1) {
            for (let c = 0; c < size; c += 1) {
                const uu = u[r]?.[c] ?? 0;
                const vv = v[r]?.[c] ?? 0;
                const reaction = nextU[r]?.[c] ?? 0;
                const du = Du * (lapU[r]?.[c] ?? 0) - reaction + F * (1 - uu);
                const dv = Dv * (lapV[r]?.[c] ?? 0) + reaction - (F + K) * vv;
                if (nextU[r]) nextU[r]![c] = Math.max(0, Math.min(1, uu + dt * du));
                if (nextV[r]) nextV[r]![c] = Math.max(0, Math.min(1, vv + dt * dv));
            }
        }
        if (t === 0) {
            yield frame(
                4,
                "Feed fresh u and drain v, then clamp to [0, 1].",
                { ...totalsOf(nextU, nextV) },
                { u: nextU, v: nextV },
            );
            step += 1;
        }

        u = nextU;
        v = nextV;
        yield frame(4, `Advance to time ${t + 1}.`, { step: t + 1, ...totals() });
        step += 1;
    }

    yield frame(5, "Done: the reaction-diffusion pattern has evolved.", {
        step: steps,
        ...totals(),
    });
}

/** The Gray-Scott module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Two chemicals spread out while one turns into the other. U is replenished everywhere and V decays, and the conversion is autocatalytic because V speeds up its own production. The balance of spreading, feeding, and decay creates spots and stripes instead of a flat blur.",
        invariants: [
            "The periodic Laplacian has zero sum, so diffusion alone moves material without creating it.",
            "With F = K = 0 and no V, the total amount of U is constant.",
            "The uniform state u = 1, v = 0 stays fixed for every F and K.",
        ],
        correctness:
            "Each cell is updated from the explicit Euler formula using only its own value and its four periodic neighbors. Because the stencil weights sum to zero, summing the diffusion term over the torus cancels. Summing the reaction terms likewise cancels between U and V up to the feed and drain, which is why the conservation checks hold exactly in exact arithmetic and to rounding otherwise.",
        complexityRationale:
            "Each step visits every cell once, does a constant number of arithmetic operations, and writes to two buffers, so a step is O(N). With S steps the total is O(S·N). The two fields plus two buffers hold O(N) numbers.",
        uses: [
            "Generating organic textures for games and film",
            "Modeling pattern formation in chemistry and biology",
            "Studying Turing-type instability on a torus",
        ],
        references: [
            "Gray and Scott, Autocatalytic Reactions in the Isothermal Continuous Stirred Tank Reactor, Chemical Engineering Science 39 (1984)",
            "Pearson, Complex Patterns in a Simple System, Science 261 (1993)",
        ],
        workedExample:
            "A single 5×5 seed with u = 0.5, v = 0.25 on a field of u = 1, v = 0, with F = 0.035 and K = 0.065, slowly grows lobes of V. The seed's edges have the steepest V gradient, so the reaction there runs fastest and the blob spreads outward into the characteristic worms.",
    },

    id: "gray-scott-reaction-diffusion",
    name: "Gray-Scott Reaction-Diffusion",
    category: "geometry",
    complexity: { time: "O(S·N)", space: "O(N)" },
    defaultInput: { size: 12, steps: 18, F: 0.035, K: 0.065, Du: 0.16, Dv: 0.08, dt: 1 },
    visualType: "grid",
    run,
    pseudocode: [
        "initialize u and v fields",
        "for each time step",
        "diffuse u and v with the discrete Laplacian",
        "apply the reaction u·v²",
        "feed fresh u and drain v, then swap buffers and advance time",
        "done: the pattern has formed",
    ],
};

export default module;
