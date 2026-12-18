/**
 * trueskill-rating.ts - TrueSkill Bayesian Skill Rating
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * TrueSkill models each player's skill as a Gaussian with mean mu and variance
 * sigma squared. A game is decided by a noisy performance draw around each
 * skill, and the observed win or draw is a constraint on the difference of
 * those performances. Expectation propagation updates both Gaussians with a
 * closed-form message: a win moves the winner's mean up and the loser's down,
 * and it shrinks both variances. A small dynamics term tau squared is added
 * after every game so ratings can keep moving. The conservative displayed
 * rating is mu - 3 sigma.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(1) arithmetic per game
 *   Space: O(1) for two players' means and variances
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Rows 0 and 1 show each player's mean, standard deviation, variance, and
 *     conservative rating.
 *   - Row 2 shows the message-passing intermediates c, t, v, and w.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

export function normalPdf(x: number): number {
    return Math.exp(-0.5 * x * x) / Math.sqrt(2 * Math.PI);
}

function erf(x: number): number {
    const sign = x < 0 ? -1 : 1;
    const ax = Math.abs(x);
    const t = 1 / (1 + 0.3275911 * ax);
    const poly =
        ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t +
            0.254829592) *
        t;
    return sign * (1 - poly * Math.exp(-ax * ax));
}

export function normalCdf(x: number): number {
    return 0.5 * (1 + erf(x / Math.SQRT2));
}

export interface TrueskillInput {
    mu1: number;
    sigma1: number;
    mu2: number;
    sigma2: number;
    outcome: "win" | "draw";
    beta?: number;
    tau?: number;
    epsilon?: number;
}

export interface TrueskillResult {
    mu: [number, number];
    sigma2: [number, number];
    c: number;
    t: number;
    v: number;
    w: number;
    display: [number, number];
    outcome: "win" | "draw";
}

/** One TrueSkill update for a two-player match, player 1 versus player 2. */
export function trueskillUpdate(input: TrueskillInput): TrueskillResult {
    const beta = input.beta ?? 25 / 6;
    const tau = input.tau ?? 25 / 300;
    const epsilon = input.epsilon ?? 0.1;
    const variance1 = input.sigma1 * input.sigma1;
    const variance2 = input.sigma2 * input.sigma2;
    const c2 = 2 * beta * beta + variance1 + variance2;
    const c = Math.sqrt(c2);
    const raw = (input.mu1 - input.mu2) / c;
    const t = Math.max(-8, Math.min(8, raw));
    let v: number;
    let w: number;
    if (input.outcome === "win") {
        const cdf = Math.max(1e-12, normalCdf(t));
        v = normalPdf(t) / cdf;
        w = v * (v + t);
    } else {
        const margin = epsilon / c;
        const lower = -margin - t;
        const upper = margin - t;
        const denominator = Math.max(1e-12, normalCdf(upper) - normalCdf(lower));
        v = (normalPdf(lower) - normalPdf(upper)) / denominator;
        w = v * v + (upper * normalPdf(upper) - lower * normalPdf(lower)) / denominator;
    }
    const delta1 = (variance1 / c) * v;
    const delta2 = -(variance2 / c) * v;
    const mu1 = input.mu1 + delta1;
    const mu2 = input.mu2 + delta2;
    const sigma21 = Math.max(1e-9, variance1 * (1 - (variance1 / c2) * w)) + tau * tau;
    const sigma22 = Math.max(1e-9, variance2 * (1 - (variance2 / c2) * w)) + tau * tau;
    return {
        mu: [mu1, mu2],
        sigma2: [sigma21, sigma22],
        c,
        t,
        v,
        w,
        display: [mu1 - 3 * Math.sqrt(sigma21), mu2 - 3 * Math.sqrt(sigma22)],
        outcome: input.outcome,
    };
}

