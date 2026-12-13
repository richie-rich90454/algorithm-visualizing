/**
 * elf-dynamic-linker.ts - ELF Dynamic Symbol Resolution and Relocation
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * When a dynamically linked program starts, its undefined symbols have to be
 * bound to definitions found in the executable and in the shared libraries it
 * loads. The loader builds one global scope with the executable first and the
 * libraries in load order, and for each symbol it keeps the first strong
 * definition it meets. Weak definitions are only a fallback: a strong
 * definition anywhere later in the scope still wins.
 *
 * Once a symbol is bound, each relocation entry turns the address into a slot
 * value. A GLOB_DAT or JUMP_SLOT relocation writes address + addend, while a
 * PC-relative relocation subtracts the place of the reference. JUMP_SLOT
 * entries may start unresolved and be patched on the first call through the
 * PLT, which is lazy binding.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(R * (L + S)) for R relocations, L libraries, and S symbols each
 *   Space: O(R + L + S) for the scope, the slots, and the resolution table
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - Row 0 holds one cell per relocation slot with its symbol and value.
 *   - Row 1 holds one cell per object in the global scope.
 *   - The slot or object under inspection is YELLOW (comparing); resolved
 *     slots turn GREEN (sorted); a weak fallback is PINK (highlight).
 *
 * ---------------------------------------------------------------------------
 * Properties
 *   - The executable is searched before any library.
 *   - A strong definition always beats a weak one, wherever it appears.
 *   - Among equal-strength definitions, the earlier object in the scope wins.
 *   - A JUMP_SLOT is patched at most once, on its first call.
 */

import type { AlgorithmModule, EntityState, MetaValue, VisualEntity, VisualFrame } from "@/types";

type SymbolKind = "defined" | "weak" | "undefined";
type RelocationKind = "GLOB_DAT" | "JUMP_SLOT" | "PC32";

interface SymbolSpec {
    name: string;
    kind: SymbolKind;
    value: number;
}

interface ObjectSpec {
    name: string;
    symbols: SymbolSpec[];
}

interface RelocationSpec {
    symbol: string;
    kind: RelocationKind;
    addend: number;
    offset: number;
}

interface Task {
    executable: ObjectSpec;
    libraries: ObjectSpec[];
    relocations: RelocationSpec[];
    calls: string[];
}

const DEFAULT_TASK: Task = {
    executable: {
        name: "exe",
        symbols: [
            { name: "main", kind: "defined", value: 0x400000 },
            { name: "helper", kind: "weak", value: 0x400100 },
            { name: "sqrt", kind: "weak", value: 0x400200 },
        ],
    },
    libraries: [
        {
            name: "libc.so",
            symbols: [
                { name: "puts", kind: "defined", value: 0x7f0000 },
                { name: "malloc", kind: "defined", value: 0x7f0100 },
            ],
        },
        {
            name: "libm.so",
            symbols: [
                { name: "sqrt", kind: "defined", value: 0x7f1000 },
                { name: "puts", kind: "defined", value: 0x7f1100 },
            ],
        },
    ],
    relocations: [
        { symbol: "puts", kind: "JUMP_SLOT", addend: 0, offset: 0x6000 },
        { symbol: "sqrt", kind: "GLOB_DAT", addend: 8, offset: 0x6008 },
        { symbol: "helper", kind: "PC32", addend: -4, offset: 0x6010 },
    ],
    calls: ["puts", "puts"],
};

function normalizeObject(value: unknown, fallback: ObjectSpec): ObjectSpec {
    const raw = (value as Partial<ObjectSpec> | null) ?? {};
    const symbols = Array.isArray(raw.symbols)
        ? raw.symbols
              .filter((symbol) => typeof symbol?.name === "string" && symbol.name.length > 0)
              .slice(0, 12)
              .map((symbol) => ({
                  name: symbol.name,
                  kind: (["defined", "weak", "undefined"].includes(String(symbol.kind)) ? symbol.kind : "undefined") as SymbolKind,
                  value: Math.max(0, Math.floor(Number(symbol.value ?? 0))),
              }))
        : fallback.symbols.map((symbol) => ({ ...symbol }));
    return { name: typeof raw.name === "string" && raw.name.length > 0 ? raw.name : fallback.name, symbols };
}

