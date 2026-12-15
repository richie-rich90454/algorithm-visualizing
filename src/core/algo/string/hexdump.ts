/**
 * hexdump.ts – Canonical Hex Dump Formatting
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A hex dump renders a byte sequence in rows of sixteen. Each row shows the
 * byte offset in hexadecimal, the bytes as two-digit hex pairs, and an ASCII
 * column where printable characters appear literally and everything else is a
 * dot. Rows are aligned with padding so the ASCII column stays in place.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n) – each byte is formatted once
 *   Space: O(n) for the displayed cells
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Every byte is a cell labeled with its hex value.
 *   - The byte being written is YELLOW (comparing).
 *   - Bytes already dumped are GREEN (sorted).
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - The offset column counts bytes, not characters.
 *   - Padding the last row is what keeps the ASCII column aligned.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

/** Bytes displayed per row. */
const ROW = 16;

/**
 * Render a byte as a printable ASCII character, or a dot.
 *
 * @param code The byte value.
 * @returns The character to show in the ASCII column.
 */
function printable(code: number): string {
    return code >= 32 && code <= 126 ? String.fromCharCode(code) : ".";
}

/**
 * Build the byte cells for a dump.
 *
 * @param bytes The input bytes.
 * @param states Optional index → state overrides.
 * @returns Cell entities in a sixteen-column grid.
 */
function makeCells(bytes: number[], states: Map<number, EntityState> = new Map()): VisualEntity[] {
    return bytes.map((byte, index) => ({
        id: `byte-${index}`,
        type: "cell" as const,
        label: byte.toString(16).padStart(2, "0"),
        value: byte,
        state: states.get(index) ?? "unvisited",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { index, row: Math.floor(index / ROW), col: index % ROW, ascii: printable(byte) },
    }));
}

/**
 * The hex dump generator.
 *
 * @param input `{ text }` – the bytes are the low byte of each character code.
 */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = (input as { text?: string } | null) ?? {};
    const text = typeof task.text === "string" ? task.text : "Hello, hexdump world!";
    const bytes = Array.from(text).map((char) => (char.codePointAt(0) ?? 0) & 0xff);
    const rows = Math.max(1, Math.ceil(bytes.length / ROW));

    let step = 0;

    yield {
        stepNumber: step,
        entities: makeCells(bytes),
        edges: [],
        description: `Dumping ${bytes.length} byte(s), ${ROW} per row.`,
        codeLineNumber: 0,
        layout: "grid",
        meta: { bytes: bytes.length, rows },
    };
    step += 1;

    for (let row = 0; row < rows; row += 1) {
        const start = row * ROW;
        const rowBytes = bytes.slice(start, start + ROW);
        const offset = start.toString(16).padStart(8, "0");

        const rowStates = new Map<number, EntityState>();
        for (let i = 0; i < bytes.length; i += 1) {
            const indexRow = Math.floor(i / ROW);
            rowStates.set(i, indexRow < row ? "sorted" : indexRow === row ? "active" : "unvisited");
        }

        yield {
            stepNumber: step,
            entities: makeCells(bytes, rowStates),
            edges: [],
            description: `Row ${row + 1} of ${rows} starts at byte ${start}.`,
            codeLineNumber: 1,
            layout: "grid",
            meta: { row, start },
        };
        step += 1;

        yield {
            stepNumber: step,
            entities: makeCells(bytes, rowStates),
            edges: [],
            description: `Offset 0x${offset}.`,
            codeLineNumber: 2,
            layout: "grid",
            meta: { row, offset },
        };
        step += 1;

        for (let col = 0; col < rowBytes.length; col += 1) {
            const index = start + col;
            const states = new Map<number, EntityState>();
            for (let i = 0; i < bytes.length; i += 1) {
                const indexRow = Math.floor(i / ROW);
                states.set(
                    i,
                    i === index ? "comparing" : indexRow < row || (indexRow === row && i < index) ? "sorted" : "unvisited",
                );
            }
            const hexSoFar = rowBytes
                .slice(0, col + 1)
                .map((byte) => byte.toString(16).padStart(2, "0"))
                .join(" ");

            yield {
                stepNumber: step,
                entities: makeCells(bytes, states),
                edges: [],
                description: `Byte ${index}: 0x${(bytes[index] ?? 0).toString(16).padStart(2, "0")} – hex column "${hexSoFar}".`,
                codeLineNumber: 3,
                layout: "grid",
                meta: { index, hex: hexSoFar },
            };
            step += 1;
        }

        if (rowBytes.length < ROW) {
            yield {
                stepNumber: step,
                entities: makeCells(bytes, rowStates),
                edges: [],
                description: `Short row: pad ${ROW - rowBytes.length} empty byte slot(s) before the ASCII column.`,
                codeLineNumber: 4,
                layout: "grid",
                meta: { row, padding: ROW - rowBytes.length },
            };
            step += 1;
        } else {
            yield {
                stepNumber: step,
                entities: makeCells(bytes, rowStates),
                edges: [],
                description: `Full row: no padding needed before the ASCII column.`,
                codeLineNumber: 4,
                layout: "grid",
                meta: { row, padding: 0 },
            };
            step += 1;
        }

        const ascii = rowBytes.map(printable).join("");

        yield {
            stepNumber: step,
            entities: makeCells(bytes, rowStates),
            edges: [],
            description: `ASCII column: "${ascii}".`,
            codeLineNumber: 5,
            layout: "grid",
            meta: { row, ascii },
        };
        step += 1;
    }

    const finalStates = new Map<number, EntityState>();
    for (let i = 0; i < bytes.length; i += 1) finalStates.set(i, "sorted");
    const hex = bytes.map((byte) => byte.toString(16).padStart(2, "0")).join(" ");
    const ascii = bytes.map(printable).join("");

    yield {
        stepNumber: step,
        entities: makeCells(bytes, finalStates),
        edges: [],
        description: `Done: ${bytes.length} byte(s) in ${rows} row(s).`,
        codeLineNumber: 6,
        layout: "grid",
        meta: { bytes: bytes.length, hex, ascii },
    };
}

