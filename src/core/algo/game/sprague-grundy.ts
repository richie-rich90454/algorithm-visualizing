/**
 * sprague-grundy.ts – Sprague-Grundy Theorem (Grundy numbers)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The Sprague-Grundy theorem generalizes Nim to all impartial games. Every
 * game position gets a Grundy number g: the mex (minimum excluded) of the
 * Grundy numbers of all reachable positions. A position is a win iff g ≠ 0.
 * The Grundy number of a disjoint sum of games is the XOR of their individual
 * Grundy numbers.
 *
 * This visualization computes Grundy numbers for the classic "subtraction
 * game" (remove 1, 2, or 3 tokens; last token wins) up to n tokens.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n · moves)
 *   Space: O(n)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Each token count is a cell showing its Grundy number.
 *   - Cells with Grundy 0 (losing) are RED (swapped).
 *   - Winning counts are GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - mex + XOR = the entire theory of impartial games.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/**
 * Build a row of cells showing Grundy numbers for each token count.
 *
 * @param grundy The Grundy number per count.
 * @param active The count being computed (or -1).
 * @returns Cell entities in a single row.
 */
function makeCells(grundy: number[], active = -1): VisualEntity[] {
    return grundy.map((value, index) => ({
        id: `cell-${index}`,
        type: "cell" as const,
        label: String(value),
        value,
        state:
            index === active ? "comparing" : ((value === 0 ? "swapped" : "sorted") as EntityState),
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { row: 0, col: index },
    }));
}

/**
 * The Sprague-Grundy generator.
 *
 * @param input `{ maxTokens }` – compute Grundy numbers up to this count.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { maxTokens?: number } | null) ?? {};
    const maxTokens = Math.max(
        0,
        Math.min(200, Math.floor(typeof task.maxTokens === "number" ? task.maxTokens : 20)),
    );
    const moves = [1, 2, 3]; // remove 1, 2, or 3 tokens

    let step = 0;
    const grundy = new Array<number>(maxTokens + 1).fill(0);

    // Frame 0: all zero.
    yield {
        stepNumber: step,
        entities: makeCells(grundy),
        edges: [],
        description: `Sprague-Grundy subtraction game removing moves {${moves.join(", ")}} up to heap ${maxTokens}.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { maxTokens, moves: [...moves], heap: maxTokens },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeCells(grundy, 0),
        edges: [],
        description: "Initialize G(0) = 0: the empty heap has no moves, so it is losing.",
        codeLineNumber: 1,
        layout: "grid",
        meta: { maxTokens, moves: [...moves], heap: 0, grundy: 0 },
    };
    step += 1;

    // Compute Grundy numbers bottom-up.
    for (let tokens = 1; tokens <= maxTokens; tokens += 1) {
        const reachable = new Set<number>();
        for (const move of moves) {
            if (tokens - move >= 0) {
                reachable.add(grundy[tokens - move] ?? 0);
            }
        }

        if (tokens === 1) {
            yield {
                stepNumber: step,
                entities: makeCells(grundy, tokens),
                edges: [],
                description: `Heap 1: removing ${moves.join(" or ")} reaches Grundy {${[...reachable].join(", ")}}.`,
                codeLineNumber: 2,
                layout: "grid",
                meta: { tokens, reachable: [...reachable], grundy: 0 },
            };
            step += 1;
        }

        // mex: the smallest non-negative integer not in the reachable set.
        let mex = 0;
        while (reachable.has(mex)) {
            mex += 1;
        }
        grundy[tokens] = mex;

        yield {
            stepNumber: step,
            entities: makeCells(grundy, tokens),
            edges: [],
            description: `Heap ${tokens}: reachable Grundy {${[...reachable].join(", ")}} from moves {${moves.join(", ")}} gives G(${tokens}) = ${mex}.`,
            codeLineNumber: 3,
            layout: "grid",
            meta: { tokens, reachable: [...reachable], mex, grundy: mex },
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: makeCells(grundy),
        edges: [],
        description:
            "Mark every Grundy-0 count as a losing P-position (red) and the rest as winning (green).",
        codeLineNumber: 4,
        layout: "grid",
        meta: {
            maxTokens,
            grundy: [...grundy],
            losing: grundy.map((g, i) => (g === 0 ? i : -1)).filter((i) => i >= 0),
        },
    };
    step += 1;

    yield {
        stepNumber: step,
        entities: makeCells(grundy),
        edges: [],
        description: `Grundy table to heap ${maxTokens} complete – G(${maxTokens}) = ${grundy[maxTokens]} so ${(grundy[maxTokens] ?? 0) !== 0 ? "first" : "second"} player wins heap ${maxTokens}.`,
        codeLineNumber: 5,
        layout: "grid",
        meta: {
            maxTokens,
            grundy: [...grundy],
            value: grundy[maxTokens],
            winner: (grundy[maxTokens] ?? 0) !== 0 ? "first" : "second",
        },
    };
}

/** The Sprague-Grundy module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "The Sprague-Grundy theorem says every impartial game position is equivalent to a Nim heap of a certain size called its Grundy number. The number is the mex, the smallest nonnegative value not present, of the Grundy numbers of all reachable positions. A position is losing exactly when its Grundy number is zero.",
        invariants: [
            "G of a terminal position is zero.",
            "G of a position is the mex of the Grundy values of its options.",
            "The Grundy value of a sum of independent games is the xor of their values.",
        ],
        correctness:
            "The mex rule is exactly the definition that makes a position equivalent to a Nim heap of that size, because its options reach every smaller Grundy value and no option reaches the value itself. By induction on finite game depth the assigned numbers are correct, and xor combines independent components by the Sprague-Grundy theorem.",
        complexityRationale:
            "Computing Grundy values up to n for m possible moves examines O(n*m) options with constant-time lookups, using O(n) storage for the table.",
        uses: [
            "Solving all finite impartial games by reduction to Nim",
            "Analyzing subtraction and take-away games",
            "Computing winning moves in game engines",
        ],
        references: [
            "Sprague, Uber mathematische Kampfspiele (1935)",
            "Grundy, Mathematics and Games (1939)",
        ],
        workedExample:
            "In the subtraction game where a move removes 1, 2, or 3 tokens, G(0)=0 and each later value is the mex of the previous three: the sequence 0,1,2,3,0,1,2,3 repeats with period 4. For 20 tokens G(20)=0, so the first player to move loses.",
    },
    id: "sprague-grundy",
    name: "Sprague-Grundy",
    category: "game",
    complexity: { time: "O(n·moves)", space: "O(n)" },
    // The subtraction game up to 20 tokens.
    defaultInput: { maxTokens: 20 },
    visualType: "grid",
    run,
    pseudocode: [
        "set up subtraction game removing 1, 2, or 3 tokens per move",
        "initialize G(0) ← 0 for the empty heap as losing",
        "for n ← 1 to max: collect reachable Grundy values G(n-moves)",
        "set G(n) ← mex of reachable values, the smallest missing number",
        "mark G(n) = 0 as losing P-positions, others as winning",
        "winner is first player from n unless G(n) = 0, then second wins",
    ],
};

export default module;
