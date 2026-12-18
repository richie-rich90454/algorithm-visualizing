/**
 * tau-leaping.ts - Explicit Tau-Leaping for a Birth-Death Process
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Exact stochastic simulation fires one reaction at a time, which is slow when
 * molecules are numerous. Tau-leaping takes a step of length tau during which
 * it pretends the propensities stay constant, then fires each reaction a
 * Poisson number of times:
 *
 *   a_j(x)  = c_j * x                 propensity of reaction j
 *   k_j     ~ Poisson(a_j * tau)      firings of reaction j during the leap
 *   x(t+tau) = x(t) + sum_j k_j * v_j  v_j is the stoichiometric change
 *
 * The leap condition keeps tau small enough that no propensity changes much,
 * here by requiring each consuming reaction to eat at most a fraction epsilon
 * of the population in expectation. The result trades the exactness of the
 * Gillespie direct method for speed on large populations.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(L * R) for L leaps and R reactions
 *   Space: O(L) for the recorded history
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One bar per recorded leap, labeled with the population.
 *   - The newest bar is YELLOW (comparing); earlier bars are GREEN (sorted).
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

interface Task {
    initial?: number;
    birthRate?: number;
    deathRate?: number;
    horizon?: number;
    tauMax?: number;
    epsilon?: number;
    seed?: number;
}

const DEFAULTS: Required<Task> = {
    initial: 200,
    birthRate: 0.5,
    deathRate: 0.4,
    horizon: 2,
    tauMax: 0.05,
    epsilon: 0.1,
    seed: 3,
};

function normalize(input: unknown): Required<Task> {
    const task = (input as Task | null) ?? {};
    const number = (value: unknown, fallback: number, low: number, high: number): number =>
        Number.isFinite(value) ? Math.max(low, Math.min(high, Number(value))) : fallback;
    return {
        initial: Math.floor(number(task.initial, DEFAULTS.initial, 0, 100000)),
        birthRate: number(task.birthRate, DEFAULTS.birthRate, 0, 10),
        deathRate: number(task.deathRate, DEFAULTS.deathRate, 0, 10),
        horizon: number(task.horizon, DEFAULTS.horizon, 0.01, 100),
        tauMax: number(task.tauMax, DEFAULTS.tauMax, 1e-4, 10),
        epsilon: number(task.epsilon, DEFAULTS.epsilon, 0.001, 1),
        seed: Math.floor(number(task.seed, DEFAULTS.seed, 0, 2 ** 31 - 1)),
    };
}

/** Poisson inverse-CDF draw: the smallest k whose cumulative mass reaches u. */
export function poissonDraw(lambda: number, u: number): number {
    if (!(lambda > 0)) return 0;
    let k = 0;
    let probability = Math.exp(-lambda);
    let cumulative = probability;
    while (u > cumulative && k < 10000) {
        k += 1;
        probability *= lambda / k;
        cumulative += probability;
    }
    return k;
}

const round = (value: number): number => Number(value.toFixed(9));

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const { initial, birthRate, deathRate, horizon, tauMax, epsilon, seed } = normalize(input);

    let state = seed >>> 0;
    const nextUniform = (): number => {
        state = (Math.imul(1664525, state) + 1013904223) >>> 0;
        return (state + 0.5) / 4294967296;
    };

    const history: number[] = [initial];
    const times: number[] = [0];
    const taus: number[] = [];
    const propensities: number[][] = [];
    const firings: number[][] = [];
    const uniforms: number[][] = [];
    const lambdas: number[][] = [];
    let population = initial;
    let time = 0;
    let clamped = 0;
    let step = 0;
    const maxSteps = 200;

    const frame = (
        description: string,
        line: number,
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const entities: VisualEntity[] = history.map((value, index) => {
            const last = index === history.length - 1;
            const entityState: EntityState = last ? "comparing" : "sorted";
            return {
                id: `pop-${index}`,
                type: "bar",
                label: String(value),
                value,
                state: entityState,
                x: 0,
                y: 0,
                width: 0,
                height: Math.abs(value),
                metadata: { index },
            };
        });
        return {
            stepNumber: step++,
            entities,
            edges: [],
            description,
            codeLineNumber: line,
            layout: "array",
            meta: {
                population,
                time: round(time),
                history: history.slice(),
                times: times.map(round),
                taus: taus.map(round),
                propensities: propensities.map((row) => row.map(round)),
                firings: firings.map((row) => row.slice()),
                uniforms: uniforms.map((row) => row.slice()),
                lambdas: lambdas.map((row) => row.map(round)),
                birthRate,
                deathRate,
                tauMax,
                epsilon,
                horizon,
                clamped,
                seed,
                ...extra,
            },
        };
    };

    yield frame(
        `Birth-death process: x = ${initial}, birth ${birthRate} x, death ${deathRate} x, horizon ${horizon}.`,
        0,
    );
    yield frame(`t = 0 and x = ${population}; the history starts with one entry.`, 1);

    let narrated = false;
    while (time < horizon && history.length <= maxSteps) {
        const birth = birthRate * population;
        const death = deathRate * population;
        const rates = [birth, death];
        propensities.push(rates);
        yield frame(
            `Propensities: birth a1 = ${birth.toFixed(4)}, death a2 = ${death.toFixed(4)}.`,
            3,
        );

        if (birth + death <= 0) {
            yield frame("No reaction can fire from this state, so the process has stopped.", 2);
            break;
        }

        let tau = Math.min(tauMax, horizon - time);
        const changes = [1, -1];
        for (let j = 0; j < rates.length; j += 1) {
            const change = changes[j] as number;
            const rate = rates[j] as number;
            if (change < 0 && rate > 0) {
                tau = Math.min(tau, (epsilon * population) / (rate * Math.abs(change)));
            }
        }
        taus.push(tau);
        if (!narrated) yield frame(`Leap condition bounds tau to ${tau.toFixed(4)}.`, 4);

        const draws: number[] = [];
        const means: number[] = [];
        const counts: number[] = [];
        for (let j = 0; j < rates.length; j += 1) {
            const lambda = (rates[j] as number) * tau;
            const u = nextUniform();
            const k = poissonDraw(lambda, u);
            draws.push(u);
            means.push(lambda);
            counts.push(k);
        }
        uniforms.push(draws);
        lambdas.push(means);
        firings.push(counts);

        const next = population + (counts[0] ?? 0) - (counts[1] ?? 0);
        if (next < 0) clamped += 1;
        population = Math.max(0, next);
        time = Math.min(horizon, time + tau);
        history.push(population);
        times.push(time);
        if (!narrated) {
            yield frame(
                `Draw k1 = ${counts[0]} birth(s) and k2 = ${counts[1]} death(s) from Poisson means ${means.map((m) => m.toFixed(3)).join(" and ")}.`,
                5,
                { k1: counts[0] ?? 0, k2: counts[1] ?? 0 },
            );
            yield frame(
                `Update x = ${history[history.length - 2]} + ${counts[0]} - ${counts[1]} = ${population}.`,
                6,
                {
                    clamped,
                },
            );
            yield frame(
                `Record (t = ${time.toFixed(4)}, x = ${population}) as leap ${history.length - 1}.`,
                7,
            );
            narrated = true;
        }
        yield frame(
            `Leap done; t = ${time.toFixed(4)} < ${horizon} while the history stays under ${maxSteps}.`,
            2,
        );
    }

    yield frame(
        `Done: ${history.length - 1} leap(s) to t = ${time.toFixed(4)}, final population ${population}.`,
        8,
        { finalPopulation: population, leaps: history.length - 1 },
    );
}

