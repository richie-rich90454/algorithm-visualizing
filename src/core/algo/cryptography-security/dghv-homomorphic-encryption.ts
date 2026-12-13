/**
 * dghv-homomorphic-encryption.ts - DGHV Integer-Based Somewhat Homomorphic Encryption
 *
 * ---------------------------------------------------------------------------
 * What it does
 * ---------------------------------------------------------------------------
 * DGHV (van Dijk, Gentry, Halevi, Vaikuntanathan) hides a bit inside a large
 * multiple of an odd secret number p plus a small even noise and the bit:
 * c = p*q + 2*r + m. Decryption reduces c modulo p, centers the residue, and
 * reads its parity. Adding ciphertexts adds the plaintext bits modulo two and
 * adds the noises; multiplying ciphertexts multiplies the bits and roughly
 * squares the noise. A boolean circuit can therefore be evaluated on
 * ciphertexts until the accumulated noise approaches p/2.
 *
 * ---------------------------------------------------------------------------
 * Complexity
 * ---------------------------------------------------------------------------
 *   Time:  O(g) big-integer operations for g gates in the circuit
 *   Space: O(g) ciphertexts and noises for the wire values
 *
 * ---------------------------------------------------------------------------
 * Visualization mapping
 * ---------------------------------------------------------------------------
 *   - One bar per wire, its height proportional to the current noise and its
 *     label the decrypted bit.
 *   - The wire just computed is highlighted; wires whose noise exceeds half of
 *     p are marked as errors.
 *   - The final frame reports the decrypted outputs and the noise budget.
 */

import type { AlgorithmModule, EntityState, VisualEntity, VisualFrame } from "@/types";

interface Wire {
    id: string;
    c: bigint;
    bit: number;
    noise: bigint;
}

interface Gate {
    op: "xor" | "and" | "not";
    inputs: string[];
    out: string;
}

/** Deterministic linear congruential source for the quotients and noises. */
function lcg(seed: number): () => number {
    let state = seed >>> 0;
    return () => {
        state = (Math.imul(1103515245, state) + 12345) >>> 0;
        return state;
    };
}

/** Centered residue of c modulo p, in the interval (-p/2, p/2]. */
function centered(c: bigint, p: bigint): bigint {
    let residue = c % p;
    if (residue < 0n) residue += p;
    if (residue * 2n > p) residue -= p;
    return residue;
}

/** Decrypt a wire to its bit. */
function decrypt(c: bigint, p: bigint): number {
    const noise = centered(c, p);
    return Number(((noise % 2n) + 2n) % 2n);
}

/** Encrypt one bit with a deterministic quotient and a small signed noise. */
function encrypt(bit: number, p: bigint, random: () => number, rho: number): Wire {
    const quotient = BigInt(random());
    const r = BigInt((random() % (2 * rho + 1)) - rho);
    const noise = 2n * r + BigInt(bit);
    return { id: "", c: p * quotient + noise, bit, noise };
}

/** Normalize an input circuit or fall back to the demo circuit. */
function parseCircuit(input: unknown): Gate[] {
    const task = (input as { circuit?: unknown } | null) ?? {};
    if (Array.isArray(task.circuit)) {
        return task.circuit
            .filter((gate): gate is Gate => {
                const g = gate as Partial<Gate> | null;
                return !!g && (g.op === "xor" || g.op === "and" || g.op === "not") && Array.isArray(g.inputs) && typeof g.out === "string";
            })
            .map((gate) => ({ op: gate.op, inputs: gate.inputs, out: gate.out }));
    }
    return [
        { op: "xor", inputs: ["a", "b"], out: "t1" },
        { op: "and", inputs: ["t1", "c"], out: "t2" },
        { op: "not", inputs: ["t2"], out: "t3" },
        { op: "and", inputs: ["t1", "t3"], out: "t4" },
    ];
}

