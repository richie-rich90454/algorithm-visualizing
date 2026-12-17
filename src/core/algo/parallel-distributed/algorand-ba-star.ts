/**
 * algorand-ba-star.ts - Algorand BA* (Graded Agreement Core)
 *
 * BA* is the binary Byzantine agreement loop inside Algorand's block
 * agreement. A round leader proposes the value it currently holds, and the
 * processes that already hold that value vote for it. If the proposal has at
 * least two thirds of the votes, everyone adopts it with grade two and decides.
 * If it has more than one third, everyone adopts it with grade one and another
 * round follows. Otherwise the grade is zero and each process replaces its
 * estimate with a coin flip, which breaks a stubborn split.
 *
 * This teaching core uses a fixed committee, deterministic coins, perfect
 * message delivery, and no cryptographic sortition or signatures. It shows the
 * graded agreement logic, not a deployable protocol.
 *
 * Time O(rounds * processes); space O(rounds * processes).
 */
import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

interface BaInput {
    inputs?: number[];
    seed?: number;
    maxRounds?: number;
}

function coin(seed: number, round: number, pid: number): number {
    let value = (seed + round * 7919 + pid * 104729) >>> 0;
    value = (Math.imul(value, 1103515245) + 12345) >>> 0;
    return (value >>> 16) & 1;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as BaInput | null) ?? {};
    const inputs =
        Array.isArray(task.inputs) && task.inputs.length > 0
            ? task.inputs.slice(0, 8).map((value) => (Number(value) === 1 ? 1 : 0))
            : [0, 1, 1, 1];
    const n = inputs.length;
    const seed = Math.floor(Number(task.seed ?? 7)) || 7;
    const maxRounds = Math.min(20, Math.max(1, Math.floor(Number(task.maxRounds ?? 10)) || 10));
    const estimates = [...inputs];
    const grades = new Array<number>(n).fill(0);
    let decision: number | null = null;

    const cells = (
        round: number,
        proposal: number,
        yes: number,
        highlight: number,
    ): VisualEntity[] => {
        const entities: VisualEntity[] = [];
        for (let pid = 0; pid < n; pid += 1) {
            const estimate = estimates[pid] ?? 0;
            const rows: Array<[number, string, EntityState]> = [
                [0, `P${pid}`, pid === highlight ? "comparing" : "unvisited"],
                [1, `est ${estimate}`, "visited"],
                [
                    2,
                    `grade ${grades[pid] ?? 0}`,
                    (grades[pid] ?? 0) === 2
                        ? "sorted"
                        : (grades[pid] ?? 0) === 1
                          ? "highlight"
                          : "idle",
                ],
                [
                    3,
                    estimate === proposal ? "yes" : "no",
                    estimate === proposal ? "sorted" : "idle",
                ],
            ];
            for (const [row, label, state] of rows) {
                entities.push({
                    id: `cell-${pid}-${row}`,
                    type: "cell" as const,
                    label,
                    value:
                        row === 1
                            ? estimate
                            : row === 2
                              ? (grades[pid] ?? 0)
                              : row === 3
                                ? estimate === proposal
                                    ? 1
                                    : 0
                                : pid,
                    state,
                    x: 0,
                    y: 0,
                    width: 0,
                    height: 0,
                    metadata: {
                        row,
                        col: pid,
                        process: pid,
                        estimate,
                        grade: grades[pid] ?? 0,
                        round,
                        leader: round % n,
                        yes,
                    },
                });
            }
        }
        return entities;
    };

    const meta = (round: number, extra: Record<string, MetaValue> = {}) => ({
        processes: n,
        round,
        seed,
        estimates: [...estimates],
        grades: [...grades],
        decision,
        converged: decision !== null,
        ...extra,
    });

    let step = 0;
    yield {
        stepNumber: step,
        entities: cells(0, -1, 0, -1),
        edges: [],
        description: `${n} processes start with binary inputs ${inputs.join("")} and grade zero.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: meta(0),
    };
    step += 1;

    let round = 0;
    for (; round < maxRounds; round += 1) {
        const leader = round % n;
        const proposal = estimates[leader] ?? 0;
        const yes = estimates.filter((estimate) => estimate === proposal).length;
        yield {
            stepNumber: step,
            entities: cells(round, proposal, yes, leader),
            edges: [],
            description: `Round ${round + 1}: leader P${leader} proposes ${proposal}; ${yes} of ${n} processes already hold it.`,
            codeLineNumber: 1,
            layout: "grid",
            meta: meta(round, { leader, proposal }),
        };
        step += 1;

        yield {
            stepNumber: step,
            entities: cells(round, proposal, yes, leader),
            edges: [],
            description: `Soft vote tally: ${yes} for ${proposal} and ${n - yes} against.`,
            codeLineNumber: 2,
            layout: "grid",
            meta: meta(round, { leader, proposal, yes, no: n - yes }),
        };
        step += 1;

        if (yes * 3 >= 2 * n) {
            for (let pid = 0; pid < n; pid += 1) {
                estimates[pid] = proposal;
                grades[pid] = 2;
            }
            yield {
                stepNumber: step,
                entities: cells(round, proposal, yes, leader),
                edges: [],
                description: `At least two thirds back ${proposal}, so every process adopts it with grade two.`,
                codeLineNumber: 3,
                layout: "grid",
                meta: meta(round, { leader, proposal, threshold: "two-thirds" }),
            };
            step += 1;
        } else if (yes * 3 > n) {
            for (let pid = 0; pid < n; pid += 1) {
                estimates[pid] = proposal;
                grades[pid] = 1;
            }
            yield {
                stepNumber: step,
                entities: cells(round, proposal, yes, leader),
                edges: [],
                description: `More than one third but less than two thirds back ${proposal}, so it is adopted with grade one.`,
                codeLineNumber: 4,
                layout: "grid",
                meta: meta(round, { leader, proposal, threshold: "one-third" }),
            };
            step += 1;
        } else {
            for (let pid = 0; pid < n; pid += 1) grades[pid] = 0;
            yield {
                stepNumber: step,
                entities: cells(round, proposal, yes, leader),
                edges: [],
                description: `Only ${yes} votes for ${proposal}; no value passes the one-third threshold, so every grade resets to zero.`,
                codeLineNumber: 5,
                layout: "grid",
                meta: meta(round, { leader, proposal, threshold: "none" }),
            };
            step += 1;

            const fresh = estimates.map((_, pid) => coin(seed, round, pid));
            for (let pid = 0; pid < n; pid += 1) estimates[pid] = fresh[pid] ?? 0;
            yield {
                stepNumber: step,
                entities: cells(round, proposal, yes, leader),
                edges: [],
                description: `Grade zero, so each process replaces its estimate by a deterministic coin flip: ${fresh.join("")}.`,
                codeLineNumber: 7,
                layout: "grid",
                meta: meta(round, { coins: fresh, threshold: "coin" }),
            };
            step += 1;
        }

        if ((grades[0] ?? 0) === 2) {
            decision = estimates[0] ?? 0;
            yield {
                stepNumber: step,
                entities: cells(round, proposal, yes, leader),
                edges: [],
                description: `Grade two certifies ${decision}, so the agreement decides and stops.`,
                codeLineNumber: 6,
                layout: "grid",
                meta: meta(round, { decided: true }),
            };
            step += 1;
            break;
        }
    }

    yield {
        stepNumber: step,
        entities: cells(round, -1, 0, -1),
        edges: [],
        description:
            decision === null
                ? `Stopped after ${round} rounds without a certified decision; estimates are ${estimates.join("")}.`
                : `Done in ${round + 1} rounds: every process decides ${decision}.`,
        codeLineNumber: 8,
        layout: "grid",
        meta: meta(round, { complete: true }),
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Agreement is easy when everyone already holds the same value and hard when the network is split. In each round a leader proposes the value it holds, and only the processes holding that value vote yes. A two-thirds supermajority is safe to decide on; more than one third is enough to keep the value alive for another round; anything less means the proposal is hopeless and the processes flip coins to escape the split.",
        invariants: [
            "All processes hold a binary estimate at the start of every round.",
            "A value adopted with grade two is held by every process.",
            "Two different values cannot both have two-thirds support in the same vote.",
            "Grades only ever certify values that received the required support.",
        ],
        correctness:
            "Safety rests on the two-thirds threshold: two subsets of size at least 2n/3 must intersect, so one value cannot be certified while another was certified earlier. When a proposal reaches two thirds every process adopts it, and the grade-two certificate makes the decision unanimous. The coin branch only runs when no proposal has more than one third of the votes, and the deterministic coins are a stand-in for independent randomness that eventually breaks the split. The loop is capped by maxRounds, so the generator always terminates.",
        complexityRationale:
            "Each round tallies n estimates, updates n grades, and emits a grid of n rows by four columns, so a round costs O(n). With at most maxRounds rounds the total is O(rounds * n) time and the same order for the stored frames.",
        uses: [
            "Teaching the graded agreement core of Algorand's BA*",
            "Illustrating two-thirds thresholds in Byzantine agreement",
            "Comparing leader-driven agreement with Ben-Or style coin flips",
        ],
        references: [
            "Chen, Micali, and Goldwasser, Algorand: Scaling Byzantine Agreements for Cryptocurrencies (2017)",
            "Micali, Very Fast Byzantine Agreement (2020)",
            "Gilad, Hemo, Micali, Vlachos, and Zeldovich, Algorand: Scaling Byzantine Agreements for Cryptocurrencies (OSDI 2017)",
        ],
        workedExample:
            "Four processes hold 0, 1, 1, 1. The leader P0 proposes 0 but only one process votes yes, below one third, so all grades drop to zero and coins flip. Suppose the coins produce 1, 1, 1, 0. Next round the leader P1 proposes 1 with three yes votes, at least two thirds of four, so everyone adopts 1 with grade two and decides 1.",
    },
    id: "algorand-ba-star",
    name: "Algorand BA* (Graded Agreement)",
    category: "parallel-distributed",
    complexity: { time: "O(rounds * processes)", space: "O(rounds * processes)" },
    defaultInput: { inputs: [0, 1, 1, 1], seed: 7, maxRounds: 10 },
    visualType: "grid",
    run,
    pseudocode: [
        "each process starts with a private binary input and grade zero",
        "the round leader proposes the estimate it currently holds",
        "count how many processes already hold the proposal",
        "if at least two thirds do, adopt it with grade two",
        "otherwise if more than one third do, adopt it with grade one",
        "otherwise reset every grade to zero",
        "if the grade is two, decide that value and stop",
        "if the grade is zero, replace the estimate by a coin flip",
        "done: report the decision and the number of rounds",
    ],
};

export default module;
