/**
 * two-pass-assembler.ts - Two-Pass Assembler
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * An assembler turns symbolic instructions into machine words, but operands
 * may name labels that are defined later in the file. One pass cannot emit
 * correct code for a forward jump, so the classic assembler makes two:
 *
 *   Pass 1: walk the lines keeping a location counter, and record every
 *           label together with the address it denotes. Instruction sizes
 *           are known from the mnemonic, so addresses are exact.
 *   Pass 2: walk the lines again, resolve each operand (a literal number or
 *           a label looked up in the symbol table), and emit the opcode and
 *           operand words.
 *
 * The symbol table built in pass 1 is what makes forward references work in
 * pass 2, and the location counter restarts at zero for the second walk.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(L) for L source lines, since each pass visits every line once
 *   Space: O(L + S) for the object code and the S label entries
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Row 0 holds one cell per source line, labeled with its text. The cell
 *     shows the address it was assigned once pass 1 reaches it.
 *   - Row 1 holds one cell per label. It reads "name=?" until pass 1 defines
 *     it, then shows "name=address".
 *   - The line being processed is YELLOW (comparing); assigned lines are
 *     BLUE (visited); defined labels are PINK (highlight).
 *   - meta carries the current pass, the location counter, the symbol table,
 *     and the emitted object code.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

interface ParsedLine {
    raw: string;
    label: string | null;
    mnemonic: string;
    operand: string | null;
    size: number;
}

const OPCODES: Record<string, number> = {
    HALT: 0,
    LOAD: 1,
    STORE: 2,
    ADD: 3,
    SUB: 4,
    JMP: 5,
    JZ: 6,
    JNZ: 7,
};

const DEFAULT_SOURCE = [
    "start: LOAD 5",
    "loop:  SUB 1",
    "       JNZ loop",
    "       JMP done",
    "       STORE 0",
    "done:  HALT",
];

/** Split one line into an optional label, a mnemonic, and an operand. */
function parseLine(raw: string): ParsedLine {
    const text = (raw.split(";")[0] ?? "").trim();
    let label: string | null = null;
    let rest = text;
    const colon = text.indexOf(":");
    if (colon >= 0) {
        label = text.slice(0, colon).trim() || null;
        rest = text.slice(colon + 1).trim();
    }
    const [head = "", tail = ""] = rest.split(/\s+/);
    const mnemonic = head.toUpperCase();
    return {
        raw: text,
        label,
        mnemonic,
        operand: tail.length > 0 ? tail : null,
        size: mnemonic === "HALT" || mnemonic === "" ? 1 : 2,
    };
}

function normalize(input: unknown): ParsedLine[] {
    const task = (input as { source?: unknown } | null) ?? {};
    const raw = Array.isArray(task.source)
        ? (task.source as unknown[]).filter((line): line is string => typeof line === "string")
        : DEFAULT_SOURCE;
    const parsed = raw.map(parseLine).filter((line) => line.mnemonic.length > 0);
    return parsed.length > 0 ? parsed : DEFAULT_SOURCE.map(parseLine);
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const lines = normalize(input);
    const labels: string[] = [];
    for (const line of lines) {
        if (line.label && !labels.includes(line.label)) labels.push(line.label);
    }

    const symbolTable = new Map<string, number>();
    const addresses: number[] = lines.map(() => -1);
    const encodings: number[][] = lines.map(() => []);
    const objectCode: number[] = [];
    let location = 0;
    let current = -1;
    let pass = 1;
    let step = 0;

    const frame = (
        description: string,
        line: number,
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const entities: VisualEntity[] = [];
        lines.forEach((src, index) => {
            const address = addresses[index] ?? -1;
            let state: EntityState = "idle";
            if (index === current) state = "comparing";
            else if (address >= 0) state = "visited";
            entities.push({
                id: `line-${index}`,
                type: "cell" as const,
                label: src.raw || "(empty)",
                value: address,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: {
                    row: 0,
                    col: index,
                    address,
                    encoded: (encodings[index] ?? []).join(" "),
                },
            });
        });
        labels.forEach((label, index) => {
            const value = symbolTable.get(label);
            entities.push({
                id: `sym-${index}`,
                type: "cell" as const,
                label: value === undefined ? `${label}=?` : `${label}=${value}`,
                value: value ?? -1,
                state: value === undefined ? "unvisited" : "highlight",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: 1, col: index, label, defined: value !== undefined },
            });
        });
        return {
            stepNumber: step++,
            entities,
            edges: [],
            description,
            codeLineNumber: line,
            layout: "grid",
            meta: {
                pass,
                location,
                current,
                labelCount: labels.length,
                symbolTable: Object.fromEntries(
                    [...symbolTable.entries()].sort((a, b) => a[0].localeCompare(b[0])),
                ),
                objectCode: [...objectCode],
                ...extra,
            },
        };
    };

    yield frame(`Read ${lines.length} instruction(s) with ${labels.length} label(s).`, 0);
    yield frame("Location counter starts at 0 for pass 1.", 1);

    for (let index = 0; index < lines.length; index += 1) {
        const src = lines[index] as ParsedLine;
        current = index;
        addresses[index] = location;
        yield frame(`Pass 1, line ${index}: ${src.raw || "(empty)"}.`, 2);
        if (src.label) symbolTable.set(src.label, location);
        yield frame(
            src.label
                ? `Record label ${src.label} at address ${location}.`
                : `Line ${index} has no label; nothing to record.`,
            3,
        );
        location += src.size;
        yield frame(`Advance the location counter by ${src.size} to ${location}.`, 4);
    }

    current = -1;
    location = 0;
    pass = 2;
    yield frame(`Pass 2 starts at address 0 with ${symbolTable.size} known label(s).`, 5);

    for (let index = 0; index < lines.length; index += 1) {
        const src = lines[index] as ParsedLine;
        current = index;
        let operand: number | null = null;
        if (src.operand !== null) {
            operand = /^-?\d+$/.test(src.operand)
                ? Number(src.operand)
                : (symbolTable.get(src.operand) ?? 0);
        }
        yield frame(
            src.operand === null
                ? `Line ${index}: ${src.mnemonic} takes no operand.`
                : `Resolve ${src.operand} to ${operand} for ${src.mnemonic}.`,
            6,
            { operand, resolved: operand },
        );
        const code = [OPCODES[src.mnemonic] ?? 0];
        if (src.size === 2) code.push(operand ?? 0);
        encodings[index] = code;
        objectCode.push(...code);
        yield frame(`Emit ${code.join(" ")} at address ${location}.`, 7);
        location += src.size;
    }

    current = -1;
    yield frame(
        `Done: ${objectCode.length} machine word(s) and ${symbolTable.size} symbol(s).`,
        8,
        { words: objectCode.length },
    );
}

