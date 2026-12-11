/**
 * pig-dice-optimal-dp.ts - Optimal Pig Dice Strategy.
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Two players race to a goal. On a turn you roll a die: a 1 loses the turn
 * total, while 2-6 add to it and you may roll again or hold. Let
 * W[i][j][t] be the probability that the player to move wins with own score
 * i, opponent score j, and turn total t:
 *
 *   hold = 1                       if i + t >= goal,
 *        = 1 - W[j][i + t][0]       otherwise,
 *   roll = (1/6) * (1 - W[j][i][0]) + (1/6) * sum over r = 2..6 of W[i][j][t + r],
 *   W     = max(hold, roll).
 *
 * The equations are cyclic, so they are solved by value iteration.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(sweeps * goal^3)
 *   Space: O(goal^3)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The state being updated is YELLOW (comparing).
 *   - The opponent and higher-turn states it reads are BLUE (active).
 *   - The policy threshold table is GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - W[i][j][t] = 1 once i + t reaches the goal.
 *   - More turn total never hurts: W[i][j][t] is nondecreasing in t.
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const TOLERANCE = 1e-11;
const MAX_SWEEPS = 2000;

export interface PigSolution {
    goal: number;
    value: number[][][];
    holdThreshold: number[][];
    sweeps: number;
}

function blank(goal: number): number[][][] {
    return Array.from({ length: goal }, () =>
        Array.from({ length: goal }, () => new Array<number>(goal).fill(0.5)),
    );
}

function step(
    value: number[][][],
    goal: number,
): { next: number[][][]; diff: number } {
    const get = (i: number, j: number, t: number): number =>
        i + t >= goal ? 1 : (value[i]?.[j]?.[t] ?? 0);
    const next = blank(goal);
    let diff = 0;
    for (let i = 0; i < goal; i += 1) {
        for (let j = 0; j < goal; j += 1) {
            for (let t = 0; t < goal; t += 1) {
                const hold = i + t >= goal ? 1 : 1 - get(j, i + t, 0);
                let roll = (1 / 6) * (1 - get(j, i, 0));
                for (let r = 2; r <= 6; r += 1) roll += (1 / 6) * get(i, j, t + r);
                const v = Math.max(hold, roll);
                next[i]![j]![t] = v;
                diff = Math.max(diff, Math.abs(v - (value[i]?.[j]?.[t] ?? 0)));
            }
        }
    }
    return { next, diff };
}

function thresholds(value: number[][][], goal: number): number[][] {
    const holdThreshold = Array.from({ length: goal }, () =>
        new Array<number>(goal).fill(-1),
    );
    for (let i = 0; i < goal; i += 1) {
        for (let j = 0; j < goal; j += 1) {
            for (let t = 0; t < goal; t += 1) {
                const hold = i + t >= goal ? 1 : 1 - (value[j]?.[i + t]?.[0] ?? 0);
                let roll = (1 / 6) * (1 - (value[j]?.[i]?.[0] ?? 0));
                for (let r = 2; r <= 6; r += 1) {
                    roll +=
                        (1 / 6) * (i + t + r >= goal ? 1 : (value[i]?.[j]?.[t + r] ?? 0));
                }
                if (hold >= roll - 1e-12) {
                    holdThreshold[i]![j] = t;
                    break;
                }
            }
        }
    }
    return holdThreshold;
}

/** Solve the Pig game equations for one goal. */
export function solvePig(goal: number): PigSolution {
    let value = blank(goal);
    let sweeps = 0;
    for (; sweeps < MAX_SWEEPS; sweeps += 1) {
        const result = step(value, goal);
        value = result.next;
        if (result.diff < TOLERANCE) {
            sweeps += 1;
            break;
        }
    }
    return { goal, value, holdThreshold: thresholds(value, goal), sweeps };
}

