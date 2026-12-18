/**
 * multistage-scenario-tree-dp.ts - Multistage stochastic programming by
 * backward induction.
 *
 * A scenario tree lists the possible future states stage by stage, with a
 * probability on each branch. At every decision node the planner picks a
 * fraction `a` of wealth to put in a risky asset; the rest earns the risk-free
 * rate. The continuation value is the probability-weighted average of the
 * children's values, so the optimal policy is found from the leaves upward:
 *
 *   value[v][w] = max_a  sum_child  p(child) * value[child][w'(w, a, child)]
 *
 * Time O(nodes * wealth * allocations), Space O(nodes * wealth).
 */
import type { AlgorithmModule, EntityState, VisualEdge, VisualEntity, VisualFrame } from "@/types";

type Input = {
    parentMap?: Record<string, string | null>;
    ids?: string[];
    returns?: Record<string, number>;
    probabilities?: Record<string, number>;
    riskFree?: number;
    allocations?: number[];
    wealthLevels?: number;
    initialWealth?: number;
};

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Input | null) ?? {};
    const parentMap = new Map<string, string | null>(
        Object.entries(
            task.parentMap ?? {
                n1: "n0",
                n2: "n0",
                n3: "n1",
                n4: "n1",
                n5: "n2",
                n6: "n2",
            },
        ),
    );
    const ids = (
        Array.isArray(task.ids) ? task.ids : ["n0", "n1", "n2", "n3", "n4", "n5", "n6"]
    ).slice(0, 30);
    const returns = task.returns ?? { n1: 0.2, n2: -0.1, n3: 0.1, n4: -0.05, n5: 0.05, n6: -0.15 };
    const probabilities = task.probabilities ?? {};
    const riskFree = typeof task.riskFree === "number" ? task.riskFree : 0.02;
    const allocations = (
        Array.isArray(task.allocations) ? task.allocations : [0, 0.25, 0.5, 0.75, 1]
    ).slice(0, 10);
    const maxWealth = Math.max(2, Math.min(30, Math.floor(task.wealthLevels ?? 8) || 8));
    const initialWealth = Math.min(
        maxWealth,
        Math.max(1, Math.floor(task.initialWealth ?? 4) || 4),
    );

    const children = new Map<string, string[]>();
    for (const id of ids) children.set(id, []);
    for (const id of ids) {
        const parent = parentMap.get(id);
        if (parent && children.has(parent)) children.get(parent)!.push(id);
    }
    const root = ids.find((id) => (parentMap.get(id) ?? null) === null) ?? ids[0] ?? "n0";
    const stageOf = new Map<string, number>();
    const assignStage = (id: string, stage: number): void => {
        if (stageOf.has(id)) return;
        stageOf.set(id, stage);
        for (const child of children.get(id) ?? []) assignStage(child, stage + 1);
    };
    assignStage(root, 0);

    const probOf = (child: string): number => {
        const explicit = probabilities[child];
        if (typeof explicit === "number") return explicit;
        const parent = parentMap.get(child);
        const siblings = parent ? (children.get(parent) ?? []) : [];
        return siblings.length > 0 ? 1 / siblings.length : 1;
    };

    const nextWealth = (w: number, a: number, r: number): number =>
        Math.min(maxWealth, Math.max(1, Math.round(w * (1 + a * r + (1 - a) * riskFree))));

    const utility = (w: number): number => Math.log(w);

    const nodes: VisualEntity[] = ids.map((id) => ({
        id: `node-${id}`,
        type: "node" as const,
        label: id,
        value: id,
        state: "unvisited",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: {
            parentId: parentMap.get(id) ? `node-${parentMap.get(id)}` : "root",
            stage: stageOf.get(id) ?? 0,
        },
    }));

    const edges: VisualEdge[] = [];
    for (const id of ids) {
        const parent = parentMap.get(id);
        if (!parent) continue;
        edges.push({
            id: `edge-${parent}-${id}`,
            sourceId: `node-${parent}`,
            targetId: `node-${id}`,
            label: `${probOf(id).toFixed(2)} p, r=${(returns[id] ?? 0).toFixed(2)}`,
            state: "idle",
            directed: false,
        });
    }

    const value = new Map<string, number[]>();
    const bestAllocation = new Map<string, number[]>();
    for (const id of ids) {
        value.set(id, new Array<number>(maxWealth + 1).fill(0));
        bestAllocation.set(id, new Array<number>(maxWealth + 1).fill(0));
    }

    const decisionOrder: string[] = [];
    const walked = new Set<string>();
    const postorder = (id: string): void => {
        if (walked.has(id)) return;
        walked.add(id);
        const kids = children.get(id) ?? [];
        for (const child of kids) postorder(child);
        if (kids.length > 0) decisionOrder.push(id);
    };
    postorder(root);

    let step = 0;

    const frame = (
        line: number,
        description: string,
        current: string | null,
        wealth: number,
        extra: Record<string, number | string> = {},
    ): VisualFrame => {
        const kids = current ? (children.get(current) ?? []) : [];
        return {
            stepNumber: step++,
            entities: nodes.map((nd) => {
                const id = String(nd.value);
                let state: EntityState = "unvisited";
                if ((stageOf.get(id) ?? 0) >= 2 && line >= 1) state = "sorted";
                if (kids.includes(id)) state = "active";
                if (current === id) state = "comparing";
                if (
                    current &&
                    value.get(current)?.[wealth] !== undefined &&
                    state === "comparing"
                ) {
                    return {
                        ...nd,
                        label: `${id} v=${(value.get(current)?.[wealth] ?? 0).toFixed(2)}`,
                        state,
                    };
                }
                return { ...nd, state };
            }),
            edges: edges.map((e) => ({
                ...e,
                state: (current && e.sourceId === `node-${current}`
                    ? "comparing"
                    : "idle") as EntityState,
            })),
            description,
            codeLineNumber: line,
            layout: "tree",
            meta: { node: current ?? "", wealth, ...extra },
        };
    };

    yield frame(
        0,
        `Scenario tree with ${ids.length} nodes, risk-free rate ${riskFree}, wealth 1..${maxWealth}.`,
        null,
        initialWealth,
    );

    // Terminal utility at every leaf.
    for (const id of ids) {
        if ((children.get(id) ?? []).length > 0) continue;
        const row = value.get(id);
        if (row) for (let w = 1; w <= maxWealth; w += 1) row[w] = utility(w);
    }
    yield frame(
        1,
        "Leaves are valued by terminal utility U(w) = ln(w) for every wealth level.",
        null,
        initialWealth,
    );

    for (const node of decisionOrder) {
        const kids = children.get(node) ?? [];
        const row = value.get(node);
        const bestRow = bestAllocation.get(node);
        if (!row || !bestRow) continue;
        yield frame(
            2,
            `Backward induction at ${node}: its children are already solved.`,
            node,
            initialWealth,
            { stage: stageOf.get(node) ?? 0 },
        );
        for (let w = 1; w <= maxWealth; w += 1) {
            yield frame(
                3,
                `${node}, wealth ${w}: try every allocation in [${allocations.join(", ")}].`,
                node,
                w,
            );
            let best = -Infinity;
            let bestA = allocations[0] ?? 0;
            for (const a of allocations) {
                let expected = 0;
                for (const child of kids) {
                    const p = probOf(child);
                    const w2 = nextWealth(w, a, returns[child] ?? 0);
                    expected += p * (value.get(child)?.[w2] ?? 0);
                }
                if (expected > best + 1e-12) {
                    best = expected;
                    bestA = a;
                }
            }
            row[w] = best;
            bestRow[w] = bestA;
            const transitions = kids
                .map((child) => `${child}: ${w}->${nextWealth(w, bestA, returns[child] ?? 0)}`)
                .join(", ");
            yield frame(
                4,
                `Best so far a=${bestA}: next wealth ${transitions} using w' = round(w(1 + a r + (1-a) r_f)).`,
                node,
                w,
                { allocation: bestA },
            );
            yield frame(
                5,
                `${node}[${w}] = ${best.toFixed(4)} with allocation ${bestA}.`,
                node,
                w,
                { allocation: bestA, value: best },
            );
        }
    }

    const answer = value.get(root)?.[initialWealth] ?? 0;
    yield frame(
        6,
        `Optimal expected utility ${answer.toFixed(4)} at the root for wealth ${initialWealth}.`,
        root,
        initialWealth,
        { bestValue: answer, bestAllocation: bestAllocation.get(root)?.[initialWealth] ?? 0 },
    );
}

