/**
 * phragmen-method.ts - Sequential Phragmen for approval ballots
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Phragmen's method balances representation: each voter carries a load equal
 * to how much of the committee they already approve, and the next seat goes to
 * the candidate whose election raises the largest load the least. Concretely,
 * for a candidate c the approvers' loads are raised, cheapest first, until the
 * total increase is exactly one unit. The level reached is the candidate's
 * cost, and the candidate with the smallest cost is elected.
 *
 * This is the sequential (greedy) variant of max-Phragmen, which minimizes the
 * maximum voter load. The exact optimum can be found by checking every
 * committee, which is what the companion test uses as an independent bound.
 *
 * Time:  O(seats · candidates · voters log voters)
 * Space: O(voters + candidates)
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface Task {
    candidates?: string[];
    ballots?: string[][];
    seats?: number;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as Task | null) ?? {};
    const candidates = task.candidates ?? ["A", "B", "C", "D"];
    const ballots = task.ballots ?? [
        ["A", "B"],
        ["B", "C"],
        ["A", "C"],
        ["C", "D"],
        ["A", "D"],
    ];
    const seats = Math.max(1, Math.min(task.seats ?? 2, candidates.length));

    const voters = ballots.length;
    const loads = new Array<number>(voters).fill(0);
    const elected: string[] = [];
    const costs = new Map<string, number>(candidates.map((name) => [name, Infinity]));
    let step = 0;
    const states = new Map<string, EntityState>();

    const entities = (): VisualEntity[] => {
        const out: VisualEntity[] = candidates.map((name, index) => {
            const cost = costs.get(name) ?? Infinity;
            return {
                id: `cand-${index}`,
                type: "cell",
                label: `${name}${elected.includes(name) ? " [elected]" : ""} cost ${cost === Infinity ? "–" : cost.toFixed(2)}`,
                value: cost === Infinity ? -1 : cost,
                state: states.get(`cand-${index}`) ?? (elected.includes(name) ? "sorted" : "idle"),
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: 0, col: index, cost: cost === Infinity ? -1 : cost },
            };
        });
        ballots.forEach((approvals, voter) => {
            out.push({
                id: `voter-${voter}`,
                type: "cell",
                label: `v${voter} load ${(loads[voter] ?? 0).toFixed(2)} {${approvals.join(",")}}`,
                value: loads[voter] ?? 0,
                state: states.get(`voter-${voter}`) ?? "idle",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: voter + 1, col: 0, load: loads[voter] ?? 0 },
            });
        });
        return out;
    };

    const snap = (
        message: string,
        line: number,
        extra: Record<string, string | number | boolean | string[] | number[]> = {},
    ): VisualFrame => {
        const frame: VisualFrame = {
            stepNumber: step,
            entities: entities(),
            edges: [],
            description: message,
            codeLineNumber: line,
            layout: "grid",
            meta: {
                elected: [...elected],
                loads: loads.map((value) => Number(value.toFixed(4))),
                maxLoad: loads.length > 0 ? Number(Math.max(...loads).toFixed(4)) : 0,
                ...extra,
            },
        };
        step += 1;
        states.clear();
        return frame;
    };

    yield snap("Initialize: every voter starts with load 0 and the committee is empty.", 0);

    /** The water-filling level: raise the lowest approver loads until +1 total. */
    const level = (approvers: number[]): number => {
        if (approvers.length === 0) {
            return Infinity;
        }
        const sorted = approvers.map((voter) => loads[voter] ?? 0).sort((a, b) => a - b);
        let sum = 0;
        let x = 0;
        for (let i = 0; i < sorted.length; i += 1) {
            sum += sorted[i] as number;
            x = (1 + sum) / (i + 1);
            const next = sorted[i + 1];
            if (next === undefined || x <= next) {
                break;
            }
        }
        return x;
    };

    for (let seat = 0; seat < seats; seat += 1) {
        yield snap(`Seat ${seat + 1} of ${seats}: compute the cost of every candidate.`, 1);
        let winner = "";
        let winnerCost = Infinity;
        let winnerLevel = 0;
        for (const [index, name] of candidates.entries()) {
            if (elected.includes(name)) {
                costs.set(name, Infinity);
                continue;
            }
            const approvers = ballots
                .map((approvals, voter) => (approvals.includes(name) ? voter : -1))
                .filter((voter) => voter >= 0);
            states.set(`cand-${index}`, "comparing");
            yield snap(
                `Candidate ${name} is approved by ${approvers.length} voter(s): raise their loads until the total grows by 1.`,
                2,
            );
            const x = level(approvers);
            if (x !== Infinity) {
                for (const voter of approvers) {
                    states.set(`voter-${voter}`, "active");
                }
                yield snap(
                    `The approvers of ${name} reach level ${x.toFixed(2)} with exactly one unit of new load.`,
                    3,
                );
            }
            const top = approvers.reduce((m, voter) => Math.max(m, loads[voter] ?? 0), 0);
            const cost = x === Infinity ? Infinity : Math.max(top, x);
            costs.set(name, cost);
            states.set(`cand-${index}`, "highlight");
            yield snap(
                x === Infinity
                    ? `${name} has no approvers, so it cannot be elected.`
                    : `Cost of ${name} is ${cost.toFixed(2)} (largest resulting approver load).`,
                4,
            );
            if (cost < winnerCost || (cost === winnerCost && name < winner)) {
                winner = name;
                winnerCost = cost;
                winnerLevel = x;
            }
        }

        if (winner === "" || winnerCost === Infinity) {
            yield snap("No candidate with approvers remains; stop early.", 5);
            break;
        }

        elected.push(winner);
        costs.set(winner, winnerCost);
        const winnerIndex = candidates.indexOf(winner);
        states.set(`cand-${winnerIndex}`, "sorted");
        yield snap(
            `Elect ${winner} with the smallest cost ${winnerCost.toFixed(2)} (tie-break by name).`,
            5,
        );

        const approvers = ballots
            .map((approvals, voter) => (approvals.includes(winner) ? voter : -1))
            .filter((voter) => voter >= 0);
        for (const voter of approvers) {
            loads[voter] = Math.max(loads[voter] ?? 0, winnerLevel);
            states.set(`voter-${voter}`, "sorted");
        }
        yield snap(
            `Keep the raised loads for ${winner}'s approvers; the maximum load is now ${Math.max(...loads).toFixed(2)}.`,
            6,
        );
    }

    yield snap(`Done: committee [${elected.join(", ")}].`, 7);
}

