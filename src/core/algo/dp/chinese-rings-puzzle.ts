/**
 * chinese-rings-puzzle.ts - Chinese Rings (Baguenaudier)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * n rings hang on a bar. Ring 1 may always be taken off or put on. Ring k may
 * be changed only when ring k-1 is on and every ring before k-1 is off. The
 * fewest moves M(n) that free all n rings satisfy
 *
 *   M(0) = 0,  M(1) = 1,  M(k) = M(k-1) + 2 M(k-2) + 1
 *
 * because freeing k rings means freeing the top k-2, flipping ring k, putting
 * those k-2 rings back, and finally freeing the remaining k-1 rings.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(2^n) for the generated move sequence
 *   Space: O(2^n) for the move log and ring states
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Each ring is a cell labeled on or off.
 *   - A ring that is on is BLUE (active); a ring that is off is grey (idle).
 *   - The ring just toggled is YELLOW (comparing).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - M(n) = floor(2^(n+1) / 3): 1, 2, 5, 10, 21, 42, ...
 *   - Every generated move is legal, and the final state has every ring off.
 *   - The recurrence also counts the moves in Gray-code order of the states.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface MoveLog {
    ring: number;
    line: number;
}

function makeRings(on: boolean[], focus = -1): VisualEntity[] {
    return on.map((state, index) => {
        const visual: EntityState = index === focus ? "comparing" : state ? "active" : "idle";
        return {
            id: `ring-${index}`,
            type: "cell" as const,
            label: state ? "on" : "off",
            value: state ? 1 : 0,
            state: visual,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { index, on: state },
        };
    });
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { rings?: number } | null) ?? {};
    const n =
        Number.isInteger(task.rings) && (task.rings ?? 0) >= 1 && (task.rings ?? 0) <= 10
            ? (task.rings as number)
            : 4;

    const moves = new Array<number>(n + 1).fill(0);
    moves[1] = 1;
    for (let k = 2; k <= n; k += 1) {
        moves[k] = (moves[k - 1] ?? 0) + 2 * (moves[k - 2] ?? 0) + 1;
    }

    const on = new Array<boolean>(n).fill(true);
    const log: MoveLog[] = [];
    const toggle = (index: number, line: number): void => {
        on[index] = !on[index];
        log.push({ ring: index, line });
    };
    function free(k: number, line: number): void {
        if (k <= 0) return;
        if (k === 1) {
            toggle(0, line);
            return;
        }
        free(k - 2, 4);
        toggle(k - 1, line);
        restore(k - 2, 5);
        free(k - 1, 6);
    }
    function restore(k: number, line: number): void {
        if (k <= 0) return;
        if (k === 1) {
            toggle(0, line);
            return;
        }
        restore(k - 1, line);
        free(k - 2, line);
        toggle(k - 1, line);
        restore(k - 2, line);
    }
    free(n, 5);
    const generated = log.length;

    let step = 0;
    const allOn = new Array<boolean>(n).fill(true);

    yield {
        stepNumber: step,
        entities: makeRings(allOn),
        edges: [],
        description: `Start with ${n} rings on the bar and aim for all off.`,
        codeLineNumber: 0,
        layout: "array",
        meta: { n, generated },
    };
    step += 1;
    yield {
        stepNumber: step,
        entities: makeRings(allOn),
        edges: [],
        description: "Base cases: M(0) = 0 and M(1) = 1.",
        codeLineNumber: 1,
        layout: "array",
        meta: { n, m0: 0, m1: 1 },
    };
    step += 1;
    for (let k = 2; k <= n; k += 1) {
        yield {
            stepNumber: step,
            entities: makeRings(allOn),
            edges: [],
            description: `Consider freeing ${k} rings.`,
            codeLineNumber: 2,
            layout: "array",
            meta: { n, k },
        };
        step += 1;
        yield {
            stepNumber: step,
            entities: makeRings(allOn),
            edges: [],
            description: `M(${k}) = ${moves[k - 1] ?? 0} + 2*${moves[k - 2] ?? 0} + 1 = ${
                moves[k] ?? 0
            }.`,
            codeLineNumber: 3,
            layout: "array",
            meta: { n, k, moves: moves[k] ?? 0 },
        };
        step += 1;
    }

    on.fill(true);
    const phaseLines: Array<[number, string]> = [
        [4, "Phase 1: free the top n-2 rings."],
        [5, "Phase 2: flip ring n-1, then put the top rings back."],
        [6, "Phase 3: free the remaining n-1 rings."],
    ];
    for (const [line, text] of phaseLines) {
        yield {
            stepNumber: step,
            entities: makeRings(allOn),
            edges: [],
            description: text,
            codeLineNumber: line,
            layout: "array",
            meta: { n },
        };
        step += 1;
    }

    const replay = new Array<boolean>(n).fill(true);
    for (const move of log) {
        replay[move.ring] = !replay[move.ring];
        yield {
            stepNumber: step,
            entities: makeRings(replay, move.ring),
            edges: [],
            description: `Toggle ring ${move.ring + 1}: it is now ${
                replay[move.ring] ? "on" : "off"
            }.`,
            codeLineNumber: move.line,
            layout: "array",
            meta: { n, ring: move.ring },
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: makeRings(new Array<boolean>(n).fill(false)),
        edges: [],
        description: `Done: ${generated} moves free all ${n} rings (M(${n}) = ${moves[n] ?? 0}).`,
        codeLineNumber: 7,
        layout: "array",
        meta: { n, moves: moves[n] ?? 0, generated },
    };
}

const module: AlgorithmModule = {
    id: "chinese-rings-puzzle",
    name: "Chinese Rings (Baguenaudier)",
    category: "dynamic-programming",
    complexity: { time: "O(2^n)", space: "O(2^n)" },
    defaultInput: { rings: 4 },
    visualType: "array",
    run,
    pseudocode: [
        "set up n rings, all on, aiming for all off",
        "M(0) <- 0 and M(1) <- 1",
        "for k from 2 to n",
        "M(k) <- M(k-1) + 2 M(k-2) + 1",
        "free the top k-2 rings first",
        "toggle ring k, then put the k-2 rings back",
        "free the remaining k-1 rings",
        "done: M(n) moves leave every ring off",
    ],
    education: {
        intuition:
            "Ring k is locked until ring k-1 is on and everything before it is off. That single legal configuration is the key: to change ring k you must first arrange the smaller rings into exactly one pattern, change the ring, and then undo that pattern. Each stage therefore costs two copies of a smaller problem plus one flip, which is the recurrence.",
        invariants: [
            "A move toggles exactly one ring and is legal at that moment.",
            "After each generated move the ring state is reachable from all-on.",
            "M(k) stays equal to the length of the generated move sequence for k rings.",
        ],
        correctness:
            "The recurrence follows from the legal-move rule. To free k rings, ring k cannot move until the first k-2 rings are off and ring k-1 is on. Freeing the first k-2 rings costs M(k-2) moves, the flip costs one, restoring them costs M(k-2) again, and then the remaining k-1 rings are freed in M(k-1) moves. The recursive generator performs exactly those phases, and an induction on k shows that it ends with every ring off in M(k) legal moves. No shorter solution exists because any solution must pass through that same locked configuration.",
        complexityRationale:
            "M(n) grows like 2^(n+1)/3, so the generated move sequence and its log are exponential in n. The DP table itself is O(n), but the visualization replays every move, which dominates at O(2^n) time and space.",
        uses: [
            "A classic mechanical puzzle and Gray-code exercise",
            "Teaching recursive decomposition and locked-state reasoning",
            "A model for the Tower of Hanoi style recurrences",
        ],
        references: [
            "Lucas, Récréations Mathématiques, 1891",
            "OEIS A000975, the Jacobsthal numbers floor(2^(n+1)/3)",
            "Ball and Coxeter, Mathematical Recreations and Essays",
        ],
        workedExample:
            "For 3 rings, M(3) = M(2) + 2 M(1) + 1 = 2 + 2 + 1 = 5. The moves toggle rings 1, 3, 1, 2, 1 in order, and the bar ends empty.",
    },
};

export default module;
