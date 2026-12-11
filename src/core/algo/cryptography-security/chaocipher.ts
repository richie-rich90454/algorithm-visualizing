/**
 * chaocipher.ts - Chaocipher
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Chaocipher keeps two 26-letter alphabets, a left alphabet used for the
 * plaintext and a right alphabet used for the ciphertext. Each letter is
 * encrypted by finding it in the left alphabet and reading the right alphabet
 * at the same index. Both alphabets are then permuted and rotated, so the
 * substitution changes after every single letter. John F. Byrne invented it in
 * 1918 and published it in 1954; the exact scheme was famously hard to break.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(26 n) = O(n) for a message of n letters
 *   Space: O(26) for the two alphabets
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Row zero is the left alphabet, row one is the right alphabet.
 *   - The column holding the plaintext letter and the column holding the
 *     ciphertext letter are highlighted while they are used.
 *   - After each letter the two rows visibly rotate to their new zenith.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";

/** Keep only uppercase letters so every symbol indexes a 26-letter alphabet. */
function letters(text: string): string {
    return text.toUpperCase().replace(/[^A-Z]/g, "");
}

/** Build the initial right alphabet from a keyword, then the unused letters. */
function keyedAlphabet(key: string): string {
    const seen = new Set<string>();
    let result = "";
    for (const char of letters(key)) {
        if (!seen.has(char)) {
            seen.add(char);
            result += char;
        }
    }
    for (const char of ALPHABET) {
        if (!seen.has(char)) {
            result += char;
        }
    }
    return result;
}

/**
 * Apply one alphabet permutation: remove the letter at removeAt, insert it at
 * insertAt, then rotate the whole alphabet so rotateTo sits at the zenith.
 */
function permute(alphabet: string, removeAt: number, insertAt: number, rotateTo: string): string {
    const chars = alphabet.split("");
    const moved = chars.splice(removeAt, 1)[0] ?? "A";
    chars.splice(insertAt, 0, moved);
    const pivot = Math.max(0, chars.indexOf(rotateTo));
    return chars.slice(pivot).join("") + chars.slice(0, pivot).join("");
}

interface ChaocipherStep {
    index: number;
    plain: string;
    cipher: string;
    left: string;
    right: string;
}

/** Encrypt one letter and return the two alphabets after their permutations. */
function encryptStep(left: string, right: string, plain: string): ChaocipherStep {
    const index = Math.max(0, left.indexOf(plain));
    const cipher = right[index] ?? "A";
    const nextLeft = permute(left, 1, 13, cipher);
    const nextRight = permute(right, 2, 13, plain);
    return { index, plain, cipher, left: nextLeft, right: nextRight };
}

/** Build the two alphabet rows, highlighting the active columns. */
function makeCells(left: string, right: string, plainIndex: number, cipherIndex: number): VisualEntity[] {
    const entities: VisualEntity[] = [];
    const rows: Array<[string, number, string]> = [
        [left, plainIndex, "left"],
        [right, cipherIndex, "right"],
    ];
    rows.forEach(([alphabet, active, name], row) => {
        for (let col = 0; col < 26; col += 1) {
            const letter = alphabet[col] ?? "?";
            let state: EntityState = "idle";
            if (col === active) {
                state = "comparing";
            } else if (active >= 0 && col < active) {
                state = "visited";
            }
            entities.push({
                id: `cell-${row}-${col}`,
                type: "cell",
                label: letter,
                value: letter,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row, col, alphabet: name, active: col === active },
            });
        }
    });
    return entities;
}

