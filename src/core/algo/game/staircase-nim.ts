/**
 * staircase-nim.ts – Staircase Nim (stones shifted downstairs)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Staircase Nim stacks piles as stairs; a move shifts any number of stones
 * from a pile down one step, with stones off pile 1 vanishing. Simply: play
 * Nim on the odd-position piles only. Formally: the value is the xor of
 * piles 1, 3, 5, and the default [2,1,3] xors to 1, so the winning move
 * trims pile 3 from 3 to 2 and hands over xor 0.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(p) over the piles
 *   Space: O(1)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Odd-position piles paint GREEN; even piles stay idle.
 *   - The shifted pile flashes YELLOW with stones moved and target size.
 *   - The landing frame names the zero odd-xor P-position.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Even-position stones are inert buffers, not Nim heaps.
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

function pileCells(piles: number[], hot = -1): VisualEntity[] {
    const maxH = Math.max(...piles, 1);
    const cells: VisualEntity[] = [];
    for (let p = 0; p < piles.length; p += 1) {
        for (let r = 0; r < maxH; r += 1) {
            const full = r < (piles[p] ?? 0);
            cells.push({
                id: `cell-${p}-${r}`,
                type: "cell" as const,
                label: full ? "●" : "",
                value: full ? 1 : 0,
                state: (!full
                    ? "unvisited"
                    : p === hot
                      ? "comparing"
                      : p % 2 === 0
                        ? "sorted"
                        : "idle") as EntityState,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: maxH - 1 - r, col: p },
            });
        }
    }
    return cells;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { piles?: number[] } | null) ?? {};
    const raw = Array.isArray(task.piles) ? task.piles : [2, 1, 3];
    const piles = raw
        .slice(0, 5)
        .map((v) => (typeof v === "number" && v > 0 ? Math.min(9, Math.floor(v)) : 0));
    while (piles.length < 3) piles.push(0);
    let step = 0;
    const x = piles.filter((_, i) => i % 2 === 0).reduce((a, b) => a ^ b, 0);
    yield {
        stepNumber: step,
        entities: pileCells(piles),
        edges: [],
        description: `Staircase Nim [${piles.join(", ")}] – xor of odd-position piles = ${x}.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { piles, xor: x },
    };
    step += 1;
    if (x === 0) {
        yield {
            stepNumber: step,
            entities: pileCells(piles),
            edges: [],
            description: "Xor is 0 – a P-position, losing for the player to move.",
            codeLineNumber: 1,
            layout: "grid",
            meta: { piles, winning: false },
        };
        step += 1;
        yield {
            stepNumber: step,
            entities: pileCells(piles),
            edges: [],
            description: `Staircase Nim [${piles.join(", ")}] is losing for the player to move.`,
            codeLineNumber: 2,
            layout: "grid",
            meta: { piles, winning: false },
        };
        return;
    }
    let chosen = -1;
    let target = 0;
    for (let i = 0; i < piles.length; i += 2) {
        const t = (piles[i] ?? 0) ^ x;
        if (t < (piles[i] ?? 0)) {
            chosen = i;
            target = t;
            break;
        }
    }
    yield {
        stepNumber: step,
        entities: pileCells(piles, chosen),
        edges: [],
        description: `Search finds odd pile ${chosen + 1}: ${piles[chosen] ?? 0} ⊕ ${x} = ${target} < ${piles[chosen] ?? 0}.`,
        codeLineNumber: 1,
        layout: "grid",
        meta: { piles: [...piles], xor: x, chosen, target },
    };
    step += 1;
    yield {
        stepNumber: step,
        entities: pileCells(piles, chosen),
        edges: [],
        description: `Winning Staircase move: shift ${(piles[chosen] ?? 0) - target} stone${(piles[chosen] ?? 0) - target > 1 ? "s" : ""} from odd pile ${chosen + 1} down (pile ${chosen + 1}: ${piles[chosen] ?? 0} -> ${target}).`,
        codeLineNumber: 2,
        layout: "grid",
        meta: { piles: [...piles], xor: x, chosen, target, winning: true },
    };
    step += 1;
    const after = [...piles];
    after[chosen] = target;
    if (chosen > 0) after[chosen - 1] = (after[chosen - 1] ?? 0) + ((piles[chosen] ?? 0) - target);
    const x2 = after.filter((_, i) => i % 2 === 0).reduce((a, b) => a ^ b, 0);
    yield {
        stepNumber: step,
        entities: pileCells(after),
        edges: [],
        description: `After the shift piles [${after.join(", ")}] – odd-position xor = ${x2}, a P-position.`,
        codeLineNumber: 3,
        layout: "grid",
        meta: { piles: [...after], xor: x2, winning: true },
    };
    step += 1;
    yield {
        stepNumber: step,
        entities: pileCells(after),
        edges: [],
        description: `First player wins Staircase Nim [${piles.join(", ")}] by shifting pile ${chosen + 1} to ${target}.`,
        codeLineNumber: 4,
        layout: "grid",
        meta: { piles: [...after], xor: x2, chosen, target, winning: true },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Staircase Nim arranges piles as stairs and a move shifts stones from one stair down to the next, with stones falling off the bottom stair disappearing. The surprising result is that only the odd-numbered stairs matter: the game is ordinary Nim on those piles.",
        invariants: [
            "Only piles in odd positions contribute to the game value.",
            "The value is the xor of the odd-position pile sizes.",
            "Moving stones from an even stair to an odd stair can be answered by moving them down again.",
        ],
        correctness:
            "Stones on even stairs are irrelevant because any move from an even to an odd stair can be mirrored by the opponent moving those same stones to the next even stair, restoring the odd-pile xor. Moves from odd to even stairs reduce an odd pile exactly like a Nim move. Therefore the odd piles form an equivalent Nim game and the xor rule decides the winner.",
        complexityRationale:
            "Scanning p piles to xor the odd positions and find a reducible one costs O(p) time with O(1) extra space.",
        uses: [
            "A Nim variant demonstrating position-parity invariants",
            "Teaching how dominated moves can be ignored",
            "A small solved game for strategy discussions",
        ],
        references: [
            "Berlekamp, Conway, and Guy, Winning Ways for Your Mathematical Plays",
            "Conway, On Numbers and Games",
        ],
        workedExample:
            "Piles [2,1,3] use only stairs 1 and 3, whose xor is 2 xor 3 = 1. Since pile 3 can be reduced to 3 xor 1 = 2, shift one stone down to make piles [2,1,2]. The odd-position xor is now 2 xor 2 = 0, a losing position for the opponent.",
    },
    id: "staircase-nim",
    name: "Staircase Nim",
    category: "game",
    complexity: { time: "O(p)", space: "O(1)" },
    defaultInput: { piles: [2, 1, 3] },
    visualType: "grid",
    run,
    pseudocode: [
        "stack piles [p0, p1, …] as stairs and xor the odd-position piles; xor = 0 is a losing P-position",
        "else find odd pile i with (pile[i] ⊕ xor) < pile[i]",
        "shift stones from pile i down one step to reach target size",
        "show the resulting piles with zero odd-position xor",
        "winner empties odd piles first and wins the staircase",
    ],
};

export default module;
