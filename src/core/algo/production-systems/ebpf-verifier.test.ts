/** ebpf-verifier.test.ts - Concrete-execution oracle, verdicts, frame shape, termination. */

import { describe, expect, it } from "vitest";
import mod, { buildProgram, verify, type ToyInstr } from "./ebpf-verifier";
import type { VisualFrame } from "@/types";

type CVal =
    | { kind: "uninit" }
    | { kind: "scalar"; v: number }
    | { kind: "pkt"; off: number }
    | { kind: "stack"; off: number }
    | { kind: "ctx"; off: number };

interface ConcreteResult {
    error: string | null;
    exits: number[];
}

/** Independent concrete interpreter over a fixed packet of bytes. */
function concrete(program: ToyInstr[], packet: number[]): ConcreteResult {
    const regs: CVal[] = Array.from({ length: 11 }, () => ({ kind: "uninit" }) as CVal);
    regs[10] = { kind: "stack", off: 0 };
    const stack = new Map<number, number>();
    const exits: number[] = [];
    let pc = 0;
    let steps = 0;
    while (pc < program.length && steps < 200) {
        steps += 1;
        const ins = program[pc]!;
        if (ins.op === "mov-ctx") regs[ins.dst] = { kind: "pkt", off: 0 };
        else if (ins.op === "mov-imm") regs[ins.dst] = { kind: "scalar", v: ins.imm };
        else if (ins.op === "add") {
            const reg = regs[ins.dst]!;
            if (reg.kind === "scalar") regs[ins.dst] = { kind: "scalar", v: reg.v + ins.imm };
            else if (reg.kind === "pkt" || reg.kind === "stack")
                regs[ins.dst] = { ...reg, off: reg.off + ins.imm };
            else return { error: "add to uninit", exits };
        } else if (ins.op === "load") {
            const base = regs[ins.base]!;
            if (base.kind === "pkt") {
                const at = base.off + ins.off;
                if (at < 0 || at + ins.size > packet.length)
                    return { error: "packet out of bounds", exits };
                regs[ins.dst] = { kind: "scalar", v: packet[at] ?? 0 };
            } else if (base.kind === "stack") {
                const at = base.off + ins.off;
                for (let b = 0; b < ins.size; b += 1) {
                    if (!stack.has(at - b)) return { error: "uninitialized stack", exits };
                }
                regs[ins.dst] = { kind: "scalar", v: stack.get(at) ?? 0 };
            } else return { error: "load through uninit", exits };
        } else if (ins.op === "store") {
            const base = regs[ins.base]!;
            const src = regs[ins.src]!;
            if (base.kind !== "stack" || src.kind === "uninit")
                return { error: "bad store", exits };
            const at = base.off + ins.off;
            for (let b = 0; b < ins.size; b += 1) stack.set(at - b, 1);
        } else if (ins.op === "jgt") {
            const src = regs[ins.src]!;
            if (src.kind !== "scalar") return { error: "branch on non-scalar", exits };
            pc = src.v > ins.imm ? pc + ins.off + 1 : pc + 1;
            continue;
        } else if (ins.op === "ja") {
            pc = pc + ins.off + 1;
            continue;
        } else {
            const r0 = regs[0]!;
            exits.push(r0.kind === "scalar" ? r0.v : -1);
            return { error: r0.kind === "uninit" ? "exit with uninit r0" : null, exits };
        }
        pc += 1;
    }
    return { error: "fell off the end", exits };
}

function checkFrames(frames: VisualFrame[], requireAllLines = false): void {
    expect(frames.length).toBeGreaterThan(0);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.length).toBe(18);
        expect(frame.entities.every((e) => e.type === "cell")).toBe(true);
        expect(Array.isArray(frame.edges)).toBe(true);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
    });
    if (requireAllLines) {
        const lines = new Set(frames.map((frame) => frame.codeLineNumber));
        expect(lines.size).toBe(mod.pseudocode?.length);
    }
}