function normalize(input: unknown): Task {
    const raw = (input as Partial<Task> | null) ?? {};
    const executable = normalizeObject(raw.executable, DEFAULT_TASK.executable);
    const libraries = Array.isArray(raw.libraries) && raw.libraries.length > 0
        ? raw.libraries.slice(0, 6).map((library) => normalizeObject(library, DEFAULT_TASK.libraries[0] as ObjectSpec))
        : DEFAULT_TASK.libraries.map((library) => normalizeObject(library, library));
    const relocations = Array.isArray(raw.relocations) && raw.relocations.length > 0
        ? raw.relocations
              .filter((entry) => typeof entry?.symbol === "string")
              .slice(0, 8)
              .map((entry) => ({
                  symbol: entry.symbol,
                  kind: (["GLOB_DAT", "JUMP_SLOT", "PC32"].includes(String(entry.kind)) ? entry.kind : "GLOB_DAT") as RelocationKind,
                  addend: Math.trunc(Number(entry.addend ?? 0)),
                  offset: Math.max(0, Math.floor(Number(entry.offset ?? 0))),
              }))
        : DEFAULT_TASK.relocations.map((entry) => ({ ...entry }));
    const calls = Array.isArray(raw.calls)
        ? raw.calls.filter((call): call is string => typeof call === "string").slice(0, 8)
        : [...DEFAULT_TASK.calls];
    return { executable, libraries, relocations, calls };
}

