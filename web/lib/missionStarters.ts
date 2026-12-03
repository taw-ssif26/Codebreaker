import { describe, expect, it } from "vitest";
import { commandReference, missionBrief } from "./missions";
import { runSafeProgram } from "./pythonEngine";

/**
 * These tests protect the teaching contract:
 *  - every mission is solvable with its reference solution
 *  - no starter ships the answer (the game must not play itself)
 *  - every starter at least parses and runs, so students never start on a
 *    broken file (m7 is the deliberate exception: reading the error is the lesson)
 *  - hints do not contain a full multi-line program
 */
const IDS = Object.keys(missionBrief);

describe("mission solutions", () => {
  for (const id of IDS) {
    it(`${id} reference solution completes the objective`, () => {
      const sim = runSafeProgram(missionBrief[id].solution, id);
      expect(sim.error, `${id} runtime error: ${sim.check.msg}`).toBeUndefined();
      expect(sim.check.pass, `${id}: ${sim.check.msg}`).toBe(true);
    });
  }
});

describe("starters are scaffolds, not answers", () => {
  for (const id of IDS) {
    it(`${id} starter does not already complete the mission`, () => {
      const sim = runSafeProgram(missionBrief[id].starter, id);
      expect(sim.check.pass, `${id} starter must not auto-complete`).toBe(false);
    });

    it(`${id} starter differs from the reference solution`, () => {
      const normalise = (code: string) =>
        code.split("\n").map(l => l.trim()).filter(l => l && !l.startsWith("#")).join("\n");
      expect(normalise(missionBrief[id].starter)).not.toBe(normalise(missionBrief[id].solution));
    });

    if (id !== "m7") {
      it(`${id} starter runs without a crash`, () => {
        const sim = runSafeProgram(missionBrief[id].starter, id);
        expect(sim.error, `${id} starter error: ${sim.check.msg}`).toBeUndefined();
      });
    }
  }
});

describe("teaching copy", () => {
  for (const id of IDS) {
    it(`${id} explains the concept and offers a hint ladder`, () => {
      const brief = missionBrief[id];
      expect(brief.teach.length, `${id} needs a concept explanation`).toBeGreaterThan(80);
      expect(brief.hints.length, `${id} needs at least three hints`).toBeGreaterThanOrEqual(3);
      expect(brief.goal).not.toMatch(/\?\?/);
    });

    it(`${id} hints never paste a full program`, () => {
      for (const hint of missionBrief[id].hints) {
        const codeLines = hint.split(/(?<=:)\s+|\n/).filter(part => /\)\s*$/.test(part) && part.includes("("));
        expect(codeLines.length, `${id} hint contains a complete program: ${hint}`).toBeLessThan(3);
      }
    });
  }

  it("documents the command vocabulary students can use", () => {
    const names = commandReference.map(c => c.name);
    expect(names).toContain("forward");
    expect(names).toContain("open_door");
  });
});

