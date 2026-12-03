import { Mission } from "./missions";

/** A display-only, non-executing summary of a source file. The backend is the
 * authority: this helper never interprets/evaluates submitted code. */
export type PreviewResult = { steps:string[]; objective:boolean; hint:string };
export function previewActions(mission: Mission, code: string): PreviewResult {
  const lines=code.split(/\r?\n/).filter(line=>line.trim()&&!line.trim().startsWith("#"));
  const clean=lines.join("\n");
  const calls=(name:string)=>[...clean.matchAll(new RegExp(`\\b${name}\\s*\\(`,"g"))].length;
  const count=calls("forward");
  const steps:string[]=["Code submitted to the safe validator.",`BYTE sees ${count} forward command${count===1?"":"s"}.`];
  if(calls("collect")) steps.push(`Energy cells detected: ${calls("collect")}.`);
  if(calls("attack")) steps.push(`Combat actions queued: ${calls("attack")}.`);
  if(calls("open_door")) steps.push("Gate override requested.");
  const checks:Record<string,boolean>={
    m1:count>=5,
    m2:/\benergy\s*=\s*10\b/.test(clean)&&calls("open_door")>0&&count>=3,
    m3:/if\s+energy\s*>=\s*5\s*:\s*\n\s+open_door\s*\(/.test(clean)&&calls("collect")>=2,
    m4:/for\s+\w+\s+in\s+range\(\s*3\s*\)\s*:\s*\n\s+attack\s*\(/.test(clean)&&/\n\s+forward\s*\(/.test(clean),
    m5:/weapons\s*=\s*\[\s*\]/.test(clean)&&[...clean.matchAll(/\.append\s*\(/g)].length>=3&&calls("open_door")>0,
    m6:/def\s+\w+\s*\([^)]*\)\s*:\s*\n\s+charge\s*\(/.test(clean)&&calls("open_door")>0,
    m7:/if\s+energy\s*>=\s*\d+\s*:\s*\n\s+open_door\s*\(/.test(clean)&&count>=3,
    m8:/for\s+\w+\s+in\s+range\(/.test(clean)&&calls("collect")>0&&calls("attack")>0&&calls("open_door")>0&&count>=2,
  };
  const objective=checks[mission.id]??false;
  if(objective) steps.push("OBJECTIVE MET — verifying with the server…");
  else steps.push("Objective incomplete. Try a hint or revise the code.");
  return {steps,objective,hint:objective?"":`BYTE: ${mission.id==="m1"?"Move one more step per forward() command until the exit." : "The code was checked safely, but the mission objective still needs work."}`};
}