describe("eBPF verifier", () => {
    it("accepts the safe program and matches concrete execution", () => {
        const program = buildProgram();
        const result = verify(program, 20);
        expect(result.verdict).toBe("accepted");
        expect(result.acceptedPaths).toBe(1);
        expect(result.pruned).toBeGreaterThan(0);
        for (const byte of [0, 5, 11, 200, 255]) {
            const packet = [
                byte,
                1,
                2,
                3,
                4,
                5,
                6,
                7,
                8,
                9,
                10,
                11,
                12,
                13,
                byte,
                15,
                16,
                17,
                18,
                19,
            ];
            const run = concrete(program, packet);
            expect(run.error).toBeNull();
            expect(new Set(run.exits)).toEqual(new Set([1]));
        }
    });

    it("rejects an out-of-bounds load that concrete execution also faults on", () => {
        const program = buildProgram({ outOfBounds: true });
        const result = verify(program, 20);
        expect(result.verdict).toBe("rejected");
        expect(result.errors[0]).toContain("exceeds length");
        const run = concrete(program, new Array(20).fill(1));
        expect(run.error).toBe("packet out of bounds");
    });

    it("rejects a short packet and an uninitialized stack read", () => {
        expect(verify(buildProgram(), 10).verdict).toBe("rejected");
        const uninitialized = verify(buildProgram({ uninitialized: true }), 20);
        expect(uninitialized.verdict).toBe("rejected");
        expect(uninitialized.errors.some((error) => error.includes("uninitialized"))).toBe(true);
        expect(concrete(buildProgram({ uninitialized: true }), new Array(20).fill(1)).error).toBe(
            "uninitialized stack",
        );
    });

    it("is deterministic and emits well-formed frames covering every pseudocode line", () => {
        const first = [...mod.run(mod.defaultInput)];
        const second = [...mod.run(mod.defaultInput)];
        checkFrames(first, true);
        expect(first.map((frame) => frame.description)).toEqual(
            second.map((frame) => frame.description),
        );
        expect(first[first.length - 1]!.meta["verdict"]).toBe("accepted");
        expect(first[first.length - 1]!.meta["done"]).toBe(true);
    });

    it("reports a rejection for the out-of-bounds variant", () => {
        const frames = [...mod.run({ packetLength: 20, outOfBounds: true })];
        checkFrames(frames);
        expect(frames.some((frame) => frame.meta["event"] === "error")).toBe(true);
        expect(frames[frames.length - 1]!.meta["verdict"]).toBe("rejected");
    });

    it("checks exactly the stack slots an access touches", () => {
        const program: ToyInstr[] = [
            { op: "mov-imm", dst: 3, imm: 7 },
            { op: "store", base: 10, off: -8, src: 3, size: 1 },
            { op: "load", dst: 4, base: 10, off: -8, size: 1 },
            { op: "store", base: 10, off: -25, src: 3, size: 8 },
            { op: "load", dst: 5, base: 10, off: -25, size: 8 },
            { op: "mov-imm", dst: 0, imm: 1 },
            { op: "exit" },
        ];
        const result = verify(program, 20);
        expect(result.verdict).toBe("accepted");
        const uninitialized: ToyInstr[] = [
            { op: "load", dst: 4, base: 10, off: -8, size: 1 },
            { op: "mov-imm", dst: 0, imm: 1 },
            { op: "exit" },
        ];
        expect(verify(uninitialized, 20).verdict).toBe("rejected");
    });

    it("caps state exploration when the abstract state never repeats", () => {
        const program: ToyInstr[] = [
            { op: "mov-ctx", dst: 1 },
            { op: "add", dst: 1, imm: 1 },
            { op: "ja", off: -2 },
        ];
        const result = verify(program, 20);
        expect(result.verdict).toBe("rejected");
        expect(result.errors.some((error) => error.includes("state limit"))).toBe(true);
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });
});
