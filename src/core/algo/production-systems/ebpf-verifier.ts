/**
 * ebpf-verifier.ts - Abstract-Interpretation Verifier for a Toy eBPF Program
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * Before the kernel runs an eBPF program it proves the program is safe. The
 * verifier walks every reachable path while tracking an abstract value for each
 * register: a scalar interval, a packet pointer with a byte offset, a stack
 * pointer, the context pointer, or "uninitialized". Loads from the packet are
 * checked against the packet length, loads from the stack must hit bytes that
 * were written first, and conditional branches split the state into a taken and
 * a fall-through case with refined intervals. A state that is already covered
 * by a wider state at the same program point is pruned, which keeps the search
 * finite. This is a toy instruction set, not the real kernel verifier.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 *   Time:  O(P * S) for P instructions and S explored abstract states
 *   Space: O(S) for the visited-state table and the worklist
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 *   - Row zero shows the ten registers; row one shows four stack slots.
 *   - Row two shows the program counter, explored states, and the verdict.
 *   - Failing checks are red; accepted exits are green.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

export type ToyInstr =
    | { op: "mov-ctx"; dst: number }
    | { op: "mov-imm"; dst: number; imm: number }
    | { op: "add"; dst: number; imm: number }
    | { op: "load"; dst: number; base: number; off: number; size: number }
    | { op: "store"; base: number; off: number; src: number; size: number }
    | { op: "jgt"; src: number; imm: number; off: number }
    | { op: "ja"; off: number }
    | { op: "exit" };

export type RegState =
    | { kind: "uninit" }
    | { kind: "scalar"; min: number; max: number }
    | { kind: "pkt"; off: number }
    | { kind: "stack"; off: number };

interface AbstractState {
    pc: number;
    regs: RegState[];
    stackInit: boolean[];
}

export interface VerifyEvent {
    kind:
        | "setup"
        | "entry"
        | "instr"
        | "transfer"
        | "check"
        | "branch"
        | "prune"
        | "error"
        | "exit"
        | "done";
    pc: number;
    regs: RegState[];
    stackInit: boolean[];
    explored: number;
    pruned: number;
    accepted: number;
    message: string;
    error?: string;
}

export interface VerifyResult {
    verdict: "accepted" | "rejected";
    errors: string[];
    acceptedPaths: number;
    explored: number;
    pruned: number;
    events: VerifyEvent[];
}

const STACK_SLOTS = 4;
const REGISTERS = 11;
// shortcut: fixed state cap, raise it if a genuinely large program is rejected
const STATE_LIMIT = 4096;

function entryState(): AbstractState {
    const regs: RegState[] = Array.from(
        { length: REGISTERS },
        () => ({ kind: "uninit" }) as RegState,
    );
    regs[10] = { kind: "stack", off: 0 };
    return { pc: 0, regs, stackInit: Array.from({ length: STACK_SLOTS }, () => false) };
}

function cloneState(state: AbstractState): AbstractState {
    return {
        pc: state.pc,
        regs: state.regs.map((reg) => ({ ...reg }) as RegState),
        stackInit: [...state.stackInit],
    };
}

function regText(reg: RegState): string {
    switch (reg.kind) {
        case "uninit":
            return "u";
        case "scalar":
            return reg.min === reg.max ? `${reg.min}` : `[${reg.min},${reg.max}]`;
        case "pkt":
            return `pkt+${reg.off}`;
        case "stack":
            return `stk${reg.off}`;
    }
}

function slotOf(off: number): number {
    return Math.floor((-off - 1) / 8);
}

/** True when `wide` covers `narrow` at the same program point. */
function subsumes(wide: AbstractState, narrow: AbstractState): boolean {
    if (wide.pc !== narrow.pc) return false;
    for (let i = 0; i < REGISTERS; i += 1) {
        const a = wide.regs[i]!;
        const b = narrow.regs[i]!;
        if (a.kind !== b.kind) return false;
        if (a.kind === "scalar" && b.kind === "scalar" && (a.min > b.min || a.max < b.max))
            return false;
        if (
            (a.kind === "pkt" || a.kind === "stack") &&
            (b.kind === "pkt" || b.kind === "stack") &&
            a.off !== b.off
        ) {
            return false;
        }
    }
    return narrow.stackInit.every((initialized, slot) => !initialized || wide.stackInit[slot]);
}

