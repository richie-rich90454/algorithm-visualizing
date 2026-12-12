/**
 * champernowne-constant.ts – Digits of the Champernowne Constant
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * The Champernowne constant C10 = 0.1234567891011121314... is formed by
 * concatenating the positive integers in order. Asking for the k-th digit does
 * not require building the string: the d-digit numbers occupy a block of
 * exactly 9 * 10^(d-1) * d digits, so subtract whole blocks until the position
 * falls inside one, then index into the specific number.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(log k) blocks for digit position k
 *   Space: O(1)
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The active block or number is YELLOW (comparing).
 *   - Skipped blocks are PINK (highlight).
 *   - The located digit is GREEN (sorted).
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";
import { makeCharacters } from "../string/string-util";

/**
 * Build a frame's character entities with per-character states.
 *
 * @param text The text to display.
 * @param states Optional index → state overrides.
 * @returns Character entities for the text layout.
 */
function makeText(text: string, states: Map<number, EntityState> = new Map()): VisualEntity[] {
    return makeCharacters(text).map((char) => {
        const index = Number(char.metadata["index"]);
        return { ...char, state: states.get(index) ?? "idle" };
    });
}

/**
 * The Champernowne digit generator.
 *
 * @param input `{ position }` – a 1-based decimal digit position.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { position?: number } | null) ?? {};
    const requested = typeof task.position === "number" && Number.isFinite(task.position)
        ? Math.trunc(task.position)
        : 100;
    const position = Math.min(1e12, Math.max(1, requested));

    let step = 0;
    const frame = (
        text: string,
        description: string,
        codeLineNumber: number,
        states: Map<number, EntityState> = new Map(),
        meta: Record<string, number | string | boolean> = {},
    ): VisualFrame => ({
        stepNumber: step,
        entities: makeText(text, states),
        edges: [],
        description,
        codeLineNumber,
        layout: "text",
        meta,
    });

    yield frame(`position ${position}`, `Read the 1-based digit position ${position}.`, 0, new Map(), { position });
    step += 1;

    let d = 1;
    let remaining = position;
    yield frame(`d=${d} remaining=${remaining}`, "Start with one-digit numbers and the full position.", 1, new Map(), { d, remaining });
    step += 1;

    let block = 0;
    for (;;) {
        block = 9 * 10 ** (d - 1) * d;
        const blockStates = new Map<number, EntityState>();
        const blockText = `block d=${d}: ${block} digits`;
        for (let i = 0; i < blockText.length; i += 1) {
            blockStates.set(i, "comparing");
        }
        yield frame(
            blockText,
            `Block of ${d}-digit numbers holds 9 * 10^${d - 1} * ${d} = ${block} digits.`,
            2,
            blockStates,
            { d, block },
        );
        step += 1;

        if (remaining > block) {
            remaining -= block;
            const skipStates = new Map<number, EntityState>();
            const skipText = `skip block d=${d}: remaining=${remaining}`;
            for (let i = 0; i < skipText.length; i += 1) {
                skipStates.set(i, "highlight");
            }
            yield frame(
                skipText,
                `Position is past this block, so subtract ${block}: remaining = ${remaining}.`,
                3,
                skipStates,
                { d, remaining, skipped: true },
            );
            step += 1;
            d += 1;
        } else {
            yield frame(
                `d=${d} remaining=${remaining}`,
                `The position fits in the ${d}-digit block; stop skipping.`,
                3,
                new Map(),
                { d, remaining, skipped: false },
            );
            step += 1;
            break;
        }
    }

    const offset = remaining - 1;
    yield frame(`offset=${offset}`, `Zero-based offset inside the block is ${remaining} - 1 = ${offset}.`, 4, new Map(), { offset });
    step += 1;

    const start = 10 ** (d - 1);
    const number = start + Math.floor(offset / d);
    const digitIndex = offset % d;
    const locatedStates = new Map<number, EntityState>();
    const locatedText = `number=${number} index=${digitIndex}`;
    for (let i = 0; i < locatedText.length; i += 1) {
        locatedStates.set(i, "highlight");
    }
    yield frame(
        locatedText,
        `Number ${start} + floor(${offset} / ${d}) = ${number}; digit index ${offset} mod ${d} = ${digitIndex}.`,
        5,
        locatedStates,
        { number, digitIndex },
    );
    step += 1;

    const written = String(number);
    const digit = written[digitIndex] ?? "0";
    const extractStates = new Map<number, EntityState>();
    for (let i = 0; i < written.length; i += 1) {
        extractStates.set(i, i === digitIndex ? "sorted" : "idle");
    }
    yield frame(
        written,
        `Take character ${digitIndex} of "${written}": ${digit}.`,
        6,
        extractStates,
        { number, digitIndex, digit },
    );
    step += 1;

    const finalStates = new Map<number, EntityState>();
    const finalText = `digit ${digit}`;
    for (let i = 0; i < finalText.length; i += 1) {
        finalStates.set(i, "sorted");
    }
    yield frame(
        finalText,
        `Done: decimal digit ${position} of C10 is ${digit}.`,
        7,
        finalStates,
        { position, digit, number, digitIndex },
    );
}

/** The Champernowne module, registered with the engine. */
const module: AlgorithmModule = {
    id: "champernowne-constant",
    name: "Champernowne Constant Digit",
    category: "math",
    complexity: { time: "O(log k)", space: "O(1)" },
    defaultInput: { position: 100 },
    visualType: "text",
    run,
    pseudocode: [
        "read the 1-based digit position",
        "start with block length d = 1 and remaining = position",
        "count the digits in this block: 9 * 10^(d-1) * d",
        "while remaining exceeds the block, subtract it and increase d",
        "offset = remaining - 1 inside the block",
        "number = 10^(d-1) + floor(offset / d)",
        "digit = the (offset mod d)-th character of number",
        "done: report the digit",
    ],
    education: {
        intuition:
            "Champernowne's constant is the most literal irrational number: write 1, 2, 3, 4, ... and read the infinite decimal. Its digits are perfectly patterned in blocks, because all d-digit integers appear together. That block structure turns digit lookup into arithmetic: skip whole blocks, then count into the block by dividing the offset by d.",
        invariants: [
            "After skipping a block, remaining is the position relative to the start of the next block.",
            "Every d-digit block has exactly 9 * 10^(d-1) * d digits.",
            "The final number has exactly d digits and the digit index is in 0..d-1.",
        ],
        correctness:
            "Blocks partition the digit sequence, so subtracting a block's size from the position preserves the identity of the wanted digit. Once the block is found, each number contributes d consecutive digits, so integer division gives the number and the remainder gives the index inside it.",
        complexityRationale:
            "Block sizes grow geometrically, so at most O(log k) blocks are skipped for position k. Only a handful of integers are stored, giving O(1) space.",
        uses: [
            "Generating test strings and normal numbers",
            "Teaching block decomposition of digit sequences",
            "Benchmarking digit-extraction routines",
        ],
        references: [
            "Champernowne, The Construction of Decimals Normal in the Scale of Ten, Journal of the London Mathematical Society, 1933",
            "Mahler, Arithmetische Eigenschaften einer Klasse von Dezimalbrüchen, 1937",
        ],
        workedExample:
            "For position 100: the 1-digit block has 9 digits, leaving 91. The 2-digit block has 180 digits, so the position is inside it. Offset 90 gives number 10 + 45 = 55 and index 0, so the digit is 5.",
    },
};

export default module;
