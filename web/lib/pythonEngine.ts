// @ts-nocheck
// Safe Python-subset interpreter, adapted from the standalone CODEBREAKERS runtime.
// It has no eval, imports, IO, network, or host-object access. Loop and recursion caps are enforced.
const API_FUNCS = ["print","capture","remember","input"];
function GErr(line, message){ return { line:line, message:message, isGameError:true }; }

/* ---------- tokenizer for expressions ---------- */
function tokenizeExpr(s, line){
  const toks=[]; let i=0;
  while(i<s.length){
    const ch=s[i];
    if(ch===" "||ch==="\t"){ i++; continue; }
    if(ch==='"'||ch==="'"){
      let j=i+1, out="";
      while(j<s.length && s[j]!==ch){ if(s[j]==="\\"&&j+1<s.length){ out+=s[j+1]; j+=2; } else { out+=s[j]; j++; } }
      if(j>=s.length) throw GErr(line,"Unterminated string: this quote mark was never closed.");
      toks.push({t:"str",v:out}); i=j+1; continue;
    }
    if(/[0-9]/.test(ch)){ let j=i; while(j<s.length&&/[0-9.]/.test(s[j])) j++; toks.push({t:"num",v:parseFloat(s.slice(i,j))}); i=j; continue; }
    if(/[A-Za-z_]/.test(ch)){ let j=i; while(j<s.length&&/[A-Za-z0-9_]/.test(s[j])) j++; toks.push({t:"name",v:s.slice(i,j)}); i=j; continue; }
    const two=s.slice(i,i+2);
    if(["==","!=","<=",">=","**"].includes(two)){ toks.push({t:"op",v:two}); i+=2; continue; }
    if("+-*/%<>()[],:.".includes(ch)){ toks.push({t:"op",v:ch}); i++; continue; }
    throw GErr(line,"Unexpected character '"+ch+"'.");
  }
  return toks;
}
function parseExprStr(s, line){
  const toks=tokenizeExpr(s,line); let pos=0;
  const peek=()=>toks[pos], next=()=>toks[pos++];
  function expect(v){ const t=next(); if(!t||t.v!==v) throw GErr(line,"Expected '"+v+"'."); }
  function parseOr(){ let l=parseAnd(); while(peek()&&peek().t==="name"&&peek().v==="or"){ next(); l={t:"bin",op:"or",l:l,r:parseAnd()}; } return l; }
  function parseAnd(){ let l=parseNot(); while(peek()&&peek().t==="name"&&peek().v==="and"){ next(); l={t:"bin",op:"and",l:l,r:parseNot()}; } return l; }
  function parseNot(){ if(peek()&&peek().t==="name"&&peek().v==="not"){ next(); return {t:"un",op:"not",x:parseNot()}; } return parseCmp(); }
  function parseCmp(){ let l=parseAdd(); while(peek()&&peek().t==="op"&&["==","!=","<","<=",">",">="].includes(peek().v)){ const op=next().v; l={t:"bin",op:op,l:l,r:parseAdd()}; } return l; }
  function parseAdd(){ let l=parseMul(); while(peek()&&peek().t==="op"&&(peek().v==="+"||peek().v==="-")){ const op=next().v; l={t:"bin",op:op,l:l,r:parseMul()}; } return l; }
  function parseMul(){ let l=parseUnary(); while(peek()&&peek().t==="op"&&["*","/","%"].includes(peek().v)){ const op=next().v; l={t:"bin",op:op,l:l,r:parseUnary()}; } return l; }
  function parseUnary(){ if(peek()&&peek().t==="op"&&peek().v==="-"){ next(); return {t:"un",op:"-",x:parseUnary()}; } if(peek()&&peek().t==="op"&&peek().v==="+"){ next(); return parseUnary(); } return parsePostfix(); }
  function parsePostfix(){
    let node=parsePrimary();
    while(true){
      const t=peek();
      if(t&&t.t==="op"&&t.v==="("){ next(); const args=[]; if(!(peek()&&peek().v===")")){ args.push(parseOr()); while(peek()&&peek().v===","){ next(); args.push(parseOr()); } } expect(")"); node={t:"call",fn:node,args:args}; }
      else if(t&&t.t==="op"&&t.v==="["){ next(); const idx=parseOr(); expect("]"); node={t:"index",obj:node,idx:idx}; }
      else if(t&&t.t==="op"&&t.v==="."){ next(); const nm=next(); if(!nm||nm.t!=="name") throw GErr(line,"Expected a name after '.'."); node={t:"attr",obj:node,name:nm.v}; }
      else break;
    }
    return node;
  }
  function parsePrimary(){
    const t=next();
    if(!t) throw GErr(line,"Expected a value, but found nothing.");
    if(t.t==="num") return {t:"num",v:t.v};
    if(t.t==="str") return {t:"str",v:t.v};
    if(t.t==="name"){ if(t.v==="True") return {t:"bool",v:true}; if(t.v==="False") return {t:"bool",v:false}; return {t:"name",v:t.v}; }
    if(t.t==="op"&&t.v==="("){ const e=parseOr(); expect(")"); return e; }
    if(t.t==="op"&&t.v==="["){ const items=[]; if(!(peek()&&peek().v==="]")){ items.push(parseOr()); while(peek()&&peek().v===","){ next(); items.push(parseOr()); } } expect("]"); return {t:"list",items:items}; }
    throw GErr(line,"Unexpected token '"+t.v+"'.");
  }
  const ast=parseOr();
  if(pos<toks.length) throw GErr(line,"Unexpected token '"+toks[pos].v+"'. Did you mean to close a bracket?");
  return ast;
}