/** Build the default program, optionally with a planted flaw. */
export function buildProgram(
    options: { uninitialized?: boolean; outOfBounds?: boolean } = {},
): ToyInstr[] {
    const offset = options.outOfBounds ? 30 : 14;
    const program: ToyInstr[] = [
        { op: "mov-ctx", dst: 1 },
        { op: "add", dst: 1, imm: offset },
        { op: "load", dst: 2, base: 1, off: 0, size: 1 },
    ];
    if (options.uninitialized) {
        program.push({ op: "load", dst: 4, base: 10, off: -8, size: 8 });
    }
    program.push(
        { op: "jgt", src: 2, imm: 2, off: 2 },
        { op: "add", dst: 2, imm: 1 },
        { op: "ja", off: -3 },
        { op: "mov-imm", dst: 0, imm: 1 },
        { op: "exit" },
    );
    return program;
}

/** Abstractly interpret every reachable path of the program. */
export function verify(program: ToyInstr[], packetLength: number): VerifyResult {
    const events: VerifyEvent[] = [];
    const errors: string[] = [];
    const visited: AbstractState[] = [];
    const worklist: AbstractState[] = [entryState()];
    let explored = 0;
    let pruned = 0;
    let accepted = 0;

    const pushEvent = (event: Omit<VerifyEvent, "explored" | "pruned" | "accepted">): void => {
        events.push({ ...event, explored, pruned, accepted });
    };

    pushEvent({
        kind: "setup",
        pc: 0,
        regs: entryState().regs,
        stackInit: entryState().stackInit,
        message: `Read a ${program.length}-instruction program for a ${packetLength}-byte packet.`,
    });
    pushEvent({
        kind: "entry",
        pc: 0,
        regs: entryState().regs,
        stackInit: entryState().stackInit,
        message:
            "Entry state: r10 is the stack pointer, every other register starts uninitialized.",
    });

    while (worklist.length > 0 && errors.length === 0 && explored < STATE_LIMIT) {
        const state = worklist.pop()!;
        if (state.pc >= program.length) {
            const message = `pc ${state.pc}: control fell off the end without exit`;
            errors.push(message);
            pushEvent({
                kind: "error",
                pc: state.pc,
                regs: state.regs,
                stackInit: state.stackInit,
                message,
                error: "missing exit",
            });
            continue;
        }
        if (visited.some((seen) => subsumes(seen, state))) {
            pruned += 1;
            pushEvent({
                kind: "prune",
                pc: state.pc,
                regs: state.regs,
                stackInit: state.stackInit,
                message: `Prune pc ${state.pc}: a wider state at the same point was already verified.`,
            });
            continue;
        }
        visited.push(cloneState(state));
        explored += 1;
        const instruction = program[state.pc]!;
        pushEvent({
            kind: "instr",
            pc: state.pc,
            regs: state.regs,
            stackInit: state.stackInit,
            message: `pc ${state.pc}: execute the ${instruction.op} instruction.`,
        });

        const fail = (reason: string): void => {
            const message = `pc ${state.pc}: ${reason}`;
            errors.push(message);
            pushEvent({
                kind: "error",
                pc: state.pc,
                regs: state.regs,
                stackInit: state.stackInit,
                message,
                error: reason,
            });
        };

        switch (instruction.op) {
            case "mov-ctx": {
                state.regs[instruction.dst] = { kind: "pkt", off: 0 };
                break;
            }
            case "mov-imm": {
                state.regs[instruction.dst] = {
                    kind: "scalar",
                    min: instruction.imm,
                    max: instruction.imm,
                };
                break;
            }
            case "add": {
                const reg = state.regs[instruction.dst]!;
                if (reg.kind === "scalar") {
                    state.regs[instruction.dst] = {
                        kind: "scalar",
                        min: reg.min + instruction.imm,
                        max: reg.max + instruction.imm,
                    };
                } else if (reg.kind === "pkt" || reg.kind === "stack") {
                    state.regs[instruction.dst] = { ...reg, off: reg.off + instruction.imm };
                } else {
                    fail(`cannot add to an ${reg.kind} register`);
                }
                break;
            }
            case "load": {
                const base = state.regs[instruction.base]!;
                if (base.kind === "pkt") {
                    if (
                        base.off + instruction.off < 0 ||
                        base.off + instruction.off + instruction.size > packetLength
                    ) {
                        fail(
                            `packet load [${base.off + instruction.off}, +${instruction.size}) exceeds length ${packetLength}`,
                        );
                    } else {
                        state.regs[instruction.dst] = { kind: "scalar", min: 0, max: 255 };
                        pushEvent({
                            kind: "check",
                            pc: state.pc,
                            regs: state.regs,
                            stackInit: state.stackInit,
                            message: `Packet load at ${base.off + instruction.off} of ${instruction.size} byte(s) fits in ${packetLength}.`,
                        });
                    }
                } else if (base.kind === "stack") {
                    const start = base.off + instruction.off;
                    if (start > -1 || start - instruction.size + 1 < -STACK_SLOTS * 8) {
                        fail(`stack load at ${start} is outside the stack`);
                    } else {
                        const first = slotOf(start);
                        const last = slotOf(start - instruction.size + 1);
                        const initialized = Array.from(
                            { length: last - first + 1 },
                            (_, i) => state.stackInit[first + i],
                        );
                        if (initialized.some((flag) => !flag)) {
                            fail(`stack load at ${start} reads an uninitialized slot`);
                        } else {
                            state.regs[instruction.dst] = { kind: "scalar", min: 0, max: 255 };
                            pushEvent({
                                kind: "check",
                                pc: state.pc,
                                regs: state.regs,
                                stackInit: state.stackInit,
                                message: `Stack load at ${start} touches only initialized slots.`,
                            });
                        }
                    }
                } else {
                    fail(`load through an ${base.kind} register`);
                }
                break;
            }
            case "store": {
                const base = state.regs[instruction.base]!;
                const src = state.regs[instruction.src]!;
                if (base.kind !== "stack") {
                    fail("stores are only allowed to the stack in this toy verifier");
                } else if (src.kind === "uninit") {
                    fail("store of an uninitialized register");
                } else {
                    const start = base.off + instruction.off;
                    if (start > -1 || start - instruction.size + 1 < -STACK_SLOTS * 8) {
                        fail(`stack store at ${start} is outside the stack`);
                    } else {
                        const first = slotOf(start);
                        const last = slotOf(start - instruction.size + 1);
                        for (let slot = first; slot <= last; slot += 1)
                            state.stackInit[slot] = true;
                    }
                }
                break;
            }
            case "jgt": {
                const src = state.regs[instruction.src]!;
                if (src.kind !== "scalar") {
                    fail(`branch compares an ${src.kind} register`);
                    break;
                }
                const taken = cloneState(state);
                taken.pc = state.pc + instruction.off + 1;
                const takenReg = taken.regs[instruction.src]!;
                if (takenReg.kind === "scalar")
                    takenReg.min = Math.max(takenReg.min, instruction.imm + 1);
                const fall = cloneState(state);
                fall.pc = state.pc + 1;
                const fallReg = fall.regs[instruction.src]!;
                if (fallReg.kind === "scalar") fallReg.max = Math.min(fallReg.max, instruction.imm);
                pushEvent({
                    kind: "branch",
                    pc: state.pc,
                    regs: state.regs,
                    stackInit: state.stackInit,
                    message: `Branch on r${instruction.src} > ${instruction.imm}: taken keeps [${instruction.imm + 1}, max], fall-through keeps [min, ${instruction.imm}].`,
                });
                if (takenReg.kind === "scalar" && takenReg.min <= takenReg.max)
                    worklist.push(taken);
                if (fallReg.kind === "scalar" && fallReg.min <= fallReg.max) worklist.push(fall);
                continue;
            }
            case "ja": {
                const target = state.pc + instruction.off + 1;
                const next = cloneState(state);
                next.pc = target;
                worklist.push(next);
                pushEvent({
                    kind: "transfer",
                    pc: state.pc,
                    regs: next.regs,
                    stackInit: next.stackInit,
                    message: `Unconditional jump from pc ${state.pc} to ${target}.`,
                });
                continue;
            }
            case "exit": {
                const r0 = state.regs[0]!;
                if (r0.kind === "uninit") {
                    fail("exit with an uninitialized return value r0");
                } else {
                    accepted += 1;
                    pushEvent({
                        kind: "exit",
                        pc: state.pc,
                        regs: state.regs,
                        stackInit: state.stackInit,
                        message: `Exit with r0=${regText(r0)}; this path is safe.`,
                    });
                }
                continue;
            }
        }

        const next = cloneState(state);
        next.pc = state.pc + 1;
        worklist.push(next);
        pushEvent({
            kind: "transfer",
            pc: state.pc,
            regs: next.regs,
            stackInit: next.stackInit,
            message: `Transfer pc ${state.pc}: state updated and control moves to ${next.pc}.`,
        });
    }

    if (errors.length === 0 && worklist.length > 0) {
        const message = `state limit ${STATE_LIMIT} reached with ${worklist.length} state(s) pending; rejecting to keep verification bounded`;
        errors.push(message);
        pushEvent({
            kind: "error",
            pc: -1,
            regs: entryState().regs,
            stackInit: entryState().stackInit,
            message,
            error: "state limit",
        });
    }

    const verdict: "accepted" | "rejected" =
        errors.length === 0 && accepted > 0 ? "accepted" : "rejected";
    pushEvent({
        kind: "done",
        pc: -1,
        regs: entryState().regs,
        stackInit: entryState().stackInit,
        message: `Verdict ${verdict}: ${accepted} accepted path(s), ${explored} explored state(s), ${pruned} pruned, ${errors.length} error(s).`,
    });
    return { verdict, errors, acceptedPaths: accepted, explored, pruned, events };
}

