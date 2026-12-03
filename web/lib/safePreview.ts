
/** A display-only, non-executing summary of a source file. It never interprets
 * or evaluates submitted code — only the safe interpreter / server can do that,
 * and only the grader decides whether the objective is met. */
export type PreviewResult = { steps:string[]; objective:boolean; hint:string };

export function previewActions(mission: {id: string; concept?: string}, code: string): PreviewResult {
  const lines=code.split(/\r?\n/).filter(line=>line.trim()&&!line.trim().startsWith("#"));
  const clean=lines.join("\n");
  const prints=[...clean.matchAll(/^\s*print\s*\(/gm)].length;
  const loops=[...clean.matchAll(/^\s*for\s+\w+\s+in\s+/gm)].length;
  const defs=[...clean.matchAll(/^\s*def\s+\w+\s*\(/gm)].length;
  const assigns=[...clean.matchAll(/^\s*[A-Za-z_]\w*\s*=\s*[^=]/gm)].length;
  const ifs=[...clean.matchAll(/^\s*if\s+.+:/gm)].length;

  const steps:string[]=["Code submitted to the safe validator."];
  steps.push(`${prints} print() call${prints===1?"":"s"} found.`);
  if(assigns) steps.push(`Variables created: ${assigns}.`);
  if(loops) steps.push(`Loop found: ${loops}.`);
  if(defs) steps.push(`Function defined: ${defs}.`);
  if(ifs) steps.push(`Condition found: ${ifs}.`);
  steps.push("The validator runs your program in a sandbox and reports the result.");

  const objective=false; // only the sequence grader may declare a pass
  return {
    steps,
    objective,
    hint: objective ? "" : `BYTE: this mission is about ${(mission.concept ?? "this idea").toLowerCase()}. Check the objective line, then run it.`,
  };
}