/* ---------- statement parser (indentation blocks) ---------- */
function preprocessLines(code){
  const raw=code.split("\n"); const lines=[];
  raw.forEach((r,idx)=>{
    let expanded=r.replace(/\t/g,"    ");
    let indent=0; while(indent<expanded.length&&expanded[indent]===" ") indent++;
    let txt=expanded.slice(indent);
    // strip comment outside strings
    let inS=null, cut=txt.length;
    for(let i=0;i<txt.length;i++){ const c=txt[i]; if(inS){ if(c===inS) inS=null; } else if(c==='"'||c==="'") inS=c; else if(c==="#"){ cut=i; break; } }
    txt=txt.slice(0,cut).replace(/\s+$/,"");
    if(txt.trim()==="") return;
    lines.push({indent:indent,text:txt.trim(),no:idx+1});
  });
  return lines;
}
function parseProgram(code){
  const lines=preprocessLines(code); let i=0;
  function parseBlockBody(parentIndent, parentLine){
    if(i>=lines.length||lines[i].indent<=parentIndent) throw GErr(parentLine,"Expected an indented block after ':'.");
    return parseBlock(lines[i].indent);
  }
  function parseBlock(minIndent){
    const nodes=[];
    while(i<lines.length){
      const ln=lines[i];
      if(ln.indent<minIndent) break;
      if(ln.indent>minIndent) throw GErr(ln.no,"Unexpected indent. Check the spaces at the start of this line.");
      const txt=ln.text; let m;
      if(m=txt.match(/^if\s+(.+):$/)){ const ind=ln.indent; i++; const branches=[{cond:parseExprStr(m[1],ln.no),body:parseBlockBody(ind,ln.no)}]; let elseBody=null;
        while(i<lines.length&&lines[i].indent===ind&&/^(elif\s+.+|else:)$/.test(lines[i].text)){
          const b=lines[i]; i++;
          if(b.text==="else:"){ elseBody=parseBlockBody(ind,b.no); }
          else { const cm=b.text.match(/^elif\s+(.+):$/); branches.push({cond:parseExprStr(cm[1],b.no),body:parseBlockBody(ind,b.no)}); }
        }
        nodes.push({k:"if",branches:branches,elseBody:elseBody,line:ln.no});
      }
      else if(m=txt.match(/^for\s+([A-Za-z_]\w*)\s+in\s+(.+):$/)){ const ind=ln.indent; i++; nodes.push({k:"for",var:m[1],iter:parseExprStr(m[2],ln.no),body:parseBlockBody(ind,ln.no),line:ln.no}); }
      else if(m=txt.match(/^while\s+(.+):$/)){ const ind=ln.indent; i++; nodes.push({k:"while",cond:parseExprStr(m[1],ln.no),body:parseBlockBody(ind,ln.no),line:ln.no}); }
      else if(m=txt.match(/^def\s+([A-Za-z_]\w*)\s*\((.*)\):$/)){ const ind=ln.indent; i++; const params=m[2].trim()?m[2].split(",").map(s=>s.trim()).filter(Boolean):[]; nodes.push({k:"def",name:m[1],params:params,body:parseBlockBody(ind,ln.no),line:ln.no}); }
      else if(/^(elif|else)\b/.test(txt)){ throw GErr(ln.no,"'"+txt.split(/\s/)[0]+"' without a matching 'if'."); }
      else if(txt==="break"){ nodes.push({k:"break",line:ln.no}); i++; }
      else if(txt==="continue"){ nodes.push({k:"continue",line:ln.no}); i++; }
      else if(txt==="pass"){ i++; }
      else if(txt.endsWith(":")){ throw GErr(ln.no,"Unknown block starting with '"+txt.slice(0,20)+"'."); }
      else { nodes.push(parseSimple(ln)); i++; }
    }
    return nodes;
  }
  function parseSimple(ln){
    const txt=ln.text; let m;
    if(m=txt.match(/^([A-Za-z_]\w*)\s*(\+=|-=|\*=|\/=|%=)\s*(.+)$/)) return {k:"aug",name:m[1],op:m[2].slice(0,-1),expr:parseExprStr(m[3],ln.no),line:ln.no};
    if(m=txt.match(/^([A-Za-z_]\w*)\s*=(?!=)\s*(.+)$/)) return {k:"assign",name:m[1],expr:parseExprStr(m[2],ln.no),line:ln.no};
    if(m=txt.match(/^return(\s+(.+))?$/)) return {k:"return",expr:m[2]?parseExprStr(m[2],ln.no):null,line:ln.no};
    const e=parseExprStr(txt,ln.no);
    if(e.t==="call") return {k:"call",expr:e,line:ln.no};
    return {k:"expr",expr:e,line:ln.no};
  }
  return parseBlock(0);
}