function makeCells(labels: string[][], activeRow: number, done: boolean): VisualEntity[] {
    const cells: VisualEntity[] = [];
    for (let row = 0; row < labels.length; row += 1) {
        for (let col = 0; col < 4; col += 1) {
            let state: EntityState = "idle";
            if (done) {
                state = "sorted";
            } else if (row === activeRow) {
                state = "active";
            } else if (row < activeRow) {
                state = "visited";
            }
            const label = labels[row]![col] ?? "-";
            cells.push({
                id: `cell-${row}-${col}`,
                type: "cell",
                label,
                value: label,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row, col },
            });
        }
    }
    return cells;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            mu?: number[];
            sigma?: number[];
            outcome?: string;
            beta?: number;
            tau?: number;
            epsilon?: number;
        } | null) ?? {};
    const mu: [number, number] = [
        typeof task.mu?.[0] === "number" ? task.mu[0] : 25,
        typeof task.mu?.[1] === "number" ? task.mu[1] : 27,
    ];
    const sigma: [number, number] = [
        typeof task.sigma?.[0] === "number" ? task.sigma[0] : 25 / 3,
        typeof task.sigma?.[1] === "number" ? task.sigma[1] : 7.5,
    ];
    const outcome = task.outcome === "draw" ? "draw" : "win";
    const beta = typeof task.beta === "number" ? task.beta : 25 / 6;
    const tau = typeof task.tau === "number" ? task.tau : 25 / 300;
    const epsilon = typeof task.epsilon === "number" ? task.epsilon : 0.1;
    const result = trueskillUpdate({
        mu1: mu[0],
        sigma1: sigma[0],
        mu2: mu[1],
        sigma2: sigma[1],
        outcome,
        beta,
        tau,
        epsilon,
    });
    const display0 = mu[0] - 3 * sigma[0];
    const display1 = mu[1] - 3 * sigma[1];
    let step = 0;

    const labels = (m: [number, number], s2: [number, number], d: [number, number]): string[][] => [
        [
            `mu1=${m[0].toFixed(3)}`,
            `sigma1=${Math.sqrt(s2[0]).toFixed(3)}`,
            `var1=${s2[0].toFixed(3)}`,
            `skill1=${d[0].toFixed(3)}`,
        ],
        [
            `mu2=${m[1].toFixed(3)}`,
            `sigma2=${Math.sqrt(s2[1]).toFixed(3)}`,
            `var2=${s2[1].toFixed(3)}`,
            `skill2=${d[1].toFixed(3)}`,
        ],
        [
            `c=${result.c.toFixed(3)}`,
            `t=${result.t.toFixed(3)}`,
            `v=${result.v.toFixed(4)}`,
            `w=${result.w.toFixed(4)}`,
        ],
    ];

    const emit = (
        m: [number, number],
        s2: [number, number],
        d: [number, number],
        description: string,
        codeLine: number,
        activeRow: number,
        done = false,
    ): VisualFrame => {
        const frame: VisualFrame = {
            stepNumber: step,
            entities: makeCells(labels(m, s2, d), activeRow, done),
            edges: [],
            description,
            codeLineNumber: codeLine,
            layout: "grid",
            meta: {
                rows: 3,
                cols: 4,
                mu: [...m],
                sigma2: [...s2],
                display: [...d],
                outcome,
                beta,
                tau,
                epsilon,
                c: result.c,
                t: result.t,
                v: result.v,
                w: result.w,
            },
        };
        step += 1;
        return frame;
    };

    const initialVariance: [number, number] = [sigma[0] * sigma[0], sigma[1] * sigma[1]];
    const initialDisplay: [number, number] = [display0, display1];
    yield emit(
        mu,
        initialVariance,
        initialDisplay,
        `Two players start at mu = (${mu[0].toFixed(2)}, ${mu[1].toFixed(2)}) with sigma = (${sigma[0].toFixed(2)}, ${sigma[1].toFixed(2)}); the result is a ${outcome} for player 1.`,
        0,
        0,
    );
    yield emit(
        mu,
        initialVariance,
        initialDisplay,
        `Performance uncertainty combines both skills and the per-game noise: c = sqrt(2 beta^2 + var1 + var2) = ${result.c.toFixed(4)}.`,
        1,
        2,
    );
    yield emit(
        mu,
        initialVariance,
        initialDisplay,
        `Normalize the mean difference: t = (mu1 - mu2)/c = ${result.t.toFixed(4)}.`,
        2,
        2,
    );
    yield emit(
        mu,
        initialVariance,
        initialDisplay,
        `Compute the truncated-Gaussian factors v = ${result.v.toFixed(4)} and w = ${result.w.toFixed(4)}.`,
        3,
        2,
    );
    yield emit(
        result.mu,
        result.sigma2,
        result.display,
        `Update player 1: mu1 becomes ${result.mu[0].toFixed(3)} and var1 becomes ${result.sigma2[0].toFixed(3)}.`,
        4,
        0,
    );
    yield emit(
        result.mu,
        result.sigma2,
        result.display,
        `Update player 2: mu2 becomes ${result.mu[1].toFixed(3)} and var2 becomes ${result.sigma2[1].toFixed(3)}.`,
        5,
        1,
    );
    yield emit(
        result.mu,
        result.sigma2,
        result.display,
        `Add the dynamics term tau^2 = ${(tau * tau).toFixed(4)} to both variances so future games can still move the ratings.`,
        6,
        1,
    );
    yield emit(
        result.mu,
        result.sigma2,
        result.display,
        `Done: player 1 ${result.display[0].toFixed(2)} and player 2 ${result.display[1].toFixed(2)} on the conservative mu - 3 sigma scale.`,
        7,
        0,
        true,
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "A rating is a belief, not a number: it has a most likely value and an uncertainty. After a game the belief shifts toward the observed result, but it also tightens, because the game told us something. A win by an underdog moves the underdog a lot and the favorite a lot in the other direction; a win by a favorite moves both only a little. A draw pulls the two beliefs toward each other. The small dynamics term keeps uncertainty from collapsing to zero forever.",
        invariants: [
            "The posterior skill distributions remain Gaussian.",
            "A win increases the winner's mean and decreases the loser's mean.",
            "Both variances shrink from the game update, then grow by tau squared.",
            "The displayed rating is always mu - 3 sigma.",
        ],
        correctness:
            "TrueSkill performs expectation propagation on the factor graph of skills, performances, and the order constraint. For two players the performance difference is Gaussian with variance c squared, so conditioning on the winner reduces to the truncated-Gaussian moments v and w. The updates use exactly those moments: mu shifts by variance over c times v and the variance scales by one minus variance over c squared times w. Because the constraint is applied once and the messages are exact for this graph, the result is the moment-matched posterior; w positive guarantees the variance cannot increase before the dynamics term.",
        complexityRationale:
            "The update evaluates a normal density and distribution a constant number of times, so time is O(1) per match. Only four scalars for the two players' means and variances are stored, so space is O(1).",
        uses: [
            "Matchmaking on Xbox Live and other online game services",
            "Ranking players or teams from sparse pairwise results",
            "Comparing Bayesian rating systems with Elo and Glicko",
        ],
        references: [
            "Herbrich, Minka, and Graepel, TrueSkill: A Bayesian Skill Rating System, 2006",
            "Minka, A Family of Algorithms for Approximate Bayesian Inference, PhD thesis, 2001",
            "Dangauthier, Herbrich, Minka, and Graepel, TrueSkill Through Time, 2007",
        ],
        workedExample:
            "Two players both start at mu = 25 with sigma = 8.333. Player 1 wins. The combined performance uncertainty is c = sqrt(2 * (4.167)^2 + 69.44 + 69.44) = 12.5. With t = 0 the inverse Mills ratio is v = 0.798 and w = 0.637. Each mean moves by about 4.43 points in opposite directions and each variance drops by about 20, then grows slightly by tau squared.",
    },
    id: "trueskill-rating",
    name: "TrueSkill Rating",
    category: "game",
    complexity: { time: "O(1)", space: "O(1)" },
    defaultInput: {
        mu: [25, 27],
        sigma: [8.333, 7.5],
        outcome: "win",
        beta: 4.167,
        tau: 0.083,
        epsilon: 0.1,
    },
    visualType: "grid",
    run,
    pseudocode: [
        "start from each player's Gaussian skill N(mu, sigma squared)",
        "compute the performance variance c squared = 2 beta squared + var1 + var2",
        "normalize the mean difference t = (mu1 - mu2) / c",
        "compute the truncated-Gaussian factors v and w from t",
        "move the winner's mean up by var / c times v and shrink its variance",
        "move the loser's mean down and shrink its variance in the same way",
        "add the dynamics term tau squared to both variances",
        "done: report the updated means and conservative ratings mu - 3 sigma",
    ],
};

export default module;
