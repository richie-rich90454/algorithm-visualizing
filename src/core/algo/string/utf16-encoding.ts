/**
 * utf16-encoding.ts - Encode Unicode code points as UTF-16 code units.
 *
 * UTF-16 stores every code point in one or two 16-bit units. Code points up
 * to U+FFFF take a single unit. Larger code points are first rebased by
 * subtracting 0x10000, which leaves a 20-bit value, and then split into a high
 * surrogate (0xD800 plus the top ten bits) and a low surrogate (0xDC00 plus
 * the bottom ten bits). The two surrogate ranges never overlap, so a decoder
 * can always tell where a pair starts.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) for n code points
 *   Space: O(n) for the produced units
 * ---------------------------------------------------------------------------
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

function hex(value: number, width = 4): string {
    return value.toString(16).toUpperCase().padStart(width, "0");
}

function cell(
    row: number,
    col: number,
    label: string,
    value: number,
    state: EntityState,
): VisualEntity {
    return {
        id: `cell-${row}-${col}`,
        type: "cell" as const,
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

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { text?: string } | null) ?? {};
    const text = typeof task.text === "string" ? task.text : "A€😀";
    // Lone surrogates are not valid code points; encode them as U+FFFD.
    const codePoints = Array.from(text).map((char) => {
        const cp = char.codePointAt(0) ?? 0;
        return cp >= 0xd800 && cp <= 0xdfff ? 0xfffd : cp;
    });

    const units: number[] = [];
    let active = -1;
    let step = 0;

    const frame = (
        description: string,
        codeLineNumber: number,
        meta: VisualFrame["meta"] = {},
    ): VisualFrame => {
        const entities: VisualEntity[] = [];
        codePoints.forEach((cp, index) => {
            const state: EntityState =
                index === active ? "active" : index < active ? "sorted" : "idle";
            entities.push(cell(0, index, String.fromCodePoint(cp), cp, state));
        });
        units.forEach((unit, index) => {
            entities.push(
                cell(
                    1,
                    index,
                    hex(unit),
                    unit,
                    index === units.length - 1 ? "comparing" : "sorted",
                ),
            );
        });
        return {
            stepNumber: step,
            entities,
            edges: [],
            description,
            codeLineNumber,
            layout: "grid",
            meta: { units: units.slice(), ...meta },
        };
    };

    yield frame(`Encode "${text}" (${codePoints.length} code point(s)) as UTF-16.`, 0);
    step += 1;

    for (let index = 0; index < codePoints.length; index += 1) {
        const cp = codePoints[index] ?? 0;
        active = index;
        yield frame(`Take code point U+${hex(cp)}.`, 1, { codePoint: cp });
        step += 1;

        if (cp <= 0xffff) {
            units.push(cp);
            yield frame(`U+${hex(cp)} fits in one unit: append ${hex(cp)}.`, 2, {
                codePoint: cp,
                width: 1,
            });
            step += 1;
        } else {
            const value = cp - 0x10000;
            yield frame(
                `U+${hex(cp)} is above FFFF: subtract 10000 to get the 20-bit value ${hex(value, 5)}.`,
                3,
                { codePoint: cp, value },
            );
            step += 1;

            const high = 0xd800 + (value >> 10);
            units.push(high);
            yield frame(`High surrogate: D800 + (${hex(value, 5)} >> 10) = ${hex(high)}.`, 4, {
                codePoint: cp,
                high,
            });
            step += 1;

            const low = 0xdc00 + (value & 0x3ff);
            units.push(low);
            yield frame(`Low surrogate: DC00 + (${hex(value, 5)} & 3FF) = ${hex(low)}.`, 5, {
                codePoint: cp,
                low,
            });
            step += 1;
        }
    }

    active = -1;
    const shown = units.map((unit) => hex(unit)).join(" ");
    yield frame(`Done: ${units.length} code unit(s): ${shown}.`, 6, { unitCount: units.length });
}

const module: AlgorithmModule = {
    id: "utf16-encoding",
    name: "UTF-16 Encoding",
    category: "string",
    complexity: { time: "O(n)", space: "O(n)" },
    defaultInput: { text: "A€😀" },
    visualType: "grid",
    run,
    pseudocode: [
        "start with the code points and an empty list of 16-bit units",
        "take the next code point cp",
        "if cp ≤ FFFF, append cp as a single unit",
        "otherwise set v ← cp - 10000, a 20-bit value",
        "append the high surrogate D800 + (v >> 10)",
        "append the low surrogate DC00 + (v & 3FF)",
        "done: return the code units",
    ],
    education: {
        intuition:
            "UTF-16 keeps the common code points in one 16-bit unit and reserves two special ranges, the high and low surrogates, for everything above U+FFFF. A pair always starts with a high surrogate, so the encoding stays unambiguous.",
        invariants: [
            "Every unit is a 16-bit value.",
            "A high surrogate lies in D800–DBFF and a low surrogate in DC00–DFFF.",
            "The two surrogates of a pair together encode exactly cp - 10000.",
        ],
        correctness:
            "For cp above FFFF, v = cp - 10000 is below 0x100000, so v >> 10 is at most 0x3FF and v & 0x3FF is at most 0x3FF. The high unit is therefore in D800–DBFF and the low unit in DC00–DFFF. A decoder computes ((high - D800) << 10) + (low - DC00) + 10000, which recovers cp.",
        complexityRationale:
            "Each code point is examined once and emits at most two units, so both the work and the output size are linear in the number of code points.",
        uses: [
            "Windows and Java internal string representations",
            "Serializing text in JSON where characters may exceed sixteen bits",
            "Teaching surrogate pairs and fixed-width encodings",
        ],
        references: [
            "The Unicode Consortium, The Unicode Standard, Chapter 3, 2024",
            "RFC 2781, UTF-16, an encoding of ISO 10646, 2000",
        ],
        workedExample:
            "😀 is U+1F600. Subtracting 10000 gives 0xF600. The high surrogate is D800 + (F600 >> 10) = D83D, and the low surrogate is DC00 + (F600 & 3FF) = DE00. The pair D83D DE00 decodes back to U+1F600.",
    },
};

export default module;
