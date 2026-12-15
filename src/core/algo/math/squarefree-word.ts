/**
 * squarefree-word.ts - A ternary squarefree word by Thue's morphism.
 *
 * A word is squarefree when no two adjacent blocks are equal. Thue gave the
 * morphism 0 -> 012, 1 -> 02, 2 -> 1 and proved that iterating it from 0
 * produces an infinite squarefree word over three letters. Each iteration
 * maps every symbol, truncates the result, and keeps the longest prefix that
 * still has no square.
 *
 *   Time:  O(iterations * length^3)
 *   Space: O(length)
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const MORPHISM: Record<string, string> = { "0": "012", "1": "02", "2": "1" };

function firstSquare(word: string): { start: number; length: number } | null {
    for (let start = 0; start < word.length; start += 1) {
        for (let length = 1; start + 2 * length <= word.length; length += 1) {
            const left = word.slice(start, start + length);
            const right = word.slice(start + length, start + 2 * length);
            if (left === right) return { start, length };
        }
    }
    return null;
}

function longestSquarefreePrefix(word: string): number {
    for (let end = word.length; end >= 0; end -= 1) {
        if (firstSquare(word.slice(0, end)) === null) return end;
    }
    return 0;
}

function bars(word: string, active: number): VisualEntity[] {
    return [...word].map((symbol, index) => {
        const value = Number(symbol);
        return {
            id: `bar-${index}`,
            type: "bar" as const,
            label: symbol,
            value,
            state: (index === active ? "active" : index < active ? "sorted" : "idle") as EntityState,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { index, symbol },
        };
    });
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { iterations?: number; maxLength?: number } | null) ?? {};
    const requestedIterations =
        typeof task.iterations === "number" && Number.isFinite(task.iterations) ? Math.trunc(task.iterations) : 4;
    const iterations = Math.max(1, Math.min(6, requestedIterations));
    const requestedLength =
        typeof task.maxLength === "number" && Number.isFinite(task.maxLength) ? Math.trunc(task.maxLength) : 120;
    const maxLength = Math.max(10, Math.min(500, requestedLength));

    let word = "0";
    let step = 0;

    const frame = (description: string, codeLineNumber: number, meta: VisualFrame["meta"]): VisualFrame => ({
        stepNumber: step,
        entities: bars(word, word.length - 1),
        edges: [],
        description,
        codeLineNumber,
        layout: "array",
        meta,
    });

    yield frame(`Start with the word 0 and the Thue morphism.`, 0, { word, iteration: 0 });
    step += 1;

    for (let iteration = 1; iteration <= iterations; iteration += 1) {
        yield frame(`Iteration ${iteration} of ${iterations}.`, 1, { word, iteration });
        step += 1;

        const mapped = [...word].map((symbol) => MORPHISM[symbol] ?? symbol).join("");
        yield frame(`Map every symbol: the word becomes ${mapped}.`, 2, {
            word,
            mapped,
            iteration,
        });
        step += 1;

        const truncated = mapped.slice(0, maxLength);
        yield frame(`Truncate to at most ${maxLength} symbols, leaving ${truncated.length}.`, 3, {
            word,
            mapped,
            truncated,
            iteration,
        });
        step += 1;

        const square = firstSquare(truncated);
        yield frame(
            square === null
                ? "Scan for a repeated adjacent block: none found."
                : `Scan for a repeated adjacent block: found "${truncated.slice(square.start, square.start + square.length)}" twice at position ${square.start}.`,
            4,
            { word, truncated, square: square === null ? null : [square.start, square.length], iteration },
        );
        step += 1;

        const keep = longestSquarefreePrefix(truncated);
        yield frame(`Keep the longest squarefree prefix, of length ${keep}.`, 5, {
            word,
            truncated,
            keep,
            iteration,
        });
        step += 1;

        word = truncated.slice(0, keep);
        yield frame(`Set the word to ${word}.`, 6, { word, iteration });
        step += 1;
    }

    yield frame(`Done: ${word.length} squarefree symbols over the alphabet {0, 1, 2}.`, 7, {
        word,
        iterations,
        length: word.length,
    });
}

const module: AlgorithmModule = {
    id: "squarefree-word",
    name: "Squarefree Word",
    category: "math",
    complexity: { time: "O(iterations * length^3)", space: "O(length)" },
    defaultInput: { iterations: 4, maxLength: 120 },
    visualType: "array",
    run,
    pseudocode: [
        "start with the word w = 0",
        "repeat for the requested number of iterations:",
        "replace every symbol by its image under 0 -> 012, 1 -> 02, 2 -> 1",
        "truncate the word to the maximum length",
        "scan the word for a repeated adjacent block",
        "keep the longest prefix that contains no such square",
        "set w to that prefix and record it",
        "done: report the squarefree word",
    ],
    education: {
        intuition:
            "A square is a block repeated twice in a row, such as 0101 or 2121. Avoiding every square over a two-letter alphabet is impossible beyond a few symbols, but three letters are enough for an infinite word. Thue's morphism builds one by expanding each symbol in a way that preserves squarefreeness; truncation and a prefix check keep the displayed word valid.",
        invariants: [
            "The word always uses only the symbols 0, 1, and 2.",
            "After each iteration the stored word contains no square.",
            "The kept prefix is the longest squarefree prefix of the truncated image.",
        ],
        correctness:
            "Thue proved that the morphism maps squarefree words to squarefree words, so the full image of a squarefree word is squarefree. Truncation can introduce a square only across the cut, which is why the longest squarefree prefix is recomputed. Scanning every start and every half-length finds the first square exactly, and keeping the prefix before it guarantees the invariant.",
        complexityRationale:
            "The square scan compares O(length^2) candidate blocks, each costing up to O(length) character comparisons, so one iteration is O(length^3). The word roughly doubles per iteration, and only the current word is stored.",
        uses: [
            "Combinatorics on words and morphic sequences",
            "Constructing test inputs that avoid repetitive patterns",
            "Teaching pattern avoidance and string algorithms",
        ],
        references: [
            "Thue, Uber unendliche Zeichenreihen, Norske Videnskabers Selskabs Skrifter, 1906",
            "Lothaire, Algebraic Combinatorics on Words, Cambridge University Press, 2002",
        ],
        workedExample:
            "Starting from 0, one iteration gives 012. The next gives 012021, and the next gives 012021012102. Inspecting the last word shows no adjacent equal blocks, so the whole word survives the prefix check.",
    },
};

export default module;