/** The Chaocipher generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { plaintext?: string; key?: string } | null) ?? {};
    const message = letters(typeof task.plaintext === "string" ? task.plaintext : "ATTACKATDAWN");
    const key = typeof task.key === "string" ? task.key : "CIPHER";
    let left = ALPHABET;
    let right = keyedAlphabet(key);
    let ciphertext = "";
    let step = 0;

    yield {
        stepNumber: step,
        entities: makeCells(left, right, -1, -1),
        edges: [],
        description: `Chaocipher starts with the standard left alphabet and a right alphabet keyed by ${key.toUpperCase()}.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { rows: 2, cols: 26, left, right, plaintext: message, ciphertext: "", position: -1 },
    };
    step += 1;

    for (let i = 0; i < message.length; i += 1) {
        const plain = message[i] ?? "A";
        yield {
            stepNumber: step,
            entities: makeCells(left, right, -1, -1),
            edges: [],
            description: `Letter ${i}: process ${plain} with the current alphabets.`,
            codeLineNumber: 1,
            layout: "grid",
            meta: { rows: 2, cols: 26, left, right, plaintext: message, ciphertext, position: i },
        };
        step += 1;

        const result = encryptStep(left, right, plain);
        ciphertext += result.cipher;
        yield {
            stepNumber: step,
            entities: makeCells(left, right, result.index, result.index),
            edges: [],
            description: `${plain} sits at index ${result.index} of the left alphabet, so the right alphabet gives ${result.cipher}.`,
            codeLineNumber: 2,
            layout: "grid",
            meta: { rows: 2, cols: 26, left, right, plaintext: message, ciphertext, position: i, index: result.index },
        };
        step += 1;

        left = result.left;
        yield {
            stepNumber: step,
            entities: makeCells(left, right, -1, -1),
            edges: [],
            description: `Left alphabet permuted and rotated: ${result.cipher} is now at the zenith.`,
            codeLineNumber: 3,
            layout: "grid",
            meta: { rows: 2, cols: 26, left, right, plaintext: message, ciphertext, position: i },
        };
        step += 1;

        right = result.right;
        yield {
            stepNumber: step,
            entities: makeCells(left, right, -1, -1),
            edges: [],
            description: `Right alphabet permuted and rotated: ${plain} is now at the zenith.`,
            codeLineNumber: 4,
            layout: "grid",
            meta: { rows: 2, cols: 26, left, right, plaintext: message, ciphertext, position: i },
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: makeCells(left, right, -1, -1),
        edges: [],
        description: `Ciphertext ${ciphertext} produced from ${message.length} letters; the inverse rotations recover ${message}.`,
        codeLineNumber: 5,
        layout: "grid",
        meta: { rows: 2, cols: 26, left, right, plaintext: message, ciphertext, position: message.length },
    };
}

/** The Chaocipher module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "Think of two rings of letters that both spin after every character. The plaintext is read on the left ring and the ciphertext on the right ring, so the same letter is enciphered differently depending on everything that came before it. The spinning is what defeats simple frequency analysis.",
        invariants: [
            "Both alphabets are always permutations containing every letter exactly once.",
            "The left rotation depends on the ciphertext letter; the right rotation depends on the plaintext letter.",
            "Decryption applies the same permutations because it recovers the plaintext letter before rotating.",
        ],
        correctness:
            "At each step the encoder pairs the plaintext at index i of the left alphabet with the ciphertext at index i of the right alphabet. Afterwards both alphabets are updated by a rule that uses only the plaintext and ciphertext letters, both of which a decoder knows or can recover. The decoder finds the ciphertext in the right alphabet, reads the plaintext from the left alphabet at the same index, and applies the identical updates, so the two processes stay in lockstep and the round trip is exact.",
        complexityRationale:
            "Each letter needs one linear search over 26 symbols and two permutations of 26 symbols, which is constant work per letter, so the total time is O(n). The two alphabets are the only state, giving O(26) space independent of the message length.",
        uses: [
            "A historical example of a self-modifying polyalphabetic cipher",
            "Teaching how state-dependent substitution resists frequency analysis",
            "A compact testbed for permutation and rotation routines",
        ],
        references: [
            "Byrne, Silent Years: An Autobiography with Memoirs of James Joyce and Our Ireland, 1953",
            "Rubin, Cryptologia article on the Chaocipher, 2010",
        ],
        workedExample:
            "Starting with left A through Z and a right alphabet beginning N O P, the plaintext A is found at left index 0 and becomes the right letter N. The left alphabet is then rearranged and rotated so N is first, while the right alphabet is rotated so A is first. The next plaintext letter therefore meets a completely different pairing.",
    },
    id: "chaocipher",
    name: "Chaocipher",
    category: "cryptography-security",
    complexity: { time: "O(n)", space: "O(1)" },
    defaultInput: { plaintext: "ATTACKATDAWN", key: "CIPHER" },
    visualType: "grid",
    run,
    pseudocode: [
        "initialize the left alphabet as A through Z and the right alphabet as a keyed permutation",
        "for each letter of the message",
        "find the plaintext letter in the left alphabet and read the right letter at the same index",
        "move the second left letter before the nadir, then rotate the left alphabet so the cipher letter is at the zenith",
        "move the third right letter before the nadir, then rotate the right alphabet so the plaintext letter is at the zenith",
        "done: report the ciphertext; the inverse rotations restore the plaintext",
    ],
};

export default module;
