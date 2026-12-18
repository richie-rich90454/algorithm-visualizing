/**
 * euclids-game.ts – Euclid's Game (subtract multiples)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Euclid's Game starts from a pair (a,b); a move subtracts a positive
 * multiple of the smaller from the larger, and the player reaching zero
 * wins. Simply: with quotient 2 or more you control the game, otherwise you
 * are forced. Formally: position (a,b) with a >= b wins if floor(a/b) >= 2
 * or the forced reply loses; the default (12,7) wins along the computed
 * line to (0,1).
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(log min(a,b)) Euclid steps
 *   Space: O(log min(a,b)) recursion
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The pair shows as two cells; the active pair flashes YELLOW.
 *   - Each frame names the quotient, the multiple taken, and the next pair.
 *   - The terminal (x,0) frame names the winner.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Quotient >= 2 is an immediate winning signal.
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

function euclidWin(a: number, b: number): boolean {
    const memo = new Map<string, boolean>();
    const win = (p: number, q: number): boolean => {
        if (q === 0) return false;
        const k = `${p},${q}`;
        const hit = memo.get(k);
        if (hit !== undefined) return hit;
        const quo = Math.floor(p / q);
        const rem = p % q;
        // ponytail: closed-form shortcut – quotient >= 2 is an immediate win.
        const res = quo >= 2 || !win(q, rem);
        memo.set(k, res);
        return res;
    };
    return win(Math.max(a, b), Math.min(a, b));
}

function pairCells(a: number, b: number, hot: boolean): VisualEntity[] {
    return [a, b].map((v, i) => ({
        id: `cell-${i}`,
        type: "cell" as const,
        label: String(v),
        value: v,
        state: (hot ? "comparing" : "sorted") as EntityState,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { row: 0, col: i },
    }));
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { a?: number; b?: number } | null) ?? {};
    const a = typeof task.a === "number" && task.a >= 0 ? Math.min(99, Math.floor(task.a)) : 12;
    const b = typeof task.b === "number" && task.b >= 0 ? Math.min(99, Math.floor(task.b)) : 7;
    let x = Math.max(a, b);
    let y = Math.min(a, b);
    let step = 0;
    yield {
        stepNumber: step,
        entities: pairCells(x, y, false),
        edges: [],
        description: `Euclid position (${x}, ${y}) with quotient ${y === 0 ? "–" : Math.floor(x / y)} – player to move ${euclidWin(x, y) ? "wins" : "loses"} with perfect play.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { a: x, b: y, winning: euclidWin(x, y) },
    };
    step += 1;
    yield {
        stepNumber: step,
        entities: pairCells(x, y, false),
        edges: [],
        description:
            y === 0
                ? `(${x}, 0) is already terminal; the player to move has no move.`
                : `Quotient floor(${x}/${y}) = ${Math.floor(x / y)}; when it is at least 2 the player to move controls the game.`,
        codeLineNumber: 1,
        layout: "grid",
        meta: { a: x, b: y, winning: euclidWin(x, y) },
    };
    step += 1;
    let mover = "First";
    while (y !== 0 && step < 60) {
        const quo = Math.floor(x / y);
        const rem = x % y;
        // Winning choice: jump (when quo >= 2) or the reply that loses; else forced.
        let k = 1;
        if (quo >= 2) {
            for (let t = 1; t <= quo; t += 1) {
                if (!euclidWin(x - t * y, y)) {
                    k = t;
                    break;
                }
                if (t === quo) k = quo;
            }
            if (k === 1 && euclidWin(x - quo * y, y) && quo > 1) k = 1;
        }
        if (quo < 2) k = 1;
        const nx = x - k * y;
        yield {
            stepNumber: step,
            entities: pairCells(x, y, true),
            edges: [],
            description:
                quo >= 2
                    ? `${mover} faces quotient ${quo} >= 2: choosing k among 1..${quo} controls the game, and plays k=${k}.`
                    : `${mover} faces quotient ${quo} = 1: only the forced reply k=1 is legal.`,
            codeLineNumber: quo >= 2 ? 2 : 3,
            layout: "grid",
            meta: { a: x, b: y, k, quo, rem, next: [y, nx], mover },
        };
        step += 1;
        const px = Math.max(y, nx);
        const py = Math.min(y, nx);
        yield {
            stepNumber: step,
            entities: pairCells(px, py, true),
            edges: [],
            description: `Move to (${y}, ${nx}) and swap to (${px}, ${py}) so the larger value comes first.`,
            codeLineNumber: 4,
            layout: "grid",
            meta: { a: px, b: py, k, quo, rem, next: [y, nx], mover },
        };
        step += 1;
        x = y;
        y = nx;
        if (x < y) {
            const t = x;
            x = y;
            y = t;
        }
        mover = mover === "First" ? "Second" : "First";
    }
    yield {
        stepNumber: step,
        entities: pairCells(x, y, false),
        edges: [],
        description: `Reached Euclid (${x}, ${y}) – ${mover} has no move and loses, so ${mover === "First" ? "Second" : "First"} wins the pair.`,
        codeLineNumber: 5,
        layout: "grid",
        meta: { a: x, b: y, winner: mover === "First" ? "Second" : "First", terminal: true },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Euclid's Game starts with a pair of positive numbers. A move subtracts a positive multiple of the smaller from the larger, and reaching zero wins. The key observation is that when the quotient is at least two the player to move controls the outcome, because they can choose how many multiples to subtract.",
        invariants: [
            "The larger number is always kept first after each move.",
            "A position with quotient at least two is winning for the player to move.",
            "When the quotient is one the move is forced and control passes deterministically.",
        ],
        correctness:
            "Let the position be (a,b) with a at least b. If the quotient is at least two, the player can subtract enough to leave a position whose forced reply hands back a winning position, so the move wins. If the quotient is one, only one subtraction is legal and the outcome is exactly the outcome of the resulting position, giving a recursive classification that terminates because the numbers shrink as in Euclid's gcd algorithm.",
        complexityRationale:
            "Each move reduces the pair exactly as the Euclidean algorithm does, so there are O(log min(a,b)) steps and the recursion uses the same order of stack space.",
        uses: [
            "A bridge between the Euclidean algorithm and game theory",
            "Teaching forced moves and quotient-based winning conditions",
            "A small perfect-information game for recursion practice",
        ],
        references: [
            "Cole and Davie, A Game Based on the Euclidean Algorithm (1969)",
            "Berlekamp, Conway, and Guy, Winning Ways for Your Mathematical Plays",
        ],
        workedExample:
            "From (12,7) the quotient is 1, so subtract 7 once to reach (7,5). Again the quotient is 1, giving (5,2). Now the quotient is 2, so the player to move can subtract twice to reach (1,0) and wins. The starting position (12,7) is therefore winning.",
    },
    id: "euclids-game",
    name: "Euclid's Game",
    category: "game",
    complexity: { time: "O(log min(a,b))", space: "O(log min(a,b))" },
    defaultInput: { a: 12, b: 7 },
    visualType: "grid",
    run,
    pseudocode: [
        "order Euclid position (a, b) so a ≥ b with subtraction moves",
        "if floor(a/b) ≥ 2: winning, the player controls the forced reply",
        "else only one legal multiple exists, play forced subtract 1 × b",
        "move to (b, a - k×b) and swap to keep the larger value first",
        "repeat quotient and remainder steps until (x, 0) is reached",
        "winner is the player not to move from (x, 0); other wins",
    ],
};

export default module;
