/**
 * superinstruction-fusion.ts - Superinstruction Fusion
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * A bytecode interpreter spends much of its time dispatching: fetch an opcode,
 * jump to its handler, and return. Many opcode sequences are so common that
 * fusing them into one superinstruction removes dispatches entirely. This
 * module scans a bytecode program and greedily replaces the longest matching
 * pattern, such as LOAD, LOAD, ADD, with a single fused instruction. The fused
 * program is semantically identical because every superinstruction expands
 * back to the instructions it replaced; only the number of dispatches drops.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(n * p) for n instructions and p patterns, each match O(pattern)
 *   Space: O(n) for the fused program and its expansions
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Row 0 holds the original instructions; a candidate span is YELLOW and
 *     consumed instructions are BLUE.
 *   - Row 1 holds the fused output produced so far in GREEN.
 *   - meta carries the scan position, the matched pattern, the expansion, and
 *     the dispatch counts before and after fusion.
 *
 * ---------------------------------------------------------------------------
 * Properties
 * ---------------------------------------------------------------------------
 *   - Deterministic: the greedy scan has no choices beyond the pattern order.
 *   - Terminates: every step advances the scan by at least one instruction.
 *   - Semantics preserving: concatenating all expansions equals the input.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

interface FusionInput {
    program?: unknown;
}

const DEFAULT_PROGRAM = [
    "LOAD a",
    "LOAD b",
    "ADD",
    "STORE c",
    "LOAD c",
    "PUSH 1",
    "ADD",
    "STORE d",
];

/** Patterns ordered longest first so the greedy scan prefers the widest match. */
const PATTERNS: Array<{ ops: string[]; name: string }> = [
    { ops: ["LOAD", "LOAD", "ADD"], name: "LOAD2_ADD" },
    { ops: ["LOAD", "ADD"], name: "LOAD_ADD" },
    { ops: ["LOAD", "STORE"], name: "LOAD_STORE" },
    { ops: ["LOAD", "PUSH"], name: "LOAD_PUSH" },
    { ops: ["PUSH", "ADD"], name: "PUSH_ADD" },
];

function mnemonic(instruction: string): string {
    return (instruction.trim().split(/\s+/)[0] ?? "").toUpperCase();
}

function normalize(input: unknown): string[] {
    const task = (input as FusionInput | null) ?? {};
    if (!Array.isArray(task.program)) return DEFAULT_PROGRAM;
    const program = (task.program as unknown[])
        .filter((entry): entry is string => typeof entry === "string" && entry.trim().length > 0)
        .slice(0, 24);
    return program.length > 0 ? program : DEFAULT_PROGRAM;
}

function matchAt(program: string[], pos: number): { ops: string[]; name: string } | null {
    for (const pattern of PATTERNS) {
        if (pos + pattern.ops.length > program.length) continue;
        let ok = true;
        for (let k = 0; k < pattern.ops.length; k += 1) {
            if (mnemonic(program[pos + k] as string) !== pattern.ops[k]) {
                ok = false;
                break;
            }
        }
        if (ok) return pattern;
    }
    return null;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const program = normalize(input);
    const fused: Array<{ label: string; expansion: string[] }> = [];
    let pos = 0;
    let span = 0;
    let pattern = "";
    let step = 0;

    const frame = (
        line: number,
        description: string,
        extra: Record<string, MetaValue> = {},
    ): VisualFrame => {
        const entities: VisualEntity[] = [];
        program.forEach((instruction, index) => {
            let state: EntityState = "idle";
            if (index >= pos && index < pos + span) state = "comparing";
            else if (index < pos) state = "visited";
            entities.push({
                id: `orig-${index}`,
                type: "cell",
                label: instruction,
                value: instruction,
                state,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: 0, col: index, mnemonic: mnemonic(instruction) },
            });
        });
        fused.forEach((entry, index) => {
            entities.push({
                id: `fused-${index}`,
                type: "cell",
                label: entry.label,
                value: entry.label,
                state: "sorted",
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: 1, col: index, expandsTo: entry.expansion.join(";") },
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
                pos,
                span,
                pattern,
                dispatchBefore: program.length,
                dispatchAfter: fused.length,
                fusedProgram: fused.map((entry) => entry.label),
                fusedExpansion: fused.map((entry) => [...entry.expansion]),
                ...extra,
            },
        };
    };

    yield frame(0, `Read ${program.length} instruction(s) and start with an empty fused program.`);

    while (pos < program.length) {
        yield frame(1, `Scan position ${pos}: ${program[pos]}.`, { instruction: program[pos] });
        const match = matchAt(program, pos);
        span = match ? match.ops.length : 1;
        pattern = match ? match.name : "";
        yield frame(
            2,
            match
                ? `Longest match at ${pos} is ${match.name} over ${match.ops.length} instructions.`
                : `No pattern matches at ${pos}; the single instruction is kept.`,
        );

        if (match) {
            const expansion = program.slice(pos, pos + span);
            fused.push({ label: match.name, expansion });
            yield frame(3, `Emit superinstruction ${match.name} and skip ${span} instruction(s).`, {
                expansion,
            });
        } else {
            const instruction = program[pos] as string;
            fused.push({ label: instruction, expansion: [instruction] });
            yield frame(4, `Emit ${instruction} unchanged and advance by one.`);
        }
        pos += span;
    }
    span = 0;
    pattern = "";

    yield frame(
        5,
        `Scan complete: ${fused.length} fused instruction(s) replace ${program.length}.`,
    );
    yield frame(
        6,
        `Dispatch count drops from ${program.length} to ${fused.length} (${program.length - fused.length} saved).`,
    );
    yield frame(7, `Done: fused program [${fused.map((entry) => entry.label).join(", ")}].`);
}

