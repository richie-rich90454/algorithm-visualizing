/**
 * markov-localization.ts - Grid Markov Localization
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Track a robot's position on a discrete grid with a Bayes filter. The belief
 * is a probability over every cell. A motion update convolves the belief with
 * a kernel centered at the commanded displacement, so uncertainty spreads.
 * A sensor update multiplies each cell by the likelihood of the measured
 * distance to a beacon, and each update is renormalized to keep the belief a
 * distribution. Repeated updates concentrate mass near the true pose.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(T * W * H * K) for T steps, K motion offsets
 *   Space: O(W * H) for the belief grid
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One cell per pose; its label is the belief probability.
 *   - The most likely cell is YELLOW (comparing).
 *   - Cells above the uniform prior are GREEN (sorted); the rest stay GRAY.
 *   - meta carries the belief, its entropy, and the maximum-likelihood pose.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

interface Task {
    width: number;
    height: number;
    beacon: [number, number];
    sigma: number;
    moves: Array<[number, number]>;
    senses: number[];
}

const DEFAULT_TASK: Task = {
    width: 7,
    height: 5,
    beacon: [6, 1],
    sigma: 1.2,
    moves: [
        [1, 0],
        [1, -1],
        [1, 0],
    ],
    senses: [Math.hypot(6 - 2, 1 - 3), Math.hypot(6 - 3, 1 - 2), Math.hypot(6 - 4, 1 - 2)],
};

const KERNEL: number[][] = [
    [0.05, 0.1, 0.05],
    [0.1, 0.4, 0.1],
    [0.05, 0.1, 0.05],
];

function normalize(input: unknown): Task {
    const task = (input as Partial<Task> | null) ?? {};
    const int = (value: unknown, fallback: number, low: number, high: number): number =>
        typeof value === "number" && Number.isFinite(value)
            ? Math.max(low, Math.min(high, Math.trunc(value)))
            : fallback;
    const width = int(task.width, DEFAULT_TASK.width, 3, 12);
    const height = int(task.height, DEFAULT_TASK.height, 3, 10);
    const beacon: [number, number] = Array.isArray(task.beacon)
        ? [
              Math.max(0, Math.min(width - 1, Math.trunc(Number(task.beacon[0]) || 0))),
              Math.max(0, Math.min(height - 1, Math.trunc(Number(task.beacon[1]) || 0))),
          ]
        : [DEFAULT_TASK.beacon[0], DEFAULT_TASK.beacon[1]];
    const sigma =
        typeof task.sigma === "number" && Number.isFinite(task.sigma) && task.sigma > 0
            ? task.sigma
            : DEFAULT_TASK.sigma;
    const moves = Array.isArray(task.moves)
        ? task.moves
              .filter((move): move is [number, number] => Array.isArray(move) && move.length >= 2)
              .map(
                  (move) =>
                      [Math.trunc(Number(move[0]) || 0), Math.trunc(Number(move[1]) || 0)] as [
                          number,
                          number,
                      ],
              )
              .slice(0, 12)
        : DEFAULT_TASK.moves.map((move) => [...move] as [number, number]);
    const senses = Array.isArray(task.senses)
        ? task.senses.map((sense) => (Number.isFinite(sense) ? Number(sense) : 0)).slice(0, 12)
        : DEFAULT_TASK.senses.map((sense) => sense);
    const steps = Math.max(1, moves.length);
    return {
        width,
        height,
        beacon,
        sigma,
        moves: Array.from({ length: steps }, (_, s) => moves[s] ?? [0, 0]),
        senses: Array.from({ length: steps }, (_, s) => senses[s] ?? 0),
    };
}

function entropy(belief: number[]): number {
    let h = 0;
    for (const p of belief) {
        if (p > 0) h -= p * Math.log2(p);
    }
    return h;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const { width, height, beacon, sigma, moves, senses } = normalize(input);
    const cells = width * height;
    const uniform = 1 / cells;
    let belief = new Array<number>(cells).fill(uniform);
    let stepIndex = -1;
    let stepNumber = 0;

    const argmax = (): number => {
        let best = 0;
        for (let at = 1; at < belief.length; at += 1) {
            if ((belief[at] ?? 0) > (belief[best] ?? 0)) best = at;
        }
        return best;
    };

    const frame = (
        description: string,
        line: number,
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const peak = argmax();
        const entities: VisualEntity[] = Array.from({ length: cells }, (_, at) => {
            const p = belief[at] ?? 0;
            let state: EntityState = "idle";
            if (at === peak && p > uniform + 1e-12) state = "comparing";
            else if (p > uniform + 1e-12) state = "sorted";
            return {
                id: `pose-${at % width}-${Math.floor(at / width)}`,
                type: "cell" as const,
                label: p.toFixed(3),
                value: p,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: {
                    row: Math.floor(at / width),
                    col: at % width,
                    probability: p,
                },
            };
        });
        return {
            stepNumber: stepNumber++,
            entities,
            edges: [],
            description,
            codeLineNumber: line,
            layout: "grid",
            meta: {
                width,
                height,
                beacon,
                sigma,
                step: stepIndex,
                belief: belief.map((p) => Number(p.toFixed(9))),
                mass: Number(belief.reduce((sum, p) => sum + p, 0).toFixed(9)),
                entropy: Number(entropy(belief).toFixed(6)),
                mapEstimate: [peak % width, Math.floor(peak / width)],
                ...extra,
            },
        };
    };

    yield frame(
        `Initialize a uniform belief of ${uniform.toFixed(4)} over ${width} by ${height} poses.`,
        0,
    );

    for (let s = 0; s < moves.length; s += 1) {
        stepIndex = s;
        const [dx, dy] = moves[s] as [number, number];
        const sense = senses[s] as number;
        yield frame(
            `Step ${s}: move by (${dx}, ${dy}) and sense distance ${sense.toFixed(3)} to the beacon.`,
            1,
            {
                move: [dx, dy],
                sense,
            },
        );

        const moved = new Array<number>(cells).fill(0);
        for (let y = 0; y < height; y += 1) {
            for (let x = 0; x < width; x += 1) {
                const p = belief[y * width + x] ?? 0;
                if (p === 0) continue;
                for (let ky = -1; ky <= 1; ky += 1) {
                    for (let kx = -1; kx <= 1; kx += 1) {
                        const weight = KERNEL[ky + 1]?.[kx + 1] ?? 0;
                        const tx = x + dx + kx;
                        const ty = y + dy + ky;
                        if (tx < 0 || ty < 0 || tx >= width || ty >= height) continue;
                        moved[ty * width + tx] = (moved[ty * width + tx] ?? 0) + p * weight;
                    }
                }
            }
        }
        belief = moved;
        yield frame("Motion update: convolve the belief with the displacement kernel.", 2, {
            move: [dx, dy],
        });

        const afterMotion = belief.reduce((sum, p) => sum + p, 0);
        belief = belief.map((p) => (afterMotion > 0 ? p / afterMotion : uniform));
        yield frame(`Normalize after motion (total mass was ${afterMotion.toFixed(6)}).`, 3);

        const likelihoods = Array.from({ length: cells }, (_, at) => {
            const x = at % width;
            const y = Math.floor(at / width);
            const distance = Math.hypot(x - beacon[0], y - beacon[1]);
            return Math.exp(-((distance - sense) ** 2) / (2 * sigma * sigma));
        });
        belief = belief.map((p, at) => p * (likelihoods[at] ?? 0));
        yield frame("Sensor update: multiply each pose by the beacon likelihood.", 4, {
            maxLikelihood: Number(Math.max(...likelihoods).toFixed(6)),
        });

        const afterSense = belief.reduce((sum, p) => sum + p, 0);
        belief = belief.map((p) => (afterSense > 0 ? p / afterSense : uniform));
        yield frame(`Normalize after sensing (total mass was ${afterSense.toFixed(6)}).`, 5);

        yield frame(`Belief updated; entropy is now ${entropy(belief).toFixed(3)} bit(s).`, 6);
    }

    stepIndex = -1;
    const peak = argmax();
    yield frame(
        `Done: most likely pose (${peak % width}, ${Math.floor(peak / width)}) with probability ${(belief[peak] ?? 0).toFixed(3)}.`,
        7,
        { mapEstimate: [peak % width, Math.floor(peak / width)] },
    );
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "A robot rarely knows exactly where it is. It keeps a guess for every possible cell, moves that guess when it drives, and sharpens it when a sensor reading agrees with some cells more than others. The two operations alternate: convolution spreads probability during motion, multiplication weights it during sensing, and normalization keeps the total at one.",
        invariants: [
            "The belief is nonnegative and sums to one after every normalization.",
            "The motion update conserves mass when the kernel is normalized and the grid is not clipped.",
            "The sensor update only rescales cells, it never moves probability between them.",
            "The entropy of the belief cannot exceed the uniform entropy.",
        ],
        correctness:
            "This is the Bayes filter b'(x) proportional to P(z | x) times the sum over x' of P(x | x', u) b(x'). The motion step computes exactly that sum by distributing each source cell's mass over the kernel offsets, and the sensor step multiplies by the Gaussian likelihood of the measured beacon distance. Dividing by the total mass yields a normalized posterior, which is the definition of the update. Because each step conditions on one more independent observation, the posterior concentrates around poses consistent with the whole history.",
        complexityRationale:
            "Each motion update touches every cell and each of the K = 9 kernel offsets, so one step costs O(W H K). Over T steps the total is O(T W H K), and the belief grid needs O(W H) space.",
        uses: [
            "Mobile robot self-localization indoors",
            "Multi-hypothesis tracking before adding particles",
            "Teaching recursive Bayesian estimation",
            "Fusing odometry with range beacons",
        ],
        references: [
            "Thrun, Burgard, and Fox, Probabilistic Robotics, Chapter 7 on Markov localization",
            "S. Russell and P. Norvig, Artificial Intelligence: A Modern Approach, probabilistic robotics chapter",
            "D. Fox, W. Burgard, S. Thrun, Markov localization for mobile robots in dynamic environments, JAIR 1999",
        ],
        workedExample:
            "On a 7 by 5 grid with 35 poses the uniform belief is 1/35 ≈ 0.0286. After moving right and sensing 4.47 from a beacon at (6, 1), cells about 4.47 away from the beacon are multiplied by values near one while distant cells shrink. Renormalizing raises those cells and the most likely pose becomes (2, 3), the cell the observation was generated from.",
    },
    id: "markov-localization",
    name: "Grid Markov Localization",
    category: "robotics",
    complexity: { time: "O(T·W·H·K)", space: "O(W·H)" },
    defaultInput: {
        width: DEFAULT_TASK.width,
        height: DEFAULT_TASK.height,
        beacon: [...DEFAULT_TASK.beacon],
        sigma: DEFAULT_TASK.sigma,
        moves: DEFAULT_TASK.moves.map((move) => [...move]),
        senses: [...DEFAULT_TASK.senses],
    },
    visualType: "grid",
    run,
    pseudocode: [
        "initialize the belief uniformly over the free grid",
        "for each action and observation",
        "motion update: b'(x) <- sum over x' of b(x') · P(x | x', action)",
        "normalize b' so it sums to one",
        "sensor update: b''(x) <- b'(x) · P(observation | x)",
        "normalize b'' so it sums to one",
        "b <- b''",
        "done: report the most likely pose and the belief",
    ],
};

export default module;