/* ---------- environments ---------- */
function newEnv(parent){ return {vars:{},funcs:{},parent:parent||null}; }
function envGet(env,name,line){
  let e=env; while(e){ if(name in e.vars) return e.vars[name]; e=e.parent; }
  throw GErr(line,"Name '"+name+"' is not defined. Create it first, or check the spelling.");
}
function envHas(env,name){ let e=env; while(e){ if(name in e.vars) return true; e=e.parent; } return false; }

/* ---------- expression evaluation ---------- */
function evalExpr(node,env,ctx){
  switch(node.t){
    case "num": case "str": case "bool": return node.v;
    case "name": return envGet(env,node.v,ctx.line);
    case "list": return node.items.map(x=>evalExpr(x,env,ctx));
    case "un": { const v=evalExpr(node.x,env,ctx); return node.op==="not" ? !v : -v; }
    case "bin": {
      if(node.op==="and"){ const l=evalExpr(node.l,env,ctx); return l?evalExpr(node.r,env,ctx):l; }
      if(node.op==="or"){ const l=evalExpr(node.l,env,ctx); return l?l:evalExpr(node.r,env,ctx); }
      const l=evalExpr(node.l,env,ctx), r=evalExpr(node.r,env,ctx);
      switch(node.op){
        case "+": return l+r; case "-": return l-r; case "*": return l*r;
        case "/": if(r===0) throw GErr(ctx.line,"Division by zero. A number cannot be divided by 0."); return l/r;
        case "%": return l%r; case "**": return Math.pow(l,r);
        case "==": return l===r; case "!=": return l!==r;
        case "<": return l<r; case "<=": return l<=r; case ">": return l>r; case ">=": return l>=r;
      }
      throw GErr(ctx.line,"Unknown operator '"+node.op+"'.");
    }
    case "index": { const o=evalExpr(node.obj,env,ctx), ix=evalExpr(node.idx,env,ctx); if(o==null||o[ix]===undefined) throw GErr(ctx.line,"Index out of range. That slot is empty."); return o[ix]; }
    case "attr": throw GErr(ctx.line,"'."+node.name+"' can only be used as a method call, like .append().");
    case "call": return evalCall(node,env,ctx);
  }
  throw GErr(ctx.line,"Can't evaluate that expression.");
}
function evalCall(node,env,ctx){
  const args=node.args.map(a=>evalExpr(a,env,ctx));
  const fn=node.fn;
  if(fn.t==="name"){
    const name=fn.v;
    if(name==="range"){
      // Python semantics: range(stop) / range(start, stop) / range(start, stop, step)
      const nums=args.map(a=>Number(a));
      if(nums.some(v=>!Number.isFinite(v))) throw GErr(ctx.line,"range() needs numbers.");
      let start=0, stop=nums[0], step=1;
      if(nums.length>=2){ start=nums[0]; stop=nums[1]; }
      if(nums.length>=3) step=nums[2]||1;
      if(step===0) throw GErr(ctx.line,"range() step cannot be 0.");
      const out=[]; let v=start;
      const forwards=step>0 ? ()=>v<stop : ()=>v>stop;
      while(forwards()){ if(out.length>=500) throw GErr(ctx.line,"range() is capped at 500 here. Try a smaller number."); out.push(Math.trunc(v)); v+=step; }
      return out;
    }
    if(name==="len"){ if(args[0]==null) throw GErr(ctx.line,"len() needs something to measure."); return args[0].length; }
    if(name==="abs") return Math.abs(args[0]);
    if(name==="min") return Math.min.apply(null,args);
    if(name==="max") return Math.max.apply(null,args);
    if(name==="int") return Math.trunc(Number(args[0]));
    if(name==="str") return String(args[0]);
    if(API_FUNCS.includes(name)) return ctx.api[name].apply(null,args);
    let e=env, found=null; while(e){ if(e.funcs[name]){ found=e.funcs[name]; break; } e=e.parent; }
    if(found){
      ctx.callDepth=(ctx.callDepth||0)+1; if(ctx.callDepth>50) throw GErr(ctx.line,"Too much recursion: this function keeps calling itself.");
      const child=newEnv(ctx.globalEnv);
      found.params.forEach((p,idx)=>{ child.vars[p]=args[idx]; });
      try{ execBlock(found.body,child,ctx); }catch(err){ if(err&&err.returnVal!==undefined) return err.returnVal; throw err; } finally { ctx.callDepth--; }
      return undefined;
    }
    throw GErr(ctx.line,"Unknown function '"+name+"()'. Python here knows print, len, range, abs, min, max, int and str, plus functions you define with def.");
  }
  if(fn.t==="attr"){
    const obj=evalExpr(fn.obj,env,ctx);
    if(Array.isArray(obj)){
      if(fn.name==="append"){ obj.push(args[0]); return undefined; }
      if(fn.name==="extend"){ (args[0]||[]).forEach(x=>obj.push(x)); return undefined; }
      if(fn.name==="pop"){ return obj.pop(); }
      if(fn.name==="remove"){ const ix=obj.indexOf(args[0]); if(ix>=0) obj.splice(ix,1); return undefined; }
    }
    throw GErr(ctx.line,"List method '"+fn.name+"' is not supported.");
  }
  throw GErr(ctx.line,"That is not callable.");
}
function makeAPI(world,events,env,chaos){
  const log=(msg,cls)=>events.push({kind:"log",msg:msg,cls:cls||"sys"});
  return {
    print(){ const parts=Array.from(arguments).map(a=>a===undefined?"None":String(a)); const text=parts.join(" ");
      log(text,"sys"); world.output.push(text); return undefined; },
    capture(name,value){ world.answers[String(name)]=value; return value; },
    remember(name,value){ world.answers[String(name)]=value; return value; },
    // input() is not interactive here: it replays whatever the program stored
    // under "input", so a beginner program still runs end to end.
    input(prompt){ if(prompt!==undefined) world.output.push(String(prompt)); const answer=world.answers["input"]; return answer===undefined?"":String(answer); }
  };
}