const module: AlgorithmModule = {
    id: "superinstruction-fusion",
    name: "Superinstruction Fusion",
    category: "compilers",
    complexity: { time: "O(n * p)", space: "O(n)" },
    defaultInput: { program: DEFAULT_PROGRAM },
    visualType: "grid",
    run,
    pseudocode: [
        "start: read the bytecode sequence and an empty fused program",
        "set the scan position to the first instruction",
        "try the longest superinstruction pattern at this position",
        "if a pattern matches, emit the fused instruction and skip its length",
        "otherwise emit the single instruction and advance by one",
        "continue until the scan reaches the end of the sequence",
        "report the dispatch count before and after fusion",
        "done: output the fused program",
    ],
    education: {
        intuition:
            "Interpreters pay a fixed cost for every instruction: decode it, jump to its handler, and come back. Adjacent instructions that always appear together can be replaced by one handler that does all of their work, so the same computation needs fewer dispatches. The transformation is safe because the superinstruction is defined to do exactly what its parts did, and greedy longest-match keeps the fused program small without changing its meaning.",
        invariants: [
            "The concatenation of every fused entry's expansion equals the original program.",
            "The scan position only moves forward, so every instruction belongs to exactly one fused entry.",
            "The fused program computes the same result as the original because each entry expands to its originals.",
            "Greedy matching picks the longest pattern available at each position.",
        ],
        correctness:
            "Each fused entry stores the exact slice of the original program it replaces, and the scan partitions the program into consecutive slices, so concatenating the expansions reconstructs the input. A superinstruction's semantics is defined as running its expansion in order, so replacing a slice by its fused opcode cannot change the machine state. By induction over the slices, the fused program and the original program produce identical results, while executing fewer dispatch steps.",
        complexityRationale:
            "At each position the scan tries a constant number of patterns, each of bounded length, so one position costs O(p) comparisons. There are n positions in the worst case and the position advances by at least one each time, giving O(n * p) time. The fused program and its stored expansions together hold at most n original instructions, so the space is linear.",
        uses: [
            "Bytecode interpreters and embedded virtual machines",
            "Direct-threaded code and selective inlining",
            "Reducing dispatch overhead in language runtimes",
            "Teaching the trade-off between code size and dispatch count",
        ],
        references: [
            "M. A. Ertl and D. Gregg, The Structure and Performance of Efficient Interpreters, Journal of Instruction-Level Parallelism, 2003",
            "I. Piumarta and F. Riccardi, Optimizing Direct Threaded Code by Selective Inlining, PLDI 1998",
            "A. Aho, M. Lam, R. Sethi, and J. Ullman, Compilers: Principles, Techniques, and Tools, Chapter 8",
        ],
        workedExample:
            "For LOAD a, LOAD b, ADD, STORE c, the scan matches LOAD, LOAD, ADD at position 0 and emits LOAD2_ADD. STORE c is kept alone. If the next instructions are LOAD c, PUSH 1, ADD, they fuse to LOAD_PUSH followed by ADD. The fused program has five instructions instead of eight.",
    },
};

export default module;