const module: AlgorithmModule = {
    id: "tau-leaping",
    name: "Tau-Leaping",
    category: "computational-biology",
    complexity: { time: "O(L*R)", space: "O(L)" },
    defaultInput: { ...DEFAULTS },
    visualType: "array",
    run,
    pseudocode: [
        "input: initial count x, rate constants c, horizon T, tauMax, seed",
        "t = 0; record x",
        "while t < T and some propensity is positive",
        "   a_j = c_j * x for every reaction j",
        "   tau = min(tauMax, T - t, epsilon * x / consumption rate)",
        "   for each reaction j draw k_j ~ Poisson(a_j * tau) from the seeded stream",
        "   x = x + sum_j k_j * v_j, clamped at zero",
        "   t = t + tau; record (t, x, tau, k)",
        "done: the population history",
    ],
    education: {
        intuition:
            "When a population is large, reactions fire so often that simulating them one by one wastes time on details nobody can see. Leaping forward by a short tau and firing each reaction a Poisson number of times keeps the same average behavior while taking far fewer steps. The catch is that propensities change during the leap, so tau must stay small enough that the change is mild, which is exactly what the leap condition enforces.",
        invariants: [
            "The population is never negative.",
            "Each Poisson mean is the propensity at the start of the leap times tau.",
            "tau never exceeds tauMax or the remaining horizon.",
            "Every recorded count equals the previous count plus the net firings.",
        ],
        correctness:
            "Conditioned on the state at time t, each reaction channel counts independent firings, and over a short interval with nearly constant propensity the count is approximately Poisson with mean a_j tau. The update is the stoichiometric sum of those counts. The leap condition bounds the expected relative change of every propensity by epsilon, so the constant-rate approximation is accurate to first order in tau. As tau shrinks the Poisson draws converge to the exact chemical master equation, while a large tau trades that accuracy for speed. The seeded stream makes every draw reproducible.",
        complexityRationale:
            "Each leap evaluates R propensities and draws R Poisson variables, so L leaps cost O(L R). Storing one population, time, tau, and firing vector per leap uses O(L) space.",
        uses: [
            "Stochastic simulation of large biochemical reaction networks",
            "Fast approximate simulation in systems biology",
            "The leap step inside hybrid SSA and multilevel methods",
        ],
        references: [
            "D. T. Gillespie, Approximate accelerated stochastic simulation of chemically reacting systems, Journal of Chemical Physics, 2001",
            "Y. Cao, D. T. Gillespie, L. Petzold, Efficient step size selection for the tau-leaping simulation method, Journal of Chemical Physics, 2006",
            "D. T. Gillespie, Markov Processes: An Introduction for Physical Scientists, Academic Press, 1992",
        ],
        workedExample:
            "With x = 200, birth 0.5 and death 0.4, the propensities are 100 and 80. The leap condition with epsilon 0.1 caps tau at 0.1 / 0.4 = 0.25 for the death channel, so tauMax 0.05 wins. The two Poisson means are 5 and 4; a draw of 6 births and 3 deaths raises x to 203. The net drift of 0.2 per unit time matches the expected growth of the population, while the draws add the fluctuation.",
    },
};

export default module;
