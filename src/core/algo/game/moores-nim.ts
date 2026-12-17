/**
 * moores-nim.ts – Moore's Nim_k (remove from at most k piles)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Moore's Nim_k lets a move remove stones from at most k piles. Simply: make
 * every binary digit sum a multiple of k+1. Formally: a position is a
 * P-position iff every binary column sums to 0 mod (k+1), and the demo finds
 * the winning take by brute force on the tiny default, verified in code
 * rather than hardcoded.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(m^p) brute-force search on the tiny demo
 *   Space: O(p) piles
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Piles show as stone columns; touched piles flash YELLOW.
 *   - Each frame names the digit sums mod (k+1) and the piles taken from.
 *   - The resulting zero-sum piles show the P-position handed over.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - k = 1 recovers normal Nim; larger k widens the winning takes.
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

function bitSums(piles: number[], mod: number): number[] {
    const sums = [0, 0, 0, 0];
    for (const p of piles) {
        for (let b = 0; b < 4; b += 1) {
            if ((p >> b) & 1) sums[b] = ((sums[b] ?? 0) + 1) % mod;
        }
    }
    return sums;
}

function pileCells(piles: number[], hot: Set<number> = new Set()): VisualEntity[] {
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
                state: (!full ? "unvisited" : hot.has(p) ? "comparing" : "sorted") as EntityState,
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
    const task = (input as { piles?: number[]; k?: number } | null) ?? {};
    const raw = Array.isArray(task.piles) ? task.piles : [3, 4, 5];
    const piles = raw
        .slice(0, 3)
        .map((v) => (typeof v === "number" && v > 0 ? Math.min(7, Math.floor(v)) : 0));
    while (piles.length < 3) piles.push(0);
    const k = typeof task.k === "number" && task.k >= 1 ? Math.min(2, Math.floor(task.k)) : 2;
    const mod = k + 1;
    let step = 0;
    const sums = bitSums(piles, mod);
    const losing = sums.every((s) => s === 0);
    yield {
        stepNumber: step,
        entities: pileCells(piles),
        edges: [],
        description: `Moore's Nim_${k} [${piles.join(", ")}] – binary digit sums mod ${mod} = [${sums.join(", ")}].`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { piles, k, sums },
    };
    step += 1;
    if (!losing) {
        yield {
            stepNumber: step,
            entities: pileCells(piles),
            edges: [],
            description: `Digit sums [${sums.join(", ")}] are not all zero mod ${mod}, so the position is not a P-position.`,
            codeLineNumber: 1,
            layout: "grid",
            meta: { piles, k, sums, losing: false },
        };
        step += 1;
    }
    // ponytail: brute-force winning move; closed-form bit rule when input grows.
    let move: number[] | null = null;
    if (!losing) {
        const idx = piles.map((_, i) => i);
        const subsets: number[][] = [];
        const gen = (rest: number[], take: number, start: number): void => {
            if (take === 0) {
                subsets.push([...rest]);
                return;
            }
            for (let i = start; i < idx.length; i += 1)
                gen([...rest, idx[i] as number], take - 1, i + 1);
        };
        for (let t = 1; t <= k; t += 1) gen([], t, 0);
        search: for (const s of subsets) {
            const ranges = s.map((i) => Array.from({ length: piles[i] ?? 0 }, (_, d) => d + 1));
            const combo: number[] = new Array<number>(s.length).fill(1);
            for (;;) {
                const np = [...piles];
                s.forEach((pi, j) => {
                    np[pi] = (np[pi] ?? 0) - (combo[j] ?? 1);
                });
                if (bitSums(np, mod).every((v) => v === 0)) {
                    move = np;
                    break search;
                }
                let c = 0;
                while (c < combo.length) {
                    combo[c] = (combo[c] ?? 1) + 1;
                    if ((combo[c] ?? 1) <= (ranges[c]?.length ?? 0)) break;
                    combo[c] = 1;
                    c += 1;
                }
                if (c >= combo.length) break;
            }
        }
    }
    if (!move) {
        yield {
            stepNumber: step,
            entities: pileCells(piles),
            edges: [],
            description:
                "All digit sums are 0 mod (k+1) – a P-position, losing for the player to move.",
            codeLineNumber: 1,
            layout: "grid",
            meta: { piles, k, winning: false },
        };
        step += 1;
        yield {
            stepNumber: step,
            entities: pileCells(piles),
            edges: [],
            description: `Moore's Nim_${k} [${piles.join(", ")}] is losing for the player to move.`,
            codeLineNumber: 2,
            layout: "grid",
            meta: { piles, k, winning: false },
        };
        return;
    }
    const taken = piles.map((v, i) => v - (move as number[])[i]);
    yield {
        stepNumber: step,
        entities: pileCells(
            piles,
            new Set(taken.map((t, i) => (t > 0 ? i : -1)).filter((i) => i >= 0)),
        ),
        edges: [],
        description: `Winning Moore move on [${piles.join(", ")}]: take ${taken
            .map((t, i) => (t > 0 ? `${t} from pile ${i + 1}` : ""))
            .filter(Boolean)
            .join(", ")} -> [${(move as number[]).join(", ")}].`,
        codeLineNumber: 2,
        layout: "grid",
        meta: { piles: [...piles], k, sums, after: move, winning: true },
    };
    step += 1;
    yield {
        stepNumber: step,
        entities: pileCells(move),
        edges: [],
        description: `Result piles [${move.join(", ")}] have digit sums [${bitSums(move, mod).join(", ")}] – a P-position.`,
        codeLineNumber: 3,
        layout: "grid",
        meta: { piles: [...move], k, sums: bitSums(move, mod), winning: true },
    };
    step += 1;
    yield {
        stepNumber: step,
        entities: pileCells(move),
        edges: [],
        description: `First player wins Moore's Nim_${k} [${piles.join(", ")}] by moving to [${move.join(", ")}].`,
        codeLineNumber: 4,
        layout: "grid",
        meta: { piles: [...move], k, from: [...piles], winning: true },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Moore's Nim_k allows a move to touch at most k piles. The xor rule of ordinary Nim is replaced by a modulo rule: a position is losing exactly when every binary digit column sums to a multiple of k+1 across all piles.",
        invariants: [
            "A move changes at most k pile sizes.",
            "A position is a P-position when all binary digit sums are zero modulo k+1.",
            "A winning move leaves every digit sum a multiple of k+1.",
        ],
        correctness:
            "Reducing at most k piles can be analyzed column by column using mod k+1 arithmetic, generalizing the mod 2 xor argument of Nim. The zero-sum condition characterizes positions from which no move can return to the same class, and any nonzero column sum admits a reduction of at most k piles that restores all sums to zero, so the classification is correct.",
        complexityRationale:
            "The demo brute-forces reductions on tiny piles, exploring up to O(m^p) combinations for pile magnitude m and p piles, using O(p) space for the pile vector.",
        uses: [
            "A generalization of Nim for teaching modular invariants",
            "Studying Moore's nimbers and their difference from Sprague-Grundy values",
            "A small exhaustive-search verification example",
        ],
        references: [
            "Moore, A Generalization of the Game Called Nim (1910)",
            "Berlekamp, Conway, and Guy, Winning Ways for Your Mathematical Plays",
        ],
        workedExample:
            "Piles [3,4,5] with k=2 have digit sums that are not all zero modulo 3, so the position is winning. Reducing piles 4 and 5 to 3 leaves [3,3,3]; each binary column now sums to three, which is zero modulo 3, handing the opponent a P-position.",
    },
    id: "moores-nim",
    name: "Moore's Nim",
    category: "game",
    complexity: { time: "O(m^p)", space: "O(p)" },
    defaultInput: { piles: [3, 4, 5], k: 2 },
    visualType: "grid",
    run,
    pseudocode: [
        "start from piles [p0, p1, p2] with limit k piles per move and compute binary digit sums mod (k+1)",
        "if every digit sum is 0: losing P-position to move",
        "else search a take on at most k piles that zeroes every digit sum",
        "play the verified take and show resulting piles with sums 0",
        "winner is first player except from zero-sum piles where second wins",
    ],
};

export default module;