function hex(value: number): string {
    const sign = value < 0 ? "-" : "";
    return `${sign}0x${Math.abs(value).toString(16)}`;
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task = normalize(input);
    const scope: ObjectSpec[] = [task.executable, ...task.libraries];
    const slots = task.relocations.map((relocation) => ({
        ...relocation,
        value: relocation.kind === "JUMP_SLOT" ? -1 : 0,
        resolved: relocation.kind !== "JUMP_SLOT",
        patches: 0,
    }));
    const bindings = new Map<string, { owner: string; address: number; weak: boolean }>();

    let activeSlot = -1;
    let activeObject = -1;
    let weakHighlight = false;
    let step = 0;

    const frame = (line: number, description: string, extra: Record<string, MetaValue> = {}): VisualFrame => {
        const entities: VisualEntity[] = [];
        slots.forEach((slot, index) => {
            entities.push({
                id: `slot-${index}`,
                type: "cell",
                label: `${slot.symbol}@${hex(slot.offset)} = ${slot.resolved ? hex(slot.value) : "resolver"}`,
                value: slot.value,
                state: (index === activeSlot ? "comparing" : slot.resolved ? "sorted" : "idle") as EntityState,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: 0, col: index, symbol: slot.symbol, kind: slot.kind, offset: slot.offset },
            });
        });
        scope.forEach((object, index) => {
            entities.push({
                id: `object-${index}`,
                type: "cell",
                label: `${object.name}: ${object.symbols.length} sym`,
                value: object.symbols.length,
                state: (index === activeObject ? (weakHighlight ? "highlight" : "comparing") : "idle") as EntityState,
                x: 0,
                y: 0,
                width: 0,
                height: 0,
                metadata: { row: 1, col: index, object: object.name, weakFallback: weakHighlight && index === activeObject },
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
                rows: 2,
                cols: Math.max(slots.length, scope.length),
                scope: scope.map((object) => object.name),
                resolved: [...bindings.entries()].map(([symbol, binding]) => `${symbol}=${binding.owner}:${hex(binding.address)}${binding.weak ? "(weak)" : ""}`),
                slots: slots.map((slot) => `${slot.symbol}@${hex(slot.offset)}=${slot.resolved ? hex(slot.value) : "resolver"}`),
                patches: slots.reduce((sum, slot) => sum + slot.patches, 0),
                ...extra,
            },
        };
    };

    yield frame(0, `Read the executable, ${task.libraries.length} shared library(ies), ${task.relocations.length} relocation(s), and ${task.calls.length} call(s).`);
    yield frame(1, `Global scope: ${scope.map((object) => object.name).join(" -> ")}; the executable is searched first.`);

    for (let index = 0; index < slots.length; index += 1) {
        const slot = slots[index] as (typeof slots)[number];
        activeSlot = index;
        activeObject = -1;
        weakHighlight = false;
        yield frame(2, `Relocation ${index}: resolve "${slot.symbol}" for ${slot.kind} at ${hex(slot.offset)}.`);

        let strong: { owner: string; address: number; weak: boolean } | null = null;
        let weak: { owner: string; address: number; weak: boolean } | null = null;

        const executableSymbol = task.executable.symbols.find((symbol) => symbol.name === slot.symbol);
        activeObject = 0;
        if (executableSymbol?.kind === "defined") {
            strong = { owner: task.executable.name, address: executableSymbol.value, weak: false };
        } else if (executableSymbol?.kind === "weak" && weak === null) {
            weak = { owner: task.executable.name, address: executableSymbol.value, weak: true };
        }
        yield frame(
            3,
            executableSymbol
                ? `Executable has ${slot.symbol} as ${executableSymbol.kind} at ${hex(executableSymbol.value)}${strong ? "; a strong definition is final." : weak ? "; remember it as a weak fallback." : "."}`
                : `Executable has no ${slot.symbol}.`,
        );

        for (let libraryIndex = 0; libraryIndex < task.libraries.length && strong === null; libraryIndex += 1) {
            const library = task.libraries[libraryIndex] as ObjectSpec;
            activeObject = libraryIndex + 1;
            const found = library.symbols.find((symbol) => symbol.name === slot.symbol);
            if (found?.kind === "defined") {
                strong = { owner: library.name, address: found.value, weak: false };
            } else if (found?.kind === "weak" && weak === null) {
                weak = { owner: library.name, address: found.value, weak: true };
            }
            yield frame(
                4,
                `Search ${library.name}: ${found ? `${slot.symbol} is ${found.kind} at ${hex(found.value)}` : `no ${slot.symbol}`}${strong ? "; stop, strong wins." : "."}`,
            );
        }

        if (strong === null && weak !== null) {
            weakHighlight = true;
            activeObject = scope.findIndex((object) => object.name === weak?.owner);
            yield frame(5, `No strong definition: fall back to the weak ${slot.symbol} in ${weak.owner} at ${hex(weak.address)}.`);
            weakHighlight = false;
        }
        const binding = strong ?? weak;
        if (binding !== null) bindings.set(slot.symbol, binding);

        const address = binding?.address ?? 0;
        const place = slot.kind === "PC32" ? address + slot.addend - (slot.offset + 4) : address + slot.addend;
        yield frame(
            6,
            `Value = ${slot.kind === "PC32" ? `${hex(address)} + (${slot.addend}) - (${hex(slot.offset)} + 4)` : `${hex(address)} + (${slot.addend})`} = ${hex(place)}.`,
            { relocation: `${slot.symbol}:${slot.kind}`, value: place },
        );

        slot.value = place;
        if (slot.kind !== "JUMP_SLOT") slot.resolved = true;
        yield frame(
            7,
            `Write ${hex(place)} into the ${slot.kind} slot at ${hex(slot.offset)}${slot.kind === "JUMP_SLOT" ? "; the PLT still holds the resolver until the first call." : "."}`,
        );
    }

    for (const call of task.calls) {
        const slot = slots.find((entry) => entry.symbol === call && entry.kind === "JUMP_SLOT");
        if (!slot) continue;
        activeSlot = slots.indexOf(slot);
        activeObject = -1;
        if (!slot.resolved) {
            slot.resolved = true;
            slot.patches += 1;
            yield frame(8, `First call to ${call}: resolve lazily and patch the slot to ${hex(slot.value)}.`);
        } else {
            yield frame(8, `Call ${call}: the slot is already patched to ${hex(slot.value)}, so jump directly.`);
        }
    }

    activeSlot = -1;
    activeObject = -1;
    yield frame(9, `Done: ${bindings.size} symbol(s) bound and ${slots.filter((slot) => slot.resolved).length} slot(s) resolved.`);
}

const module: AlgorithmModule = {
    id: "elf-dynamic-linker",
    name: "ELF Dynamic Symbol Resolution",
    category: "operating-systems",
    complexity: { time: "O(R·(L + S))", space: "O(R + L + S)" },
    defaultInput: DEFAULT_TASK,
    visualType: "grid",
    run,
    pseudocode: [
        "read the executable, the shared libraries, the relocations, and the PLT calls",
        "build the global scope: the executable first, then the libraries in load order",
        "for each relocation, take its symbol name",
        "   search the executable for a strong definition of the symbol",
        "   then search each library in order for the first strong definition",
        "   if none is strong, fall back to the first weak definition",
        "   compute the relocated value from the definition address and the addend",
        "   write the value into the GOT or PLT slot",
        "on the first call through a PLT slot, resolve it and patch the slot",
        "done: every slot points at the winning definition",
    ],
    education: {
        intuition:
            "A program compiled with shared libraries does not know where its functions live. The loader gives every symbol one address by walking a search order, and then rewrites the places that refer to it. Strong and weak definitions express how sure the author is: a strong one settles the question, a weak one is only used if nothing strong appears. Lazy binding delays the work until the first call, which is why a program that never calls a function never pays for resolving it.",
        invariants: [
            "The executable precedes every library in the scope.",
            "A strong definition, once found, is never replaced by a later one.",
            "A weak definition is remembered only when no strong one has been seen.",
            "A JUMP_SLOT is patched on its first call and never again.",
        ],
        correctness:
            "The scope is a fixed total order, and the resolution keeps the earliest strong definition or, failing that, the earliest weak one. Since every relocation's symbol is looked up in that same order, the winner is exactly the first strong definition in scope or the first weak one if no strong exists, which is the dynamic linker's rule. The relocation formulas are the usual ones: an absolute slot holds address + addend, and a PC-relative slot subtracts the address of the following instruction, offset + 4, because the displacement is measured from the end of the reference. The lazy patch writes the same value the eager path would have written, so binding time does not change the address.",
        complexityRationale:
            "Each of the R relocations scans up to L objects, and each object lookup scans up to S symbols, so the worst case is O(R·(L + S)). The scope, the slots, and the binding table each hold a linear number of entries.",
        uses: [
            "Starting any dynamically linked program on Linux or another ELF system",
            "Designing symbol interposition and library preloading (LD_PRELOAD)",
            "Understanding versioned symbols and ABI compatibility",
            "Teaching lazy binding and the PLT/GOT pair",
        ],
        references: [
            "TIS ELF Committee, Tool Interface Standard: Executable and Linking Format, 1995",
            "U. Drepper, How To Write Shared Libraries, 2011",
            "J. Levine, Linkers and Loaders, Morgan Kaufmann, 2000",
        ],
        workedExample:
            "With exe defining helper as weak and libc defining puts strongly, a JUMP_SLOT for puts skips the executable, finds puts in libc first (libm also defines it, but later), and writes the libc address plus its addend. A PC32 relocation for helper uses the executable's weak address, subtracts offset + 4, and stores the signed displacement. The first call to puts replaces the resolver stub with that address; the second call jumps straight there.",
    },
};

export default module;