function execBlock(nodes,env,ctx){
  for(const n of nodes){
    ctx.line=n.line||ctx.line;
    if(++ctx.steps>8000) throw GErr(ctx.line,"Infinite loop detected. Make sure the loop can finish.");
    switch(n.k){
      case "assign": env.vars[n.name]=evalExpr(n.expr,env,ctx); break;
      case "aug": { const cur=envGet(env,n.name,ctx.line), v=evalExpr(n.expr,env,ctx);
        env.vars[n.name]= n.op==="+"?cur+v : n.op==="-"?cur-v : n.op==="*"?cur*v : n.op==="/"?cur/v : cur%v; break; }
      case "call": case "expr": evalExpr(n.expr,env,ctx); break;
      case "if": { let done=false; for(const b of n.branches){ if(evalExpr(b.cond,env,ctx)){ execBlock(b.body,env,ctx); done=true; break; } } if(!done&&n.elseBody) execBlock(n.elseBody,env,ctx); break; }
      case "for": { const it=evalExpr(n.iter,env,ctx); if(!Array.isArray(it)) throw GErr(ctx.line,"for needs a list or range()."); let guard=0;
        for(const val of it){ if(++guard>500) throw GErr(ctx.line,"Loop is too long. Keep repeats under 500."); env.vars[n.var]=val;
          try{ execBlock(n.body,env,ctx); }catch(err){ if(err&&err.brk) break; if(err&&err.cont) continue; throw err; } } break; }
      case "while": { let guard=0; while(evalExpr(n.cond,env,ctx)){ if(++guard>500) throw GErr(ctx.line,"This while loop never ends. Change the condition inside it."); try{ execBlock(n.body,env,ctx); }catch(err){ if(err&&err.brk) break; if(err&&err.cont) continue; throw err; } } break; }
      case "def": env.funcs[n.name]={params:n.params,body:n.body}; break;
      case "return": throw {returnVal: n.expr?evalExpr(n.expr,env,ctx):undefined};
      case "break": throw {brk:true};
      case "continue": throw {cont:true};
    }
  }
}


