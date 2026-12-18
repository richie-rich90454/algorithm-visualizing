/**
 * stackelberg-security-game.ts - Stackelberg Security Game
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A defender places a limited number of resources on targets, committing to a
 * coverage first. An attacker observes that coverage and strikes the target
 * with the largest expected damage. Because the attacker moves second, the
 * defender evaluates an allocation by its worst case and chooses the coverage
 * that minimizes it. This is the leader-follower model behind real security
 * deployments such as airport patrol scheduling.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(binomial(targets, budget) * targets) for exhaustive enumeration
 *   Space: O(targets) for the current allocation
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Row 0 shows each target and whether it is covered.
 *   - Row 1 shows the attacker's success probability after coverage.
 *   - Row 2 shows expected damage; the attacker's choice is yellow.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface Target {
    name: string;
    value: number;
    success: number;
}

/** Enumerate every combination of the given size in lexicographic order. */
function combinations(size: number, count: number): number[][] {
    const result: number[][] = [];
    const current: number[] = [];
    const visit = (start: number) => {
        if (current.length === count) {
            result.push(current.slice());
            return;
        }
        for (let i = start; i < size; i += 1) {
            current.push(i);
            visit(i + 1);
            current.pop();
        }
    };
    visit(0);
    return result;
}

/** Build the three-row target grid. */
function makeCells(
    targets: Target[],
    coverage: boolean[],
    successes: number[],
    damages: number[],
    attacker: number,
    activeRow: number,
): VisualEntity[] {
    const rows = [
        targets.map((target, i) => `t${i}:${coverage[i] ? "C" : "-"}`),
        targets.map((_target, i) => `p=${(successes[i] ?? 0).toFixed(3)}`),
        targets.map((_target, i) => `d=${(damages[i] ?? 0).toFixed(2)}`),
    ];
    const cells: VisualEntity[] = [];
    for (let row = 0; row < rows.length; row += 1) {
        for (let col = 0; col < targets.length; col += 1) {
            let state: EntityState = "idle";
            if (row === activeRow) {
                state = row === 2 && col === attacker ? "comparing" : "active";
            } else if (row === 0 && coverage[col]) {
                state = "sorted";
            } else if (row === 2 && col === attacker) {
                state = "visited";
            }
            cells.push({
                id: `cell-${row}-${col}`,
                type: "cell" as const,
                label: rows[row]![col] ?? "-",
                value:
                    row === 0
                        ? coverage[col]
                            ? 1
                            : 0
                        : row === 1
                          ? (successes[col] ?? 0)
                          : (damages[col] ?? 0),
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row, col, target: targets[col]?.name ?? `t${col}` },
            });
        }
    }
    return cells;
}

