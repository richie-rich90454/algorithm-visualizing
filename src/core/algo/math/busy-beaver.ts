/**
 * busy-beaver.ts - Busy Beaver Search
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The busy beaver function BB(n) is the largest number of ones a halting
 * n-state, two-symbol Turing machine can leave on a blank tape, starting in
 * state 0. It grows faster than any computable function, so it is uncomputable
 * in general: you cannot decide which machines halt. For tiny n it is still
 * possible to enumerate every rule table and simulate each machine under a
 * step budget. This module does exactly that for n at most 2, keeping the
 * halting machine with the most ones as the champion. For n = 2 the champion
 * leaves four ones, the known value of BB(2).
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O((4(n+1))^(2n) * maxSteps) - every machine, simulated to a cap
 *   Space: O(maxSteps) for the tape plus O(1) for the champion
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One bar per tape cell of the current champion, ordered by position.
 *   - The read/write head cell is YELLOW (comparing); ones are GREEN (sorted).
 *   - meta carries the machines checked, how many halted, and the champion.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Deterministic enumeration order and deterministic tie-breaking.
 *   - Terminates: the enumeration is finite and every simulation is capped.
 *   - The step cap makes the search a lower bound when a champion is truncated.
 */

import type { AlgorithmModule, VisualEntity, VisualFrame } from "@/types";

interface Rule {
    write: number;
    move: number;
    next: number;
}

type Machine = Rule[];

interface BeaverInput {
    states?: number;
    maxSteps?: number;
}

function clampInt(value: unknown, fallback: number, min: number, max: number): number {
    const n = typeof value === "number" && Number.isFinite(value) ? Math.trunc(value) : fallback;
    return Math.max(min, Math.min(max, n));
}

/** Decode an enumeration index into a rule table (index = state * 2 + symbol). */
function decode(index: number, states: number): Machine {
    const options = 2 * 2 * (states + 1);
    const machine: Machine = [];
    let code = index;
    for (let i = 0; i < states * 2; i += 1) {
        const digit = code % options;
        code = Math.floor(code / options);
        const write = digit % 2;
        const rest = Math.floor(digit / 2);
        const move = rest % 2 === 0 ? -1 : 1;
        const next = Math.floor(rest / 2);
        machine.push({ write, move, next });
    }
    return machine;
}

function simulate(
    machine: Machine,
    states: number,
    maxSteps: number,
): { halted: boolean; ones: number; steps: number; tape: Map<number, number>; head: number } {
    const tape = new Map<number, number>();
    let head = 0;
    let state = 0;
    let ones = 0;
    for (let step = 0; step < maxSteps; step += 1) {
        if (state === states) return { halted: true, ones, steps: step, tape, head };
        const symbol = tape.get(head) ?? 0;
        const rule = machine[state * 2 + symbol] as Rule;
        if (symbol === 0 && rule.write === 1) ones += 1;
        if (symbol === 1 && rule.write === 0) ones -= 1;
        if (rule.write === 1) tape.set(head, 1);
        else tape.delete(head);
        head += rule.move;
        state = rule.next;
    }
    return { halted: state === states, ones, steps: maxSteps, tape, head };
}

function ruleText(machine: Machine): string[] {
    return machine.map(
        (rule, i) =>
            `${Math.floor(i / 2)}/${i % 2}->w${rule.write}${rule.move < 0 ? "L" : "R"}q${rule.next}`,
    );
}

