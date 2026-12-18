/**
 * hodgkin-huxley.ts - Hodgkin-Huxley Neuron Model
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The squid giant axon is modeled as a membrane capacitance in parallel with
 * three ion channels. Sodium and potassium conductances are gated by voltage,
 * with activation variables m, h, and n that follow first-order kinetics:
 *
 *   C dV/dt = I - gNa m^3 h (V - ENa) - gK n^4 (V - EK) - gL (V - EL)
 *   dx/dt   = alpha_x(V) (1 - x) - beta_x(V) x      for x in {m, h, n}
 *
 * A supra-threshold current drives V up, opens sodium channels (m grows), and
 * the inward sodium current depolarizes further until inactivation (h falls)
 * and delayed-rectifier potassium (n grows) repolarize the membrane. The
 * coupled system is integrated with a fourth-order Runge-Kutta step.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(steps) - four derivative evaluations per step
 *   Space: O(steps) for the recorded trace
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One bar per time step, labeled with the membrane voltage reached.
 *   - The current step is YELLOW; earlier steps are GREEN.
 *   - meta carries the gating variables and the three ionic currents.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

interface Task {
    current?: number;
    dt?: number;
    steps?: number;
    hold?: number;
}

interface State {
    v: number;
    m: number;
    h: number;
    n: number;
}

const C_MEMBRANE = 1;
const G_NA = 120;
const E_NA = 50;
const G_K = 36;
const E_K = -77;
const G_L = 0.3;
const E_L = -54.387;

const DEFAULTS = { current: 10, dt: 0.05, steps: 100, hold: -65 };

function alphaM(v: number): number {
    const x = v + 40;
    return Math.abs(x) < 1e-7 ? 1 : (0.1 * x) / -Math.expm1(-x / 10);
}

function betaM(v: number): number {
    return 4 * Math.exp(-(v + 65) / 18);
}

function alphaH(v: number): number {
    return 0.07 * Math.exp(-(v + 65) / 20);
}

function betaH(v: number): number {
    return 1 / (1 + Math.exp(-(v + 35) / 10));
}

function alphaN(v: number): number {
    const x = v + 55;
    return Math.abs(x) < 1e-7 ? 0.1 : (0.01 * x) / -Math.expm1(-x / 10);
}

function betaN(v: number): number {
    return 0.125 * Math.exp(-(v + 65) / 80);
}

function currents(state: State): { na: number; k: number; l: number } {
    const na = G_NA * state.m ** 3 * state.h * (state.v - E_NA);
    const k = G_K * state.n ** 4 * (state.v - E_K);
    const l = G_L * (state.v - E_L);
    return { na, k, l };
}

function derivative(state: State, current: number): State {
    const ion = currents(state);
    const am = alphaM(state.v);
    const bm = betaM(state.v);
    const ah = alphaH(state.v);
    const bh = betaH(state.v);
    const an = alphaN(state.v);
    const bn = betaN(state.v);
    return {
        v: (current - ion.na - ion.k - ion.l) / C_MEMBRANE,
        m: am * (1 - state.m) - bm * state.m,
        h: ah * (1 - state.h) - bh * state.h,
        n: an * (1 - state.n) - bn * state.n,
    };
}

function combine(base: State, slope: State, scale: number): State {
    return {
        v: base.v + scale * slope.v,
        m: base.m + scale * slope.m,
        h: base.h + scale * slope.h,
        n: base.n + scale * slope.n,
    };
}

function rk4(state: State, current: number, dt: number): State {
    const k1 = derivative(state, current);
    const k2 = derivative(combine(state, k1, dt / 2), current);
    const k3 = derivative(combine(state, k2, dt / 2), current);
    const k4 = derivative(combine(state, k3, dt), current);
    return {
        v: state.v + (dt / 6) * (k1.v + 2 * k2.v + 2 * k3.v + k4.v),
        m: state.m + (dt / 6) * (k1.m + 2 * k2.m + 2 * k3.m + k4.m),
        h: state.h + (dt / 6) * (k1.h + 2 * k2.h + 2 * k3.h + k4.h),
        n: state.n + (dt / 6) * (k1.n + 2 * k2.n + 2 * k3.n + k4.n),
    };
}

function resting(hold: number): State {
    const m = alphaM(hold) / (alphaM(hold) + betaM(hold));
    const h = alphaH(hold) / (alphaH(hold) + betaH(hold));
    const n = alphaN(hold) / (alphaN(hold) + betaN(hold));
    return { v: hold, m, h, n };
}

const round6 = (value: number): number => Number(value.toFixed(6));

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Task | null) ?? {};
    const current = Number.isFinite(task.current) ? Number(task.current) : DEFAULTS.current;
    const dt = Number.isFinite(task.dt)
        ? Math.max(0.001, Math.min(0.2, Number(task.dt)))
        : DEFAULTS.dt;
    const steps = Number.isFinite(task.steps)
        ? Math.max(1, Math.min(400, Math.floor(Number(task.steps))))
        : DEFAULTS.steps;
    const hold = Number.isFinite(task.hold) ? Number(task.hold) : DEFAULTS.hold;

    let state = resting(hold);
    const voltage: number[] = [state.v];
    const gates: Array<[number, number, number]> = [[state.m, state.h, state.n]];
    let currentStep = -1;
    let peak = state.v;
    let step = 0;

    const frame = (
        description: string,
        line: number,
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const entities: VisualEntity[] = Array.from({ length: steps }, (_unused, index) => {
            let stateName: EntityState = "idle";
            if (index === currentStep) stateName = "comparing";
            else if (index < currentStep) stateName = "sorted";
            const value = voltage[index] ?? 0;
            return {
                id: `sample-${index}`,
                type: "bar" as const,
                label: index < voltage.length ? value.toFixed(1) : "",
                value,
                state: stateName,
                x: 0,
                y: 0,
                width: 0,
                height: Math.abs(value),
                metadata: {
                    index,
                    voltage: value,
                    m: gates[index]?.[0] ?? 0,
                    h: gates[index]?.[1] ?? 0,
                    n: gates[index]?.[2] ?? 0,
                },
            };
        });
        const ion = currents(state);
        return {
            stepNumber: step++,
            entities,
            edges: [],
            description,
            codeLineNumber: line,
            layout: "array",
            meta: {
                current,
                dt,
                steps,
                v: round6(state.v),
                m: round6(state.m),
                h: round6(state.h),
                n: round6(state.n),
                iNa: round6(ion.na),
                iK: round6(ion.k),
                iL: round6(ion.l),
                peak: round6(peak),
                voltage: voltage.map(round6),
                gates: gates.map(([m, h, n]) => [round6(m), round6(h), round6(n)]),
                ...extra,
            },
        };
    };

    yield frame(
        `Initialize V = ${hold} mV with steady-state gates m = ${state.m.toFixed(3)}, h = ${state.h.toFixed(3)}, n = ${state.n.toFixed(3)}.`,
        0,
    );

    for (let index = 0; index < steps; index += 1) {
        currentStep = index;
        yield frame(`Step ${index}: advance the membrane by dt = ${dt} ms with I = ${current}.`, 1);

        const am = alphaM(state.v);
        const bm = betaM(state.v);
        const ah = alphaH(state.v);
        const bh = betaH(state.v);
        const an = alphaN(state.v);
        const bn = betaN(state.v);
        yield frame(
            `Rates at V = ${state.v.toFixed(2)}: alphaM = ${am.toFixed(3)}, betaM = ${bm.toFixed(3)}, alphaH = ${ah.toFixed(3)}, betaH = ${bh.toFixed(3)}, alphaN = ${an.toFixed(3)}, betaN = ${bn.toFixed(3)}.`,
            1,
        );

        yield frame(
            `Gate derivatives: dm = ${(am * (1 - state.m) - bm * state.m).toFixed(4)}, dh = ${(ah * (1 - state.h) - bh * state.h).toFixed(4)}, dn = ${(an * (1 - state.n) - bn * state.n).toFixed(4)}.`,
            1,
        );

        const ion = currents(state);
        yield frame(
            `Ionic currents: sodium ${ion.na.toFixed(3)}, potassium ${ion.k.toFixed(3)}, leak ${ion.l.toFixed(3)}.`,
            1,
        );
        yield frame(
            `Membrane slope dV/dt = (I - I_Na - I_K - I_L) / C = ${((current - ion.na - ion.k - ion.l) / C_MEMBRANE).toFixed(4)}.`,
            1,
        );

        state = rk4(state, current, dt / 2);
        state = rk4(state, current, dt / 2);
        yield frame(
            `RK4 step: V = ${state.v.toFixed(3)}, m = ${state.m.toFixed(4)}, h = ${state.h.toFixed(4)}, n = ${state.n.toFixed(4)}.`,
            2,
        );

        voltage.push(state.v);
        gates.push([state.m, state.h, state.n]);
        peak = Math.max(peak, state.v);
        yield frame(`Record sample ${index + 1}: V = ${state.v.toFixed(3)} mV.`, 3);
    }

    currentStep = steps;
    yield frame(
        `Done: peak voltage ${peak.toFixed(2)} mV after ${steps} step(s); final V = ${state.v.toFixed(2)} mV.`,
        4,
        {
            peak: round6(peak),
            final: round6(state.v),
        },
    );
}

const module: AlgorithmModule = {
    id: "hodgkin-huxley",
    name: "Hodgkin-Huxley Model",
    category: "computational-biology",
    complexity: { time: "O(steps)", space: "O(steps)" },
    defaultInput: { ...DEFAULTS },
    visualType: "array",
    run,
    pseudocode: [
        "set the membrane constants and initial V, m, h, n at rest",
        "for each time step: rates, gate derivatives, ionic current, and dV/dt",
        "advance (V, m, h, n) by one RK4 step",
        "record the voltage and the gates",
        "done: report the peak voltage and the final state",
    ],
    education: {
        intuition:
            "A neuron's membrane is a capacitor with channels that open and close with voltage. Depolarization opens sodium channels quickly, and the inward sodium rush pushes the voltage up further, the runaway that makes a spike. Two slower brakes follow: sodium inactivation shuts the channel down, and potassium channels open to pull the voltage back. The balance of these three currents produces the all-or-none action potential.",
        invariants: [
            "The gating variables m, h, and n stay in [0, 1] for a stable step.",
            "At the resting potential with zero injected current, the ionic currents sum to zero.",
            "The steady-state gate value is alpha / (alpha + beta).",
            "Increasing the injected current can only raise the peak voltage.",
        ],
        correctness:
            "The membrane equation is Kirchhoff's current law: injected current charges the capacitance or leaves through the three channel currents, so C dV/dt is exactly the net current. Each gate follows the two-state Markov kinetics of opening and closing, whose fixed point is alpha/(alpha+beta) and whose time constant is 1/(alpha+beta). The RK4 step matches the Taylor expansion of the coupled system through fourth order, so the computed trajectory converges to the true solution as dt shrinks, and the qualitative spike follows from the fast sodium positive feedback balanced by the slower potassium negative feedback.",
        complexityRationale:
            "Each step evaluates the derivative four times, and each evaluation does constant work, so the time is linear in the number of steps. Storing the voltage and gates for the trace takes one entry per step.",
        uses: [
            "Modeling action potentials and channel dynamics in neuroscience",
            "Studying excitability, threshold, and refractory behavior",
            "Basis for cardiac and other excitable-cell models",
            "Teaching stiffness and numerical integration of ODEs",
        ],
        references: [
            "Hodgkin, A. and Huxley, A., A Quantitative Description of Membrane Current and its Application to Conduction and Excitation in Nerve, Journal of Physiology, 1952",
            "Gerstner, W. et al., Neuronal Dynamics, Cambridge University Press",
            "Dayan, P. and Abbott, L., Theoretical Neuroscience, MIT Press",
        ],
        workedExample:
            "At V = -65 mV the sodium current is inward because m is small but nonzero and V is far below E_Na, the potassium current is also inward because V is above E_K, and the leak dominates near rest. A 10 microampere current raises V; m grows quickly and the sodium term flips outward and large, driving the upstroke. As h falls and n rises, the potassium current turns the voltage around, giving the spike and recovery.",
    },
};

export default module;
