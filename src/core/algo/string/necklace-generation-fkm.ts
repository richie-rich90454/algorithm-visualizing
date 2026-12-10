/**
 * necklace-generation-fkm.ts - Fredricksen-Kessler-Maiorana necklace generator.
 *
 * A necklace is an equivalence class of words under rotation; its smallest
 * representative is a Lyndon-word-based prenecklace. The FKM recursion fills a
 * shared array `a`, copying `a[t - p]` into position `t` to keep a period `p`,
 * then trying larger symbols with the period reset to `t`. Whenever the array
 * is full and the length is a multiple of the period, the current word is a
 * necklace, so it is output. The generator lists every necklace of length n
 * over a k-letter alphabet in lexicographic order.
 *
 *   Time:  O(number of necklaces * n)
 *   Space: O(n) for the working array
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";
import { makeCharacters } from "./string-util";

/**
 * The FKM necklace generator.
 *
 * @param input `{ n, alphabet }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { n?: number; alphabet?: number } | null) ?? {};
    const n = Math.max(1, Math.min(8, typeof task.n === "number" ? Math.trunc(task.n) : 4));
    const alphabet = Math.max(2, Math.min(4, typeof task.alphabet === "number" ? Math.trunc(task.alphabet) : 2));

    const a = new Array<number>(n + 1).fill(0);
    const necklaces: string[] = [];
    let step = 0;

    const entitiesFor = (t: number, full = false): VisualEntity[] =>
        makeCharacters(a.slice(1).join(""), "neck").map((char) => {
            const index = Number(char.metadata["index"]);
            let state: EntityState = "unvisited";
            if (full) state = "sorted";
            else if (index < t - 1) state = "visited";
            else if (index === t - 1) state = "comparing";
            return { ...char, state };
        });

    const frame = (
        codeLineNumber: number,
        description: string,
        t: number,
        p: number,
        full = false,
    ): VisualFrame => ({
        stepNumber: step++,
        entities: entitiesFor(t, full),
        edges: [],
        description,
        codeLineNumber,
        layout: "text",
        meta: {
            t,
            p,
            prefix: a.slice(1, Math.max(1, t)).join(""),
            length: n,
            alphabet,
            count: necklaces.length,
            necklaces: necklaces.slice(),
        },
    });

    yield frame(0, `Enumerate necklaces of length ${n} over ${alphabet} symbols.`, 1, 1);
    yield frame(1, "Position 1 starts at the smallest symbol.", 1, 1);

    function* gen(t: number, p: number): Generator<VisualFrame, void, unknown> {
        if (t > n) {
            if (n % p === 0) {
                const word = a.slice(1, n + 1).join("");
                necklaces.push(word);
                yield frame(6, `Period ${p} divides ${n}: output necklace "${word}".`, t, p, true);
            }
            return;
        }
        a[t] = a[t - p] as number;
        yield frame(2, `Copy a[${t - p}] = ${a[t]} into position ${t}.`, t, p);
        yield frame(3, `Extend to position ${t + 1} keeping period ${p}.`, t + 1, p);
        yield* gen(t + 1, p);
        for (let symbol = (a[t - p] as number) + 1; symbol < alphabet; symbol += 1) {
            a[t] = symbol;
            yield frame(4, `Try symbol ${symbol} at position ${t}.`, t, p);
            yield frame(5, `Extend to position ${t + 1} with period ${t}.`, t + 1, t);
            yield* gen(t + 1, t);
        }
    }

    yield* gen(1, 1);

    yield frame(7, `Done: ${necklaces.length} necklace(s) of length ${n}: ${necklaces.join(", ")}.`, n + 1, 1, true);
}

/** The FKM necklace module. */
const module: AlgorithmModule = {
    id: "necklace-generation-fkm",
    name: "Necklace Generation (FKM)",
    category: "string",
    complexity: { time: "O(necklaces * n)", space: "O(n)" },
    defaultInput: { n: 4, alphabet: 2 },
    visualType: "text",
    run,
    pseudocode: [
        "start with an array a of length n and an alphabet of size k",
        "set the first position to the smallest symbol",
        "copy the symbol p positions back into position t",
        "extend the prenecklace to position t + 1",
        "try each larger symbol at position t",
        "extend again with the period set to t",
        "when the length is reached and n is a multiple of the period, output the necklace",
        "done: all necklaces of length n are listed",
    ],
    education: {
        intuition:
            "Necklaces are words up to rotation, so a naive enumeration would list each one many times. FKM instead builds a single lexicographically smallest representative per class. It fills positions left to right while forcing the word to stay periodic, which skips all rotations automatically, and it outputs a word only when the period divides the length.",
        invariants: [
            "The prefix a[1..t-1] is a prenecklace, the lexicographically smallest representative of its rotation class.",
            "The period p is the smallest period consistent with the prefix, so a[t] is forced to a[t-p] first.",
            "A word is output exactly when its length is a multiple of its period, so each necklace appears once.",
        ],
        correctness:
            "The recursion enumerates every prenecklace exactly once: at each position it first keeps the minimal continuation, then tries every larger symbol with the period reset to the current position. Every necklace has a unique lexicographically smallest representative, which is a prenecklace whose period divides n, so it is output exactly once. Conversely every output is periodic with period dividing n and therefore a valid necklace representative.",
        complexityRationale:
            "The recursion visits each prenecklace once, and there are O(necklaces * n) of them for fixed alphabet size. The working array and recursion stack hold n entries, so space is O(n) apart from the output list.",
        uses: [
            "Generating de Bruijn sequences from Lyndon words",
            "Enumerating distinct circular arrangements in combinatorics",
            "Testing and benchmarking string algorithms on all distinct words",
        ],
        references: [
            "Fredricksen and Maiorana, Necklaces of beads in k colors and k-ary de Bruijn sequences, Discrete Mathematics 23 (1978)",
            "Fredricksen and Kessler, An algorithm for generating necklaces of beads in two colors, Discrete Mathematics 61 (1986)",
            "Ruskey, Combinatorial Generation, Chapter 4",
        ],
        workedExample:
            "For n = 4 and two symbols, the necklaces are 0000, 0001, 0011, 0101, 0111, and 1111. The word 0110 is missing because it rotates to 0011, and 1010 is missing because it rotates to 0101, which shows how the period test removes duplicates.",
    },
};

export default module;
