/**
 * lorenz-sz40-stream-cipher.test.ts - Independent wheel reference, motor rules, frame shape.
 */

import { describe, expect, it } from "vitest";
import mod, {
    CHI_LENGTHS,
    ITA2_CODES,
    MOTOR_LENGTHS,
    PSI_LENGTHS,
    bitsToCode,
    codeBits,
    keystreamWord,
    lorenzAdvance,
    lorenzCipher,
    lorenzInit,
    readPins,
    toIta2,
} from "./lorenz-sz40-stream-cipher";
import type { VisualFrame } from "@/types";

/** Independent wheel walk that recomputes the keystream from the pins. */
function reference(text: string): { key: number[]; out: number[] } {
    const state = lorenzInit();
    const key: number[] = [];
    const out: number[] = [];
    for (const code of toIta2(text)) {
        const pins = readPins(state);
        let word = 0;
        for (let bit = 0; bit < 5; bit += 1) {
            word = (word << 1) | (pins.chi[bit]! ^ pins.psi[bit]!);
        }
        key.push(word);
        out.push(code ^ word);
        for (let wheel = 0; wheel < CHI_LENGTHS.length; wheel += 1) {
            state.chiPositions[wheel] = (state.chiPositions[wheel]! + 1) % CHI_LENGTHS[wheel]!;
        }
        state.motorPositions[1] = (state.motorPositions[1]! + 1) % MOTOR_LENGTHS[1]!;
        if (state.motorPins[1]![state.motorPositions[1]!] === 1) {
            state.motorPositions[0] = (state.motorPositions[0]! + 1) % MOTOR_LENGTHS[0]!;
        }
        if (state.motorPins[0]![state.motorPositions[0]!] === 1) {
            for (let wheel = 0; wheel < PSI_LENGTHS.length; wheel += 1) {
                state.psiPositions[wheel] = (state.psiPositions[wheel]! + 1) % PSI_LENGTHS[wheel]!;
            }
        }
    }
    return { key, out };
}

function checkFrames(frames: VisualFrame[]): void {
    expect(frames.length).toBeGreaterThan(4);
    frames.forEach((frame, index) => {
        expect(frame.stepNumber).toBe(index);
        expect(frame.layout).toBe("grid");
        expect(frame.entities.length).toBe(30);
        expect(frame.entities.every((entity) => entity.type === "cell")).toBe(true);
        expect(frame.edges).toEqual([]);
        expect(frame.description.length).toBeGreaterThanOrEqual(10);
        expect(frame.codeLineNumber).toBeGreaterThanOrEqual(0);
        expect(frame.codeLineNumber).toBeLessThan(mod.pseudocode?.length ?? 0);
        expect(frame.meta["rows"]).toBe(6);
        expect(frame.meta["cols"]).toBe(5);
    });
}

describe("Lorenz SZ40 stream cipher", () => {
    it("maps ITA2 letters to their five-bit codes", () => {
        expect(ITA2_CODES["A"]).toBe(0b00011);
        expect(ITA2_CODES["T"]).toBe(0b10000);
        expect(ITA2_CODES["Z"]).toBe(0b10001);
        for (const code of Object.values(ITA2_CODES)) {
            expect(bitsToCode(codeBits(code))).toBe(code);
        }
    });

    it("matches an independent wheel walk on several messages", () => {
        for (const text of ["ATTACKATDAWN", "HELLO", "LORENZ", "ABCDEFGHIJKLMNOPQRSTUVWXYZ"]) {
            const expected = reference(text);
            const actual = lorenzCipher(text);
            expect(actual.keyCodes).toEqual(expected.key);
            expect(actual.outputCodes).toEqual(expected.out);
        }
    });

    it("keeps the motor dependencies: chi always steps, psi only under the 37 cam", () => {
        const state = lorenzInit();
        let psiSteps = 0;
        for (let turn = 0; turn < 300; turn += 1) {
            const before = {
                chi: [...state.chiPositions],
                psi: [...state.psiPositions],
                m37: state.motorPositions[0]!,
            };
            const advance = lorenzAdvance(state);
            for (let wheel = 0; wheel < CHI_LENGTHS.length; wheel += 1) {
                expect(state.chiPositions[wheel]).toBe((before.chi[wheel]! + 1) % CHI_LENGTHS[wheel]!);
            }
            expect(advance.chiMoved).toBe(true);
            expect(advance.m37Moved).toBe(advance.m61Cam);
            expect(advance.psiMoved).toBe(advance.m37Cam);
            const psiChanged = state.psiPositions.some((position, wheel) => position !== before.psi[wheel]);
            expect(psiChanged).toBe(advance.m37Cam);
            if (psiChanged) psiSteps += 1;
            expect(state.motorPositions[0]).toBe((before.m37 + (advance.m61Cam ? 1 : 0)) % MOTOR_LENGTHS[0]!);
        }
        expect(psiSteps).toBeGreaterThan(10);
    });

    it("produces a keystream that XORs back to the plaintext", () => {
        const text = "ATTACKATDAWN";
        const result = lorenzCipher(text);
        const recovered = result.outputCodes.map((code, index) => code ^ result.keyCodes[index]!);
        expect(recovered).toEqual(toIta2(text));
        expect(result.output.length).toBe(toIta2(text).length);
    });

    it("builds the keystream as the chi and psi XOR", () => {
        const state = lorenzInit();
        for (let turn = 0; turn < 20; turn += 1) {
            const pins = readPins(state);
            expect(keystreamWord(pins.chi, pins.psi)).toEqual(pins.chi.map((bit, i) => bit ^ pins.psi[i]!));
            lorenzAdvance(state);
        }
    });

    it("emits well-formed frames covering every pseudocode line and terminates", () => {
        const frames = [...mod.run(mod.defaultInput)];
        checkFrames(frames);
        const lines = new Set(frames.map((frame) => frame.codeLineNumber));
        for (let line = 0; line < (mod.pseudocode?.length ?? 0); line += 1) {
            expect(lines.has(line)).toBe(true);
        }
        const generator = mod.run(mod.defaultInput);
        let count = 0;
        for (const _frame of generator) count += 1;
        expect(count).toBeGreaterThan(0);
        expect(generator.next().done).toBe(true);
    });

    it("is deterministic across runs", () => {
        const first = [...mod.run(mod.defaultInput)].map((frame) => frame.meta);
        const second = [...mod.run(mod.defaultInput)].map((frame) => frame.meta);
        expect(first).toEqual(second);
    });
});