function makeEntities(
    regs: RegState[],
    stackInit: boolean[],
    pc: number,
    explored: number,
    verdict: string,
): VisualEntity[] {
    const entities: VisualEntity[] = [];
    for (let i = 0; i < REGISTERS; i += 1) {
        const reg = regs[i] ?? ({ kind: "uninit" } as RegState);
        entities.push({
            id: `reg-${i}`,
            type: "cell",
            label: `r${i}=${regText(reg)}`,
            value: regText(reg),
            state: reg.kind === "uninit" ? "idle" : reg.kind === "scalar" ? "sorted" : "visited",
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { row: 0, col: i, kind: reg.kind },
        });
    }
    for (let slot = 0; slot < STACK_SLOTS; slot += 1) {
        entities.push({
            id: `stack-${slot}`,
            type: "cell",
            label: stackInit[slot] ? `s${slot}=init` : `s${slot}=empty`,
            value: stackInit[slot] ? 1 : 0,
            state: stackInit[slot] ? "sorted" : "idle",
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { row: 1, col: slot },
        });
    }
    entities.push({
        id: "status-pc",
        type: "cell",
        label: `pc=${pc}`,
        value: pc,
        state: "active",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { row: 2, col: 0 },
    });
    entities.push({
        id: "status-explored",
        type: "cell",
        label: `states=${explored}`,
        value: explored,
        state: "visited",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { row: 2, col: 1 },
    });
    entities.push({
        id: "status-verdict",
        type: "cell",
        label: verdict,
        value: verdict,
        state: verdict === "accepted" ? "sorted" : verdict === "rejected" ? "error" : "comparing",
        x: 0,
        y: 0,
        width: 0,
        height: 0,
        metadata: { row: 2, col: 2 },
    });
    return entities;
}