const module: AlgorithmModule = {
    id: "two-pass-assembler",
    name: "Two-Pass Assembler",
    category: "compilers",
    complexity: { time: "O(L)", space: "O(L + S)" },
    defaultInput: { source: DEFAULT_SOURCE },
    visualType: "grid",
    run,
    pseudocode: [
        "read the source lines and split each into an optional label, a mnemonic, and an operand",
        "set the location counter to 0 for pass 1",
        "for each instruction line",
        "  if it has a label, record label -> location counter",
        "  location counter <- location counter + instruction size",
        "reset the location counter to 0 and begin pass 2",
        "for each instruction, resolve every operand: a literal number or a label lookup",
        "emit the opcode word and, if the instruction takes one, the operand word",
        "done: report the symbol table and the object code",
    ],
    education: {
        intuition:
            "Assembly is written for humans: jumps name labels, not addresses. A label's address depends on the sizes of the instructions before it, so the assembler first walks the whole file just to assign addresses, then walks it again to translate names into numbers. Splitting the job this way lets a jump point forward to a label that has not been seen yet.",
        invariants: [
            "In pass 1, the location counter equals the address where the next instruction will be placed.",
            "Every label maps to exactly one address, the address of the instruction that carries it.",
            "In pass 2, every operand is either a literal number or a label already present in the symbol table.",
            "The object code length equals the sum of the instruction sizes.",
        ],
        correctness:
            "Pass 1 visits the instructions in order and adds each size to the counter, so when it reaches a label the counter is exactly the address of that label's instruction regardless of where the label is used. Pass 2 replays the same sizes in the same order, so its counter matches the pass-1 addresses, and looking up a forward label returns the value recorded earlier. Every emitted word is therefore the encoding of the instruction at the address the source intended.",
        complexityRationale:
            "Each pass touches every source line once, and parsing a line is constant work, so the time is linear in the number of lines. The object code holds at most two words per instruction, and the symbol table holds one entry per label, giving linear space.",
        uses: [
            "Assembling boot loaders and firmware where forward jumps are common",
            "Teaching the separation between address assignment and encoding",
            "Small virtual machines and retro computer toolchains",
            "The front end of linkers, which resolve symbols across object files",
        ],
        references: [
            "A. Aho, M. Lam, R. Sethi, J. Ullman, Compilers: Principles, Techniques, and Tools, Chapter 6",
            "D. Patterson and J. Hennessy, Computer Organization and Design, Chapter 2",
            "A. Tanenbaum, Structured Computer Organization, Chapter on assemblers",
        ],
        workedExample:
            "For the default program, LOAD is two words at address 0, so loop is at 2, JNZ at 4, JMP at 6, STORE at 8, and done is at 10. Pass 2 encodes JMP done as 5 10 and JNZ loop as 7 2, which is only possible because pass 1 already knew both addresses.",
    },
};

export default module;
