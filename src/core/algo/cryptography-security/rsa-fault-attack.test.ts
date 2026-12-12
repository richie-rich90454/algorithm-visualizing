/** rsa-fault-attack.test.ts - Independent CRT arithmetic and factor recovery. */

import { describe, expect, it } from "vitest";
import mod from "./rsa-fault-attack";
import type { VisualFrame } from "@/types";

function modPow(base: number, exponent: number, modulus: number): number {
    let result = 1;
    let b = ((base % modulus) + modulus) % modulus;
    let e = exponent;
    while (e > 0) {
        if (e & 1) result = (result * b) % modulus;
        b = (b * b) % modulus;
        e = Math.floor(e / 2);
    }
    return result;
}

function gcd(a: number, b: number): number {
    let x = Math.abs(a);
    let y = Math.abs(b);
    while (y !== 0) {
        [x, y] = [y, x % y];
    }
    return x;
}

function inverse(value: number, modulus: number): number {
    for (let candidate = 1; candidate < modulus; candidate += 1) {
        if ((value * candidate) % modulus === 1) return candidate;
    }
    return -1;
}

interface Task {
    p: number;
    q: number;
    e: number;
    message: number;
    fault: number;
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(2);
    const seen = new Set<number>();
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("array");
        expect(frame.entities.length).toBe(13);
        expect(frame.entities.every((entity) => entity.type === "bar")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta).toBeDefined();
        seen.add(frame.codeLineNumber ?? -1);
    });
    for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
        expect(seen.has(line)).toBe(true);
    }
}

/** Independent CRT signature for a possibly corrupted p-branch. */
function crtSignature(task: Task, pBranchFault: number): number {
    const { p, q, e, message } = task;
    const n = p * q;
    const d = inverse(e, (p - 1) * (q - 1));
    const sp = (modPow(message % p, d % (p - 1), p) + pBranchFault) % p;
    const sq = modPow(message % q, d % (q - 1), q);
    const qInv = inverse(q % p, p);
    return sq + q * ((((qInv * (sp - sq)) % p) + p) % p);
}

describe("RSA-CRT fault attack", () => {
    it("recomputes the correct and faulty signatures independently", () => {
        const task = mod.defaultInput as Task;
        const frames = [...mod.run(task)];
        checkFrames(frames);
        const last = frames[frames.length - 1]!.meta;
        const n = task.p * task.q;
        const correct = crtSignature(task, 0);
        const faulty = crtSignature(task, task.fault);

        expect(Number(last["correctSignature"])).toBe(correct);
        expect(Number(last["faultySignature"])).toBe(faulty);
        expect(Number(last["difference"])).toBe(
            ((modPow(faulty, task.e, n) - task.message) % n + n) % n,
        );
        expect(Number(last["gcdValue"])).toBe(gcd(modPow(faulty, task.e, n) - task.message, n));
    });

    it("either splits the modulus or reports an uninformative fault", () => {
        const task = mod.defaultInput as Task;
        let recovered = 0;
        for (let fault = 1; fault <= 8; fault += 1) {
            const frames = [...mod.run({ ...task, fault })];
            checkFrames(frames);
            const last = frames[frames.length - 1]!.meta;
            const g = Number(last["gcdValue"]);
            const n = task.p * task.q;
            if (g > 1 && g < n) {
                recovered += 1;
                expect(n % g).toBe(0);
                expect(g === task.p || g === task.q).toBe(true);
                expect(last["factorRecovered"]).toBe(true);
                expect(Number(last["recoveredMessage"])).toBe(task.message);
            } else {
                expect(g).toBe(n);
                expect(last["factorRecovered"]).toBe(false);
            }
        }
        expect(recovered).toBeGreaterThan(0);
    });

    it("cannot factor without a fault and is deterministic", () => {
        const task = mod.defaultInput as Task;
        const clean = [...mod.run({ ...task, fault: 0 })];
        const last = clean[clean.length - 1]!.meta;
        expect(Number(last["gcdValue"])).toBe(task.p * task.q);
        expect(last["factorRecovered"]).toBe(false);

        const first = [...mod.run(task)];
        const second = [...mod.run(task)];
        expect(JSON.stringify(first)).toBe(JSON.stringify(second));
    });

    it("terminates cleanly", () => {
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(2);
        expect(generator.next().done).toBe(true);
    });
});
