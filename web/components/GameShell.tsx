"use client";

import { AnimatePresence, motion } from "framer-motion";
import dynamic from "next/dynamic";
import {
  Activity, ArrowDown, ArrowLeft, ArrowRight, Award, BarChart3, Bell, Bot,
  Check, CheckCircle2, ChevronDown, ChevronLeft, ChevronRight, CircleHelp,
  Clock3, Code2, Command, Cpu, Database, DoorOpen, Download, FileText,
  Gamepad2, Gauge, GitBranch, Globe2, GraduationCap, LayoutDashboard, LockKeyhole,
  LogOut, Map, Menu, Music2, Pause, Play, Plus, Radio, RefreshCw, RotateCcw,
  Search, Settings, Shield, ShieldAlert, ShieldCheck, Sparkles, Terminal,
  Trophy, Users, Volume2, VolumeX, WandSparkles, X, Zap, Lightbulb, MessageSquare
} from "lucide-react";
import Image from "next/image";
import { ChangeEvent, FormEvent, useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { Mission } from "@/lib/missions";
import { commandReference, fallbackMissions, missionBrief } from "@/lib/missions";
import { previewActions } from "@/lib/safePreview";
import { makeMissionWorld, runSafeProgram } from "@/lib/pythonEngine";

const HoloGlobe = dynamic(() => import("./HoloGlobe"), { ssr: false, loading: () => <div className="globe-box"><div className="globe-css"><div className="globe-wire"><div className="globe-orbit"/></div></div></div> });
const CodeEditor = dynamic(() => import("./CodeEditor"), { ssr: false, loading: () => <div className="editor-loading mono">LOADING CODE EDITOR…</div> });

type User = { id:string; name:string; role:string; xp:number; missions?:number };
type Student = {id:string;name:string;email?:string;team:string;xp:number;missions:number;bugs:number;active:boolean;created_at?:string};
type Analytics = {id:string;num:string;title:string;concept:string;attempts:number;completed:number;avg_attempts:number;failed:number;completion_rate:number;enabled:boolean};
type Audit = {id:number;actor_id:string;action:string;entity:string;details:Record<string,unknown>;created_at:number};
type GameStatus = {live:boolean;chaos:boolean};
type Achievement = {id:string;title:string;description:string;icon:string};

const ACHIEVEMENTS:Achievement[]=[
  {id:"first_steps",title:"First Steps",description:"Complete your first mission.",icon:"🚀"},
  {id:"bug_hunter",title:"Bug Hunter",description:"Fix your first broken program.",icon:"🐛"},
  {id:"speedrunner",title:"Speedrunner",description:"Finish a mission in record time.",icon:"⚡"},
  {id:"no_hints",title:"Independent",description:"Complete a mission without a hint.",icon:"🧠"},
  {id:"chaos_agent",title:"Chaos Agent",description:"Survive a system anomaly.",icon:"🌀"},
  {id:"null_slayer",title:"NULL Slayer",description:"Restore all eight protocols.",icon:"👑"},
  {id:"explorer",title:"Explorer",description:"Visit every system sector.",icon:"🗺️"},
  {id:"easter_egg",title:"Signal Found",description:"Discover a hidden terminal.",icon:"👁️"},
  {id:"clean_code",title:"Clean Code",description:"Complete a run without errors.",icon:"✨"},
  {id:"team_player",title:"Team Player",description:"Support another Codebreaker.",icon:"🤝"},
];
const RANKS=[{name:"RECRUIT",min:0},{name:"OPERATIVE",min:500},{name:"SPECIALIST",min:1300},{name:"ELITE",min:2600},{name:"ARCHITECT",min:4400},{name:"SYSTEM ARCHITECT",min:6800},{name:"LEGEND",min:10000}];
const NAV=[
  {id:"dashboard",label:"COMMAND CENTER",icon:LayoutDashboard},
  {id:"missions",label:"MISSIONS",icon:Code2},
  {id:"map",label:"SYSTEM MAP",icon:Map},
  {id:"profile",label:"PROFILE",icon:Users},
  {id:"leaderboard",label:"LEADERBOARD",icon:Trophy},
  {id:"achievements",label:"ACHIEVEMENTS",icon:Award},
  {id:"developer",label:"DEVELOPER",icon:Cpu},
];

async function api<T=any>(path:string, init:RequestInit={}):Promise<T>{
  const headers=new Headers(init.headers||{});
  if(init.body&&!headers.has("content-type")) headers.set("content-type","application/json");
  const response=await fetch(path,{...init,headers,cache:"no-store",credentials:"same-origin"});
  const data=await response.json().catch(()=>({detail:"Unexpected server response"}));
  if(!response.ok) throw new Error(data.detail||`Request failed (${response.status})`);
  return data as T;
}
function rankFor(xp:number){return [...RANKS].reverse().find(r=>xp>=r.min)?.name||"RECRUIT";}
function initials(name:string){return (name||"C").trim().split(/\s+/).slice(0,2).map(x=>x[0]).join("").toUpperCase();}
function prettyTime(epoch:number){return new Date(epoch*1000).toLocaleString([], {month:"short",day:"numeric",hour:"2-digit",minute:"2-digit"});}
function Button({children,onClick,kind="",disabled=false,type="button",className=""}:{children:React.ReactNode;onClick?:()=>void;kind?:string;disabled?:boolean;type?:"button"|"submit";className?:string}){
  return <button type={type} disabled={disabled} onClick={onClick} className={`cyber-button ${kind} ${className}`}>{children}</button>;
}

export default function GameShell(){
  const [user,setUser]=useState<User|null>(null);
  const [view,setView]=useState("landing");
  const [booting,setBooting]=useState(true);
  const [cinematic,setCinematic]=useState(false);
  const [cinematicLine,setCinematicLine]=useState(0);
  const [id,setId]=useState("");
  const [accessCode,setAccessCode]=useState("");
  const [loginError,setLoginError]=useState("");
  const [loginBusy,setLoginBusy]=useState(false);
  const [missions,setMissions]=useState<Mission[]>(fallbackMissions);
  const [progress,setProgress]=useState<Record<string,{completed:boolean;best_time?:number;attempts:number;failed_runs:number;verified?:boolean}>>({});
  const [achievements,setAchievements]=useState<string[]>([]);
  const [selectedMission,setSelectedMission]=useState<Mission|null>(null);
  const [code,setCode]=useState("");
  const [output,setOutput]=useState<string[]>(["SYSTEM READY. Awaiting code input."]);
  const [running,setRunning]=useState(false);
  const [showHint,setShowHint]=useState(false);
  const [hintStep,setHintStep]=useState(0);
  const [showCommands,setShowCommands]=useState(false);
  const [robotStep,setRobotStep]=useState(0);
  const [worldData,setWorldData]=useState<any>(null);
  const [eggOpen,setEggOpen]=useState(false);
  const audioContext=useRef<AudioContext|null>(null);
  const [completeModal,setCompleteModal]=useState<{mission:Mission;xp:number}|null>(null);
  const [toast,setToast]=useState("");
  const [announcements,setAnnouncements]=useState<{id:number;text:string;created_at:number}[]>([]);
  const [status,setStatus]=useState<GameStatus>({live:true,chaos:false});
  const [sound,setSound]=useState(false);
  const [backendOffline,setBackendOffline]=useState(false);
  const [leaderboard,setLeaderboard]=useState<Student[]>([]);
  const [leaderMode,setLeaderMode]=useState("XP");
  const [dev,setDev]=useState<any>(null);
  const [adminTab,setAdminTab]=useState("overview");
  const [adminStats,setAdminStats]=useState<any>(null);
  const [adminStudents,setAdminStudents]=useState<Student[]>([]);
  const [adminMissions,setAdminMissions]=useState<Mission[]>([]);
  const [analytics,setAnalytics]=useState<Analytics[]>([]);
  const [audit,setAudit]=useState<Audit[]>([]);
  const [submissions,setSubmissions]=useState<any[]>([]);
  const [newStudent,setNewStudent]=useState({id:"",name:"",code:"2026",team:"Alpha",email:""});
  const [announcementText,setAnnouncementText]=useState("");
  const [studentSearch,setStudentSearch]=useState("");
  const [adminBusy,setAdminBusy]=useState(false);
  const [modal,setModal]=useState<"student"|""|(string)>("");
  const [mobileMenu,setMobileMenu]=useState(false);

  const notify=useCallback((message:string)=>{setToast(message);window.setTimeout(()=>setToast(""),4200);},[]);
  const playSound=useCallback((kind:"success"|"error"|"click")=>{
    if(!sound)return;
    try{
      const AudioCtor=window.AudioContext;
      const context=audioContext.current||(audioContext.current=new AudioCtor());
      const oscillator=context.createOscillator(),gain=context.createGain();
      oscillator.type=kind==="error"?"sawtooth":"sine";
      oscillator.frequency.value=kind==="success"?740:kind==="error"?180:520;
      gain.gain.setValueAtTime(.055,context.currentTime);
      gain.gain.exponentialRampToValueAtTime(.001,context.currentTime+(kind==="success"?.18:.08));
      oscillator.connect(gain);gain.connect(context.destination);oscillator.start();oscillator.stop(context.currentTime+(kind==="success"?.2:.1));
    }catch{}
  },[sound]);
  const loadProgress=useCallback(async()=>{
    try{
      const [p,a,me]=await Promise.all([api<Record<string,any>>("/api/students/me/progress"),api<any[]>("/api/students/me/achievements"),api<User>("/api/auth/me")]);
      setProgress(p);setAchievements(a.map(x=>x.achievement_id));setUser(me);
    }catch{}
  },[]);
  const loadMissionList=useCallback(async()=>{
    try{const data=await api<Mission[]>("/api/missions");if(Array.isArray(data)&&data.length)setMissions(data);}catch{setBackendOffline(true);}
  },[]);
  const loadAdmin=useCallback(async()=>{
    if(!user||user.role!=="admin")return;
    setAdminBusy(true);
    try{
      const [dash,students,missionRows,chart,logs,sub,statusNow]=await Promise.all([
        api("/api/admin/dashboard"),api<Student[]>("/api/admin/students"),api<Mission[]>("/api/admin/missions"),api<Analytics[]>("/api/admin/analytics"),api<Audit[]>("/api/admin/audit-logs?limit=60"),api<any[]>("/api/admin/submissions"),api<GameStatus>("/api/game-status")
      ]);
      setAdminStats(dash);setAdminStudents(students);setAdminMissions(missionRows);setAnalytics(chart);setAudit(logs);setSubmissions(sub);setStatus(statusNow);
    }catch(e){notify(e instanceof Error?e.message:"Could not load admin data");}
    finally{setAdminBusy(false);}
  },[user,notify]);

  useEffect(()=>{
    let live=true;
    Promise.allSettled([api<Mission[]>("/api/missions"),api<any[]>("/api/announcements"),api<GameStatus>("/api/game-status"),api<any>("/api/developer")]).then(async results=>{
      if(!live)return;
      const [m,a,s,d]=results;
      if(m.status==="fulfilled"&&m.value.length)setMissions(m.value);else setBackendOffline(true);
      if(a.status==="fulfilled")setAnnouncements(a.value);
      if(s.status==="fulfilled")setStatus(s.value);
      if(d.status==="fulfilled")setDev(d.value);
      try{const me=await api<User>("/api/auth/me");if(live&&me&&me.id){setUser(me);setView("dashboard");await loadProgress();}}
      catch{/* unauthenticated visitors land on the access terminal */}
      if(live)setBooting(false);
    });
    return()=>{live=false;};
  },[loadProgress]);

  useEffect(()=>{if(user&&view!=="landing"&&view!=="cine")loadProgress();},[user?.id,view,loadProgress]);
  useEffect(()=>{if(view==="dashboard"){api<GameStatus>("/api/game-status").then(setStatus).catch(()=>{});}},[view]);
  useEffect(()=>{if(view==="leaderboard"){api<Student[]>("/api/leaderboard").then(setLeaderboard).catch(e=>notify(e.message));}},[view]);
  useEffect(()=>{if(view==="developer"&&!dev)api("/api/developer").then(setDev).catch(()=>{});},[view,dev]);
  useEffect(()=>{if(view==="admin"&&user?.role==="admin")loadAdmin();},[view,adminTab,user?.role,loadAdmin]);

  useEffect(()=>{
    if(!user)return;
    const stream=new EventSource("/api/events");
    const onAnnouncement=(event:Event)=>{
      const payload=JSON.parse((event as MessageEvent).data);
      setAnnouncements(prev=>[{id:payload.id,text:payload.text,created_at:payload.created_at},...prev].slice(0,10));
      notify(`CAMP BROADCAST · ${payload.text}`);
    };
    const onStatus=(event:Event)=>{const payload=JSON.parse((event as MessageEvent).data);setStatus(prev=>({...prev,...payload}));};
    stream.addEventListener("announcement",onAnnouncement);
    stream.addEventListener("game_control",onStatus);
    stream.addEventListener("mission_updated",()=>{loadMissionList();});
    stream.onerror=()=>{/* EventSource retries automatically; no polling loop needed. */};
    return()=>stream.close();
  },[user?.id,notify,loadMissionList]);

  useEffect(()=>{
    if(!cinematic)return;
    setCinematicLine(0);
    const timers=[900,1900,3050,4500].map((delay,index)=>window.setTimeout(()=>setCinematicLine(index+1),delay));
    const end=window.setTimeout(()=>{setCinematic(false);setView("dashboard");},5600);
    return()=>{timers.forEach(clearTimeout);clearTimeout(end);};
  },[cinematic]);

  const completedCount=useMemo(()=>Object.values(progress).filter(p=>p.completed).length,[progress]);
  const nextMission=useMemo(()=>missions.find(m=>!progress[m.id]?.completed&&m.enabled),[missions,progress]);
  const currentRank=rankFor(user?.xp||0);
  const xpProgress=useMemo(()=>{
    const idx=RANKS.findIndex(r=>r.name===currentRank);const here=RANKS[Math.max(0,idx)];const next=RANKS[Math.min(RANKS.length-1,idx+1)];
    return {percent:next.min===here.min?100:Math.min(100,((user?.xp||0)-here.min)/(next.min-here.min)*100),next:next.name,left:Math.max(0,next.min-(user?.xp||0))};
  },[user?.xp,currentRank]);

  async function handleLogin(e:FormEvent){
    e.preventDefault();setLoginError("");setLoginBusy(true);
    try{
      const result=await api<{student:User}>("/api/auth/login",{method:"POST",body:JSON.stringify({id:id.trim(),code:accessCode})});
      setUser(result.student);setBackendOffline(false);setCinematic(true);setAccessCode("");
    }catch(error){setLoginError(error instanceof Error?error.message:"ACCESS DENIED. Check your credentials.");}
    finally{setLoginBusy(false);}
  }
  async function logout(){
    try{await api("/api/auth/logout",{method:"POST",body:"{}"});}catch{}
    setUser(null);setView("landing");setProgress({});setAchievements([]);setSelectedMission(null);setCinematic(false);
  }
  async function openMission(mission:Mission){
    if(!mission.enabled){notify("This mission is currently offline.");return;}
    if(user?.role!=="admin"&&!progress[mission.id]?.completed){
      const index=missions.findIndex(m=>m.id===mission.id);const prior=missions.slice(0,index).filter(m=>m.enabled);
      if(prior.some(m=>!progress[m.id]?.completed)){notify("Complete the previous protocol to unlock this sector.");return;}
    }
    try{await api(`/api/missions/${mission.id}/start`,{method:"POST",body:"{}"});}catch(e){notify(e instanceof Error?e.message:"Unable to start mission");return;}
    setSelectedMission(mission);setCode(missionBrief[mission.id].starter);
    setOutput(["SYSTEM READY. Awaiting code input."]);setShowHint(false);setHintStep(0);setShowCommands(false);setRobotStep(0);setWorldData(makeMissionWorld(mission.id));setView("mission");
  }
  async function runMission(){
    if(!selectedMission||running)return;
    setRunning(true);setOutput(["CONNECTING TO SECURE CODE VALIDATOR…"]);
    try{
      const result=await api<any>(`/api/missions/${selectedMission.id}/submit`,{method:"POST",body:JSON.stringify({mission_id:selectedMission.id,code})});
      if(!result.accepted){playSound("error");setOutput(["SYSTEM MALFUNCTION — CODE BLOCKED.",...(result.errors||[]).map((x:any)=>`Line ${x.line??"?"}: ${x.message}`)]);return;}
      const sim=runSafeProgram(code,selectedMission.id,status.chaos?{gravity:true}:{});
      if(status.chaos&&sim.check.pass){sim.check={pass:false,msg:"CHAOS EVENT: gravity doubled every forward(). Solve this run without a chaos surge, or wait it out."};}
      setWorldData(sim.world);setRobotStep(sim.world.robot.x);
      const worldLog=(sim.events||[]).filter((event:any)=>event.kind==="log").map((event:any)=>event.msg);
      const log=["CODE PARSED. Safe syntax confirmed.",...worldLog];
      if(result.objective_pass&&sim.check.pass){
        log.push("MISSION OBJECTIVE VERIFIED BY SERVER.");
        const elapsed=Math.max(1,Math.round((Date.now()-missionStartedAt.current)/1000));
        const completed=await api<any>(`/api/missions/${selectedMission.id}/complete`,{method:"POST",body:JSON.stringify({elapsed_seconds:elapsed})});
        log.push(`MISSION COMPLETE · +${completed.xp_gained} XP`);
        setOutput(log);await loadProgress();playSound("success");
        if(completed.first_completion){
          const earned:string[]=[];
          if(selectedMission.id==="m1")earned.push("first_steps");
          if(selectedMission.id==="m7")earned.push("bug_hunter");
          if(selectedMission.id==="m8")earned.push("null_slayer");
          if(elapsed<60)earned.push("speedrunner");
          if(!showHint)earned.push("no_hints");
          if(status.chaos)earned.push("chaos_agent");
          if(selectedMission.id==="m8")earned.push("explorer");
          if((user?.xp||0)+completed.xp_gained>=2600)earned.push("elite_rank");
          for(const achievementId of earned){
            const evidence=achievementId==="speedrunner"?`${selectedMission.id}:fast`:undefined;
            await unlock(achievementId,evidence);
          }
        }
        if(selectedMission.id==="m8")setTimeout(()=>setView("final"),1100);
        else setCompleteModal({mission:selectedMission,xp:completed.xp_gained});
      }else{
        playSound("error");
        setOutput([...log,result.objective_message||sim.check.msg||"Objective incomplete. Try again."]);
      }
    }catch(error){setOutput([`CONNECTION ERROR: ${error instanceof Error?error.message:"Could not reach validator."}`]);playSound("error");}
    finally{setRunning(false);}
  }
  const missionStartedAt=useMemo(()=>({current:Date.now()}),[selectedMission?.id]);
  async function unlock(idToUnlock:string,evidence?:string){
    if(achievements.includes(idToUnlock))return;
    try{await api("/api/students/me/achievements",{method:"POST",body:JSON.stringify({achievement_id:idToUnlock,evidence})});setAchievements(prev=>prev.includes(idToUnlock)?prev:[...prev,idToUnlock]);}catch{}
  }
  function continueAfterWin(){
    setCompleteModal(null);setSelectedMission(null);setView("missions");
  }
  async function go(viewId:string){setMobileMenu(false);setView(viewId);if(viewId==="admin")setAdminTab("overview");}

  const navForUser=user?.role==="admin"?[...NAV,{id:"admin",label:"ADMIN CONTROL",icon:Settings}]:NAV;
  const pageLabel=selectedMission&&view==="mission"?selectedMission.title:(navForUser.find(x=>x.id===view)?.label||view.toUpperCase());

  if(booting)return <main className="login-screen"><div className="login-top"><Brand/></div><div className="login-content"><div className="hero-copy"><div className="eyebrow">CODEBITE CAMP · SECURE SYSTEM</div><h1>ENTER THE <span>SYSTEM.</span></h1><p>Initializing your Codebreaker profile…</p></div><div className="glass login-card"><h2>AUTHENTICATING</h2><div className="sub">PLEASE WAIT</div><div className="small-note">Checking secure session…</div></div></div></main>;

  if(cinematic)return <main className="cine-screen" onClick={()=>{setCinematic(false);setView("dashboard");}}>
    <div className="cine-orbit" aria-hidden="true"/><div className="cine-text">
      <motion.div initial={{opacity:0,y:12}} animate={{opacity:cinematicLine>=1?1:0,y:cinematicLine>=1?0:12}}>SYSTEM BREACH DETECTED.</motion.div>
      <motion.div initial={{opacity:0,y:12}} animate={{opacity:cinematicLine>=2?1:0,y:cinematicLine>=2?0:12}}>NULL IS INSIDE THE CORE.</motion.div>
      <motion.div className="cine-glitch" initial={{opacity:0}} animate={{opacity:cinematicLine>=3?1:0}}>YOU WERE NOT SUPPOSED TO BE HERE.</motion.div>
      <motion.div className="cine-good" initial={{opacity:0,scale:.8}} animate={{opacity:cinematicLine>=4?1:0,scale:cinematicLine>=4?1:.8}}>GOOD.</motion.div>
    </div><button className="cine-skip" onClick={e=>{e.stopPropagation();setCinematic(false);setView("dashboard");}}>SKIP INTRO <ArrowRight size={14}/></button>
  </main>;

  if(!user)return <main className="login-screen">
    <div className="login-top"><Brand/><span className="eyebrow"><span className="live-dot"/> ENCRYPTED CONNECTION</span></div>
    <div className="login-content">
      <motion.section className="hero-copy" initial={{opacity:0,x:-16}} animate={{opacity:1,x:0}} transition={{duration:.6}}>
        <div className="eyebrow">CODEBITE CAMP · CLASSIFIED ACCESS</div>
        <h1>ENTER THE <span>SYSTEM.</span></h1>
        <p>You don’t learn to code. You learn to control the system. NULL is rewriting the rules — and BYTE needs a Codebreaker.</p>
        <div className="hero-actions"><Button onClick={()=>document.getElementById("student-id")?.focus()}><Zap size={15}/> START YOUR MISSION</Button><span className="eyebrow">08 PROTOCOLS · 01 THREAT</span></div>
        {backendOffline&&<div className="backend-note"><ShieldAlert size={16}/> API offline — start the FastAPI service on port 8001, then reload.</div>}
      </motion.section>
      <motion.form className="glass login-card corner" onSubmit={handleLogin} initial={{opacity:0,y:15}} animate={{opacity:1,y:0}} transition={{delay:.12,duration:.5}}>
        <h2>CODEBITE CAMP</h2><div className="sub">SECURE SYSTEM · AUTH REQUIRED</div>
        <div className="field"><label className="label" htmlFor="student-id">CODENAME / STUDENT ID</label><input id="student-id" className="input mono" autoComplete="username" placeholder="e.g. CB042" value={id} onChange={e=>setId(e.target.value)} required maxLength={40}/></div>
        <div className="field"><label className="label" htmlFor="access-code">ACCESS CODE</label><input id="access-code" className="input mono" autoComplete="current-password" placeholder="••••••••" type="password" value={accessCode} onChange={e=>setAccessCode(e.target.value)} required maxLength={128}/></div>
        {loginError&&<div className="login-error" role="alert">ACCESS DENIED · {loginError}</div>}
        <Button type="submit" disabled={loginBusy} className="full-button">{loginBusy?<><RefreshCw size={14} className="spin"/> AUTHENTICATING…</>:<>ENTER SYSTEM <ChevronRight size={16}/></>}</Button>
        <div className="demo-box"><b>STUDENT</b> &nbsp;CB042 · 2026<br/><b>GAME MASTER</b> &nbsp;ADMIN · 1337<br/><span className="small-note">Accounts are provisioned by your camp admin.</span></div>
        <div className="secure-pill"><LockKeyhole size={12}/> NO PUBLIC REGISTRATION · ACCESS CONTROLLED</div>
      </motion.form>
    </div>
    <div className="login-footer"><span className="live-dot"/> NULL PROTOCOL STATUS: ACTIVE <span>·</span> VER 3.0 <span>·</span> DESIGNED FOR CODEBITE CAMP</div>
  </main>;

  return <div className="shell">
    <header className="topbar">
      <button className="mobile-menu-button" aria-label="Open navigation" onClick={()=>setMobileMenu(x=>!x)}><Menu size={19}/></button>
      <Brand compact onClick={()=>go("dashboard")}/>
      <div className="top-progress" aria-label={`Rank progress ${Math.round(xpProgress.percent)} percent`}><i style={{width:`${xpProgress.percent}%`}}/></div>
      <div className="topbar-right">
        <span className="top-xp"><Zap size={13}/>{(user.xp||0).toLocaleString()} XP</span>
        <button className="top-icon" aria-label={sound?"Mute sound":"Enable sound"} onClick={()=>setSound(v=>!v)}>{sound?<Volume2 size={17}/>:<VolumeX size={17}/>}</button>
        <button className={`top-icon ${eggOpen?"egg-on":""}`} aria-label="System console" title="System console" onClick={()=>{setEggOpen(v=>!v);if(!achievements.includes("easter_egg"))unlock("easter_egg");}}><Terminal size={17}/></button>
        <button className="user-chip" title="Open profile" onClick={()=>go("profile")}><div className="user-avatar">{initials(user.name)}</div><span className="user-name">Codebreaker #{user.id.replace(/^CB/i,"")}</span><ChevronDown size={13}/></button>
      </div>
    </header>
    {eggOpen&&<div className="terminal-egg" role="dialog" aria-modal="true" aria-label="Hidden system console" onClick={()=>setEggOpen(false)}>
      <div className="terminal-egg-card" onClick={event=>event.stopPropagation()}>
        <header><span>CB://NULL-PROTOCOL · ROOT CONSOLE</span><button aria-label="Close console" onClick={()=>setEggOpen(false)}><X size={15}/></button></header>
        <div>{"> trace route null"}</div>
        <div>{"> node 08 :: SIGNAL FOUND"}</div>
        <div>{"> anomaly signature: human curiosity"}</div>
        <div>{"> achievement unlocked: Signal Found"}</div>
        <div>{"> transmission: “You don't learn to code. You learn to control the system.”"}</div>
        <div>{"> the developer left this here for you. — M.A.T."}</div>
      </div>
    </div>}
    <div className="app-grid">
      <aside className={`sidebar ${mobileMenu?"sidebar-open":""}`} aria-label="Main navigation">
        <div className="nav-label">PROTOCOLS</div>
        {navForUser.map(item=><button key={item.id} className={`nav-item ${view===item.id?"active":""}`} onClick={()=>go(item.id)}><item.icon size={17}/><span>{item.label}</span></button>)}
        <div className="side-bottom"><button className="nav-item" onClick={logout}><LogOut size={16}/><span>DISCONNECT</span></button><div className="side-system"><span className="live-dot"/> SYSTEM {status.live?"ONLINE":"PAUSED"}</div><div className="side-version">CODEBREAKERS · NULL PROTOCOL<br/>VERSION 3.0 · CODEBITE CAMP</div></div>
      </aside>
      {mobileMenu&&<button aria-label="Close menu overlay" className="mobile-scrim" onClick={()=>setMobileMenu(false)}/>}
      <main className="content">
        {view!=="mission"&&view!=="final"&&<div className="page-heading"><div><div className="eyebrow">{view==="dashboard"?"SYSTEM STATUS · ACTIVE":view==="admin"?"GAME MASTER ACCESS":`CODEBITE CAMP · ${user.id}`}</div><h1>{pageLabel}</h1><p>{view==="dashboard"?"The system is unstable. Your next move matters.":view==="admin"?"Monitor your camp and manage the live protocol.":view==="developer"?"The mind behind this adventure.":view==="missions"?"Eight protocols. One rogue intelligence. Your code writes the outcome.":"Your record inside the system."}</p></div><span className={`connection-pill ${status.live?"":"paused"}`}><span className={status.live?"live-dot":"pause-dot"}/>{status.live?"SYSTEM LIVE":"SYSTEM PAUSED"}</span></div>}
        <AnimatePresence mode="wait">
          <motion.div key={view} initial={{opacity:0,y:8}} animate={{opacity:1,y:0}} exit={{opacity:0,y:-5}} transition={{duration:.2}}>
            {view==="dashboard"&&<Dashboard user={user} rank={currentRank} xpProgress={xpProgress} missions={missions} completed={completedCount} nextMission={nextMission} onContinue={()=>nextMission?openMission(nextMission):go("leaderboard")} onGo={go} status={status} progress={progress} announcements={announcements}/>}
            {view==="missions"&&<MissionList missions={missions} progress={progress} user={user} onSelect={openMission}/>}
            {view==="mission"&&selectedMission&&<MissionPlay mission={selectedMission} code={code} setCode={setCode} output={output} running={running} world={worldData} showHint={showHint} setShowHint={setShowHint} hintStep={hintStep} setHintStep={setHintStep} showCommands={showCommands} setShowCommands={setShowCommands} onRun={runMission} onReset={()=>{setCode(missionBrief[selectedMission.id].starter);setOutput(["EDITOR RESET · BYTE IS READY."]);setRobotStep(0);setWorldData(makeMissionWorld(selectedMission.id));}} onBack={()=>go("missions")}/>}
            {view==="map"&&<SystemMap missions={missions} progress={progress} onSelect={openMission}/>}
            {view==="profile"&&<Profile user={user} rank={currentRank} progress={progress} missions={missions} xpProgress={xpProgress} achievements={achievements}/>}
            {view==="leaderboard"&&<Leaderboard rows={leaderboard} mode={leaderMode} setMode={setLeaderMode} currentId={user.id}/>}
            {view==="achievements"&&<AchievementShelf unlocked={achievements}/>}
            {view==="developer"&&<Developer dev={dev}/>}
            {view==="admin"&&user.role==="admin"&&<AdminPanel tab={adminTab} setTab={setAdminTab} stats={adminStats} students={adminStudents} missions={adminMissions} analytics={analytics} audit={audit} submissions={submissions} status={status} setStatus={setStatus} busy={adminBusy} search={studentSearch} setSearch={setStudentSearch} newStudent={newStudent} setNewStudent={setNewStudent} reload={loadAdmin} notify={notify} announcementText={announcementText} setAnnouncementText={setAnnouncementText}/>}
            {view==="admin"&&user.role!=="admin"&&<div className="glass surface">Admin access required. Your account is a student account.</div>}
            {view==="final"&&<FinalScreen user={user} completed={completedCount} onGo={go}/>}
          </motion.div>
        </AnimatePresence>
      </main>
    </div>
    <nav className="mobile-nav" aria-label="Mobile navigation">{[...NAV.slice(0,4),...(user.role==="admin"?[{id:"admin",label:"ADMIN",icon:Settings}]:[])].map(item=><button key={item.id} className={view===item.id?"active":""} onClick={()=>go(item.id)}><item.icon/><span>{item.label.split(" ")[0]}</span></button>)}</nav>
    {toast&&<motion.div className="toast" role="status" initial={{opacity:0,x:20}} animate={{opacity:1,x:0}}><Radio size={15}/>{toast}</motion.div>}
    <AnimatePresence>{completeModal&&<motion.div className="modal-backdrop" initial={{opacity:0}} animate={{opacity:1}} exit={{opacity:0}}><motion.div className="glass modal win-modal" initial={{y:18,scale:.96}} animate={{y:0,scale:1}} exit={{y:12,scale:.98}} role="dialog" aria-modal="true" aria-labelledby="mission-complete-title"><button className="modal-close" aria-label="Close" onClick={continueAfterWin}><X size={17}/></button><div className="win-icon"><CheckCircle2 size={33}/></div><div className="eyebrow">PROTOCOL RESTORED</div><h2 id="mission-complete-title">MISSION COMPLETE</h2><p>{completeModal.mission.title} has been cleared. Your code changed the system.</p><div className="win-xp">+{completeModal.xp} XP</div><Button onClick={continueAfterWin}>CONTINUE <ArrowRight size={15}/></Button></motion.div></motion.div>}</AnimatePresence>
  </div>;
}

function Brand({compact=false,onClick}:{compact?:boolean;onClick?:()=>void}){
  return <button className={`brand ${compact?"brand-compact":""}`} onClick={onClick} aria-label="Codebreakers command center"><span className="brand-mark">C</span><span><span className="brand-title">CODEBREAKERS</span><span className="brand-sub">NULL PROTOCOL</span></span></button>;
}

function Dashboard({user,rank,xpProgress,missions,completed,nextMission,onContinue,onGo,status,progress,announcements}:{user:User;rank:string;xpProgress:{percent:number;next:string;left:number};missions:Mission[];completed:number;nextMission?:Mission;onContinue:()=>void;onGo:(v:string)=>void;status:GameStatus;progress:Record<string,any>;announcements:any[]}){
  const totalAttempts=Object.values(progress).reduce((n:number,p:any)=>n+(p.attempts||0),0);
  const failed=Object.values(progress).reduce((n:number,p:any)=>n+(p.failed_runs||0),0);
  const success=totalAttempts?Math.round((totalAttempts-failed)/totalAttempts*100):100;
  return <div className="dashboard-view">
    {status.chaos&&<div className="chaos-strip"><WandSparkles size={17}/> ANOMALY DETECTED · NULL IS ALTERING THE SYSTEM <span>CHAOS MODE ACTIVE</span></div>}
    <div className="dash-grid">
      <section className="glass surface corner player-card">
        <div className="dash-profile"><div className="profile-photo avatar-glyph" aria-label={`Codebreaker ${user.id} avatar`}>{initials(user.name)}</div><div><div className="eyebrow">CODEBREAKER ID · {user.id}</div><h2>{user.name}</h2><span className="rank-badge"><ShieldCheck size={14}/>{rank}</span></div></div>
        <div className="stats-row"><div className="mini-stat"><strong>{(user.xp||0).toLocaleString()}</strong><span>EXPERIENCE</span></div><div className="mini-stat"><strong>{completed} / 8</strong><span>MISSIONS</span></div><div className="mini-stat"><strong>{success}%</strong><span>SUCCESS RATE</span></div></div>
        <div className="rank-progress"><div><span>RANK PROGRESS</span><span>{xpProgress.left} XP TO {xpProgress.next}</span></div><div className="bar"><i style={{width:`${xpProgress.percent}%`}}/></div></div>
      </section>
      <section className="glass surface corner threat-card">
        <div className="threat-copy"><div className="section-title"><ShieldAlert size={17}/> NULL PROTOCOL</div><div className="threat-label">SYSTEM STATUS</div><div className="status-meter"><i style={{width:`${Math.max(12,100-completed*8)}%`}}/></div><div className="status-value">{status.live?"HIGH":"PAUSED"}</div><div className="status-sub">THREAT LEVEL · {completed===8?"CONTAINED":"UNSTABLE"}</div></div>
        <HoloGlobe/>
      </section>
    </div>
    <div className="dash-lower">
      <section className="glass surface corner next-mission-panel">
        <div className="section-head"><div><div className="eyebrow">YOUR NEXT MISSION</div><div className="next-line"/></div><span className="tag-cyan">{nextMission?`MISSION ${nextMission.num}`:"ALL PROTOCOLS CLEARED"}</span></div>
        {nextMission?<div className="mission-next"><div><div className="eyebrow">{nextMission.concept}</div><h3>{nextMission.title}</h3><p>{missionBrief[nextMission.id]?.desc}</p><span className="reward"><Zap size={12}/>{nextMission.xp} XP REWARD</span></div><Button onClick={onContinue}>START MISSION <ChevronRight size={15}/></Button></div>:<div className="mission-next"><div><h3>NULL IS CONTAINED.</h3><p>Every protocol has been restored. Review your standing in the Hall of Codebreakers.</p></div><Button onClick={()=>onGo("leaderboard")}>VIEW HALL <Trophy size={15}/></Button></div>}
        <div className="protocol-strip">{missions.map(m=><span key={m.id} className={`protocol-dot ${progress[m.id]?.completed?"complete":""}`} title={`${m.num} ${m.title}`}><Check size={10}/></span>)}</div>
      </section>
      <section className="glass surface corner broadcast-panel"><div className="section-head"><h2 className="section-title"><Bell size={15}/> CAMP BROADCAST</h2><span className="eyebrow">LIVE</span></div>{announcements.length?announcements.slice(0,3).map((a:any)=><div key={a.id} className="broadcast-item"><span className="live-dot"/><div><strong>{a.text}</strong><small>{new Date(a.created_at*1000).toLocaleString()}</small></div></div>):<div className="empty-small">No new broadcasts. Stay sharp, Codebreaker.</div>}<button className="text-link" onClick={()=>onGo("missions")}>OPEN MISSION BOARD <ArrowRight size={13}/></button></section>
    </div>
    <div className="health-grid"><Metric icon={<Activity/>} label="SYSTEM INTEGRITY" value={`${Math.max(18,100-completed*8)}%`} percent={Math.max(18,100-completed*8)} tone={completed===8?"ok":"warn"}/><Metric icon={<Database/>} label="PROTOCOLS RESTORED" value={`${completed}/8`} percent={completed*12.5}/><Metric icon={<Shield/>} label="ACTIVE THREAT" value={completed===8?"CONTAINED":"HIGH"} percent={completed===8?100:27} tone={completed===8?"ok":"danger"}/><Metric icon={<Clock3/>} label="NEXT SECTOR" value={nextMission?`M${nextMission.num}`:"HALL"} percent={Math.max(12,completed*12.5)}/></div>
  </div>;
}
function Metric({icon,label,value,percent,tone}:{icon:React.ReactNode;label:string;value:string;percent:number;tone?:"ok"|"warn"|"danger"}){return <div className="glass health-card"><div className="metric-label">{icon}{label}</div><div className={`metric ${tone?`metric-${tone}`:""}`}>{value}</div><div className="bar"><i style={{width:`${percent}%`}}/></div></div>}
function MissionList({missions,progress,user,onSelect}:{missions:Mission[];progress:Record<string,any>;user:User;onSelect:(m:Mission)=>void}){
  return <div className="mission-list-wrap"><div className="mission-intro glass surface"><div className="mission-intro-icon"><Terminal size={22}/></div><div><strong>THE PROTOCOLS</strong><p>Each sector teaches a real programming concept. Your code controls BYTE — every command has a consequence.</p></div><div className="mission-count"><b>{Object.values(progress).filter((p:any)=>p.completed).length}</b><span>RESTORED</span></div></div><div className="mission-list">{missions.map((m,index)=>{
    const done=!!progress[m.id]?.completed;const locked=user.role!=="admin"&&!done&&missions.slice(0,index).some(prev=>prev.enabled&&!progress[prev.id]?.completed);const disabled=!m.enabled;
    return <button key={m.id} onClick={()=>onSelect(m)} disabled={locked||disabled} className={`glass mission-card corner ${locked||disabled?"locked":""}`}><div className="mission-card-top"><span className="mission-number">{m.num}</span><span className={`mission-status ${done?"done":disabled?"offline":locked?"locked":"ready"}`}>{done?<><CheckCircle2 size={13}/> RESTORED</>:disabled?"OFFLINE":locked?<><LockKeyhole size={12}/> LOCKED</>:"READY"}</span></div><h3>{m.title}</h3><p>{missionBrief[m.id]?.desc ?? "New protocol detected."}</p><div className="mission-meta"><span className="badge">{m.concept}</span><span><Zap size={12}/>{m.xp} XP</span></div></button>;
  })}</div><p className="small-note mission-footnote"><ShieldCheck size={13}/> Submitted code is parsed and checked against a strict allowlist. It is never executed on the server.</p></div>;
}
function MissionPlay({mission,code,setCode,output,running,world,showHint,setShowHint,hintStep,setHintStep,showCommands,setShowCommands,onRun,onReset,onBack}:{mission:Mission;code:string;setCode:(v:string)=>void;output:string[];running:boolean;world:any;showHint:boolean;setShowHint:(v:boolean)=>void;hintStep:number;setHintStep:(v:number)=>void;showCommands:boolean;setShowCommands:(v:boolean)=>void;onRun:()=>void;onReset:()=>void;onBack:()=>void}){
  const brief=missionBrief[mission.id];
  const grid:any=world||{w:7,h:5,robot:{x:0,y:2,dir:0},walls:[],enemies:[],items:[],door:null,pylons:[],goal:{x:6,y:2}};
  const directionGlyph=["→","↓","←","↑"][grid.robot?.dir??0];
  const cells=Array.from({length:grid.h*grid.w},(_,i)=>{
    const x=i%grid.w,y=Math.floor(i/grid.w);
    const hasRobot=grid.robot?.x===x&&grid.robot?.y===y;
    const isWall=(grid.walls||[]).some((w:any)=>w.x===x&&w.y===y);
    const isGoal=grid.goal?.x===x&&grid.goal?.y===y;
    const item=(grid.items||[]).find((it:any)=>it.x===x&&it.y===y);
    const enemy=(grid.enemies||[]).find((e:any)=>e.x===x&&e.y===y);
    const pylon=(grid.pylons||[]).find((p:any)=>p.x===x&&p.y===y);
    const isDoor=grid.door&&grid.door.x===x&&grid.door.y===y;
    return <div key={i} className={`tile ${isWall?"wall":"path"} ${isGoal?"goal":""} ${isDoor&&grid.door.open?"door-open":""}`} style={{gridColumn:x+1,gridRow:y+1}} aria-label={hasRobot?"BYTE robot":isGoal?"Exit tile":undefined}>
      {hasRobot?<div className={`byte-avatar dir-${grid.robot.dir??0}`} title="BYTE"><Image src="/assets/byte.png" alt="BYTE" width={64} height={64}/></div>:isGoal?<DoorOpen size={17}/>:item?<Zap size={15} className="amber"/>:enemy?<ShieldAlert size={15} className="red"/>:pylon?<Cpu size={15} className={pylon.powered?"cyan":"dim"}/>:isDoor?<LockKeyhole size={14}/>:null}
    </div>;
  });
  const logs=output.filter(line=>!/MISSION COMPLETE|BLOCKED|CONNECTION|^SYSTEM READY|^CODE PARSED|^CONNECTING/.test(line));
  const lastLog=logs.length?logs[logs.length-1]:brief.briefing;
  return <div className="mission-view">
    <div className="mission-topbar"><button className="back-button" onClick={onBack}><ArrowLeft size={15}/> MISSION BOARD</button><div className="mission-heading"><div className="eyebrow">MISSION {mission.num} · {mission.concept}</div><h1>{mission.title}</h1></div><div className="mission-run-chip"><span className="live-dot"/> TRAINING INSTANCE</div></div>
    <div className="mission-play">
      <section className="glass world-panel corner"><div className="world-header"><div><span className="eyebrow">FIELD SIMULATION · SECTOR {mission.num}</span><h2>CODE → ACTION → CONSEQUENCE</h2></div><span className="world-heat"><span className="live-dot"/> LIVE</span></div>
        <div className="tile-world" role="img" aria-label={`Field simulation, BYTE facing ${directionGlyph} at column ${(grid.robot?.x??0)+1} of ${grid.w}`} style={{gridTemplateColumns:`repeat(${grid.w},1fr)`,gridTemplateRows:`repeat(${grid.h},1fr)`}}>{cells}</div>
        <div className="world-bottom"><span><span className="legend-cyan"/> BYTE {directionGlyph}</span><span><span className="legend-gold"/> OBJECTIVE</span><span>GRID {String(grid.w).padStart(2,"0")} × {String(grid.h).padStart(2,"0")}</span><span>ENERGY {grid.energy??0}</span></div>
        <div className="chat-line"><span className="bot"><Image src="/assets/byte.png" alt="BYTE robot" width={34} height={34} className="bot-img"/></span><span><b>BYTE:</b> {lastLog}</span></div>
        <details className="byte-briefing">
          <summary><MessageSquare size={13}/> BYTE'S BRIEFING</summary>
          <p>{brief.briefing}</p>
        </details>
      </section>
      <section className="mission-side">
        <div className="glass mission-brief">
          <div className="eyebrow">PRIMARY OBJECTIVE</div>
          <p>{brief.goal}</p>
          <div className="brief-reward"><span><Zap size={12}/>{mission.xp} XP</span><span><Clock3 size={12}/> No time limit</span></div>
        </div>

        <div className="glass teach-panel">
          <div className="teach-head"><Lightbulb size={15}/><b>WHAT YOU ARE LEARNING · {mission.concept}</b></div>
          <p>{brief.teach}</p>
          <button className="text-link" onClick={()=>setShowCommands(!showCommands)}>
            <Terminal size={13}/> {showCommands?"HIDE":"SHOW"} COMMAND REFERENCE <ChevronRight size={13} className={showCommands?"rot-90":""}/>
          </button>
          {showCommands&&<dl className="cmd-list">{commandReference.map(c=>
            <div key={c.name} className="cmd-row"><dt><code>{c.syntax}</code></dt><dd>{c.what}</dd></div>)}</dl>}
        </div>

        <div className="glass editor-panel">
          <div className="editor-toolbar"><span><Terminal size={13}/> CODE TERMINAL · PYTHON</span><span><i className="terminal-dot red-dot"/><i className="terminal-dot amber-dot"/><i className="terminal-dot green-dot"/></span></div>
          <CodeEditor value={code} onChange={setCode}/>
          <div className="editor-actions">
            <Button onClick={onRun} disabled={running}>{running?<><RefreshCw size={14} className="spin"/> RUNNING…</>:<><Play size={14} fill="currentColor"/> RUN CODE</>}</Button>
            <button className={`icon-action ${showHint?"active":""}`} title="Reveal the next hint" onClick={()=>{setShowHint(true);setHintStep(Math.min(brief.hints.length,hintStep+1));}}><CircleHelp size={16}/> HINT {hintStep>0&&<span className="hint-count">{Math.min(hintStep,brief.hints.length)}/{brief.hints.length}</span>}</button>
            <button className="icon-action" title="Reset code" onClick={()=>{onReset();setHintStep(0);setShowHint(false);}}><RotateCcw size={15}/> RESET</button>
          </div>
          <div className="output" aria-live="polite"><div className="output-title">SYSTEM OUTPUT <span>{running?"VALIDATING":"READY"}</span></div>{output.map((line,i)=><div key={`${i}-${line}`} className={line.includes("COMPLETE")||line.includes("VERIFIED")?"output-success":line.includes("ERROR")||line.includes("BLOCKED")?"output-error":""}>{line}</div>)}</div>
        </div>

        {showHint&&hintStep>0&&<div className="hint-box hint-ladder" aria-live="polite">
          <Sparkles size={14}/>
          <div>
            <b>BYTE'S HINT {Math.min(hintStep,brief.hints.length)} OF {brief.hints.length}</b>
            {brief.hints.slice(0,Math.min(hintStep,brief.hints.length)).map((h,idx)=>
              <p key={idx} className={idx===Math.min(hintStep,brief.hints.length)-1?"hint-current":""}>{h}</p>)}
            <small className="hint-note">Hints do not cost XP — but finishing without them earns the <b>Independent</b> achievement.</small>
          </div>
        </div>}
        <div className="validator-note"><ShieldCheck size={13}/> Server validates syntax and objective; source code is never executed server-side.</div>
      </section>
    </div>
  </div>;
}
function SystemMap({missions,progress,onSelect}:{missions:Mission[];progress:Record<string,any>;onSelect:(m:Mission)=>void}){
  return <div className="map-page"><div className="map-banner glass surface"><Globe2 size={23}/><div><b>NULL NETWORK MAP</b><p>Eight sectors connected through a compromised system. Restore each protocol in sequence.</p></div><span className="tag-cyan">{Object.values(progress).filter((p:any)=>p.completed).length} / 8 RESTORED</span></div><div className="map-track">{missions.map((m,i)=>{const done=!!progress[m.id]?.completed;const locked=i>0&&missions.slice(0,i).some(prev=>!progress[prev.id]?.completed);return <div className={`map-node-row ${i%2?"right":""}`} key={m.id}><button className={`map-node ${done?"done":""} ${locked?"locked":""}`} onClick={()=>!locked&&onSelect(m)} disabled={locked}><span className="map-node-num">{m.num}</span><span className="map-node-title">{m.title}</span><small>{done?"PROTOCOL RESTORED":locked?"SIGNAL BLOCKED":m.concept}</small><span className="map-node-icon">{done?<CheckCircle2 size={16}/>:locked?<LockKeyhole size={16}/>:<Cpu size={17}/>}</span></button><div className="map-connector"/></div>})}</div></div>;
}
function Profile({user,rank,progress,missions,xpProgress,achievements}:{user:User;rank:string;progress:Record<string,any>;missions:Mission[];xpProgress:{percent:number;next:string;left:number};achievements:string[]}){
  const attempts=Object.values(progress).reduce((n:number,p:any)=>n+(p.attempts||0),0),fails=Object.values(progress).reduce((n:number,p:any)=>n+(p.failed_runs||0),0);
  return <div className="profile-page"><div className="glass surface profile-main corner"><div className="profile-avatar-large">{initials(user.name)}</div><div className="profile-name"><div className="eyebrow">CODEBREAKER IDENTIFICATION</div><h2>{user.name}</h2><p>{user.id} · CodeBite Camp</p><span className="rank-badge"><ShieldCheck size={15}/>{rank}</span></div><div className="profile-xp"><b>{(user.xp||0).toLocaleString()}</b><span>TOTAL XP</span></div></div><div className="health-grid"><Metric icon={<Zap/>} label="EXPERIENCE" value={`${user.xp||0} XP`} percent={xpProgress.percent}/><Metric icon={<CheckCircle2/>} label="MISSIONS CLEARED" value={`${Object.values(progress).filter((p:any)=>p.completed).length} / 8`} percent={Object.values(progress).filter((p:any)=>p.completed).length*12.5}/><Metric icon={<Activity/>} label="SUCCESS RATE" value={`${attempts?Math.round((attempts-fails)/attempts*100):100}%`} percent={attempts?Math.round((attempts-fails)/attempts*100):100}/><Metric icon={<Award/>} label="ACHIEVEMENTS" value={`${achievements.length} / ${ACHIEVEMENTS.length}`} percent={achievements.length/ACHIEVEMENTS.length*100}/></div><section className="glass surface rank-ladder"><div className="section-head"><h2 className="section-title">RANK LADDER</h2><span className="eyebrow">{xpProgress.left} XP TO {xpProgress.next}</span></div><div className="rank-track">{RANKS.map((r,i)=><div key={r.name} className={`rank-step ${rank===r.name?"current":""} ${(user.xp||0)>=r.min?"unlocked":""}`}><span>{i+1}</span><b>{r.name}</b><small>{r.min.toLocaleString()} XP</small></div>)}</div></section><section className="glass surface profile-missions"><div className="section-head"><h2 className="section-title">MISSION RECORD</h2></div>{missions.map(m=><div className="profile-mission-row" key={m.id}><span className="mission-number small-num">{m.num}</span><b>{m.title}</b><span className="badge">{m.concept}</span><span className={progress[m.id]?.completed?"green":"muted"}>{progress[m.id]?.completed?"RESTORED":"PENDING"}</span></div>)}</section></div>;
}
function Leaderboard({rows,mode,setMode,currentId}:{rows:Student[];mode:string;setMode:(v:string)=>void;currentId:string}){
  const sorted=[...rows].sort((a,b)=>mode==="BUGS"?b.bugs-a.bugs:mode==="MISSIONS"?b.missions-a.missions:b.xp-a.xp);
  const items=mode==="XP"?["XP","MISSIONS","BUGS"]:["XP","MISSIONS","BUGS"];
  return <div className="leader-page"><div className="glass surface leaderboard-hero"><Trophy size={25}/><div><b>HALL OF CODEBREAKERS</b><p>Every fix, every attempt, every protocol restored. The system remembers.</p></div><span className="leader-live"><span className="live-dot"/> LIVE RANKINGS</span></div><div className="leader-filters">{items.map(x=><button key={x} className={`tab ${mode===x?"active":""}`} onClick={()=>setMode(x)}>{x==="XP"?<Zap size={13}/>:x==="MISSIONS"?<CheckCircle2 size={13}/>:<BugIcon/>}{x}</button>)}</div><div className="glass surface table-wrap"><table className="list-table"><thead><tr><th>RANK</th><th>CODEBREAKER</th><th>TEAM</th><th>MISSIONS</th><th>BUGS FIXED</th><th>EXPERIENCE</th></tr></thead><tbody>{sorted.map((row,i)=><tr key={row.id} className={row.id===currentId?"my-row":""}><td><span className={`rank-num ${i<3?`top-${i+1}`:""}`}>{String(i+1).padStart(2,"0")}</span></td><td><div className="leader-name"><span className="leader-avatar">{initials(row.name)}</span><span>{row.name}{row.id===currentId&&<small>YOU</small>}</span></div></td><td>{row.team||"—"}</td><td>{row.missions} / 8</td><td>{row.bugs}</td><td className="xp-column">{row.xp.toLocaleString()} XP</td></tr>)}</tbody></table>{!sorted.length&&<div className="empty-state">No Codebreakers on the board yet.</div>}</div></div>;
}
function BugIcon(){return <span aria-hidden="true">🐛</span>}
function AchievementShelf({unlocked}:{unlocked:string[]}){
  return <div className="achievement-page"><div className="achievement-summary glass surface"><Award size={23}/><div><b>ACHIEVEMENT ARCHIVE</b><p>Proof that you pushed the system further than it expected.</p></div><strong>{unlocked.length}<small> / {ACHIEVEMENTS.length}</small></strong></div><div className="achievement-grid">{ACHIEVEMENTS.map(a=>{const done=unlocked.includes(a.id);return <div key={a.id} className={`glass achievement ${done?"unlocked":"locked"}`}><div className="achievement-icon">{a.icon}</div><h3>{a.title}</h3><p>{a.description}</p><span className="achievement-status">{done?<><CheckCircle2 size={12}/> UNLOCKED</>:<><LockKeyhole size={11}/> CLASSIFIED</>}</span></div>})}</div></div>;
}
function Developer({dev}:{dev:any}){
  const skills=dev?.skills||["Python","Next.js","React","FastAPI","PostgreSQL","Three.js"];
  const skillIcons=["🐍","N","⚛","ϟ","▤","◇","🤖","⌘"];
  return <div className="developer-page"><div className="dev-hero glass surface"><div className="dev-grid"><div className="dev-profile"><Image src="/assets/developer.jpg" alt="Portrait of Md Abu Tawsif, developer of Codebreakers" width={170} height={195} className="dev-photo"/><div><div className="eyebrow">MEET THE DEVELOPER</div><h2>{dev?.name||"Md Abu Tawsif"}</h2><p className="dev-role">{dev?.role||"AI Automation Developer / Software Builder"}</p><p className="dev-bio">{dev?.bio||"A passionate developer on a mission to build meaningful, interactive experiences."}</p><a className="cyber-button secondary small" href={dev?.links?.github||"https://github.com/"} target="_blank" rel="noreferrer">VIEW PROJECTS <ArrowRight size={13}/></a></div></div><div className="skill-panel"><div className="section-head"><h3 className="section-title">SKILLS & TECHNOLOGIES</h3><span className="eyebrow">TOOLKIT</span></div><div className="skill-grid">{skills.slice(0,6).map((skill:string,i:number)=><div className="skill" key={skill}><i>{skillIcons[i%skillIcons.length]}</i>{skill}</div>)}</div></div></div></div><div className="dev-lower"><section className="glass surface"><div className="eyebrow">THE PHILOSOPHY</div><h3>Dream. Build. Explore.</h3><p>Learning to code should feel less like reading a manual and more like discovering a new world. CODEBREAKERS turns every concept into a tool, every bug into a clue, and every student into the hero of their own system.</p></section><section className="glass surface"><div className="eyebrow">BUILT FOR CODEBITE CAMP</div><h3>Real skills. Real agency.</h3><p>From a safe Python-subset interpreter to the camp leaderboard, every system exists to give young builders a place to experiment without fear.</p></section></div></div>;
}
function AdminPanel(props:{tab:string;setTab:(v:string)=>void;stats:any;students:Student[];missions:Mission[];analytics:Analytics[];audit:Audit[];submissions:any[];status:GameStatus;setStatus:(s:GameStatus)=>void;busy:boolean;search:string;setSearch:(v:string)=>void;newStudent:any;setNewStudent:(s:any)=>void;reload:()=>void;notify:(s:string)=>void;announcementText:string;setAnnouncementText:(s:string)=>void}){
  const tabs=[{id:"overview",label:"Overview",icon:Gauge},{id:"students",label:"Students",icon:Users},{id:"missions",label:"Missions",icon:Code2},{id:"analytics",label:"Analytics",icon:BarChart3},{id:"settings",label:"Settings",icon:Settings}];
  const filtered=props.students.filter(s=>`${s.id} ${s.name} ${s.team}`.toLowerCase().includes(props.search.toLowerCase()));
  async function adminRequest(path:string,method:string="POST",body?:any){try{await api(path,{method,body:body?JSON.stringify(body):undefined});props.notify("CHANGE SAVED · SYSTEM UPDATED");props.reload();}catch(e){props.notify(e instanceof Error?e.message:"Admin action failed");}}
  async function createStudent(e:FormEvent){e.preventDefault();await adminRequest("/api/admin/students","POST",props.newStudent);props.setNewStudent({id:"",name:"",code:"2026",team:"Alpha",email:""});}
  async function importCsv(e:ChangeEvent<HTMLInputElement>){const file=e.target.files?.[0];if(!file)return;const raw=await file.text();const lines=raw.split(/\r?\n/).filter(Boolean);const rows=lines.slice(1).map(line=>line.split(",").map(x=>x.trim().replace(/^"|"$/g,""))).filter(r=>r[0]&&r[1]).map(r=>({id:r[0],name:r[1],code:r[2]||"2026",team:r[3]||"Alpha",email:r[4]||null}));if(!rows.length){props.notify("CSV has no valid student rows. Use ID,Name,Code,Team,Email columns.");return;}await adminRequest("/api/admin/students/import","POST",{students:rows});e.target.value="";}
  async function reorder(index:number,delta:number){const arr=[...props.missions];const target=index+delta;if(target<0||target>=arr.length)return;[arr[index],arr[target]]=[arr[target],arr[index]];await adminRequest("/api/admin/mission-order","PATCH",{ordered_ids:arr.map(m=>m.id)});}
  async function patchMission(m:Mission,body:any){await adminRequest(`/api/admin/missions/${m.id}`,"PATCH",body);}
  return <div className="admin-panel">
    <div className="admin-tabs">{tabs.map(t=><button key={t.id} className={`tab ${props.tab===t.id?"active":""}`} onClick={()=>props.setTab(t.id)}><t.icon size={14}/>{t.label}</button>)}</div>
    {props.busy&&<div className="loading-line"><RefreshCw size={14} className="spin"/> SYNCING LIVE CAMP DATA</div>}
    {props.tab==="overview"&&<>
      <div className="admin-grid">{[[Users,"REGISTERED",props.stats?.registered??"—"],[Activity,"ACTIVE",props.stats?.active??"—"],[CheckCircle2,"MISSIONS COMPLETED",props.stats?.missions_completed??"—"],[Zap,"TOTAL XP",(props.stats?.total_xp??"—").toLocaleString?.()??"—"]].map(([Icon,label,value]:any)=><div className="glass admin-stat" key={label}><div className="admin-label"><Icon size={15}/>{label}</div><strong>{value}</strong></div>)}</div>
      <div className="admin-charts"><section className="glass surface"><div className="section-head"><h2 className="section-title">MISSION PERFORMANCE</h2><span className="eyebrow">COMPLETION RATE</span></div><PerformanceChart data={props.analytics}/></section><section className="glass surface"><div className="section-head"><h2 className="section-title">SYSTEM CONTROL</h2><Radio size={15} className="cyan"/></div><Toggle label="Game live" detail="Allow Codebreakers to enter" value={props.status.live} onChange={v=>adminRequest("/api/admin/game-control","POST",{live:v})}/><Toggle label="Chaos mode" detail="Random system anomalies" value={props.status.chaos} onChange={v=>adminRequest("/api/admin/game-control","POST",{chaos:v})}/><div className="broadcast-form"><label className="label" htmlFor="announcement">CAMP-WIDE ANNOUNCEMENT</label><div className="announce-input"><input id="announcement" className="input" value={props.announcementText} onChange={e=>props.setAnnouncementText(e.target.value)} placeholder="Type a broadcast…" maxLength={500}/><Button className="small" onClick={async()=>{if(!props.announcementText.trim())return;await adminRequest("/api/admin/announcements","POST",{text:props.announcementText.trim()});props.setAnnouncementText("");}}>SEND</Button></div></div></section></div>
      <section className="glass surface recent-activity"><div className="section-head"><h2 className="section-title">RECENT AUDIT ACTIVITY</h2><button className="text-link" onClick={()=>props.setTab("analytics")}>VIEW LOG <ArrowRight size={12}/></button></div><AuditList rows={props.audit.slice(0,7)}/></section>
    </>}
    {props.tab==="students"&&<div className="admin-students"><section className="glass surface"><div className="section-head"><h2 className="section-title">PROVISION A CODEBREAKER</h2><span className="eyebrow">NO PUBLIC SIGNUP</span></div><form className="student-create" onSubmit={createStudent}><input className="input" placeholder="Student ID" required value={props.newStudent.id} onChange={e=>props.setNewStudent({...props.newStudent,id:e.target.value})}/><input className="input" placeholder="Display name" required value={props.newStudent.name} onChange={e=>props.setNewStudent({...props.newStudent,name:e.target.value})}/><input className="input" placeholder="Access code" value={props.newStudent.code} onChange={e=>props.setNewStudent({...props.newStudent,code:e.target.value})}/><input className="input" placeholder="Team" value={props.newStudent.team} onChange={e=>props.setNewStudent({...props.newStudent,team:e.target.value})}/><Button type="submit"><Plus size={14}/> CREATE ACCOUNT</Button><label className="cyber-button secondary small csv-upload"><Download size={13}/> IMPORT CSV<input type="file" accept=".csv,text/csv" onChange={importCsv} hidden/></label></form><p className="small-note">CSV columns: ID, Name, Code, Team, Email. Existing IDs are safely skipped.</p></section><section className="glass surface"><div className="section-head"><h2 className="section-title">STUDENT DIRECTORY</h2><div className="search-box"><Search size={14}/><input value={props.search} onChange={e=>props.setSearch(e.target.value)} placeholder="Search name, ID, team"/></div></div><div className="table-wrap"><table className="list-table"><thead><tr><th>ID</th><th>CODEBREAKER</th><th>TEAM</th><th>XP</th><th>MISSIONS</th><th>STATUS / ACTIONS</th></tr></thead><tbody>{filtered.map(s=><tr key={s.id}><td className="mono cyan">{s.id}</td><td>{s.name}</td><td>{s.team}</td><td>{s.xp}</td><td>{s.missions}/8</td><td><div className="table-actions"><span className={`badge ${s.active?"green-badge":"red-badge"}`}>{s.active?"ACTIVE":"PAUSED"}</span><button title="Toggle student access" className="mini-action" onClick={()=>adminRequest(`/api/admin/students/${s.id}`,"PATCH",{active:!s.active})}>{s.active?<Pause size={13}/>:<Play size={13}/>}</button><button title="Reset progress" className="mini-action" onClick={()=>{if(confirm(`Reset ${s.name}'s progress?`))adminRequest(`/api/admin/students/${s.id}`,"PATCH",{reset_progress:true});}}><RotateCcw size={13}/></button><button title="Delete student" className="mini-action danger-text" onClick={()=>{if(confirm(`Delete ${s.name}'s account?`))adminRequest(`/api/admin/students/${s.id}`,"DELETE");}}><X size={13}/></button></div></td></tr>)}</tbody></table>{!filtered.length&&<div className="empty-state">No students match your search.</div>}</div></section></div>}
    {props.tab==="missions"&&<section className="glass surface"><div className="section-head"><h2 className="section-title">MISSION CONTROL</h2><span className="eyebrow">DRAG-ORDER VIA ARROWS · SETTINGS AUTO-SAVE</span></div><div className="mission-admin-list">{props.missions.map((m,i)=><div className="mission-admin-row" key={m.id}><div className="reorder-buttons"><button className="mini-action" aria-label={`Move ${m.title} up`} onClick={()=>reorder(i,-1)} disabled={!i}><ArrowDown className="arrow-up" size={13}/></button><button className="mini-action" aria-label={`Move ${m.title} down`} onClick={()=>reorder(i,1)} disabled={i===props.missions.length-1}><ArrowDown size={13}/></button></div><span className="mission-number small-num">{String(i+1).padStart(2,"0")}</span><div className="mission-admin-title"><b>{m.title}</b><small>{m.concept}</small></div><label className="admin-xp-edit"><span>XP</span><input type="number" min={0} defaultValue={m.xp} onBlur={e=>Number(e.target.value)!==m.xp&&patchMission(m,{xp:Number(e.target.value)})}/></label><Toggle label="Enabled" value={m.enabled} compact onChange={v=>patchMission(m,{enabled:v})}/></div>)}</div></section>}
    {props.tab==="analytics"&&<div className="analytics-page"><section className="glass surface"><div className="section-head"><h2 className="section-title">MISSION PERFORMANCE</h2><span className="eyebrow">SERVER-SIDE AGGREGATES</span></div><PerformanceChart data={props.analytics}/><div className="table-wrap"><table className="list-table"><thead><tr><th>MISSION</th><th>CONCEPT</th><th>ATTEMPTS</th><th>COMPLETIONS</th><th>AVG. ATTEMPTS</th><th>FAILS</th><th>RATE</th></tr></thead><tbody>{props.analytics.map(a=><tr key={a.id}><td>{a.num} · {a.title}</td><td>{a.concept}</td><td>{a.attempts}</td><td>{a.completed}</td><td>{a.avg_attempts}</td><td>{a.failed}</td><td><span className="rate-pill">{a.completion_rate}%</span></td></tr>)}</tbody></table></div></section><section className="glass surface"><div className="section-head"><h2 className="section-title">AUDIT LOG</h2><span className="eyebrow">IMMUTABLE ADMIN HISTORY</span></div><AuditList rows={props.audit}/></section><section className="glass surface"><div className="section-head"><h2 className="section-title">SUBMISSION RECORDS</h2><span className="eyebrow">CODE IS NEVER STORED</span></div><div className="table-wrap"><table className="list-table"><thead><tr><th>STUDENT</th><th>MISSION</th><th>STATUS</th><th>ATTEMPTS</th><th>FAILED RUNS</th><th>LAST UPDATE</th></tr></thead><tbody>{props.submissions.slice(0,60).map((s:any,i:number)=><tr key={`${s.student_id}-${s.mission_id}-${i}`}><td>{s.student_id}</td><td>{s.mission_id}</td><td>{s.completed?"COMPLETE":"IN PROGRESS"}</td><td>{s.attempts}</td><td>{s.failed_runs}</td><td>{s.updated_at?new Date(s.updated_at).toLocaleString():"—"}</td></tr>)}</tbody></table></div></section></div>}
    {props.tab==="settings"&&<div className="settings-page"><section className="glass surface"><div className="section-head"><h2 className="section-title">LIVE GAME CONTROL</h2><span className="tag-cyan">CHANGES PUSH VIA SERVER-SENT EVENTS</span></div><Toggle label="Game live" detail="Pause access for all active sessions" value={props.status.live} onChange={v=>adminRequest("/api/admin/game-control","POST",{live:v})}/><Toggle label="Chaos mode" detail="Enable randomized anomalies in mission play" value={props.status.chaos} onChange={v=>adminRequest("/api/admin/game-control","POST",{chaos:v})}/></section><section className="glass surface"><h2 className="section-title">DATA & SECURITY</h2><div className="security-row"><ShieldCheck/><div><b>Server-side session</b><p>JWT held in a SameSite, HttpOnly cookie. Client JavaScript cannot read the token.</p></div></div><div className="security-row"><Code2/><div><b>Safe code policy</b><p>Submitted Python is AST-validated against a whitelist. It is never eval'd or executed.</p></div></div><div className="security-row"><Database/><div><b>Persistent database</b><p>SQLAlchemy supports SQLite for local demo and PostgreSQL for deployment. Migrations are managed by Alembic.</p></div></div><Button kind="secondary" onClick={props.reload}><RefreshCw size={14}/> REFRESH CAMP DATA</Button></section></div>}
  </div>;
}
function PerformanceChart({data}:{data:Analytics[]}){const max=Math.max(1,...data.map(x=>x.completion_rate));return <div className="chart" aria-label="Mission completion rates chart">{data.map(item=><div className="chart-column" key={item.id}><b>{item.completion_rate}%</b><i style={{height:`${Math.max(3,item.completion_rate/max*100)}%`}}/><span>M{item.num}</span></div>)}</div>}
function AuditList({rows}:{rows:Audit[]}){return <div className="audit-list">{rows.length?rows.map(r=><div className="audit-row" key={r.id}><span>{prettyTime(r.created_at)}</span><span className="audit-actor">{r.actor_id}</span><span className="audit-action">{r.action}</span><span className="audit-detail">{r.entity} · {JSON.stringify(r.details).slice(0,105)}</span></div>):<div className="empty-small">No activity has been recorded yet.</div>}</div>}
function Toggle({label,detail,value,onChange,compact=false}:{label:string;detail?:string;value:boolean;onChange:(v:boolean)=>void;compact?:boolean}){return <div className={`toggle-row ${compact?"compact":""}`}><div><b>{label}</b>{detail&&<small>{detail}</small>}</div><button className={`switch ${value?"on":""}`} role="switch" aria-checked={value} aria-label={label} onClick={()=>onChange(!value)}><i/></button></div>}
function FinalScreen({user,completed,onGo}:{user:User;completed:number;onGo:(v:string)=>void}){return <div className="final-screen"><div className="final-copy"><div className="eyebrow"><CheckCircle2 size={16}/> SYSTEM RESTORED</div><h1>NULL: DEFEATED</h1><h2>PROTOCOLS RECOVERED: {String(completed).padStart(2,"0")} / 08</h2><p>The code was yours. The system is yours. Welcome to the Hall of Codebreakers.</p><div className="final-stats"><div><span className="rank-badge"><Trophy size={17}/>{rankFor(user.xp||0)}</span><small>RANK</small></div><div><b>{(user.xp||0).toLocaleString()}</b><small>EXPERIENCE</small></div><div><b>{completed}/8</b><small>MISSIONS</small></div></div><Button onClick={()=>onGo("leaderboard")}>ENTER THE HALL <ArrowRight size={15}/></Button></div></div>}
