/**
 * bazeries-cipher.ts - Bazeries Cipher
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The Bazeries cipher is a fractionating transposition built on a Polybius
 * square. Each letter becomes two coordinate digits, the digit stream is cut
 * into blocks whose lengths are the digits of a numeric key, every second
 * block is reversed, and the result is read back as coordinate pairs. The
 * reversal is its own inverse, so the same procedure both encrypts and
 * decrypts.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) for n letters
 *   Space: O(n) for the digit stream and blocks
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The 5 by 5 grid is the Polybius square.
 *   - The cell for the current letter or pair is highlighted.
 *   - Metadata carries the digit stream, the blocks, and the output so far.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const ALPHABET = "ABCDEFGHIKLMNOPQRSTUVWXYZ";
type Mode = "encrypt" | "decrypt";

/** Build a 5 by 5 square from a keyword, merging J into I. */
export function buildSquare(keyword: string): string[] {
    const seen = new Set<string>();
    const square: string[] = [];
    for (const raw of `${keyword}${ALPHABET}`.toUpperCase()) {
        const ch = raw === "J" ? "I" : raw;
        if (!ALPHABET.includes(ch) || seen.has(ch)) {
            continue;
        }
        seen.add(ch);
        square.push(ch);
    }
    return square.slice(0, 25);
}

/** Locate a letter in the square, folding J into I. */
function locate(square: string[], ch: string): [number, number] | null {
    const index = square.indexOf(ch === "J" ? "I" : ch);
    if (index < 0) {
        return null;
    }
    return [Math.floor(index / 5), index % 5];
}

/** Split a positive integer key into its decimal digits, ignoring zeros. */
function keyLengths(key: number): number[] {
    const digits = String(Math.abs(Math.floor(key)))
        .split("")
        .map((ch) => Number(ch))
        .filter((digit) => digit > 0);
    return digits.length > 0 ? digits : [1];
}

/** Run the full cipher and return every intermediate stage. */
export function bazeries(
    text: string,
    keyword: string,
    key: number,
): { letters: string[]; digits: string; blocks: string[]; reversed: string[]; output: string } {
    const square = buildSquare(keyword);
    const letters = [...text.toUpperCase()].filter((ch) => locate(square, ch) !== null);
    let digits = "";
    for (const ch of letters) {
        const [row, col] = locate(square, ch) as [number, number];
        digits += `${row + 1}${col + 1}`;
    }

    const lengths = keyLengths(key);
    const blocks: string[] = [];
    let position = 0;
    let blockIndex = 0;
    while (position < digits.length) {
        const length = lengths[blockIndex % lengths.length] ?? 1;
        blocks.push(digits.slice(position, position + length));
        position += length;
        blockIndex += 1;
    }

    const reversed = blocks.map((block, index) =>
        index % 2 === 1 ? [...block].reverse().join("") : block,
    );
    const stream = reversed.join("");
    let output = "";
    for (let i = 0; i + 1 < stream.length; i += 2) {
        const row = Number(stream[i]) - 1;
        const col = Number(stream[i + 1]) - 1;
        output += square[row * 5 + col] ?? "";
    }
    return { letters, digits, blocks, reversed, output };
}

/** Square cells, highlighting the letters in the active set. */
function makeCells(square: string[], active: Set<string>): VisualEntity[] {
    const entities: VisualEntity[] = [];
    for (let row = 0; row < 5; row += 1) {
        for (let col = 0; col < 5; col += 1) {
            const letter = square[row * 5 + col] ?? "";
            const on = active.has(letter);
            entities.push({
                id: `cell-${row}-${col}`,
                type: "cell" as const,
                label: letter,
                value: letter,
                state: (on ? "active" : "idle") as EntityState,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row, col, letter },
            });
        }
    }
    return entities;
}

