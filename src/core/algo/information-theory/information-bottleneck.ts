/**
 * information-bottleneck.ts - The Information Bottleneck Method
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Given a joint distribution p(x, y) and a number of clusters |T|, the
 * information bottleneck looks for a soft assignment p(t | x) that keeps as
 * much information about y as possible while discarding as much about x as
 * possible. It minimizes the Lagrangian
 *
 *   L = I(X; T) - beta · I(T; Y)
 *
 * A large beta values relevance, a small beta values compression. Setting the
 * derivative with respect to p(t | x) to zero gives the self-consistent
 * update
 *
 *   p(t)     = sum over x of p(x) p(t | x)
 *   p(y | t) = (1 / p(t)) sum over x of p(t | x) p(x, y)
 *   p(t | x) = p(t) exp(-beta D_KL(p(y | x) || p(y | t))) / Z(x)
 *
 * where Z(x) normalizes over t. Repeating these updates decreases L at every
 * step until it reaches a fixed point, which is a local optimum.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(I · |X| · |T| · |Y|) for I iterations
 *   Space: O(|X| · |T| + |T| · |Y|)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One cell per (x, t) pair in a |X| by |T| grid, labeled p(t | x).
 *   - The x row being updated is YELLOW (comparing); finished rows are GREEN.
 *   - meta carries p(t), p(y | t), both mutual informations, and L.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

const DEFAULT_PXY = [
    [0.225, 0.025],
    [0.2, 0.05],
    [0.05, 0.2],
    [0.025, 0.225],
];

const DEFAULT_CLUSTERS = 2;
const DEFAULT_BETA = 2;
const MAX_ITERATIONS = 60;
const TOLERANCE = 1e-9;

function normalize(input: unknown): { pxy: number[][]; clusters: number; beta: number } {
    const task = (input as { pxy?: unknown; clusters?: unknown; beta?: unknown } | null) ?? {};
    let pxy: number[][] = [];
    if (Array.isArray(task.pxy) && task.pxy.length > 0) {
        const rows = task.pxy
            .filter((row): row is unknown[] => Array.isArray(row))
            .map((row) => row.map((value) => Math.max(0, Number(value) || 0)));
        const width = Math.min(...rows.map((row) => row.length));
        if (rows.length > 0 && width > 0) pxy = rows.map((row) => row.slice(0, width));
    }
    if (pxy.length === 0) pxy = DEFAULT_PXY.map((row) => [...row]);
    const total = pxy.reduce(
        (sum, row) => sum + row.reduce((rowSum, value) => rowSum + value, 0),
        0,
    );
    if (total > 0) pxy = pxy.map((row) => row.map((value) => value / total));
    const clusters = Number.isFinite(task.clusters)
        ? Math.max(2, Math.min(4, Math.trunc(Number(task.clusters))))
        : DEFAULT_CLUSTERS;
    const beta = Number.isFinite(task.beta)
        ? Math.max(0.01, Math.min(100, Number(task.beta)))
        : DEFAULT_BETA;
    return { pxy, clusters, beta };
}

const round6 = (value: number): number => Number(value.toFixed(6));

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const { pxy, clusters, beta } = normalize(input);
    const xs = pxy.length;
    const ys = pxy[0]?.length ?? 0;
    const px = pxy.map((row) => row.reduce((sum, value) => sum + value, 0));
    const py = Array.from({ length: ys }, (_, y) =>
        pxy.reduce((sum, row) => sum + (row[y] ?? 0), 0),
    );
    const pyGivenX = pxy.map((row, x) =>
        row.map((value) => (px[x] && px[x]! > 0 ? value / px[x]! : 0)),
    );

    const centers: number[][] = [];
    for (let t = 0; t < clusters; t += 1) {
        if (t === 0) {
            centers.push([...(pyGivenX[0] ?? [])]);
            continue;
        }
        let best = 0;
        let bestDistance = -1;
        for (let x = 0; x < xs; x += 1) {
            let nearest = Number.POSITIVE_INFINITY;
            for (const center of centers) {
                let distance = 0;
                for (let y = 0; y < ys; y += 1) {
                    distance += ((pyGivenX[x]?.[y] ?? 0) - (center[y] ?? 0)) ** 2;
                }
                nearest = Math.min(nearest, distance);
            }
            if (nearest > bestDistance) {
                bestDistance = nearest;
                best = x;
            }
        }
        centers.push([...(pyGivenX[best] ?? [])]);
    }
    const ptx: number[][] = Array.from({ length: xs }, (_, x) => {
        let best = 0;
        let bestDistance = Number.POSITIVE_INFINITY;
        centers.forEach((center, t) => {
            let distance = 0;
            for (let y = 0; y < ys; y += 1)
                distance += ((pyGivenX[x]?.[y] ?? 0) - (center[y] ?? 0)) ** 2;
            if (distance < bestDistance) {
                bestDistance = distance;
                best = t;
            }
        });
        const row = new Array<number>(clusters).fill(0.3 / Math.max(1, clusters - 1));
        row[best] = 0.7;
        return row;
    });
    let pt: number[] = new Array<number>(clusters).fill(1 / clusters);
    let pyGivenT: number[][] = Array.from({ length: clusters }, () =>
        new Array<number>(ys).fill(1 / Math.max(1, ys)),
    );
    let iXT = 0;
    let iTY = 0;
    let objective = 0;
    let previous = Number.POSITIVE_INFINITY;
    let delta = Number.POSITIVE_INFINITY;
    let iteration = 0;
    let activeX = -1;
    let step = 0;

    const frame = (
        description: string,
        line: number,
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const entities: VisualEntity[] = [];
        for (let x = 0; x < xs; x += 1) {
            for (let t = 0; t < clusters; t += 1) {
                const value = ptx[x]?.[t] ?? 0;
                const state: EntityState =
                    x === activeX ? "comparing" : iteration > 0 && x < activeX ? "sorted" : "idle";
                entities.push({
                    id: `ptx-${x}-${t}`,
                    type: "cell" as const,
                    label: value.toFixed(3),
                    value,
                    state,
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: { row: x, col: t, x, t },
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
                clusters,
                beta,
                iteration,
                ptx: ptx.map((row) => row.map(round6)),
                pt: pt.map(round6),
                pyGivenT: pyGivenT.map((row) => row.map(round6)),
                iXT: round6(iXT),
                iTY: round6(iTY),
                objective: round6(objective),
                delta: Number.isFinite(delta) ? round6(delta) : -1,
                ...extra,
            },
        };
    };

    yield frame(
        `Read p(x, y) for ${xs} value(s) of X and ${ys} of Y, with |T| = ${clusters} and beta = ${beta}.`,
        0,
        { xs, ys },
    );

    yield frame(
        `Initialize p(t | x) from farthest-point seeding on p(y | x), softened to 0.7 / rest.`,
        1,
    );

    while (iteration < MAX_ITERATIONS) {
        iteration += 1;
        activeX = -1;
        yield frame(`Iteration ${iteration}: update the assignment, then measure L.`, 2);

        const nextPt = new Array<number>(clusters).fill(0);
        for (let x = 0; x < xs; x += 1) {
            for (let t = 0; t < clusters; t += 1)
                nextPt[t] = (nextPt[t] ?? 0) + (px[x] ?? 0) * (ptx[x]?.[t] ?? 0);
        }
        const ptTotal = nextPt.reduce((sum, value) => sum + value, 0);
        pt = nextPt.map((value) => Math.max(1e-15, value) / Math.max(1e-15, ptTotal));
        yield frame(`p(t) = sum over x of p(x) p(t | x) = [${pt.map(round6).join(", ")}].`, 3, {
            pt: pt.map(round6),
        });

        pyGivenT = Array.from({ length: clusters }, (_, t) =>
            Array.from({ length: ys }, (_, y) => {
                let joint = 0;
                for (let x = 0; x < xs; x += 1) joint += (ptx[x]?.[t] ?? 0) * (pxy[x]?.[y] ?? 0);
                return joint / (pt[t] ?? 1);
            }),
        );
        yield frame(
            `p(y | t) = (1 / p(t)) sum over x of p(t | x) p(x, y), for ${clusters} cluster(s).`,
            4,
            {
                pyGivenT: pyGivenT.map((row) => row.map(round6)),
            },
        );

        for (let x = 0; x < xs; x += 1) {
            activeX = x;
            const weights = new Array<number>(clusters).fill(0);
            for (let t = 0; t < clusters; t += 1) {
                let divergence = 0;
                for (let y = 0; y < ys; y += 1) {
                    const p = pyGivenX[x]?.[y] ?? 0;
                    if (p <= 0) continue;
                    divergence += p * Math.log(p / Math.max(1e-15, pyGivenT[t]?.[y] ?? 1e-15));
                }
                weights[t] = (pt[t] ?? 0) * Math.exp(-beta * divergence);
            }
            const total = weights.reduce((sum, value) => sum + value, 0);
            for (let t = 0; t < clusters; t += 1) {
                ptx[x]![t] = Math.max(1e-12, (weights[t] ?? 0) / (total > 0 ? total : 1));
            }
            const rowTotal = (ptx[x] ?? []).reduce((sum, value) => sum + value, 0);
            for (let t = 0; t < clusters; t += 1) ptx[x]![t] = (ptx[x]?.[t] ?? 0) / rowTotal;
            yield frame(
                `Row x = ${x} renormalized: [${(ptx[x] ?? []).map((value) => value.toFixed(3)).join(", ")}].`,
                5,
                { x },
            );
        }
        activeX = -1;

        const currentPt = new Array<number>(clusters).fill(0);
        for (let x = 0; x < xs; x += 1) {
            for (let t = 0; t < clusters; t += 1)
                currentPt[t] = (currentPt[t] ?? 0) + (px[x] ?? 0) * (ptx[x]?.[t] ?? 0);
        }
        pt = currentPt;
        const pty = Array.from({ length: clusters }, (_, t) =>
            Array.from({ length: ys }, (_, y) => {
                let joint = 0;
                for (let x = 0; x < xs; x += 1) joint += (ptx[x]?.[t] ?? 0) * (pxy[x]?.[y] ?? 0);
                return joint;
            }),
        );
        pyGivenT = pty.map((row, t) => row.map((value) => value / Math.max(1e-15, pt[t] ?? 0)));

        iXT = 0;
        for (let x = 0; x < xs; x += 1) {
            for (let t = 0; t < clusters; t += 1) {
                const value = ptx[x]?.[t] ?? 0;
                if (value > 0)
                    iXT += (px[x] ?? 0) * value * Math.log(value / Math.max(1e-15, pt[t] ?? 0));
            }
        }
        iTY = 0;
        for (let t = 0; t < clusters; t += 1) {
            for (let y = 0; y < ys; y += 1) {
                const joint = pty[t]?.[y] ?? 0;
                if (joint > 0)
                    iTY += joint * Math.log(joint / Math.max(1e-15, (pt[t] ?? 0) * (py[y] ?? 0)));
            }
        }
        const nextObjective = iXT - beta * iTY;
        delta = Math.abs(nextObjective - previous);
        objective = nextObjective;
        previous = nextObjective;
        yield frame(
            `I(X;T) = ${round6(iXT)}, I(T;Y) = ${round6(iTY)}, L = I(X;T) - ${beta} I(T;Y) = ${round6(objective)}.`,
            6,
        );

        const converged = delta < TOLERANCE;
        yield frame(
            converged
                ? `Change in L is ${delta.toExponential(2)}, below the tolerance; stop.`
                : `Change in L is ${delta.toExponential(2)}; iterate again.`,
            7,
            { converged },
        );
        if (converged) break;
    }

    yield frame(
        `Done after ${iteration} iteration(s): L = ${round6(objective)}, I(X;T) = ${round6(iXT)}, I(T;Y) = ${round6(iTY)}.`,
        8,
        { ptx: ptx.map((row) => row.map(round6)) },
    );
}

const module: AlgorithmModule = {
    id: "information-bottleneck",
    name: "Information Bottleneck",
    category: "information-theory",
    complexity: { time: "O(I·|X|·|T|·|Y|)", space: "O(|X|·|T| + |T|·|Y|)" },
    defaultInput: {
        pxy: DEFAULT_PXY.map((row) => [...row]),
        clusters: DEFAULT_CLUSTERS,
        beta: DEFAULT_BETA,
    },
    visualType: "grid",
    run,
    pseudocode: [
        "read the joint distribution p(x, y), the number of clusters |T|, and beta",
        "initialize p(t | x) by seeding clusters on p(y | x) and softening",
        "repeat until the objective stops changing",
        "  p(t) <- sum over x of p(x) p(t | x)",
        "  p(y | t) <- (1 / p(t)) sum over x of p(t | x) p(x, y)",
        "  p(t | x) <- p(t) exp(-beta D_KL(p(y | x) || p(y | t))) / Z(x)",
        "  L <- I(X; T) - beta I(T; Y)",
        "  check whether L changed by more than the tolerance",
        "done: report the assignment, L, and both mutual informations",
    ],
    education: {
        intuition:
            "A good summary of X keeps what matters about Y and throws away the rest. The bottleneck makes that trade explicit: I(X;T) measures how much of X survives in the summary T, I(T;Y) measures how much of Y it explains, and beta prices one against the other. The update is a soft clustering in which each x is assigned to clusters that predict its y distribution well, while a prior p(t) discourages every x from choosing the same cluster.",
        invariants: [
            "Every row p(t | x) is nonnegative and sums to one.",
            "p(t) is the marginal induced by the current assignment and sums to one.",
            "Each update step never increases L = I(X;T) - beta I(T;Y).",
            "Seeding from p(y | x) breaks the symmetric fixed point where every row equals the prior.",
            "With beta = 0 the assignment ignores Y and collapses toward the prior.",
        ],
        correctness:
            "The Lagrangian is convex in p(t | x) separately for each x once p(t) and p(y | t) are held fixed, and its stationary point is exactly the exponential update with the normalizer Z(x), so each step lowers L or leaves it unchanged. Since L is bounded below on the finite simplex, the non-increasing sequence converges to a fixed point. At that point the assignment satisfies the self-consistent equations, so it is a local optimum of the bottleneck objective for the chosen beta.",
        complexityRationale:
            "One iteration computes p(t) in O(|X|·|T|), p(y | t) in O(|X|·|T|·|Y|), the assignment in O(|X|·|T|·|Y|), and the two mutual informations in the same order. With I iterations the total is O(I·|X|·|T|·|Y|). The assignment and predictive tables take O(|X|·|T| + |T|·|Y|) space.",
        uses: [
            "Word clustering and feature selection in NLP",
            "Deep-network representation analysis",
            "Rate-distortion style compression with a relevance criterion",
            "Causal and neural decoding studies",
        ],
        references: [
            "N. Tishby, F. Pereira, W. Bialek, The information bottleneck method, Allerton 1999",
            "N. Tishby and N. Zaslavsky, Deep learning and the information bottleneck principle, IEEE ITW 2015",
            "T. Cover and J. Thomas, Elements of Information Theory, Chapter 2",
        ],
        workedExample:
            "With four equally likely X values, two of which favor y = 0 and two y = 1, beta = 2 starts from a uniform assignment. After a few iterations the p(y | t) rows separate into one cluster favoring y = 0 and one favoring y = 1, so p(t | x) becomes nearly a hard assignment, I(T;Y) rises, and L settles at a local minimum.",
    },
};

export default module;
