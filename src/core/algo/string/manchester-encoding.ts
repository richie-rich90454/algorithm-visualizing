/**
 * manchester-encoding.ts - Manchester line code.
 *
 * Manchester coding pairs every data bit with a clock edge in the middle of
 * the bit period. Under the IEEE 802.3 convention a 0 is high-then-low and a 1
 * is low-then-high, so each bit becomes exactly two symbols and the receiver
 * can recover the clock from the guaranteed mid-bit transition.
 *
 *   Time:  O(n) for n bits
 *   Space: O(n) for the symbol stream
 */
import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

function cell(
    row: number,
    col: number,
    label: string,
    state: EntityState = "idle",
    value: string = label,
): VisualEntity {
    return {
        id: `cell-${row}-${col}`,
        type: "cell",
        label,
        value,
        state,
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { row, col },
    };
}

function readBits(input: unknown): string {
    const task = (input as { bits?: unknown } | null) ?? {};
    const raw = typeof task.bits === "string" ? task.bits : "10110010";
    return raw.replace(/[^01]/g, "");
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const bits = readBits(input);
    const symbols: string[] = [];
    let step = 0;
    let currentBit = -1;

    const frame = (
        description: string,
        codeLineNumber: number,
        meta: VisualFrame["meta"] = {},
    ): VisualFrame => {
        const entities: VisualEntity[] = [];
        [...bits].forEach((bit, index) => {
            const state: EntityState =
                index === currentBit ? "comparing" : index < currentBit ? "sorted" : "idle";
            entities.push(cell(0, index, bit, state));
        });
        symbols.forEach((symbol, index) => {
            entities.push(
                cell(1, index, symbol, index >= symbols.length - 2 ? "active" : "sorted"),
            );
        });
        return {
            stepNumber: step,
            entities,
            edges: [],
            description,
            codeLineNumber,
            layout: "grid",
            meta: { symbols: symbols.join(""), ...meta },
        };
    };

    yield frame("Start with an empty symbol stream.", 0);
    step += 1;

    for (let index = 0; index < bits.length; index += 1) {
        currentBit = index;
        const bit = bits[index] ?? "0";
        yield frame(`Read bit ${bit}.`, 1);
        step += 1;

        if (bit === "0") {
            yield frame("A 0 is a high level followed by a low level.", 2);
            step += 1;
            symbols.push("H", "L");
        } else {
            yield frame("A 1 is a low level followed by a high level.", 3);
            step += 1;
            symbols.push("L", "H");
        }

        yield frame(
            `Append ${symbols.slice(-2).join("")} for a running total of ${symbols.length} symbols.`,
            4,
        );
        step += 1;
    }

    currentBit = bits.length;
    yield frame(
        `Done: ${bits.length} bits became ${symbols.length} symbols with a transition in every bit.`,
        5,
    );
}

const module: AlgorithmModule = {
    id: "manchester-encoding",
    name: "Manchester Encoding",
    category: "string",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: { bits: "10110010" },
    visualType: "grid",
    run,
    pseudocode: [
        "symbols ← empty",
        "for each bit b:",
        "if b = 0: emit high then low",
        "if b = 1: emit low then high",
        "append the two symbols to the output",
        "done: each bit maps to two symbols with a mid-bit transition",
    ],
    education: {
        intuition:
            "Manchester coding combines data and clock into one waveform. Instead of sending a level for the whole bit period, it always sends a transition in the middle: one direction for 0, the opposite for 1. The receiver can therefore synchronize on every bit, and long runs of identical data bits never produce a flat line.",
        invariants: [
            "Every data bit produces exactly two symbols.",
            "The two symbols of a bit always differ, so a transition occurs mid-bit.",
            "Under IEEE 802.3, 0 is high-low and 1 is low-high.",
        ],
        correctness:
            "The encoder maps each bit through a fixed two-symbol table. Since the two entries differ and each is applied to exactly one bit, concatenating them reproduces the input bit by bit while guaranteeing the transition the decoder uses to recover the clock.",
        complexityRationale:
            "The encoder visits each bit once and appends two symbols, so both time and output size are linear in the number of bits.",
        uses: [
            "Ethernet at 10 Mbit/s and other baseband serial links",
            "Contactless cards and RFID air interfaces",
            "Teaching clock recovery and line coding",
        ],
        references: [
            "IEEE 802.3, Ethernet, clause on the 10 Mbit/s physical layer",
            "Tanenbaum and Wetherall, Computer Networks, data link layer",
        ],
        workedExample:
            'For bits "10110010" the symbols are 01 10 01 01 10 10 01 10, giving "0110010110100110".',
    },
};

export default module;