export function makeMissionWorld(id){
  // Console worlds: student writes ordinary Python, we grade the results.
  const consoleWorld=()=>({w:0,h:0,robot:{x:0,y:0,dir:0},walls:[],enemies:[],items:[],door:null,
    pylons:[],goal:{x:0,y:0},energy:0,inventory:[],output:[],answers:{}});
  // Every mission is a console exercise: the student writes ordinary Python.
  if(["p1","p2","p3","p4","p5","p6","p7","p8"].includes(id))return consoleWorld();
  throw GErr(1,"Unknown mission.");
}
export function runSafeProgram(code,id){
  const world=makeMissionWorld(id),events=[],env=newEnv(null);
  env.vars.energy=world.energy;
  const api=makeAPI(world,events,env,{});
  const ctx={world,events,api,globalEnv:env,line:1,steps:0,callDepth:0};
  try{
    execBlock(parseProgram(code),env,ctx);
    if(typeof env.vars.energy==="number")world.energy=env.vars.energy;
    return {world,events,vars:publicVars(env.vars),check:{pass:false,msg:"Graded from your program's output."},output:world.output,answers:world.answers};
  }catch(error){
    const line=error&&error.line?`Line ${error.line}: `:"";const message=error&&error.message?error.message:String(error);
    return {world,events,vars:{},check:{pass:false,msg:line+message},error:{line:error&&error.line||null,message},output:world.output,answers:world.answers};
  }
}

/** Only plain data leaves the interpreter, never internal functions. */
function publicVars(vars){
  const out={};
  for(const key of Object.keys(vars||{})){
    const value=vars[key];
    if(value===null||["string","number","boolean"].includes(typeof value)) out[key]=value;
    else if(Array.isArray(value)) out[key]=value.slice(0,50);
  }
  return out;
}
