/**
 * poisson-kernel-dirichlet.ts - The Poisson integral formula for the disk.
 *
 * A harmonic function inside the unit disk is determined by its boundary
 * values. The Poisson kernel
 *
 *     P_r(t) = (1 - r^2) / (1 - 2 r cos t + r^2)
 *
 * weights the boundary so that u(r, theta) is the average of f(phi) P_r(theta
 * - phi). Sampling the boundary at M angles turns the integral into a finite
 * sum, which is exactly the discrete convolution shown here.
 *
 *   Time:  O(M) per interior point
 *   Space: O(M) for the boundary values
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const RADII = [0.25, 0.5];
const TARGETS = [0, 4, 8, 12];

function cell(
    row: number,
    col: number,
    label: string,
    state: EntityState = "idle",
    value: number | string = label,
): VisualEntity {
    return {
        id: `cell-${row}-${col}`,
        type: "cell",
        label,
        value,
        state,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { row, col },
    };
}

function format(value: number): string {
    return value.toFixed(4);
}

function readBoundary(input: unknown): number[] {
    const task = (input as { boundary?: unknown } | null) ?? {};
    const raw = Array.isArray(task.boundary)
        ? task.boundary.filter((value): value is number => typeof value === "number" && Number.isFinite(value))
        : Array.from({ length: 16 }, (_, index) => Math.cos((2 * Math.PI * index) / 16));
    if (raw.length < 6) return Array.from({ length: 16 }, (_, index) => Math.cos((2 * Math.PI * index) / 16));
    return raw.slice(0, 32);
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const boundary = readBoundary(input);
    const m = boundary.length;
    const angles = Array.from({ length: m }, (_, index) => (2 * Math.PI * index) / m);
    const targets = TARGETS.filter((index) => index < m);
    let step = 0;
    let radius = 0;
    let targetIndex = 0;
    let running = 0;
    let kernel = 0;
    let activeBoundary = -1;
    const results: string[] = [];

    const frame = (description: string, codeLineNumber: number, meta: VisualFrame["meta"] = {}): VisualFrame => {
        const entities: VisualEntity[] = [];
        boundary.forEach((value, index) => {
            const state: EntityState = index === activeBoundary ? "comparing" : index < activeBoundary ? "sorted" : "idle";
            entities.push(cell(0, index, value.toFixed(2), state, value));
        });
        entities.push(cell(1, 0, `r=${radius}`, "highlight", radius));
        entities.push(cell(1, 1, `theta=${Math.round((angles[targetIndex] ?? 0) * 180 / Math.PI)}`, "idle"));
        entities.push(cell(1, 2, `P=${format(kernel)}`, "active", kernel));
        entities.push(cell(1, 3, `u=${format(running)}`, "pivot", running));
        return {
            stepNumber: step,
            entities,
            edges: [],
            description,
            codeLineNumber,
            layout: "grid",
            meta: { m, radius, theta: angles[targetIndex] ?? 0, running, kernel, ...meta },
        };
    };

    yield frame(`Sample the boundary at ${m} equally spaced angles.`, 0);
    step += 1;

    for (const r of RADII) {
        radius = r;
        activeBoundary = -1;
        yield frame(`Use radius ${r}, where the kernel is sharper than at the boundary.`, 1);
        step += 1;

        for (const index of targets) {
            targetIndex = index;
            const theta = angles[index] ?? 0;
            yield frame(`Evaluate at angle ${Math.round((theta * 180) / Math.PI)} degrees.`, 2);
            step += 1;

            running = 0;
            kernel = 0;
            yield frame("Reset the running sum to zero.", 3);
            step += 1;

            for (let k = 0; k < m; k += 1) {
                activeBoundary = k;
                const phi = angles[k] ?? 0;
                const delta = theta - phi;
                kernel = (1 - r * r) / (1 - 2 * r * Math.cos(delta) + r * r);
                running += (boundary[k] ?? 0) * kernel;
                yield frame(
                    `Add f(${Math.round((phi * 180) / Math.PI)}°) · P = ${format(boundary[k] ?? 0)} · ${format(kernel)}.`,
                    4,
                );
                step += 1;
            }

            running /= m;
            activeBoundary = -1;
            results.push(`${r},${index},${running}`);
            yield frame(`Divide by ${m}: u = ${format(running)}.`, 5, { u: running });
            step += 1;
        }
    }

    yield frame("Done: every evaluated point solves Laplace's equation inside the disk.", 6, { results: results.join("|") });
}

const module: AlgorithmModule = {
    id: "poisson-kernel-dirichlet",
    name: "Poisson Kernel (Dirichlet Problem)",
    category: "math",
    complexity: { time: "O(M) per point", space: "O(M)" },
    defaultInput: { boundary: Array.from({ length: 16 }, (_, index) => Math.cos((2 * Math.PI * index) / 16)) },
    visualType: "grid",
    run,
    pseudocode: [
        "sample the boundary f at M equally spaced angles",
        "for each target radius r:",
        "for each target angle θ:",
        "u ← 0 (the boundary value)",
        "for each boundary angle φ: u ← u + f(φ) · P_r(θ − φ)",
        "u ← u / M",
        "done: u solves Laplace's equation inside the disk",
    ],
    education: {
        intuition:
            "Heat settles into the smoothest possible state, and inside a disk that state is a weighted average of the rim. The Poisson kernel says how much each rim point matters: nearby rim points weigh more, and as the radius shrinks the weights flatten until every rim value counts equally. The formula is the continuous version of this weighted average, and sampling the rim turns it into a sum.",
        invariants: [
            "The kernel is positive and integrates to one, so u stays between the boundary extremes.",
            "u(r, θ) reproduces the boundary values as r approaches 1.",
            "For boundary cos(θ) the solution is exactly r cos(θ).",
        ],
        correctness:
            "The Poisson kernel is the normal derivative of Green's function for the disk, so convolving it with the boundary data produces a harmonic function with the prescribed boundary values. Each harmonic of the boundary is multiplied by r^|m|, which vanishes at the center and tends to one at the rim, proving both the mean-value property and the boundary limit.",
        complexityRationale:
            "Each interior point sums over M boundary samples, so one point costs O(M). Storing the boundary needs O(M) space, and the trapezoidal rule converges exponentially in M for smooth boundary data.",
        uses: [
            "Steady-state heat and potential problems on circular domains",
            "Image processing with disk-shaped kernels",
            "Teaching harmonic functions and boundary integral methods",
        ],
        references: [
            "Ahlfors, Complex Analysis, chapter on harmonic functions",
            "Evans, Partial Differential Equations, Poisson integral formula for the ball",
        ],
        workedExample:
            "With boundary cos(θ) sampled at 16 angles, the kernel sum at r = 0.5 and θ = 0 gives 0.5, matching r cos(θ) up to the exponentially small aliasing error of the sampling.",
    },
};

export default module;
