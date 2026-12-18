/**
 * miller-line-coding.ts – Miller (Delay Modulation) Line Coding
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Miller coding turns a bit stream into a two-level waveform with guaranteed
 * transitions. A 1 always flips the level in the middle of its bit cell. A 0
 * keeps the level through the middle but flips at the cell boundary when the
 * next bit is also 0. The result has no more than one transition per half cell
 * and at least one transition every two cells, which keeps a receiver's clock
 * recovery circuit locked even on long runs of zeros.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) for n input bits
 *   Space: O(n) for the 2n half-cell samples
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The bit string is shown on the left.
 *   - The waveform is shown as one character per half cell: low ▁, high ▔.
 *   - The half cell being written is YELLOW (comparing).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - A 1 is exactly a mid-cell transition.
 *   - A 0 followed by 0 has a boundary transition; other boundaries do not.
 *   - Decoding only needs to compare the two halves of each cell.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";
import { makeCharacters } from "./string-util";

/**
 * Build the character entities for the bits and the waveform.
 *
 * @param bits The input bits.
 * @param halves The half-cell levels produced so far.
 * @param active Index of the half cell to highlight, or -1.
 */
function view(bits: string, halves: number[], active = -1): VisualEntity[] {
    const wave = halves.map((level) => (level === 1 ? "▔" : "▁")).join("");
    const display = `${bits} => ${wave}`;
    const waveStart = bits.length + 4;
    return makeCharacters(display).map((char) => {
        const index = Number(char.metadata["index"]);
        let state: EntityState = "idle";
        if (index < bits.length) {
            state = "sorted";
        } else if (index >= waveStart) {
            const half = index - waveStart;
            state = half === active ? "comparing" : "sorted";
        }
        return { ...char, state };
    });
}

/**
 * The Miller encoder generator.
 *
 * @param input `{ bits }`.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { bits?: string } | null) ?? {};
    const raw = (typeof task.bits === "string" ? task.bits : "10110010").slice(0, 400);
    const bits = raw.replace(/[^01]/g, "") || "10110010";

    const halves: number[] = [];
    let level = 0;
    let step = 0;

    yield {
        stepNumber: step,
        entities: view(bits, halves),
        edges: [],
        description: `Encode ${bits} with Miller coding, starting at the low level.`,
        codeLineNumber: 0,
        layout: "text",
        meta: { bits, level },
    };
    step += 1;

    for (let i = 0; i < bits.length; i += 1) {
        const bit = bits[i] as string;

        halves.push(level);
        yield {
            stepNumber: step,
            entities: view(bits, halves, halves.length - 1),
            edges: [],
            description: `Bit ${i + 1} (${bit}): write the first half at level ${level}.`,
            codeLineNumber: 1,
            layout: "text",
            meta: { bits, index: i, bit, level },
        };
        step += 1;

        if (bit === "1") {
            level ^= 1;
            yield {
                stepNumber: step,
                entities: view(bits, halves),
                edges: [],
                description: `A 1 flips the level at mid-cell, now ${level}.`,
                codeLineNumber: 2,
                layout: "text",
                meta: { bits, index: i, bit, level },
            };
            step += 1;
        }

        halves.push(level);
        yield {
            stepNumber: step,
            entities: view(bits, halves, halves.length - 1),
            edges: [],
            description: `Write the second half at level ${level}.`,
            codeLineNumber: 3,
            layout: "text",
            meta: { bits, index: i, bit, level },
        };
        step += 1;

        const next = i + 1 < bits.length ? bits[i + 1] : undefined;
        if (bit === "0" && next !== "1") {
            level ^= 1;
            yield {
                stepNumber: step,
                entities: view(bits, halves),
                edges: [],
                description: `A 0 followed by ${next ?? "the end"} flips at the boundary, now ${level}.`,
                codeLineNumber: 4,
                layout: "text",
                meta: { bits, index: i, bit, level },
            };
            step += 1;
        }
    }

    let decoded = "";
    for (let i = 0; i < halves.length; i += 2) {
        const first = halves[i] ?? 0;
        const second = halves[i + 1] ?? 0;
        yield {
            stepNumber: step,
            entities: view(bits, halves, i),
            edges: [],
            description: `Decode cell ${i / 2 + 1}: halves ${first} and ${second}.`,
            codeLineNumber: 5,
            layout: "text",
            meta: { bits, cell: i / 2, first, second },
        };
        step += 1;
        decoded += first === second ? "0" : "1";
        yield {
            stepNumber: step,
            entities: view(bits, halves, i + 1),
            edges: [],
            description: `${first === second ? "No change" : "A change"} in the cell means bit ${decoded[decoded.length - 1]}.`,
            codeLineNumber: 6,
            layout: "text",
            meta: { bits, decoded },
        };
        step += 1;
    }

    yield {
        stepNumber: step,
        entities: view(bits, halves),
        edges: [],
        description: `Miller coding of ${bits} decodes back to ${decoded}.`,
        codeLineNumber: 7,
        layout: "text",
        meta: { bits, decoded, halves: halves.join("") },
    };
}

/** The Miller coding module, registered with the engine. */
const module: AlgorithmModule = {
    id: "miller-line-coding",
    name: "Miller Line Coding",
    category: "string",
    complexity: { time: "O(n)", space: "O(n)" },
    // Alternating runs and a double zero exercise both transition rules.
    defaultInput: { bits: "10110010" },
    visualType: "text",
    run,
    pseudocode: [
        "start at the low level with the input bit string",
        "write the current level for the first half of the bit",
        "if the bit is 1, flip the level at the middle",
        "write the level for the second half",
        "if the bit is 0 and the next bit is 0, flip at the boundary",
        "to decode, compare the two halves of each bit",
        "a flip means 1 and no flip means 0",
        "done: return the waveform and the decoded bits",
    ],
    education: {
        intuition:
            "Miller coding spends transitions where they carry information and saves them elsewhere. A 1 is marked by a transition inside its own cell, so it is easy to spot. A 0 has no internal transition, but two zeros in a row would otherwise leave the signal flat for two whole cells, so a boundary transition is inserted between them. The receiver only has to ask whether each cell's two halves differ.",
        invariants: [
            "The level recorded for a half cell is the level after all transitions up to that point.",
            "Every 1 has exactly one mid-cell transition, and every 0 has none.",
            "Every pair of adjacent 0 bits has a boundary transition between them.",
        ],
        correctness:
            "The encoder writes the level at the start of a cell, optionally flips at the midpoint for a 1, writes the level again, and optionally flips at the boundary for a 0 followed by 0. The decoder compares the two halves: they differ exactly when the midpoint flipped, which happens exactly for a 1. No other transition can occur inside a cell, so the decoded bit equals the encoded bit for every position, and the round trip is exact.",
        complexityRationale:
            "Each input bit appends exactly two half-cell samples and performs at most two constant-time level flips. Decoding scans the same two samples per bit. The waveform is twice as long as the input, so both time and space are linear.",
        uses: [
            "Magnetic stripe and RFID baseband signaling",
            "Clock recovery on serial links with long zero runs",
            "Teaching transition-based line codes",
        ],
        references: [
            "Miller, G. M. (1963). US Patent 3,108,261, Delay modulation system",
            "Proakis & Salehi, Digital Communications, 5th edition, Chapter 4 (line codes)",
            "Stallings, Data and Computer Communications, 10th edition, Section 3.5",
        ],
        workedExample:
            'For "10": the 1 writes 0 then flips to 1, giving halves 0|1. The 0 writes 1|1, and since it is the last bit the boundary flips to 0. The waveform is 0 1 1 1 and every cell decodes correctly.',
    },
};

export default module;