/** Build the noise bars for the current wire table. */
function makeBars(wires: Wire[], active: string, p: bigint): VisualEntity[] {
    return wires.map((wire, index) => {
        const magnitude = Math.abs(Number(wire.noise));
        let state: EntityState = "idle";
        if (wire.id === active) state = "comparing";
        else if (wire.noise * 2n >= p || wire.noise * 2n <= -p) state = "error";
        else state = "visited";
        return {
            id: `wire-${index}`,
            type: "bar" as const,
            label: `${wire.id}:${wire.bit}`,
            value: magnitude,
            state,
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            metadata: { name: wire.id, bit: wire.bit, noise: String(wire.noise) },
        };
    });
}

/** Serialize the wire table into a meta-friendly array. */
function wireMeta(wires: Wire[]): Array<{ id: string; c: string; bit: number; noise: string }> {
    return wires.map((wire) => ({ id: wire.id, c: wire.c.toString(), bit: wire.bit, noise: wire.noise.toString() }));
}

/** The DGHV generator. */
function* run(input: unknown): Generator<VisualFrame, void, unknown> {
    const task =
        (input as { p?: number; bits?: Record<string, number>; circuit?: Gate[]; rho?: number; seed?: number } | null) ?? {};
    const p = BigInt(Math.max(3, Math.floor(task.p ?? 1048573)) | 1);
    const rho = Math.max(1, Math.floor(task.rho ?? 4));
    const seed = Math.floor(task.seed ?? 20240607);
    const random = lcg(seed);
    const bits = task.bits ?? { a: 1, b: 0, c: 1 };
    const gates = parseCircuit(input);

    const wires: Wire[] = [];
    const byName = new Map<string, Wire>();
    let step = 0;

    const frame = (
        active: string,
        description: string,
        codeLineNumber: number,
        extra: Record<string, string | number | boolean | Array<{ id: string; c: string; bit: number; noise: string }>> = {},
        state?: EntityState,
    ): VisualFrame => ({
        stepNumber: step,
        entities: makeBars(wires, active, p),
        edges: [],
        description,
        codeLineNumber,
        layout: "array",
        meta: {
            p: p.toString(),
            rho,
            half: (p / 2n).toString(),
            wires: wireMeta(wires),
            ...extra,
        },
    });

    yield {
        stepNumber: step,
        entities: [],
        edges: [],
        description: `Choosing the odd secret p = ${p} with a noise budget of ${p / 2n} for the integer FHE scheme.`,
        codeLineNumber: 0,
        layout: "array",
        meta: { p: p.toString(), rho, half: (p / 2n).toString(), wires: [] },
    };
    step += 1;

    for (const [name, bit] of Object.entries(bits)) {
        const wire = encrypt(Number(bit) & 1, p, random, rho);
        wire.id = name;
        wires.push(wire);
        byName.set(name, wire);
        yield frame(name, `Encrypted input ${name} = ${wire.bit} as ${wire.c} = p*q + 2*r + ${wire.bit}.`, 1, {
            phase: "encrypt",
        });
        step += 1;
    }

    yield frame("", `Evaluating ${gates.length} gate(s) on ciphertexts without touching the secret p.`, 2, {
        phase: "circuit",
    });
    step += 1;

    for (const gate of gates) {
        const inputs = gate.inputs.map((name) => byName.get(name));
        if (inputs.some((wire) => !wire)) {
            continue;
        }
        let c: bigint;
        let bit: number;
        let line: number;
        if (gate.op === "not") {
            const one = encrypt(1, p, random, rho);
            c = inputs[0]!.c + one.c;
            bit = inputs[0]!.bit ^ 1;
            line = 5;
        } else if (gate.op === "xor") {
            c = inputs[0]!.c + inputs[1]!.c;
            bit = inputs[0]!.bit ^ inputs[1]!.bit;
            line = 3;
        } else {
            c = inputs[0]!.c * inputs[1]!.c;
            bit = inputs[0]!.bit & inputs[1]!.bit;
            line = 4;
        }
        const wire: Wire = { id: gate.out, c, bit, noise: centered(c, p) };
        wires.push(wire);
        byName.set(gate.out, wire);
        yield frame(
            gate.out,
            `Gate ${gate.out} = ${gate.inputs.join(` ${gate.op} `)}: ciphertext noise is now ${wire.noise}, plaintext bit ${wire.bit}.`,
            line,
            { phase: "gate", gate: gate.out, op: gate.op },
        );
        step += 1;
    }

    const outputs = wires.filter((wire) => !gates.some((gate) => gate.inputs.includes(wire.id)));
    for (const wire of outputs) {
        const recovered = decrypt(wire.c, p);
        yield frame(wire.id, `Decrypting ${wire.id}: (c mod p) mod 2 = ${recovered}, matching the plaintext bit ${wire.bit}.`, 6, {
            phase: "decrypt",
            output: wire.id,
            recovered,
        }, recovered === wire.bit ? "sorted" : "error");
        step += 1;
    }

    const maxNoise = wires.reduce((max, wire) => {
        const magnitude = wire.noise < 0n ? -wire.noise : wire.noise;
        return magnitude > max ? magnitude : max;
    }, 0n);
    yield frame(
        "",
        `Done: outputs ${outputs.map((wire) => `${wire.id}=${decrypt(wire.c, p)}`).join(", ")}; largest noise ${maxNoise} of the ${p / 2n} budget.`,
        7,
        {
            phase: "done",
            maxNoise: maxNoise.toString(),
            outputs: outputs.map((wire) => `${wire.id}=${wire.bit}`).join(","),
        },
        "sorted",
    );
}