function lineFor(kind: VerifyEvent["kind"]): number {
    switch (kind) {
        case "setup":
            return 0;
        case "entry":
            return 1;
        case "instr":
            return 2;
        case "transfer":
            return 3;
        case "check":
        case "error":
            return 4;
        case "branch":
            return 5;
        case "prune":
            return 6;
        case "exit":
            return 7;
        case "done":
            return 8;
    }
}

function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as {
            packetLength?: number;
            uninitialized?: boolean;
            outOfBounds?: boolean;
        } | null) ?? {};
    const packetLength = Math.max(0, Math.trunc(task.packetLength ?? 20));
    const program = buildProgram({
        uninitialized: task.uninitialized,
        outOfBounds: task.outOfBounds,
    });
    const result = verify(program, packetLength);
    const base = {
        packetLength,
        programLength: program.length,
        verdict: result.verdict,
        errors: result.errors,
        acceptedPaths: result.acceptedPaths,
        explored: result.explored,
        pruned: result.pruned,
        rows: 3,
        cols: REGISTERS,
    };

    let step = 0;
    for (const event of result.events) {
        const running =
            event.kind === "done" ? result.verdict : event.error ? "rejected" : "checking";
        yield {
            stepNumber: step,
            entities: makeEntities(event.regs, event.stackInit, event.pc, event.explored, running),
            edges: [],
            description: event.message,
            codeLineNumber: lineFor(event.kind),
            layout: "grid",
            meta: {
                ...base,
                event: event.kind,
                pc: event.pc,
                explored: event.explored,
                pruned: event.pruned,
                accepted: event.accepted,
                error: event.error ?? "",
                registers: event.regs.map((reg) => regText(reg)),
                stackInit: event.stackInit.map((flag) => (flag ? 1 : 0)),
                ...(event.kind === "done" ? { done: true } : {}),
            },
        };
        step += 1;
    }
}

