/**
 * spsa-search.ts – Simultaneous Perturbation Stochastic Approximation
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * SPSA minimizes a noisy objective with only two function evaluations per
 * iteration, no matter how many parameters there are. It draws a random
 * direction Δ whose entries are +1 or −1, evaluates the objective at
 * θ + cΔ and θ − cΔ, and divides the difference by 2c to estimate the
 * directional derivative. Multiplying by Δ gives a gradient estimate whose
 * expectation is the true gradient. The parameters then move against that
 * estimate with a decaying step size, while the perturbation size shrinks as
 * well. Because a single pair of evaluations estimates every partial
 * derivative, SPSA is popular for high-dimensional tuning where finite
 * differences would need 2d evaluations.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(steps * d) – two evaluations plus O(d) arithmetic per step
 *   Space: O(d) for the parameters, best point, and perturbation
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One bar per parameter, labeled with its current value.
 *   - The best point found so far is reported in the frame metadata.
 *   - The final frame turns every bar GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Two evaluations per iteration regardless of dimension.
 *   - The seeded generator makes every run exactly reproducible.
 *   - Gains follow the standard schedules a/(k+1+A)^α and c/(k+1)^γ.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface SpsaTask {
    start?: number[];
    target?: number[];
    steps?: number;
    seed?: number;
}

/** Small deterministic generator so the frames are reproducible. */
function mulberry32(seed: number): () => number {
    let state = seed >>> 0;
    return () => {
        state = (state + 0x6d2b79f5) >>> 0;
        let t = state;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}

function toVector(value: unknown, fallback: number[], dimension: number): number[] {
    const raw = Array.isArray(value) ? value.map(Number) : [...fallback];
    const out = raw.slice(0, dimension).map((entry) => (Number.isFinite(entry) ? entry : 0));
    while (out.length < dimension) out.push(fallback[out.length] ?? 0);
    return out;
}

const objective = (theta: number[], target: number[]): number =>
    theta.reduce((sum, value, index) => sum + (value - (target[index] as number)) ** 2, 0);

function makeBars(theta: number[], states: Map<number, EntityState> = new Map()): VisualEntity[] {
    return theta.map((value, index) => ({
        id: `theta-${index}`,
        type: "bar" as const,
        label: value.toFixed(3),
        value: Math.round(value * 1000) / 1000,
        state: states.get(index) ?? "idle",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index },
    }));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as SpsaTask | null) ?? {};
    const startHint =
        Array.isArray(task.start) && task.start.length > 0 ? task.start.map(Number) : [4, -3];
    const targetHint =
        Array.isArray(task.target) && task.target.length > 0 ? task.target.map(Number) : [1, 2];
    const dimension = Math.max(1, Math.min(8, Math.max(startHint.length, targetHint.length)));
    const start = toVector(task.start, [4, -3], dimension);
    const target = toVector(task.target, [1, 2], dimension);
    const steps = Math.max(1, Math.min(200, Math.trunc(task.steps ?? 40)));
    const seed = Number.isFinite(task.seed) ? Math.trunc(task.seed as number) : 7;
    const random = mulberry32(seed);

    const a0 = 0.4;
    const c0 = 0.2;
    const A = 5;
    const alpha = 0.602;
    const gamma = 0.101;

    let theta = [...start];
    let bestTheta = [...theta];
    let bestValue = objective(theta, target);
    let step = 0;

    const round = (value: number): number => Math.round(value * 10000) / 10000;

    const emit = (
        description: string,
        line: number,
        states: Map<number, EntityState> = new Map(),
        extra: Record<string, number | string | boolean | number[]> = {},
    ): VisualFrame => {
        const frame: VisualFrame = {
            stepNumber: step,
            entities: makeBars(theta, states),
            edges: [],
            description,
            codeLineNumber: line,
            layout: "array",
            meta: {
                bestValue: round(bestValue),
                theta: theta.map(round),
                ...extra,
            },
        };
        step += 1;
        return frame;
    };

    yield emit(
        `Start at (${theta.map((value) => value.toFixed(2)).join(", ")}) with best value ${bestValue.toFixed(3)}.`,
        0,
    );

    for (let k = 0; k < steps; k += 1) {
        const a = a0 / (k + 1 + A) ** alpha;
        const c = c0 / (k + 1) ** gamma;

        const delta = theta.map(() => (random() < 0.5 ? -1 : 1));
        yield emit(`Iteration ${k}: draw perturbation Δ = (${delta.join(", ")}).`, 1, new Map(), {
            iteration: k,
            delta,
        });

        const plus = theta.map((value, index) => value + c * (delta[index] as number));
        const minus = theta.map((value, index) => value - c * (delta[index] as number));
        const fPlus = objective(plus, target);
        const fMinus = objective(minus, target);
        yield emit(
            `Evaluate f(θ + cΔ) = ${fPlus.toFixed(4)} and f(θ − cΔ) = ${fMinus.toFixed(4)}.`,
            2,
            new Map(),
            { iteration: k, fPlus: round(fPlus), fMinus: round(fMinus) },
        );

        const gradient = delta.map((entry, index) => ((fPlus - fMinus) / (2 * c)) * entry);
        const comparingStates = new Map<number, EntityState>();
        theta.forEach((_, index) => comparingStates.set(index, "comparing"));
        yield emit(
            `Gradient estimate g = (${gradient.map((value) => value.toFixed(3)).join(", ")}).`,
            3,
            comparingStates,
            { iteration: k, gradient: gradient.map(round) },
        );

        theta = theta.map((value, index) => value - a * (gradient[index] as number));
        const activeStates = new Map<number, EntityState>();
        theta.forEach((_, index) => activeStates.set(index, "active"));
        yield emit(
            `Update θ ← θ − a·g with a = ${a.toFixed(4)}: (${theta.map((value) => value.toFixed(3)).join(", ")}).`,
            4,
            activeStates,
            { iteration: k },
        );

        yield emit(`Shrink gains: a = ${a.toFixed(4)}, c = ${c.toFixed(4)}.`, 4, new Map(), {
            iteration: k,
            a: round(a),
            c: round(c),
        });

        const value = objective(theta, target);
        if (value < bestValue) {
            bestValue = value;
            bestTheta = [...theta];
        }
        const highlightStates = new Map<number, EntityState>();
        theta.forEach((_, index) => highlightStates.set(index, "highlight"));
        yield emit(
            `Best so far: (${bestTheta.map((entry) => entry.toFixed(3)).join(", ")}) with f = ${bestValue.toFixed(5)}.`,
            4,
            highlightStates,
            { iteration: k },
        );
    }

    const finalStates = new Map<number, EntityState>();
    theta.forEach((_, index) => finalStates.set(index, "sorted"));
    const finalFrame = emit(
        `Done: best point (${bestTheta.map((entry) => entry.toFixed(3)).join(", ")}) has value ${bestValue.toFixed(5)}.`,
        5,
        finalStates,
    );
    finalFrame.meta.bestTheta = bestTheta.map(round);
    yield finalFrame;
}

