/**
 * hdb3-line-coding.ts - High Density Bipolar of order 3 (HDB3) line code.
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * HDB3 is an AMI line code: a 1 becomes a pulse that alternates in polarity and
 * a 0 becomes no pulse. Long runs of zeros would starve the receiver's clock
 * recovery, so every group of four zeros is replaced by either 000V or B00V,
 * where V is a pulse that violates AMI alternation and B is a balancing pulse.
 * The pattern is chosen by the parity of the data pulses since the last V, so
 * the running DC sum stays bounded.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) - one symbol per input bit
 *   Space: O(n) - the output symbol stream
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - The input bits and the emitted symbols are shown side by side.
 *   - The bit being processed is YELLOW (comparing).
 *   - Substitution pulses V and B are BLUE (highlight).
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

export interface Hdb3Result {
    symbols: string[];
    substitutions: number;
    finalBalance: number;
}

/** Encode a bit string as HDB3 symbols: "+", "-", and "0". */
export function encodeHdb3(bits: string): Hdb3Result {
    const symbols: string[] = [];
    let lastPulse = 0;
    let onesSinceLastV = 0;
    let zeros = 0;
    let balance = 0;
    let substitutions = 0;
    for (const bit of bits) {
        if (bit === "1") {
            const sign = lastPulse === 0 ? 1 : -lastPulse;
            symbols.push(sign === 1 ? "+" : "-");
            lastPulse = sign;
            balance += sign;
            onesSinceLastV += 1;
            zeros = 0;
        } else if (bit === "0") {
            zeros += 1;
            symbols.push("0");
            if (zeros === 4) {
                if (onesSinceLastV % 2 === 0) {
                    const bSign = lastPulse === 0 ? 1 : -lastPulse;
                    symbols.splice(symbols.length - 4, 4, bSign === 1 ? "+" : "-", "0", "0", bSign === 1 ? "+" : "-");
                    lastPulse = bSign;
                    balance += 2 * bSign;
                } else {
                    const vSign = lastPulse === 0 ? 1 : lastPulse;
                    symbols.splice(symbols.length - 4, 4, "0", "0", "0", vSign === 1 ? "+" : "-");
                    lastPulse = vSign;
                    balance += vSign;
                }
                substitutions += 1;
                zeros = 0;
                onesSinceLastV = 0;
            }
        }
    }
    return { symbols, substitutions, finalBalance: balance };
}

function textEntities(parts: Array<{ text: string; state: EntityState }>): VisualEntity[] {
    const out: VisualEntity[] = [];
    let index = 0;
    for (const part of parts) {
        for (const ch of part.text) {
            out.push({
                id: `char-${index}`,
                type: "character",
                label: ch,
                value: ch,
                state: part.state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { index },
            });
            index += 1;
        }
    }
    return out;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { bits?: string } | null) ?? {};
    const raw = typeof task.bits === "string" ? task.bits : "1000010000110000";
    const bits = raw.replace(/[^01]/g, "").slice(0, 32);
    const symbols: string[] = [];
    let lastPulse = 0;
    let onesSinceLastV = 0;
    let zeros = 0;
    let balance = 0;
    let substitutions = 0;
    let step = 0;

    const frame = (description: string, line: number, cursor: number, mark = -1): VisualFrame => ({
        stepNumber: step++,
        entities: textEntities([
            { text: `in  ${bits}   `, state: "idle" },
            {
                text: `out ${symbols.join("")}`,
                state: mark >= 0 && mark === symbols.length - 1 ? "highlight" : "sorted",
            },
            { text: `   bal ${balance}`, state: "comparing" },
            { text: cursor >= 0 ? `   bit ${cursor}` : "", state: "comparing" },
        ]),
        edges: [],
        description,
        codeLineNumber: line,
        layout: "text",
        meta: { bits, symbols: [...symbols], substitutions, balance, cursor },
    });

    yield frame("Start with no previous pulse, a zero-run counter of zero, and a running balance of zero.", 0, -1);
    for (let i = 0; i < bits.length; i += 1) {
        const bit = bits.charAt(i);
        yield frame(`Take bit ${i}: ${bit}.`, 1, i);
        if (bit === "1") {
            const sign = lastPulse === 0 ? 1 : -lastPulse;
            symbols.push(sign === 1 ? "+" : "-");
            lastPulse = sign;
            balance += sign;
            onesSinceLastV += 1;
            zeros = 0;
            yield frame(`Emit ${sign === 1 ? "+" : "-"}, opposite the last pulse.`, 2, i, symbols.length - 1);
        } else {
            zeros += 1;
            symbols.push("0");
            yield frame(`Zero-run counter is now ${zeros}.`, 3, i);
            if (zeros === 4) {
                const useB = onesSinceLastV % 2 === 0;
                yield frame(
                    useB
                        ? `${onesSinceLastV} data pulse(s) since the last V is even, so choose B00V.`
                        : `${onesSinceLastV} data pulse(s) since the last V is odd, so choose 000V.`,
                    4,
                    i,
                );
                if (useB) {
                    const bSign = lastPulse === 0 ? 1 : -lastPulse;
                    symbols.splice(symbols.length - 4, 4, bSign === 1 ? "+" : "-", "0", "0", bSign === 1 ? "+" : "-");
                    lastPulse = bSign;
                    balance += 2 * bSign;
                } else {
                    const vSign = lastPulse === 0 ? 1 : lastPulse;
                    symbols.splice(symbols.length - 4, 4, "0", "0", "0", vSign === 1 ? "+" : "-");
                    lastPulse = vSign;
                    balance += vSign;
                }
                substitutions += 1;
                yield frame(`Emit ${symbols.slice(-4).join("")}; V repeats the last polarity.`, 5, i, symbols.length - 1);
                zeros = 0;
                onesSinceLastV = 0;
                yield frame("Reset the zero-run counter and the pulse parity.", 6, i, symbols.length - 1);
            }
        }
    }
    yield frame(
        `Done: ${symbols.join("")} with ${substitutions} substitution(s) and final balance ${balance}.`,
        7,
        -1,
        symbols.length - 1,
    );
}