function tapeBars(tape: Map<number, number>, head: number): VisualEntity[] {
    let lo = Math.min(0, head);
    let hi = Math.max(0, head);
    for (const position of tape.keys()) {
        lo = Math.min(lo, position);
        hi = Math.max(hi, position);
    }
    const bars: VisualEntity[] = [];
    for (let position = lo; position <= hi; position += 1) {
        const value = tape.get(position) ?? 0;
        bars.push({
            id: `tape-${position - lo}`,
            type: "bar",
            label: `${position}:${value}`,
            value,
            state: position === head ? "comparing" : value === 1 ? "sorted" : "idle",
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { position, head: position === head },
        });
    }
    return bars;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as BeaverInput | null) ?? {};
    const states = clampInt(task.states, 2, 1, 2);
    const maxSteps = clampInt(task.maxSteps, 32, 8, 200);
    const total = Math.pow(4 * (states + 1), states * 2);

    let step = 0;
    let machinesChecked = 0;
    let halted = 0;
    let championOnes = -1;
    let championIndex = -1;
    let championSteps = 0;
    let championRules: string[] = [];
    let championTape = new Map<number, number>();
    let championHead = 0;

    const frame = (
        line: number,
        description: string,
        extra: Record<string, number | string | boolean | string[]> = {},
    ): VisualFrame => ({
        stepNumber: step++,
        entities: tapeBars(championTape, championHead),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "array",
        meta: {
            states,
            maxSteps,
            totalMachines: total,
            machinesChecked,
            halted,
            championOnes,
            championIndex,
            championSteps,
            championRules,
            ...extra,
        },
    });

    yield frame(0, `Blank tape, ${states}-state machine: enumerate all ${total} rule tables.`);

    yield frame(
        1,
        `Enumerate every rule table of ${states * 2} entries; each entry writes, moves, and picks the next state.`,
    );

    for (let index = 0; index < total; index += 1) {
        const machine = decode(index, states);
        const result = simulate(machine, states, maxSteps);
        machinesChecked += 1;
        if (!result.halted) continue;
        halted += 1;
        const better =
            result.ones > championOnes ||
            (result.ones === championOnes && result.steps < championSteps);
        if (!better) continue;
        championOnes = result.ones;
        championIndex = index;
        championSteps = result.steps;
        championRules = ruleText(machine);
        championTape = result.tape;
        championHead = result.head;
        yield frame(2, `Machine ${index} halted after ${result.steps} step(s).`, {
            machine: index,
        });
        yield frame(3, `It leaves ${result.ones} one(s) on the tape.`, {
            machine: index,
            ones: result.ones,
        });
        yield frame(4, `New champion: machine ${index} with ${result.ones} one(s).`, {
            machine: index,
        });
    }

    yield frame(
        5,
        `Tried all ${machinesChecked} machines; ${halted} halted within the step budget.`,
    );

    yield frame(
        6,
        `Done: BB(${states}) is at least ${championOnes}, reached by machine ${championIndex}.`,
        {
            done: true,
            championOnes,
            championSteps,
        },
    );
}

const module: AlgorithmModule = {
    id: "busy-beaver",
    name: "Busy Beaver Search",
    category: "math",
    complexity: { time: "O((4(n+1))^(2n) * maxSteps)", space: "O(maxSteps)" },
    defaultInput: { states: 2, maxSteps: 32 },
    visualType: "array",
    run,
    pseudocode: [
        "start: fix n states, two symbols, and an all-zero tape",
        "enumerate every rule table (write, move, next) for n states",
        "simulate each machine from state 0 until it halts or hits the step limit",
        "if it halted, count the ones left on the tape",
        "keep the machine with the most ones as the champion",
        "repeat until every machine in the enumeration has been tried",
        "done: report the champion's one count and the machines that halted",
    ],
    education: {
        intuition:
            "Give a Turing machine a blank tape and let it run. Some machines halt with a few ones written; most loop forever or run off into the distance. The busy beaver number is the record for the best halting machine. Searching for it means trying every rule table and keeping the best tape, which is exactly why the function is uncomputable in general: you cannot tell in advance which machines halt.",
        invariants: [
            "Every enumerated machine is simulated from the same blank tape and state 0.",
            "A machine's ones count is taken from its tape only after it halts.",
            "The champion's ones count never decreases during the search.",
        ],
        correctness:
            "The enumeration visits every combination of write, move, and next-state entries exactly once, so no n-state machine is missed. Each halted machine is scored by the ones on its final tape, and the champion is updated only when a score is strictly larger (or equal with fewer steps). Provided the step cap is long enough for every halting machine, the champion's score is exactly BB(n). For n = 2 the champion leaves four ones, matching the known value BB(2) = 4.",
        complexityRationale:
            "There are (2 writes * 2 moves * (n+1) next states)^(2n) = (4(n+1))^(2n) rule tables, and each is simulated for at most the step budget, so the total work is the product. The tape grows by at most one cell per step, so a simulation needs O(maxSteps) space, and only the champion is retained.",
        uses: [
            "Teaching uncomputability with a concrete, runnable example",
            "Benchmarking interpreters and tape representations",
            "Recreational mathematics: the known values BB(1..5) are 1, 4, 6, 13, 4098",
        ],
        references: [
            "Radó, On non-computable functions, Bell System Technical Journal, 1962",
            "Aaronson, The Busy Beaver Frontier, ACM SIGACT News, 2020",
            "Brady, The determination of the value of Rado's noncomputable function Sigma(k) for four states, Mathematics of Computation, 1983",
        ],
        workedExample:
            "For two states the four entries are state 0 on 0, state 0 on 1, state 1 on 0, and state 1 on 1. The champion rule table writes 1 and moves right from state 0, keeps writing 1 while bouncing between states, and halts after six steps with the tape 11110, four ones. No other halting two-state machine leaves more.",
    },
};

export default module;