const module: AlgorithmModule = {
    id: "phragmen-method",
    name: "Phragmén's Sequential Method",
    category: "flow",
    complexity: { time: "O(seats · candidates · voters log voters)", space: "O(voters + candidates)" },
    defaultInput: {
        candidates: ["A", "B", "C", "D"],
        ballots: [
            ["A", "B"],
            ["B", "C"],
            ["A", "C"],
            ["C", "D"],
            ["A", "D"],
        ],
        seats: 2,
    },
    visualType: "grid",
    run,
    pseudocode: [
        "initialize every voter's load to 0 and the committee to empty",
        "repeat until the committee has the requested number of seats:",
        "    for each candidate c not yet elected:",
        "        raise the loads of c's approvers, cheapest first, until they total 1 more",
        "        cost(c) ← the largest resulting load among c's approvers",
        "    elect the candidate with the smallest cost, breaking ties by name",
        "    keep the raised loads for the elected candidate's approvers",
        "done: report the committee and the final load vector",
    ],
    education: {
        intuition:
            "Think of a fixed amount of representation per seat as a unit of load that must be shared by everyone who approved the winner. Voters who already backed earlier winners are expensive to charge again, so the method naturally spreads seats across different groups instead of piling them on one majority.",
        invariants: [
            "Every voter's load equals the total raised for the winners they approved.",
            "Electing a candidate increases the approvers' total load by exactly one unit.",
            "The elected candidate has the smallest cost among the remaining candidates.",
        ],
        correctness:
            "For a candidate c the level x is the unique value with the sum of max(0, x - load[v]) over approvers equal to 1, so the cost is well defined and the load update is feasible. The greedy picks the candidate with the smallest resulting maximum load, which is the standard sequential approximation of max-Phragmen. Because the exact optimum is a minimum over all committees, the greedy maximum load can never be smaller than it.",
        complexityRationale:
            "Each seat evaluates at most c candidates. Evaluating one candidate sorts its approvers, O(v log v), and updates them, O(v). Memory holds one load per voter and one cost per candidate.",
        uses: [
            "Proportional committee elections with approval ballots",
            "Balancing representation in participatory budgeting",
            "Allocating shared resources so no group is overcharged",
        ],
        references: [
            "Janson, 'Phragmén's and Thiele's election methods', 2016",
            "Brill, Freeman, Janson, and Lackner, 'Phragmén's voting methods and justified representation', AAAI 2017",
        ],
        workedExample:
            "With five voters approving {A,B}, {B,C}, {A,C}, {C,D}, {A,D} and two seats, the first seat goes to A or C at cost 1/2, say A. The voters who approved A now carry load 1/2, which makes B, C, and D more expensive than a fresh candidate would be. The second seat goes to C, giving the committee {A, C} and a maximum load of 1.",
    },
};

export default module;