function makeCells(
    matrix: number[][],
    states: Map<string, EntityState> = new Map(),
): VisualEntity[] {
    const cells: VisualEntity[] = [];
    for (let row = 0; row < matrix.length; row += 1) {
        const r = matrix[row];
        if (!r) continue;
        for (let col = 0; col < r.length; col += 1) {
            const value = r[col];
            if (value === undefined) continue;
            cells.push({
                id: `cell-${row}-${col}`,
                type: "cell" as const,
                label: value.toFixed(3),
                value,
                state: states.get(`${row},${col}`) ?? "idle",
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
    const task = (input as { goal?: number } | null) ?? {};
    const goal = Math.max(2, Math.min(30, Math.floor(task.goal ?? 20)));
    // shortcut: two players and a single die, upgrade for multi-player or variant rules.
    let value = blank(goal);
    const zero = (): number[][] => value.map((row) => row.map((cell) => cell[0] ?? 0));

    let stepNumber = 0;
    yield {
        stepNumber: stepNumber,
        entities: makeCells(zero()),
        edges: [],
        description: `Pig to ${goal}. Every state starts at 0.5 and value iteration refines it.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { goal },
    };
    stepNumber += 1;

    let sweep = 0;
    for (; sweep < MAX_SWEEPS; sweep += 1) {
        yield {
            stepNumber: stepNumber,
            entities: makeCells(zero()),
            edges: [],
            description: `Sweep ${sweep + 1}: update every state from the previous table.`,
            codeLineNumber: 1,
            layout: "grid",
            meta: { sweep },
        };
        stepNumber += 1;

        if (sweep === 0) {
            const i = 0;
            const j = 0;
            const t = 1;
            const get = (a: number, b: number, c: number): number =>
                a + c >= goal ? 1 : (value[a]?.[b]?.[c] ?? 0);
            const hold = 1 - get(j, i + t, 0);
            yield {
                stepNumber: stepNumber,
                entities: makeCells(zero(), new Map([["0,0", "comparing"]])),
                edges: [],
                description: `At scores (${i}, ${j}) with turn ${t}, holding passes a total of ${i + t}: value ${hold.toFixed(3)}.`,
                codeLineNumber: 2,
                layout: "grid",
                meta: { i, j, t, hold },
            };
            stepNumber += 1;
            let roll = (1 / 6) * (1 - get(j, i, 0));
            for (let r = 2; r <= 6; r += 1) roll += (1 / 6) * get(i, j, t + r);
            yield {
                stepNumber: stepNumber,
                entities: makeCells(zero(), new Map([["0,0", "active"]])),
                edges: [],
                description: `Rolling averages six faces, including the turn-losing 1: value ${roll.toFixed(3)}.`,
                codeLineNumber: 3,
                layout: "grid",
                meta: { i, j, t, roll },
            };
            stepNumber += 1;
            yield {
                stepNumber: stepNumber,
                entities: makeCells(zero(), new Map([["0,0", "sorted"]])),
                edges: [],
                description: `Keep the better option: ${Math.max(hold, roll).toFixed(3)}.`,
                codeLineNumber: 4,
                layout: "grid",
                meta: { i, j, t, best: Math.max(hold, roll) },
            };
            stepNumber += 1;
        }

        const result = step(value, goal);
        value = result.next;
        if (result.diff < TOLERANCE) {
            sweep += 1;
            break;
        }
    }

    const solution: PigSolution = {
        goal,
        value,
        holdThreshold: thresholds(value, goal),
        sweeps: sweep,
    };

    yield {
        stepNumber: stepNumber,
        entities: makeCells(solution.holdThreshold, new Map([["0,0", "sorted"]])),
        edges: [],
        description: `Hold threshold per score pair after ${sweep} sweeps (smaller means hold sooner).`,
        codeLineNumber: 5,
        layout: "grid",
        meta: { sweeps: sweep },
    };
    stepNumber += 1;

    yield {
        stepNumber: stepNumber,
        entities: makeCells(zero(), new Map([["0,0", "sorted"]])),
        edges: [],
        description: `First player wins with probability ${(value[0]?.[0]?.[0] ?? 0).toFixed(4)} in Pig to ${goal}.`,
        codeLineNumber: 6,
        layout: "grid",
        meta: { answer: value[0]?.[0]?.[0] ?? 0, sweeps: sweep },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Each turn in Pig is an optimal-stopping choice: bank the turn total or risk it for more. The value W[i][j][t] summarizes the whole game from the player's point of view, so the decision only compares the value of holding now with the average value of rolling one more die.",
        invariants: [
            "W[i][j][t] is the probability the player to move wins.",
            "W[i][j][t] = 1 whenever i + t already reaches the goal.",
            "Every update keeps values inside the probability interval [0, 1].",
        ],
        correctness:
            "The Bellman optimality equations follow from conditioning on the next die: a 1 hands the turn over, and 2-6 continue with a larger turn total or a banked score. Value iteration converges to the unique fixed point because the equations form a contraction-like stochastic shortest path problem in which holding eventually terminates. At the fixed point the maximizing action is optimal.",
        complexityRationale:
            "There are goal^3 states and each sweep updates all of them with a constant six-face average, so a sweep costs O(goal^3). The number of sweeps depends on the tolerance, and the table uses O(goal^3) space.",
        uses: [
            "Optimal play in the folk game Pig",
            "Teaching value iteration on a two-player stochastic game",
            "A small model of risk-sensitive stopping decisions",
        ],
        references: [
            "Neller and Presser, Optimal Play of the Dice Game Pig (2004)",
            "Bellman, Dynamic Programming (1957)",
        ],
        workedExample:
            "With goal 10, holding at turn total 1 is rarely attractive, but holding becomes optimal as the turn total approaches the goal. The threshold table records the smallest turn total where holding wins out for each score pair.",
    },
    id: "pig-dice-optimal-dp",
    name: "Optimal Pig Dice Strategy",
    category: "dynamic-programming",
    complexity: { time: "O(sweeps·goal³)", space: "O(goal³)" },
    defaultInput: { goal: 20 },
    visualType: "grid",
    run,
    pseudocode: [
        "set up W[i][j][t] <- 0.5 for every score pair and turn total",
        "repeat sweeps until the largest change is below a tolerance",
        "holding wins at once when i + t reaches the goal, else the opponent plays from a higher score",
        "rolling averages the six faces: a 1 passes the turn, 2 to 6 raise the turn total",
        "W[i][j][t] <- max(value of holding, value of rolling)",
        "the policy holds when holding beats rolling; record the smallest such t",
        "answer <- W[0][0][0] and the hold threshold table",
    ],
};

export default module;
