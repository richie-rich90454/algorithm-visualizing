/**
 * michaelis-menten-kinetics.ts - Michaelis-Menten Kinetics
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * An enzyme E converts a substrate S into a product P at a rate that
 * saturates as S grows:
 *
 *   v(S) = Vmax · S / (Km + S)
 *   dS/dt = -v(S),   dP/dt = +v(S)
 *
 * Km is the substrate level at half the maximum rate and Vmax is the ceiling
 * reached when the enzyme is fully occupied. The module integrates the pair
 * with explicit Euler steps, removing min(S, v·dt) from the substrate and
 * adding exactly that amount to the product so S + P is conserved.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(N) for N time steps
 *   Space: O(N) for the recorded substrate and product histories
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Grid row 0 holds the substrate history, row 1 the product history.
 *   - Column t is time step t; the newest column is YELLOW (comparing) and
 *     earlier columns are GREEN (sorted).
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

interface Task {
    substrate: number;
    km: number;
    vmax: number;
    dt: number;
    steps: number;
}

const DEFAULT_TASK: Task = { substrate: 10, km: 3, vmax: 5, dt: 0.05, steps: 80 };

function normalize(input: unknown): Task {
    const task = (input as Partial<Task> | null) ?? {};
    const number = (value: unknown, fallback: number, low: number, high: number): number =>
        Number.isFinite(value) ? Math.max(low, Math.min(high, Number(value))) : fallback;
    return {
        substrate: number(task.substrate, DEFAULT_TASK.substrate, 0.1, 100),
        km: number(task.km, DEFAULT_TASK.km, 0.01, 100),
        vmax: number(task.vmax, DEFAULT_TASK.vmax, 0.01, 100),
        dt: number(task.dt, DEFAULT_TASK.dt, 0.001, 1),
        steps: Math.floor(number(task.steps, DEFAULT_TASK.steps, 1, 200)),
    };
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const { substrate, km, vmax, dt, steps } = normalize(input);
    let s = substrate;
    let p = 0;
    const sHistory: number[] = [s];
    const pHistory: number[] = [p];
    const vHistory: number[] = [];
    let step = 0;

    const frame = (
        description: string,
        line: number,
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const entities: VisualEntity[] = [];
        for (let t = 0; t < sHistory.length; t += 1) {
            const last = t === sHistory.length - 1;
            const rows: Array<[number, number]> = [
                [0, sHistory[t] ?? 0],
                [1, pHistory[t] ?? 0],
            ];
            for (const [row, value] of rows) {
                const state: EntityState = last ? "comparing" : "sorted";
                entities.push({
                    id: `cell-${row}-${t}`,
                    type: "cell",
                    label: value.toFixed(3),
                    value,
                    state,
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: { row, col: t, kind: row === 0 ? "S" : "P" },
                });
            }
        }
        return {
            stepNumber: step++,
            entities,
            edges: [],
            description,
            codeLineNumber: line,
            layout: "grid",
            meta: {
                substrate: s,
                product: p,
                km,
                vmax,
                dt,
                steps,
                velocity: vHistory[vHistory.length - 1] ?? 0,
                massBalance: s + p,
                substrateHistory: [...sHistory],
                productHistory: [...pHistory],
                velocityHistory: [...vHistory],
                ...extra,
            },
        };
    };

    yield frame(`Set up S = ${s}, P = 0, Km = ${km}, Vmax = ${vmax}, dt = ${dt}.`, 0);

    for (let t = 1; t <= steps; t += 1) {
        yield frame(`Time step ${t}: enter the loop.`, 1, { t });
        const velocity = (vmax * s) / (km + s);
        vHistory.push(velocity);
        yield frame(`v = Vmax·S/(Km+S) = ${velocity.toFixed(4)}.`, 2, { t, velocity });
        const delta = Math.min(s, velocity * dt);
        yield frame(`The reaction consumes min(S, v·dt) = ${delta.toFixed(4)}.`, 3, { t, delta });
        s -= delta;
        if (t === 1) yield frame(`S becomes ${s.toFixed(4)}.`, 4, { t });
        p += delta;
        if (t === 1) yield frame(`P becomes ${p.toFixed(4)}.`, 5, { t });
        sHistory.push(s);
        pHistory.push(p);
        if (t === 1)
            yield frame(
                `Record (t=${t}, S=${s.toFixed(4)}, P=${p.toFixed(4)}, v=${velocity.toFixed(4)}).`,
                6,
                { t },
            );
    }

    yield frame(`The step budget of ${steps} is exhausted; stop the integration.`, 7);
    yield frame(`Done: S = ${s.toFixed(4)}, P = ${p.toFixed(4)}, S+P = ${(s + p).toFixed(4)}.`, 8, {
        massBalance: s + p,
    });
}

const module: AlgorithmModule = {
    id: "michaelis-menten-kinetics",
    name: "Michaelis-Menten Kinetics",
    category: "computational-biology",
    complexity: { time: "O(N)", space: "O(N)" },
    defaultInput: { ...DEFAULT_TASK },
    visualType: "grid",
    run,
    pseudocode: [
        "read S0, Km, Vmax, dt, and the step budget",
        "for t = 1 to steps",
        "v <- Vmax·S/(Km+S)",
        "delta <- min(S, v·dt)",
        "S <- S - delta",
        "P <- P + delta",
        "record (t, S, P, v)",
        "after the last step, stop",
        "done: report S, P, and S+P",
    ],
    education: {
        intuition:
            "Enzymes are workers that grab one substrate molecule at a time. When substrate is scarce, most workers are idle and the rate grows roughly in proportion to S; when substrate is plentiful, every worker is busy and the rate levels off at Vmax. The hyperbola Vmax·S/(Km+S) is the simplest curve with those two regimes, and Km marks the concentration where half the workers are busy.",
        invariants: [
            "The substrate never increases and the product never decreases.",
            "S + P equals S0 exactly, because every amount removed from S is added to P.",
            "The velocity v(S) is nonincreasing as S decreases.",
            "Delta is never negative and never exceeds the current substrate.",
        ],
        correctness:
            "Euler's method advances S by -v(S)·dt and P by +v(S)·dt, and the implementation replaces v·dt by min(S, v·dt) so the substrate cannot cross zero. The two updates use the same delta with opposite signs, so their sum is unchanged at every step. Since v is a positive, decreasing function of S, the sequence S_t is nonincreasing and bounded below by zero, and P_t is nondecreasing and bounded above by S0, so both converge and the loop terminates after the finite step budget. The exact solution satisfies t = ((S0 - S) + Km·ln(S0/S))/Vmax, which the test uses as an independent check.",
        complexityRationale:
            "Each of the N steps evaluates one velocity, one minimum, and two updates in constant time, and appends one entry to each history, so the time is O(N). The two histories hold N + 1 values each, giving O(N) space.",
        uses: [
            "Modeling enzyme assays and estimating Km and Vmax",
            "Pharmacokinetics of drug metabolism",
            "Teaching saturation in reaction networks",
            "Sizing bioreactors from initial rate data",
        ],
        references: [
            "L. Michaelis and M. L. Menten, Die Kinetik der Invertinwirkung, Biochemische Zeitschrift, 1913",
            "D. Voet and J. G. Voet, Biochemistry, enzyme kinetics chapters",
            "J. D. Murray, Mathematical Biology I: An Introduction, Chapter 6",
        ],
        workedExample:
            "With S0 = 10, Km = 3, and Vmax = 5, the initial velocity is 5·10/13 ≈ 3.846. After a step of 0.05 the substrate drops by about 0.192 and the product rises by the same amount. As S falls toward Km the velocity halves to 2.5, and as S approaches zero the rate becomes proportional to S, which is the long tail of the curve.",
    },
};

export default module;