/** The Bazeries generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { text?: string; keyword?: string; key?: number; mode?: Mode } | null) ?? {};
    const text = typeof task.text === "string" ? task.text : "DEFEND";
    const keyword = typeof task.keyword === "string" && task.keyword.length > 0 ? task.keyword : "CIPHER";
    const key = typeof task.key === "number" ? Math.floor(task.key) : 1234;
    const mode: Mode = task.mode === "decrypt" ? "decrypt" : "encrypt";
    const square = buildSquare(keyword);
    const lengths = keyLengths(key);
    let step = 0;

    yield {
        stepNumber: step,
        entities: makeCells(square, new Set()),
        edges: [],
        description: `${mode === "encrypt" ? "Encrypting" : "Decrypting"} "${text}" with a keyed 5 by 5 square and block key ${key}.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { rows: 5, cols: 5, mode, keyword, key, square: square.slice(), digits: "", blocks: [] as string[], output: "" },
    };
    step += 1;

    const letters = [...text.toUpperCase()].filter((ch) => locate(square, ch) !== null);
    let digits = "";
    for (const ch of letters) {
        const [row, col] = locate(square, ch) as [number, number];
        digits += `${row + 1}${col + 1}`;
        yield {
            stepNumber: step,
            entities: makeCells(square, new Set([ch])),
            edges: [],
            description: `Letter ${ch} sits at row ${row + 1}, column ${col + 1}, so it contributes the digits ${row + 1}${col + 1}.`,
            codeLineNumber: 1,
            layout: "grid",
            meta: { rows: 5, cols: 5, mode, keyword, key, square: square.slice(), digits, blocks: [] as string[], output: "" },
        };
        step += 1;
    }

    const blocks: string[] = [];
    const reversed: string[] = [];
    let position = 0;
    let blockIndex = 0;
    while (position < digits.length) {
        const length = lengths[blockIndex % lengths.length] ?? 1;
        const block = digits.slice(position, position + length);
        blocks.push(block);
        yield {
            stepNumber: step,
            entities: makeCells(square, new Set()),
            edges: [],
            description: `Block ${blockIndex} takes ${length} digit(s): "${block}" (key digit ${lengths[blockIndex % lengths.length]}).`,
            codeLineNumber: 2,
            layout: "grid",
            meta: { rows: 5, cols: 5, mode, keyword, key, square: square.slice(), digits, blocks: blocks.slice(), output: "" },
        };
        step += 1;
        const flipped = blockIndex % 2 === 1 ? [...block].reverse().join("") : block;
        reversed.push(flipped);
        if (blockIndex % 2 === 1) {
            yield {
                stepNumber: step,
                entities: makeCells(square, new Set()),
                edges: [],
                description: `Every second block is reversed: "${block}" becomes "${flipped}".`,
                codeLineNumber: 3,
                layout: "grid",
                meta: { rows: 5, cols: 5, mode, keyword, key, square: square.slice(), digits, blocks: reversed.slice(), output: "" },
            };
            step += 1;
        }
        position += length;
        blockIndex += 1;
    }

    const stream = reversed.join("");
    let output = "";
    for (let i = 0; i + 1 < stream.length; i += 2) {
        const row = Number(stream[i]) - 1;
        const col = Number(stream[i + 1]) - 1;
        const letter = square[row * 5 + col] ?? "";
        output += letter;
        yield {
            stepNumber: step,
            entities: makeCells(square, new Set([letter])),
            edges: [],
            description: `Digits ${stream[i]}${stream[i + 1]} point at row ${row + 1}, column ${col + 1}: ${letter}.`,
            codeLineNumber: 4,
            layout: "grid",
            meta: { rows: 5, cols: 5, mode, keyword, key, square: square.slice(), digits, blocks: reversed.slice(), output },
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: makeCells(square, new Set()),
        edges: [],
        description: `Bazeries ${mode} complete: "${output}". The reversal makes the transform its own inverse.`,
        codeLineNumber: 5,
        layout: "grid",
        meta: { rows: 5, cols: 5, mode, keyword, key, square: square.slice(), digits, blocks: reversed.slice(), output },
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "Bazeries mixes two ideas. First it spills each letter into two coordinate digits, so the message becomes a long number. Then it chops that number into uneven blocks and flips every other block. Converting the digits back to letters forces a new pairing, so each output letter is assembled from digits that came from different input letters. Because flipping alternating blocks twice restores them, the whole procedure is its own inverse.",
        invariants: [
            "The square always holds 25 letters with I and J sharing one cell.",
            "Every letter contributes exactly two digits, so the digit stream has even length.",
            "The blocks partition the digit stream, and reversing preserves each block length.",
            "Applying the procedure twice returns the original message.",
        ],
        correctness:
            "The digit stream is an injective encoding of the letter sequence, and the block partition is a fixed function of the key. Reversing every second block is an involution on each block. Reading consecutive digit pairs through the square is the inverse of writing each letter as a pair. Therefore the composition is a bijection whose square is the identity, so decrypting applies the same steps and recovers the plaintext. The companion test compares the module with an independently written reference and checks the round trip.",
        complexityRationale:
            "Each letter is located once and each digit enters exactly one block, so the work is linear in the message length. The digit stream and the block list both grow linearly, giving O(n) space.",
        uses: [
            "Studying reciprocal fractionating ciphers",
            "Teaching how transposition and substitution combine",
            "Historical French military cipher practice around 1900",
        ],
        references: [
            "Bazeries, Les Chiffres Secrets Dévoilés, 1901",
            "Kahn, The Codebreakers, 1967",
        ],
        workedExample:
            "With the square keyed by CIPHER, D becomes 24, E becomes 15, and F becomes 25. For DEFEND the digit stream is 241525153524. Key 1234 cuts it into 2, 41, 525, 1535, 2, 4, and reversing the odd blocks gives 2, 14, 525, 5351, 2, 4. Reading pairs back gives RUFXVD, and running the same procedure on RUFXVD returns DEFEND.",
    },
    id: "bazeries-cipher",
    name: "Bazeries Cipher",
    category: "cryptography-security",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: { text: "DEFEND", keyword: "CIPHER", key: 1234, mode: "encrypt" },
    visualType: "grid",
    run,
    pseudocode: [
        "build the Polybius square and normalize the message",
        "replace each letter by its two coordinate digits",
        "split the digit stream into blocks sized by the numeric key",
        "reverse every second block",
        "regroup into pairs and map each pair back through the square",
        "done: return the result, since the same steps decrypt",
    ],
};

export default module;