const module: AlgorithmModule = {
    id: "hdb3-line-coding",
    name: "HDB3 Line Coding",
    category: "string",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: { bits: "1000010000110000" },
    visualType: "text",
    run,
    pseudocode: [
        "start with no previous pulse and a zero-run counter of zero",
        "for each input bit",
        "if the bit is 1 emit a pulse with polarity opposite the last pulse",
        "if the bit is 0 increase the zero-run counter",
        "when four zeros have accumulated choose 000V for odd pulse parity or B00V for even",
        "emit V with the polarity of the last pulse and B with the opposite polarity",
        "reset the zero-run counter and continue",
        "done: return the bipolar symbol stream",
    ],
    education: {
        intuition:
            "Plain AMI has no DC component because every 1 flips sign, but a long run of zeros leaves the line flat and the receiver loses its clock. HDB3 fixes this by spending one pulse on every fourth zero: the pulse either repeats the last polarity (V) or is preceded by a balancing pulse (B). The receiver sees a deliberate alternation violation and knows exactly where the substituted zeros were.",
        invariants: [
            "The symbol stream never contains four consecutive 0 symbols.",
            "Every V pulse has the same polarity as the pulse before it, which is the only place alternation is broken.",
            "A B pulse has the polarity opposite the previous pulse, so it obeys AMI.",
            "The running digital sum stays bounded, so the signal has no DC component.",
        ],
        correctness:
            "For a data 1 the encoder emits the opposite polarity of the previous pulse, preserving AMI. For four zeros it emits 000V or B00V; in both cases V repeats the last polarity, so it is the unique violation in the stream. The parity rule guarantees that the next V also violates: an odd number of data pulses flips the polarity an odd number of times, and an even number is paired with a leading B that flips it once more. A receiver can therefore locate each V, delete the V and any preceding B, and recover exactly four zeros, while every remaining pulse is a 1.",
        complexityRationale:
            "The encoder makes one pass over the bits and appends a constant number of symbols per bit, so both time and output size are linear. Only a few counters are kept.",
        uses: [
            "E1 and T1 digital carrier lines in telephony",
            "ISDN basic and primary rate interfaces",
            "Magnetic and optical recording that needs a bounded DC level",
        ],
        references: [
            "ITU-T Recommendation G.703: Physical/electrical characteristics of hierarchical digital interfaces",
            "Stallings, Data and Computer Communications, Chapter on digital transmission",
            "Cattermole, Principles of Digital Line Coding, International Journal of Electronics (1983)",
        ],
        workedExample:
            'The bits 100001 encode as +000+-. The second + repeats the first + polarity, marking V, so the receiver replaces 000+ with four zeros and reads the final - as a 1, recovering 100001.',
    },
};

export default module;