/** The hex dump module, registered with the engine. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "A hex dump is a table: address on the left, raw bytes in the middle, readable text on the right. Grouping bytes in sixteens makes the offset column trivial to read because each row advances by exactly 0x10.",
        invariants: [
            "The row offset always equals sixteen times the row index.",
            "The ASCII column has one character per byte slot, with a dot for anything outside printable range.",
        ],
        correctness:
            "Each byte contributes exactly two hex digits and exactly one ASCII character, so the columns stay aligned as long as the final row is padded. Concatenating the rows therefore reproduces the input in order with no gaps or overlaps.",
        complexityRationale:
            "Every byte is visited a constant number of times, once for the hex pair and once for the ASCII character, so the work is linear in the input length. The output cells also grow linearly.",
        uses: [
            "Inspecting binary files and network captures",
            "Debugging text encodings and line endings",
            "Teaching the difference between bytes and characters",
        ],
        references: [
            "IEEE Std 1003.1, the POSIX od utility specification",
            "Kernighan and Pike, The Practice of Programming, Chapter 5",
        ],
        workedExample:
            "The four bytes 48 69 21 0a dump as \"48 69 21 0a\" with ASCII \"Hi!.\" because H, i, and ! are printable and the newline becomes a dot.",
    },
    id: "hexdump",
    name: "Hex Dump",
    category: "string",
    complexity: { time: "O(n)", space: "O(n)" },
    // Twenty bytes span two rows, so the padding branch of the last row is shown.
    defaultInput: { text: "Hello, hexdump world!" },
    visualType: "grid",
    run,
    pseudocode: [
        "take the input bytes, sixteen per row",
        "begin a new row at the current offset",
        "print the offset as eight hex digits",
        "print each byte of the row as two hex digits",
        "pad the final row when it holds fewer than sixteen bytes",
        "print the ASCII column, using a dot for non-printable bytes",
        "done: every byte has been shown",
    ],
};

export default module;
