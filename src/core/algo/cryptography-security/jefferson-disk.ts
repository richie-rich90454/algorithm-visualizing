/**
 * jefferson-disk.ts - Jefferson Disk (Wheel Cipher)
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Thomas Jefferson described a cylinder of independently rotating wheels,
 * each printed with a different scrambled alphabet. The operator lines up the
 * wheels so the plaintext appears on one row and then reads a different row as
 * the ciphertext. This module models the device with one wheel per position,
 * a per-wheel alphabet that is a fixed rotation of the alphabet, and a key
 * that gives each wheel its own offset. Decryption shifts every wheel back.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) for a message of n letters
 *   Space: O(n) for the output and the character display
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One character entity per input symbol.
 *   - The active wheel is shown in the frame metadata while a letter is read.
 *   - The selected letter is yellow while it is located, then cyan when emitted.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";

type Mode = "encrypt" | "decrypt";

/** The scrambled alphabet printed on wheel w. */
function wheelAlphabet(wheel: number): string[] {
    const turn = (7 * wheel) % 26;
    return Array.from({ length: 26 }, (_, j) => ALPHABET[(j + turn) % 26] ?? "A");
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { text?: string; wheels?: number; offsets?: number[]; mode?: Mode } | null) ?? {};
    const text = typeof task.text === "string" ? task.text : "JEFFERSON DISK";
    const wheelCount = Math.max(1, Math.min(12, Math.floor(task.wheels ?? 5)));
    const offsets = Array.from({ length: wheelCount }, (_, wheel) => {
        const raw = task.offsets?.[wheel];
        return Math.abs(Math.floor(typeof raw === "number" && Number.isFinite(raw) ? raw : 2 * wheel + 1)) % 26;
    });
    const mode: Mode = task.mode === "decrypt" ? "decrypt" : "encrypt";
    const chars = [...text];
    const output: string[] = [];
    let letterPosition = 0;
    let step = 0;

    const entities = (active: number, state: EntityState): VisualEntity[] =>
        chars.map((ch, index) => ({
            id: `char-${index}`,
            type: "character" as const,
            label: ch,
            value: ch,
            state: index === active ? state : index < active ? "sorted" : "idle",
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { index, output: output[index] ?? "" },
        }));

    const meta = (index: number, wheel: number) => ({
        output: output.join(""),
        wheels: wheelCount,
        offsets: [...offsets],
        wheel,
        offset: offsets[wheel] ?? 0,
        mode,
        index,
    });

    yield {
        stepNumber: step++,
        entities: entities(-1, "idle"),
        edges: [],
        description: `Building ${wheelCount} wheel(s), each printed with its own scrambled alphabet.`,
        codeLineNumber: 0,
        layout: "text",
        meta: meta(-1, 0),
    };
    yield {
        stepNumber: step++,
        entities: entities(-1, "idle"),
        edges: [],
        description: `Setting the key offsets [${offsets.join(", ")}], one rotation per wheel.`,
        codeLineNumber: 1,
        layout: "text",
        meta: meta(-1, 0),
    };
    yield {
        stepNumber: step++,
        entities: entities(-1, "idle"),
        edges: [],
        description: `Letters are assigned to wheels by position: letter k uses wheel k modulo ${wheelCount}.`,
        codeLineNumber: 2,
        layout: "text",
        meta: meta(-1, 0),
    };

    for (let i = 0; i < chars.length; i += 1) {
        const ch = chars[i] ?? "";
        if (!/[A-Za-z]/.test(ch)) {
            output.push(ch);
            yield {
                stepNumber: step++,
                entities: entities(i, "active"),
                edges: [],
                description: `Character ${i} "${ch}" is not a letter and is copied unchanged.`,
                codeLineNumber: 3,
                layout: "text",
                meta: meta(i, letterPosition % wheelCount),
            };
            continue;
        }
        const wheel = letterPosition % wheelCount;
        const ring = wheelAlphabet(wheel);
        const offset = offsets[wheel] ?? 0;
        const upper = ch.toUpperCase();
        const at = ring.indexOf(upper);
        yield {
            stepNumber: step++,
            entities: entities(i, "comparing"),
            edges: [],
            description: `Letter ${letterPosition} "${ch}" sits at index ${at} on wheel ${wheel} with offset ${offset}.`,
            codeLineNumber: 3,
            layout: "text",
            meta: meta(i, wheel),
        };
        const moved = mode === "encrypt" ? (at + offset) % 26 : (at - offset + 26) % 26;
        const mapped = ring[moved] ?? upper;
        const emitted = ch === upper ? mapped : mapped.toLowerCase();
        output.push(emitted);
        letterPosition += 1;
        yield {
            stepNumber: step++,
            entities: entities(i, "active"),
            edges: [],
            description: `Reading the shifted row gives "${emitted}" for position ${i}.`,
            codeLineNumber: 4,
            layout: "text",
            meta: meta(i, wheel),
        };
    }

    yield {
        stepNumber: step++,
        entities: entities(chars.length, "sorted"),
        edges: [],
        description: `Jefferson disk ${mode} complete: "${output.join("")}".`,
        codeLineNumber: 5,
        layout: "text",
        meta: meta(chars.length, 0),
    };
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "A Jefferson disk is a stack of wheels on one axle. Every wheel carries the alphabet in a different order. You spin the wheels until your message reads across one row, then copy a different row as the ciphertext. Because each position uses a different wheel and a different offset, the same letter encrypts differently at different positions.",
        invariants: [
            "Every wheel is a permutation of the 26 letters, so no two plaintext letters share a ciphertext letter on the same wheel.",
            "Wheel selection depends only on the letter's position, not on its value.",
            "Decryption applies the negative of each wheel offset and therefore inverts encryption.",
        ],
        correctness:
            "For a letter at wheel w the encryption computes j plus k(w) modulo 26 where j is the letter's index on that wheel and k(w) is the key offset. Decryption computes the ciphertext index minus k(w), which returns j, and the wheel ring is a bijection so j identifies the original letter. The position counter advances identically in both directions because it increments on every letter, so each letter is processed with the same wheel and offset in both runs.",
        complexityRationale:
            "Each letter performs one ring lookup and one modular addition, so the work is linear in the message length. The output string and the character entities each hold one entry per input symbol, which is linear space.",
        uses: [
            "Historical study of mechanical polyalphabetic ciphers",
            "Teaching how per-position keys defeat frequency analysis",
            "A concrete example of a cipher whose key is a vector of rotations",
        ],
        references: [
            "Kahn, The Codebreakers",
            "Wikipedia, Jefferson disk",
            "NSA, The Jefferson Disk (wheel cipher) historical notes",
        ],
        workedExample:
            "With two wheels and offsets one and two, the letter C on wheel zero moves from index two to index three, giving D. The next letter O uses wheel one, whose ring starts at H, so O sits at index seven and moves to index nine, giving Q.",
    },
    id: "jefferson-disk",
    name: "Jefferson Disk",
    category: "cryptography-security",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: { text: "JEFFERSON DISK", wheels: 5, offsets: [1, 3, 5, 7, 9], mode: "encrypt" },
    visualType: "text",
    run,
    pseudocode: [
        "build one wheel per position, each a rotated alphabet",
        "set each wheel's key offset from the shared key",
        "assign position i to wheel i modulo the number of wheels",
        "find the letter on that wheel's ring",
        "read the letter shifted by the wheel offset as the output",
        "done: return the ciphertext (decryption shifts each wheel back)",
    ],
};

export default module;
