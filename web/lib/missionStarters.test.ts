import { describe, expect, it } from "vitest";
import { missionBrief } from "./missions";
import { runSafeProgram } from "./pythonEngine";

// Starters are teaching scaffolds: every starter must parse cleanly and run
// without crashing, and only the "finish the line" missions (m7, m8) may stop
// short of the objective.
const MUST_COMPLETE = ["m1", "m2", "m3", "m4", "m5", "m6"];
const MUST_BE_INCOMPLETE = ["m7", "m8"];

describe("mission starters", () => {
  for (const id of MUST_COMPLETE) {
    it(`${id} starter completes the objective`, () => {
      const sim = runSafeProgram(missionBrief[id].starter, id);
      expect(sim.error, `${id} runtime error: ${sim.check.msg}`).toBeUndefined();
      expect(sim.check.pass, `${id}: ${sim.check.msg}`).toBe(true);
    });
  }
  for (const id of MUST_BE_INCOMPLETE) {
    it(`${id} starter is a guided scaffold that needs student work`, () => {
      const sim = runSafeProgram(missionBrief[id].starter, id);
      expect(sim.check.pass, `${id} should not auto-complete`).toBe(false);
    });
    it(`${id} starter does not break the world it teaches`, () => {
      const sim = runSafeProgram(missionBrief[id].starter, id);
      // m7's starter is deliberately broken syntax — that is the lesson.
      if (id !== "m7") expect(sim.error, `${id} runtime error: ${sim.check.msg}`).toBeUndefined();
      expect(sim.check.msg).not.toMatch(/still active|still guard/);
    });
  }
});