/** The SPSA Search module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Instead of measuring each partial derivative separately, perturb every parameter at once by a random ±1 direction. The change in the objective divided by the perturbation size estimates the slope along that direction, and multiplying by the direction spreads the estimate across all parameters.",
        invariants: [
            "Each iteration uses exactly two objective evaluations.",
            "The perturbation entries are ±1, so Δ⁻¹ equals Δ.",
            "The step size and perturbation size both decrease over time.",
        ],
        correctness:
            "For a smooth objective, a Taylor expansion of f(θ + cΔ) − f(θ − cΔ) equals 2c·∇f·Δ plus a higher-order term. Since E[ΔΔᵀ] is the identity for independent Rademacher entries, E[(∇f·Δ)Δ] = ∇f, so the estimate is unbiased. Standard stochastic-approximation conditions on the gains (sum a_k diverges, sum a_k² converges) then drive the iterates to a stationary point.",
        complexityRationale:
            "Two objective evaluations and O(d) arithmetic are done per iteration, giving O(steps·d) time and O(d) space. This is independent of d in evaluations, unlike the 2d evaluations of coordinate finite differences.",
        uses: [
            "Tuning many hyperparameters of a noisy simulator",
            "Online optimization of controller gains",
            "Neural-network training when gradients are unavailable",
        ],
        references: [
            "J. C. Spall, Multivariate stochastic approximation using a simultaneous perturbation gradient approximation, IEEE TAC 37(3), 1992",
            "J. C. Spall, Introduction to Stochastic Search and Optimization, Wiley, 2003",
        ],
        workedExample:
            "Minimize (θ1 − 1)² + (θ2 − 2)² from (4, −3). With Δ = (1, −1) and c = 0.2, the two evaluations give a directional slope of 16, so g = (16, −16). At k = 0 the step is a = 0.4/(6)^0.602 ≈ 0.136, so the point moves to (4 − 0.136·16, −3 + 0.136·16) ≈ (1.83, −0.83); later iterations average out the direction noise and the best point improves further.",
    },
    id: "spsa-search",
    name: "SPSA Search",
    category: "searching",
    complexity: { time: "O(steps · d)", space: "O(d)" },
    defaultInput: { start: [4, -3], target: [1, 2], steps: 40, seed: 7 },
    visualType: "array",
    run,
    pseudocode: [
        "choose θ0 and gains a, c with schedule constants A, α, γ",
        "for k ← 0, 1, 2, ...: draw Δ in {−1, +1}^d from the seeded generator",
        "evaluate f(θ + cΔ) and f(θ − cΔ)",
        "estimate the gradient g ← (f₊ − f₋)/(2c) · Δ",
        "update θ ← θ − a·g; shrink the gains a ← a/(k+1+A)^α and c ← c/(k+1)^γ; keep the best θ seen so far",
        "done: report the best point and its value",
    ],
};

export default module;
