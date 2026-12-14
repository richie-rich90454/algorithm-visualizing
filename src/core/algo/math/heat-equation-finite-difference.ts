/**
 * heat-equation-finite-difference.ts – Explicit finite differences for the
 * heat equation.
 *
 * Solves u_t = alpha u_xx on [0, 1] with fixed zero boundary values using the
 * forward-time centered-space (FTCS) scheme
 *   u[i]^(new) = u[i] + r (u[i-1] - 2 u[i] + u[i+1]),  r = alpha dt / dx^2.
 * The scheme is stable only when r <= 1/2.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

function clamp(value: number, low: number, high: number): number {
    return Math.min(high, Math.max(low, value));
}

function bar(index: number, value: number, state: EntityState): VisualEntity {
    return {
        id: `point-${index}`,
        type: "bar",
        label: value.toFixed(3),
        value,
        state,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index },
    };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { nx?: number; steps?: number; alpha?: number; r?: number } | null) ?? {};
    const nx = clamp(Math.trunc(task.nx ?? 12), 4, 32);
    const steps = clamp(Math.trunc(task.steps ?? 10), 1, 20);
    const alpha = clamp(task.alpha ?? 1, 0.01, 10);
    const requestedR = task.r ?? 0.4;
    const r = clamp(requestedR, 0.001, 0.5);
    const dx = 1 / nx;
    const dt = (r * dx * dx) / alpha;

    let u = Array.from({ length: nx + 1 }, (_, i) => Math.sin((Math.PI * i) / nx));
    u[0] = 0;
    u[nx] = 0;
    const initialMax = Math.max(...u.map(Math.abs));

    let step = 0;
    const frame = (
        values: number[],
        description: string,
        codeLineNumber: number,
        active = -1,
        meta: VisualFrame["meta"] = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: values.map((value, index) =>
            bar(index, value, index === active ? "comparing" : index === 0 || index === nx ? "sorted" : "idle"),
        ),
        edges: [],
        description,
        codeLineNumber,
        layout: "array",
        meta: { r, dx, dt, alpha, profile: [...values], maximum: Math.max(...values.map(Math.abs)), ...meta },
    });

    yield frame(u, `Grid of ${nx} intervals; Fourier number r = ${r.toFixed(3)}.`, 0);
    step += 1;
    yield frame(u, `Initial profile u(x, 0) = sin(pi x) sampled at ${nx + 1} points.`, 1);
    step += 1;
    yield frame(
        u.map((value, index) => (index === 0 || index === nx ? 0 : value)),
        "Boundary values are fixed at u(0) = u(1) = 0.",
        2,
    );
    step += 1;
    yield frame(u, requestedR <= 0.5 ? `r = ${r.toFixed(3)} <= 1/2, so the explicit scheme is stable.` : `r = ${requestedR.toFixed(3)} exceeds 1/2; clamped to 0.5.`, 3, -1, {
        stable: true,
    });
    step += 1;

    for (let time = 0; time < steps; time += 1) {
        if (time === 0) {
            yield frame(u, "Start the time loop.", 4);
            step += 1;
            const middle = Math.floor(nx / 2);
            const second = (u[middle - 1] as number) - 2 * (u[middle] as number) + (u[middle + 1] as number);
            yield frame(u, `Second difference at i = ${middle}: ${second.toFixed(5)}.`, 5, middle, {
                secondDifference: second,
                index: middle,
            });
            step += 1;
            const updated = [...u];
            updated[middle] = (u[middle] as number) + r * second;
            yield frame(updated, `Update u[${middle}] to ${(updated[middle] as number).toFixed(5)}.`, 6, middle, {
                index: middle,
            });
            step += 1;
        }
        const next = [...u];
        for (let i = 1; i < nx; i += 1) {
            next[i] =
                (u[i] as number) +
                r * ((u[i - 1] as number) - 2 * (u[i] as number) + (u[i + 1] as number));
        }
        next[0] = 0;
        next[nx] = 0;
        u = next;
        yield frame(u, `Copy the new values back after time step ${time + 1}.`, 7, -1, {
            time: (time + 1) * dt,
        });
        step += 1;
    }

    yield frame(u, `Done after ${steps} steps: maximum temperature ${Math.max(...u.map(Math.abs)).toFixed(5)}.`, 8, -1, {
        initialMaximum: initialMax,
        time: steps * dt,
    });
}

const module: AlgorithmModule = {
    id: "heat-equation-finite-difference",
    name: "Heat Equation (Finite Difference)",
    category: "math",
    complexity: { time: "O(steps * nx)", space: "O(nx)" },
    defaultInput: { nx: 12, steps: 10, alpha: 1, r: 0.4 },
    visualType: "array",
    run,
    pseudocode: [
        "set dx = 1/N and the Fourier number r = alpha dt / dx^2",
        "initialize u(x, 0) from the initial temperature profile",
        "apply the fixed boundary temperatures u(0) = u(1) = 0",
        "check r <= 1/2, the stability limit of the explicit scheme",
        "for each time step",
        "compute the second difference u[i-1] - 2u[i] + u[i+1] at interior points",
        "update u_new[i] = u[i] + r times the second difference",
        "copy u_new back into u and advance the time",
        "done: report the final profile and its maximum",
    ],
    education: {
        intuition:
            "Heat flows from hot regions toward cold ones, and the second derivative measures how curved the temperature profile is. Where the profile is a peak, the second difference is negative, so the point cools; where it is a valley, the point warms. Marching that rule forward in small time steps approximates the diffusion equation without ever solving a linear system.",
        invariants: [
            "The boundary values stay exactly zero at every step.",
            "For r at most 1/2 the update is a weighted average with nonnegative coefficients, so no new maximum or minimum is created.",
            "The discrete total heat changes only through the boundaries, which are fixed.",
        ],
        correctness:
            "Taylor expansion gives u(x, t + dt) = u + dt u_t + O(dt^2) and the centered second difference equals u_xx dx^2 + O(dx^4). Substituting u_t = alpha u_xx and multiplying by dt produces the FTCS update with a local truncation error of O(dt) + O(dx^2), so the computed profile converges to the true solution as both step sizes shrink. When r is at most 1/2 each new value is a convex combination of old neighbors, which proves the discrete maximum principle and rules out blow-up.",
        complexityRationale:
            "Each time step touches the nx interior points a constant number of times, so the work is O(steps * nx). Only the current and next profiles are kept, so space is O(nx).",
        uses: [
            "Modeling heat conduction and diffusion in one dimension",
            "Sanity-checking implicit solvers on a simple parabolic problem",
            "Teaching stability through the Fourier number",
        ],
        references: [
            "Crank, The Mathematics of Diffusion, Oxford University Press, 1975",
            "Press et al., Numerical Recipes, Section 20.1, Cambridge University Press",
            "Courant, Friedrichs and Lewy, On the Partial Difference Equations of Mathematical Physics, 1928",
        ],
        workedExample:
            "With N = 12 and r = 0.4, the middle point starts near 1. Its neighbors are slightly lower, so the second difference is about -1.78 and the update lowers the middle point by 0.4 * 1.78 = 0.71 of the raw difference. After ten steps the profile keeps its sine shape but its peak has decayed to about 0.76.",
    },
};

export default module;
