import { describe, expect, it } from "vitest";
import { commandReference, missionBrief } from "./missions";
import { codeChecks } from "./missionChecks";
import { runSafeProgram } from "./pythonEngine";

/**
 * Teaching contract:
 *  - every mission is solvable with its reference solution
 *  - no starter ships the answer
 *  - a starter never fails with a crash (except p1's empty print, which is a
 *    valid program that simply prints a blank line)
 *  - hints never paste a whole program
 */
const IDS = Object.keys(missionBrief).filter(id => /^p[1-8]$/.test(id)).sort();
if (IDS.length !== 8) throw new Error(`expected 8 missions, found ${IDS.length}: ${IDS.join(",")}`);

function grade(id: string, code: string) {
  const sim: any = runSafeProgram(code, id);
  const grader = codeChecks[id];
  if (!grader) throw new Error(`no checker for ${id}`);
  return grader({ output: sim.output ?? [], answers: sim.answers ?? {}, vars: sim.vars ?? {} });
}

describe("solutions complete their mission", () => {
  for (const id of IDS) {
    it(`${id} reference solution passes`, () => {
      const result = grade(id, missionBrief[id].solution);
      expect(result.pass, `${id}: ${result.msg}`).toBe(true);
    });
  }
});

describe("starters are scaffolds, not answers", () => {
  for (const id of IDS) {
    it(`${id} starter does not complete the mission`, () => {
      const result = grade(id, missionBrief[id].starter);
      expect(result.pass).toBe(false);
    });
  }
});

describe("grading is strict about ordinary Python", () => {
  it("p1 rejects the wrong message", () => {
    expect(grade("p1", 'print("hello world")').pass).toBe(false);
  });
  it("p1 accepts the exact message", () => {
    expect(grade("p1", 'print("Hello, Codebreakers!")').pass).toBe(true);
  });
  it("p2 rejects a variable that is never printed", () => {
    expect(grade("p2", "power = 15").pass).toBe(false);
  });
  it("p3 rejects plain addition instead of subtraction", () => {
    expect(grade("p3", "energy = 50\nenergy = energy + 15\nprint(energy)").pass).toBe(false);
  });
  it("p6 rejects an unjoined print", () => {
    expect(grade("p6", 'print("Codebreaker")\nprint("Tawsif")').pass).toBe(false);
  });
  it("p7 rejects the wrong branch for a passing score", () => {
    expect(grade("p7", 'score = 82\nif score >= 50:\n    print("access denied")\n    verdict = "access denied"\nelse:\n    print("access granted")\n').pass).toBe(false);
  });
  it("p8 rejects a list with the wrong number of items", () => {
    expect(grade("p8", 'tools = []\ntools.append("laser")\nprint(len(tools))').pass).toBe(false);
  });
  it("p4 rejects a loop that never moves", () => {
    expect(grade("p4", "for i in range(3):\n    attack()\n").pass).toBe(false);
  });
});

describe("teaching copy", () => {
  for (const id of IDS) {
    it(`${id} explains the concept and offers a hint ladder`, () => {
      const brief = missionBrief[id];
      expect(brief.teach.length).toBeGreaterThan(80);
      expect(brief.hints.length).toBeGreaterThanOrEqual(3);
      expect(brief.briefing.length).toBeGreaterThan(40);
    });

    it(`${id} hints never paste a full program`, () => {
      for (const hint of missionBrief[id].hints) {
        const codeLines = hint.split(/(?<=:)\s+|\n/).filter(part => /\)\s*$/.test(part) && part.includes("("));
        expect(codeLines.length, `${id} hint too complete: ${hint}`).toBeLessThan(3);
      }
    });
  }

  it("documents the beginner built-ins students can use", () => {
    const names = commandReference.map(c => c.name);
    for (const expected of ["print", "variable", "maths", "if / else", "for loop", "function", "list"]) {
      expect(names).toContain(expected);
    }
  });
});