const module: AlgorithmModule = {
    id: "multistage-scenario-tree-dp",
    name: "Multistage Scenario Tree DP",
    category: "dynamic-programming",
    complexity: { time: "O(nodes·wealth·allocations)", space: "O(nodes·wealth)" },
    defaultInput: {
        parentMap: { n1: "n0", n2: "n0", n3: "n1", n4: "n1", n5: "n2", n6: "n2" },
        ids: ["n0", "n1", "n2", "n3", "n4", "n5", "n6"],
        returns: { n1: 0.2, n2: -0.1, n3: 0.1, n4: -0.05, n5: 0.05, n6: -0.15 },
        riskFree: 0.02,
        allocations: [0, 0.25, 0.5, 0.75, 1],
        wealthLevels: 8,
        initialWealth: 4,
    },
    visualType: "tree",
    run,
    pseudocode: [
        "set up the scenario tree with child probabilities and terminal utility U(w)",
        "set the leaf values value[v][w] <- U(w) for every wealth w",
        "process decision nodes bottom-up from the leaves to the root",
        "for each wealth w, try every allocation a in the decision set",
        "next wealth w' = clamp(round(w * (1 + a * r_child + (1 - a) * riskFree)))",
        "value[v][w] <- max over a of the probability-weighted sum of child values",
        "answer <- value[root][initialWealth] with the best allocation at each node",
    ],
    education: {
        intuition:
            "When the future is uncertain but arrives in stages, you can decide now, observe a little, decide again, and so on. Backward induction solves this from the end: at the final stage you know the payoff of each outcome, so at the previous stage you can average those payoffs using the branch probabilities and pick the decision that looks best. Repeating that one stage at a time gives the optimal first decision without ever enumerating whole policies.",
        invariants: [
            "When a node is processed, every child already holds its optimal continuation value.",
            "value[v][w] is the best expected terminal utility from node v with wealth w.",
            "The probability-weighted sum over children uses conditional probabilities, which sum to one.",
            "Wealth transitions are deterministic given the allocation and the child's return.",
        ],
        correctness:
            "Consider an optimal policy from node v. It chooses some allocation a, and after the child is revealed the remaining policy is optimal from that child by the principle of optimality. Its expected value is therefore the weighted child value at a, and maximizing over a captures the first decision of an optimal policy. Induction from the leaves, where the value is the terminal utility, proves every table entry is optimal.",
        complexityRationale:
            "Each decision node and wealth level tries every allocation and averages over its children, so one entry costs O(allocations * children). Summing over all nodes and wealth levels gives O(nodes * wealth * allocations) time for a binary tree. The value and policy tables hold O(nodes * wealth) numbers.",
        uses: [
            "Multistage portfolio and asset-allocation planning",
            "Stochastic production and inventory planning",
            "Hydro-thermal or battery dispatch under price uncertainty",
            "Real-options valuation and staged investment decisions",
        ],
        references: [
            "Birge and Louveaux, Introduction to Stochastic Programming, Springer 2011",
            "Powell, Approximate Dynamic Programming, Wiley 2011",
            "Bellman, Dynamic Programming, Princeton University Press 1957",
        ],
        workedExample:
            "With two stages of coin-flip returns and wealth 4, a leaf with wealth 4 is worth ln 4 = 1.386. At its parent, a 50 percent chance of wealth 5 and 50 percent of wealth 3 averages to 1.252 for the allocation that produced those outcomes; trying every allocation picks the largest average. The root then averages the two stage-1 values and returns the best first allocation.",
    },
};

export default module;