const module: AlgorithmModule = {
    education: {
        intuition:
            "A verifier cannot run a program on every possible input, so it reasons about sets of values instead. Each register holds an interval or a pointer with a known offset, and every instruction updates those descriptions. When a load might leave the packet or touch unwritten stack, the verifier rejects the whole program. When two paths meet, a state that is no more precise than one already checked is dropped, which is what makes the search terminate.",
        invariants: [
            "Every scalar value lies inside the recorded closed interval.",
            "A packet pointer offset plus the access size never exceeds the packet length on an accepted path.",
            "A stack slot is marked initialized only after a store writes every byte of it.",
            "A pruned state is covered by an already explored state at the same program point.",
        ],
        correctness:
            "The abstract transfer functions over-approximate the concrete ones: interval arithmetic contains every concrete scalar, pointer offsets are tracked exactly, and a branch refines the interval to the values that satisfy its condition. Therefore any concrete execution follows some explored abstract path. A load is accepted only if the abstract bounds prove it is in range and initialized, so an accepted program cannot perform an invalid access. Errors on any reachable path reject the program, which is sound but may be conservative.",
        complexityRationale:
            "Each explored state processes one instruction with constant work per register, and the visited table is scanned for subsumption. With P instructions and S explored states the time is O(P * S) and the space is O(S) for the visited table plus the worklist.",
        uses: [
            "Loading eBPF programs into the Linux kernel",
            "Static analysis of sandboxed bytecode",
            "A teaching model for abstract interpretation and state pruning",
        ],
        references: [
            "Linux kernel documentation, eBPF verifier",
            "Nielson, Nielson, and Hankin, Principles of Program Analysis, 1999",
        ],
        workedExample:
            "The default program points r1 at the packet, adds 14, and loads one byte into r2. With a 20-byte packet the load at offset 14 is in range, so r2 becomes [0,255]. The branch on r2 > 2 sends [3,255] to the exit and loops on [0,2]; the next loop state [1,3] is pruned because [0,255] at the same point already covers it. With a 10-byte packet the same load is rejected because offset 14 plus one byte exceeds the length.",
    },
    id: "ebpf-verifier",
    name: "eBPF Verifier (Abstract Interpretation)",
    category: "production-systems",
    complexity: { time: "O(P * S)", space: "O(S)" },
    defaultInput: { packetLength: 20 },
    visualType: "grid",
    run,
    pseudocode: [
        "read the program and the packet length",
        "initialize the worklist with the entry state: packet pointer in r1, stack pointer in r10",
        "pop a state and fetch its instruction",
        "transfer the instruction over the abstract register values",
        "check packet loads against the length and stack loads against initialization, rejecting on failure",
        "on a conditional branch, split into taken and fall-through states",
        "record the state at its program point, pruning it when a wider state was already seen",
        "accept a path when it reaches exit with r0 set",
        "done: report the verdict and the number of explored states",
    ],
};

export default module;