/** The DGHV module. */
const module: AlgorithmModule = {
    education: {
        intuition:
            "A ciphertext is a huge near-multiple of a secret odd number, with a tiny even offset carrying the bit. Anyone can add or multiply the huge numbers, and the offsets follow the same arithmetic, so a circuit runs directly on encrypted data. Decryption strips the secret multiple and reads the parity of what remains.",
        invariants: [
            "A wire ciphertext is congruent to 2*r + m modulo p, with m in {0, 1}.",
            "Addition of wires combines the bits by XOR and adds their noises.",
            "Multiplication of wires combines the bits by AND and multiplies the noise terms.",
            "Decryption is correct while the centered noise stays strictly below p/2.",
        ],
        correctness:
            "Write a wire as p*q + 2*r + m. Adding two wires gives p*(q1+q2) + 2*(r1+r2) + (m1 xor m2) plus a carry absorbed into the even part, and multiplying gives p*(...) + (2*r1+m1)*(2*r2+m2), whose parity is m1 and m2. Reducing modulo p leaves an even offset plus the plaintext bit, so taking the parity recovers the bit as long as the offset is smaller than p/2 in magnitude. The circuit therefore evaluates exactly while the noise budget lasts.",
        complexityRationale:
            "Each gate touches big integers whose size grows with the ciphertext, so the cost is proportional to the number of gates times the big-integer multiplication cost. The wire table stores one ciphertext and one noise per gate, giving linear space.",
        uses: [
            "Teaching the noise-growth model behind all homomorphic encryption",
            "Private inference over small boolean circuits",
            "A stepping stone to bootstrappable integer-based schemes",
        ],
        references: [
            "van Dijk, Gentry, Halevi, and Vaikuntanathan, Fully Homomorphic Encryption over the Integers, EUROCRYPT 2010",
            "Gentry, Fully Homomorphic Encryption Using Ideal Lattices, STOC 2009",
        ],
        workedExample:
            "With p = 1048573, the bit 1 encrypts to p*7 + 2*3 + 1. Adding it to an encryption of 1 yields a wire whose centered residue has parity 0, the XOR, while multiplying the same two wires yields a residue of parity 1, the AND. The noise after one multiplication is still far below 524286.",
    },
    id: "dghv-homomorphic-encryption",
    name: "DGHV Homomorphic Encryption",
    category: "cryptography-security",
    complexity: { time: "O(g) big-integer operations", space: "O(g)" },
    defaultInput: { p: 1048573, rho: 4, seed: 20240607, bits: { a: 1, b: 0, c: 1 } },
    visualType: "array",
    run,
    pseudocode: [
        "choose an odd secret p and a noise bound",
        "encrypt each input bit as p*q + 2*r + bit",
        "for each gate in the circuit",
        "add the two ciphertexts for XOR",
        "multiply the two ciphertexts for AND",
        "add an encryption of one for NOT",
        "decrypt a wire by reducing modulo p and then modulo 2",
        "done: report the outputs and the remaining noise margin",
    ],
};

export default module;
