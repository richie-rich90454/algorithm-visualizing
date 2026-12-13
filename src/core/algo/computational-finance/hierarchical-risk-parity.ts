/**
 * hierarchical-risk-parity.ts - Hierarchical Risk Parity
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * HRP allocates a portfolio in three stages without inverting the covariance
 * matrix.
 *
 *   1. Tree clustering. Turn correlations into distances
 *        d_ij = sqrt( (1 - rho_ij) / 2 )
 *      and merge the closest pair of clusters with single linkage until one
 *      cluster remains.
 *   2. Quasi-diagonalization. Traverse the merge tree to order the assets so
 *      that correlated assets sit next to each other.
 *   3. Recursive bisection. Split the ordered list in half, give each half a
 *      share inversely proportional to its variance (using inverse-variance
 *      weights inside the half), and recurse. The final weight of an asset is
 *      the product of the shares along its path.
 *
 * Inverse-variance inside a half with covariance Sigma is
 * w_i ∝ 1 / Sigma_ii, normalized, and the half's variance is w^T Sigma w. Its
 * complement gets 1 - alpha where alpha = 1 - v_left / (v_left + v_right).
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n^3) for naive single-linkage merges plus O(n^2) per split
 *   Space: O(n^2) for the correlation matrix and the merge tree
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Leaves are assets, internal nodes are merges, edges join children to
 *     their merge.
 *   - The pair being merged is YELLOW (comparing); merged nodes are GREEN.
 *   - During bisection the current cluster is highlighted and final weights
 *     appear on the leaves.
 *   - meta carries the correlation, the merge list, the order, and the weights.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEdge, VisualEntity, VisualFrame } from "@/types";

interface Task {
    covariance: number[][];
}

const DEFAULT_VOLATILITIES = [0.1, 0.12, 0.15, 0.2, 0.25];
const DEFAULT_CORRELATION = [
    [1, 0.8, 0.7, 0.2, 0.1],
    [0.8, 1, 0.6, 0.15, 0.05],
    [0.7, 0.6, 1, 0.1, 0.2],
    [0.2, 0.15, 0.1, 1, 0.75],
    [0.1, 0.05, 0.2, 0.75, 1],
];

function defaultCovariance(): number[][] {
    const n = DEFAULT_VOLATILITIES.length;
    return Array.from({ length: n }, (_row, i) =>
        Array.from({ length: n }, (_col, j) => {
            const correlation = DEFAULT_CORRELATION[i]?.[j] ?? 0;
            return Number(
                (correlation * (DEFAULT_VOLATILITIES[i] as number) * (DEFAULT_VOLATILITIES[j] as number)).toFixed(6),
            );
        }),
    );
}

function normalize(input: unknown): number[][] {
    const task = (input as Partial<Task> | null) ?? {};
    const raw = Array.isArray(task.covariance) ? task.covariance : defaultCovariance();
    const rows = raw
        .filter((row): row is number[] => Array.isArray(row))
        .map((row) => row.map((value) => (Number.isFinite(value) ? Number(value) : 0)))
        .slice(0, 8);
    const n = rows.length;
    if (n === 0) return defaultCovariance();
    return Array.from({ length: n }, (_row, i) =>
        Array.from({ length: n }, (_col, j) => {
            const a = rows[i]?.[j] ?? 0;
            const b = rows[j]?.[i] ?? 0;
            const value = (a + b) / 2;
            return i === j ? Math.max(1e-8, value) : value;
        }),
    );
}

interface Cluster {
    id: string;
    members: number[];
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const covariance = normalize(input);
    const n = covariance.length;
    const variance = (i: number): number => Math.max(1e-12, covariance[i]?.[i] ?? 0);
    const correlation: number[][] = Array.from({ length: n }, (_row, i) =>
        Array.from({ length: n }, (_col, j) =>
            Math.max(-1, Math.min(1, (covariance[i]?.[j] ?? 0) / Math.sqrt(variance(i) * variance(j)))),
        ),
    );
    const distance: number[][] = correlation.map((row) => row.map((value) => Math.sqrt(Math.max(0, (1 - value) / 2))));

    const clusters: Cluster[] = Array.from({ length: n }, (_entry, i) => ({ id: `a${i}`, members: [i] }));
    const children = new Map<string, [string, string]>();
    const leafOrder: number[] = [];
    interface Merge {
        index: number;
        left: string;
        right: string;
        distance: number;
    }
    const merges: Merge[] = [];

    const weights = new Array<number>(n).fill(0);
    const finalOrder: number[] = [];
    let activePair: [string, string] | null = null;
    let activeMembers: number[] = [];
    let splitInfo: Record<string, MetaValue> = {};
    let step = 0;

    const singleLink = (a: Cluster, b: Cluster): number => {
        let best = Infinity;
        for (const i of a.members) {
            for (const j of b.members) best = Math.min(best, distance[i]?.[j] ?? Infinity);
        }
        return best;
    };

    const frame = (description: string, line: number, extra: Record<string, MetaValue> = {}): VisualFrame => {
        const entities: VisualEntity[] = [];
        for (let i = 0; i < n; i += 1) {
            const inActive = activeMembers.includes(i);
            const state: EntityState =
                weights[i]! > 0 ? "sorted" : inActive ? "comparing" : "idle";
            entities.push({
                id: `a${i}`,
                type: "node",
                label: weights[i]! > 0 ? `A${i}:${weights[i]!.toFixed(3)}` : `A${i}`,
                value: Number(weights[i]!.toFixed(6)),
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { kind: "asset", index: i, weight: Number(weights[i]!.toFixed(6)) },
            });
        }
        for (const merge of merges) {
            const active = activePair !== null && (merge.left === activePair[0] && merge.right === activePair[1]);
            entities.push({
                id: `merge-${merge.index}`,
                type: "node",
                label: `${merge.index}@${merge.distance.toFixed(2)}`,
                value: Number(merge.distance.toFixed(6)),
                state: active ? "comparing" : "sorted",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { kind: "merge", index: merge.index, distance: Number(merge.distance.toFixed(6)) },
            });
        }
        const edges: VisualEdge[] = [];
        const nodeId = (clusterId: string): string =>
            clusterId.startsWith("a") ? clusterId : `merge-${clusterId.slice(1)}`;
        for (const merge of merges) {
            edges.push({
                id: `e-${merge.index}-l`,
                sourceId: `merge-${merge.index}`,
                targetId: nodeId(merge.left),
                label: "",
                state: "path",
                directed: false,
            });
            edges.push({
                id: `e-${merge.index}-r`,
                sourceId: `merge-${merge.index}`,
                targetId: nodeId(merge.right),
                label: "",
                state: "path",
                directed: false,
            });
        }
        return {
            stepNumber: step++,
            entities,
            edges,
            description,
            codeLineNumber: line,
            layout: "tree",
            meta: {
                n,
                clusters: clusters.length,
                correlation: correlation.map((row) => row.map((value) => Number(value.toFixed(6)))),
                distance: distance.map((row) => row.map((value) => Number(value.toFixed(6)))),
                merges: merges.map((merge) => ({ index: merge.index, left: merge.left, right: merge.right, distance: Number(merge.distance.toFixed(6)) })),
                order: [...finalOrder],
                weights: weights.map((value) => Number(value.toFixed(6))),
                ...splitInfo,
                ...extra,
            },
        };
    };

    yield frame(`Read the ${n}x${n} covariance matrix.`, 0);
    yield frame(`Correlations and distances d = sqrt((1 - rho)/2) are ready.`, 1);

    while (clusters.length > 1) {
        yield frame(`While ${clusters.length} clusters remain, look for the closest pair.`, 2, {
            clusters: clusters.length,
        });
        let bestA = 0;
        let bestB = 1;
        let bestDistance = Infinity;
        for (let a = 0; a < clusters.length; a += 1) {
            for (let b = a + 1; b < clusters.length; b += 1) {
                const value = singleLink(clusters[a] as Cluster, clusters[b] as Cluster);
                if (value < bestDistance - 1e-12) {
                    bestDistance = value;
                    bestA = a;
                    bestB = b;
                }
            }
        }
        const left = clusters[bestA] as Cluster;
        const right = clusters[bestB] as Cluster;
        activePair = [left.id, right.id];
        activeMembers = [...left.members, ...right.members];
        yield frame(
            `Merge ${left.id} (${left.members.join(",")}) with ${right.id} (${right.members.join(",")}) at single-link distance ${bestDistance.toFixed(4)}.`,
            3,
            { pair: [left.id, right.id], linkDistance: Number(bestDistance.toFixed(6)) },
        );

        const index = merges.length;
        merges.push({ index, left: left.id, right: right.id, distance: bestDistance });
        children.set(`m${index}`, [left.id, right.id]);
        clusters.splice(bestB, 1);
        clusters.splice(bestA, 1);
        clusters.push({ id: `m${index}`, members: [...left.members, ...right.members] });
        yield frame(`Record merge ${index}: ${left.id} + ${right.id} at height ${bestDistance.toFixed(4)}.`, 4, {
            merge: index,
        });
        activePair = null;
        activeMembers = [];
    }

    const visit = (id: string): void => {
        const pair = children.get(id);
        if (!pair) {
            finalOrder.push(Number(id.slice(1)));
            return;
        }
        visit(pair[0]);
        visit(pair[1]);
    };
    visit(`m${merges.length - 1}`);
    yield frame(`Quasi-diagonal order: [${finalOrder.join(", ")}].`, 5, { order: [...finalOrder] });

    const inverseVariance = (members: number[]): number[] => {
        const inverse = members.map((i) => 1 / variance(i));
        const total = inverse.reduce((sum, value) => sum + value, 0);
        return inverse.map((value) => value / total);
    };
    const clusterVariance = (members: number[], w: number[]): number => {
        let total = 0;
        members.forEach((i, a) => {
            members.forEach((j, b) => {
                total += (w[a] as number) * (w[b] as number) * (covariance[i]?.[j] ?? 0);
            });
        });
        return total;
    };

    function* allocate(members: number[], scale: number): Generator<VisualFrame, void, unknown> {
        if (members.length === 1) {
            weights[members[0] as number] = scale;
            return;
        }
        const middle = Math.floor(members.length / 2);
        const left = members.slice(0, middle);
        const right = members.slice(middle);
        const wLeft = inverseVariance(left);
        const wRight = inverseVariance(right);
        const vLeft = clusterVariance(left, wLeft);
        const vRight = clusterVariance(right, wRight);
        const alpha = vLeft + vRight > 0 ? 1 - vLeft / (vLeft + vRight) : 0.5;
        activeMembers = [...members];
        splitInfo = {
            splitMembers: [...members],
            splitLeft: [...left],
            splitRight: [...right],
            vLeft: Number(vLeft.toFixed(8)),
            vRight: Number(vRight.toFixed(8)),
            alpha: Number(alpha.toFixed(6)),
        };
        yield frame(
            `Split [${members.join(",")}]: left variance ${vLeft.toFixed(6)}, right variance ${vRight.toFixed(6)}, so left gets ${alpha.toFixed(4)} and right gets ${(1 - alpha).toFixed(4)}.`,
            6,
            { scale: Number(scale.toFixed(6)) },
        );
        yield* allocate(left, scale * alpha);
        yield* allocate(right, scale * (1 - alpha));
    }
    yield* allocate(finalOrder, 1);
    activeMembers = [];

    yield frame(
        `Done: weights [${weights.map((value) => value.toFixed(3)).join(", ")}] sum to ${weights.reduce((sum, value) => sum + value, 0).toFixed(4)}.`,
        7,
        { weightSum: Number(weights.reduce((sum, value) => sum + value, 0).toFixed(6)) },
    );
}

const module: AlgorithmModule = {
    id: "hierarchical-risk-parity",
    name: "Hierarchical Risk Parity",
    category: "computational-finance",
    complexity: { time: "O(n³)", space: "O(n²)" },
    defaultInput: { covariance: defaultCovariance() },
    visualType: "tree",
    run,
    pseudocode: [
        "read the covariance matrix of n assets",
        "compute the correlation and the distance d = sqrt((1 - rho)/2)",
        "while more than one cluster remains",
        "  merge the two clusters with the smallest single-link distance",
        "  record the merge and its height",
        "order the assets by traversing the merge tree",
        "recursively bisect the order, allocating inversely to each half's variance",
        "done: report the weights, which sum to one",
    ],
    education: {
        intuition:
            "Mean-variance optimization inverts the covariance matrix, and when assets are numerous and highly correlated that inverse is numerically unstable: tiny estimation errors become huge, concentrated weights. HRP avoids the inverse entirely. It first groups assets that move together, then lays the groups out so neighbors are similar, and finally hands out risk budget by splitting the list in half and favoring the calmer half. The result is diversified and stable under estimation noise.",
        invariants: [
            "The weights are nonnegative and sum to one.",
            "Each split gives the lower-variance half the larger share.",
            "Within a half the initial allocation is inverse-variance.",
            "The merge distances are nondecreasing along any path in the tree.",
        ],
        correctness:
            "The tree is built by single-linkage agglomeration, so each internal node joins the two closest clusters. The traversal lists the leaves of the tree, placing correlated assets near each other. In the bisection step, the two halves partition the current set, alpha + (1 - alpha) = 1, and each base case assigns its path product to one asset, so the total is one by induction. The share of a half is decreasing in its variance because alpha = v_right / (v_left + v_right), which is the risk-parity principle: equal risk contribution is approximated by giving less capital to more volatile groups.",
        complexityRationale:
            "Each of the n - 1 merges scans O(n²) cluster pairs, and a single-link distance is O(n²) in the worst case, giving a cubic bound for the naive version. The correlation matrix and the merge records need O(n²) space. Bisection visits every node of the tree once, with an O(n²) variance evaluation per split.",
        uses: [
            "Robust multi-asset allocation when covariance is estimated from short histories",
            "Risk-budgeted portfolios across asset classes",
            "A stable baseline before applying optimization",
            "Teaching why matrix inversion is not always the right move",
        ],
        references: [
            "M. Lopez de Prado, Building diversified portfolios that outperform out of sample, Journal of Portfolio Management 42 (2016)",
            "M. Lopez de Prado, Advances in Financial Machine Learning, Chapter 16",
            "T. Roncalli, Introduction to Risk Parity and Budgeting, CRC Press",
        ],
        workedExample:
            "With two uncorrelated assets of variances 0.01 and 0.04, the inverse-variance weights are 0.8 and 0.2. The variances of the halves are 0.01 and 0.04, so alpha = 1 - 0.01/0.05 = 0.8 for the first half and 0.2 for the second, matching the inverse-variance answer exactly. Adding a third asset that is highly correlated with the first moves it into the same cluster, so the split first separates the two groups and then divides within each group.",
    },
};

export default module;