/** The Stackelberg security game generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            targets?: Array<{ name?: string; value?: number; success?: number }>;
            budget?: number;
            mitigation?: number;
        } | null) ?? {};
    const rawTargets =
        Array.isArray(task.targets) && task.targets.length > 0
            ? task.targets
            : [
                  { name: "terminal", value: 10, success: 0.5 },
                  { name: "gate", value: 8, success: 0.5 },
                  { name: "depot", value: 8, success: 0.5 },
                  { name: "bridge", value: 6, success: 0.5 },
              ];
    const targets: Target[] = rawTargets.slice(0, 8).map((target, index) => ({
        name: typeof target?.name === "string" ? target.name : `t${index}`,
        value: Math.max(0, Number(target?.value ?? 1)),
        success: Math.min(1, Math.max(0, Number(target?.success ?? 0.5))),
    }));
    const budget = Math.max(0, Math.min(targets.length, Math.floor(Number(task.budget ?? 2))));
    const mitigation = Math.min(1, Math.max(0, Number(task.mitigation ?? 0.8)));

    const allocations = combinations(targets.length, budget);
    const base = { targets: targets.map((t) => t.name), budget, mitigation };
    let bestLoss = Number.POSITIVE_INFINITY;
    let bestAllocation: number[] = [];
    let evaluated = 0;
    let step = 0;

    yield {
        stepNumber: step,
        entities: makeCells(targets, new Array(targets.length).fill(false), [], [], -1, 0),
        edges: [],
        description: `${targets.length} targets, ${budget} defender resource(s), and mitigation ${mitigation} on covered targets.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { ...base, evaluated: 0, bestLoss: null, bestAllocation: [] },
    };
    step += 1;

    for (const allocation of allocations) {
        const coverage = targets.map((_target, i) => allocation.includes(i));
        const successes = targets.map((target, i) =>
            coverage[i] ? target.success * (1 - mitigation) : target.success,
        );
        const damages = targets.map((target, i) => (successes[i] ?? 0) * target.value);
        let attacker = 0;
        for (let i = 1; i < damages.length; i += 1) {
            if ((damages[i] ?? 0) > (damages[attacker] ?? 0)) attacker = i;
        }
        const loss = damages[attacker] ?? 0;
        evaluated += 1;

        yield {
            stepNumber: step,
            entities: makeCells(targets, coverage, successes, damages, attacker, 0),
            edges: [],
            description: `Allocation ${allocation.map((i) => targets[i]?.name).join(", ") || "none"}: cover these targets.`,
            codeLineNumber: 1,
            layout: "grid",
            meta: {
                ...base,
                allocation,
                coverage,
                successes,
                damages,
                loss,
                attacker,
                evaluated,
                bestLoss,
                bestAllocation,
            },
        };
        step += 1;

        yield {
            stepNumber: step,
            entities: makeCells(targets, coverage, successes, damages, attacker, 1),
            description: `Covered targets keep ${((1 - mitigation) * 100).toFixed(0)} percent of their success probability.`,
            edges: [],
            codeLineNumber: 2,
            layout: "grid",
            meta: {
                ...base,
                allocation,
                coverage,
                successes,
                damages,
                loss,
                attacker,
                evaluated,
                bestLoss,
                bestAllocation,
            },
        };
        step += 1;

        yield {
            stepNumber: step,
            entities: makeCells(targets, coverage, successes, damages, attacker, 2),
            description: `Attacker strikes ${targets[attacker]?.name} for expected damage ${loss.toFixed(3)}.`,
            edges: [],
            codeLineNumber: 3,
            layout: "grid",
            meta: {
                ...base,
                allocation,
                coverage,
                successes,
                damages,
                loss,
                attacker,
                evaluated,
                bestLoss,
                bestAllocation,
            },
        };
        step += 1;

        yield {
            stepNumber: step,
            entities: makeCells(targets, coverage, successes, damages, attacker, 2),
            description: `Worst-case score for this allocation is ${loss.toFixed(3)}.`,
            edges: [],
            codeLineNumber: 4,
            layout: "grid",
            meta: {
                ...base,
                allocation,
                coverage,
                successes,
                damages,
                loss,
                attacker,
                evaluated,
                bestLoss,
                bestAllocation,
            },
        };
        step += 1;

        if (loss < bestLoss - 1e-12) {
            bestLoss = loss;
            bestAllocation = [...allocation];
            yield {
                stepNumber: step,
                entities: makeCells(targets, coverage, successes, damages, attacker, 2),
                description: `New best allocation, lowering the guaranteed loss to ${bestLoss.toFixed(3)}.`,
                edges: [],
                codeLineNumber: 5,
                layout: "grid",
                meta: {
                    ...base,
                    allocation,
                    coverage,
                    successes,
                    damages,
                    loss,
                    attacker,
                    evaluated,
                    bestLoss,
                    bestAllocation,
                },
            };
            step += 1;
        } else if (Math.abs(loss - bestLoss) <= 1e-12 && evaluated > 1) {
            yield {
                stepNumber: step,
                entities: makeCells(targets, coverage, successes, damages, attacker, 2),
                description: `Tie at ${loss.toFixed(3)}; the earlier lexicographic allocation stays selected.`,
                edges: [],
                codeLineNumber: 6,
                layout: "grid",
                meta: {
                    ...base,
                    allocation,
                    coverage,
                    successes,
                    damages,
                    loss,
                    attacker,
                    evaluated,
                    bestLoss,
                    bestAllocation,
                },
            };
            step += 1;
        }
    }

    yield {
        stepNumber: step,
        entities: makeCells(
            targets,
            targets.map((_target, i) => bestAllocation.includes(i)),
            [],
            [],
            -1,
            -1,
        ),
        edges: [],
        description: `Done: cover ${bestAllocation.map((i) => targets[i]?.name).join(", ") || "none"} for a guaranteed loss of ${bestLoss.toFixed(3)} across ${evaluated} allocation(s).`,
        codeLineNumber: 7,
        layout: "grid",
        meta: { ...base, bestAllocation, bestLoss, evaluated, done: true },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "When guards are limited, where to place them depends on how the adversary will react. Committing to a schedule first turns the problem into a leader-follower game: for each schedule you imagine the attacker picking the softest target, and you keep the schedule whose worst outcome is least bad. Exhaustive enumeration is fine for a handful of targets and resources.",
        invariants: [
            "The attacker always chooses a target with maximum expected damage.",
            "The recorded best loss is the minimum over all evaluated allocations.",
            "A covered target's success probability is multiplied by one minus the mitigation.",
        ],
        correctness:
            "Every allocation of the budget is enumerated exactly once, and for each the attacker's payoff is computed for every target before taking the maximum, which is the attacker's best response. The defender's score is that maximum, and the running minimum keeps the smallest score seen. When the loop ends no allocation has a lower worst case, so the retained one is optimal. Equal scores are resolved by keeping the first in lexicographic order, which makes the choice deterministic.",
        complexityRationale:
            "There are C(t, k) allocations of k resources over t targets, and each costs O(t) to score, so enumeration is O(C(t, k) times t). Only the current and best allocations are stored, O(t) space. Sampling strategies replace the enumeration when t is large.",
        uses: [
            "Scheduling checkpoints, patrols, or inspectors against an adaptive adversary",
            "Teaching commitment and the leader-follower solution concept",
            "Baseline for randomized security policies in real deployments",
        ],
        references: [
            "von Stackelberg, Marktform und Gleichgewicht, 1934",
            "Tambe, Security and Game Theory: Algorithms, Deployed Systems, Lessons Learned, 2011",
        ],
        workedExample:
            "With values 10, 8, 8, 6, equal success probabilities 0.5, two resources, and mitigation 0.8, covering the first two targets leaves the largest uncovered damage at 8 times 0.5, or 4. Covering targets 0 and 2 gives the same worst case, so the tie is broken toward the first allocation. Covering targets 1 and 2 leaves the 10-value target exposed at 5, which is worse.",
    },
    id: "stackelberg-security-game",
    name: "Stackelberg Security Game",
    category: "game",
    complexity: { time: "O(C(t, k) * t)", space: "O(t)" },
    defaultInput: {
        targets: [
            { name: "terminal", value: 10, success: 0.5 },
            { name: "gate", value: 8, success: 0.5 },
            { name: "depot", value: 8, success: 0.5 },
            { name: "bridge", value: 6, success: 0.5 },
        ],
        budget: 2,
        mitigation: 0.8,
    },
    visualType: "grid",
    run,
    pseudocode: [
        "read target values, attacker success probabilities, and the defender budget",
        "enumerate every allocation of the budget across targets",
        "for each allocation, compute the attacker's success on each target",
        "the attacker picks the target with the largest expected damage",
        "score the allocation by that worst-case damage",
        "keep the allocation with the smallest worst-case damage",
        "break ties by the lexicographically smallest allocation",
        "done: report the optimal coverage and the guaranteed loss",
    ],
};

export default module;
