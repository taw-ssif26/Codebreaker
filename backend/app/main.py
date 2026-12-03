"""CODEBREAKERS: ORBIT-9 API — SQLAlchemy-backed FastAPI service.

The live game never evaluates submitted source. /api/code/run parses Python
ASTs and permits only a deliberately tiny allowlist. JWTs are issued after
admin-provisioned student access codes are verified. Set SECRET_KEY and
DATABASE_URL in deployment; PostgreSQL is supported through psycopg.
"""
from __future__ import annotations

import ast
import asyncio
import base64
import hashlib
import hmac
import json
import os
import secrets
import time
from datetime import datetime, timezone
from typing import Any, Optional

from fastapi import Depends, FastAPI, Header, HTTPException, Request
from fastapi.responses import StreamingResponse
from pydantic import BaseModel, Field
from sqlalchemy import (Boolean, DateTime, ForeignKey, Integer, String, Text,
                        create_engine, func, select, update, delete, inspect)
from sqlalchemy.orm import DeclarativeBase, Mapped, Session, mapped_column, sessionmaker
try:  # package import (uvicorn app.main:app)
    from .game_runtime import simulate_mission
    from .game_checks import grade_code
except ImportError:  # plain module import (uvicorn app:app from backend/)
    from game_runtime import simulate_mission
    from game_checks import grade_code

# The current mission set. Anything else in the table is a retired row.
MISSION_IDS = ("p1","p2","p3","p4","p5","p6","p7","p8")

SECRET_KEY = os.environ.get("SECRET_KEY", "dev-only-change-me-in-production")
DATABASE_URL = os.environ.get("DATABASE_URL", "sqlite:///./codebreakers.db")
if DATABASE_URL.startswith("postgres://"):
    DATABASE_URL = "postgresql+psycopg://" + DATABASE_URL[len("postgres://"):]
elif DATABASE_URL.startswith("postgresql://") and "+psycopg" not in DATABASE_URL:
    DATABASE_URL = DATABASE_URL.replace("postgresql://", "postgresql+psycopg://", 1)
_engine_args = {"connect_args": {"check_same_thread": False}} if DATABASE_URL.startswith("sqlite") else {"pool_pre_ping": True}
engine = create_engine(DATABASE_URL, **_engine_args)
SessionLocal = sessionmaker(bind=engine, expire_on_commit=False, autoflush=False)

class Base(DeclarativeBase):
    pass

class Student(Base):
    __tablename__ = "students"
    id: Mapped[str] = mapped_column(String(40), primary_key=True)
    name: Mapped[str] = mapped_column(String(120), nullable=False)
    email: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    team: Mapped[str] = mapped_column(String(80), default="Alpha", nullable=False)
    code_hash: Mapped[str] = mapped_column(String(128), nullable=False)
    salt: Mapped[str] = mapped_column(String(32), nullable=False)
    xp: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    missions: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    bugs: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    active: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    role: Mapped[str] = mapped_column(String(20), default="student", nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), nullable=False)

class Mission(Base):
    __tablename__ = "missions"
    id: Mapped[str] = mapped_column(String(12), primary_key=True)
    num: Mapped[str] = mapped_column(String(4), nullable=False)
    title: Mapped[str] = mapped_column(String(120), nullable=False)
    concept: Mapped[str] = mapped_column(String(80), nullable=False)
    xp: Mapped[int] = mapped_column(Integer, default=300, nullable=False)
    target: Mapped[int] = mapped_column(Integer, default=120, nullable=False)
    enabled: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    sort: Mapped[int] = mapped_column(Integer, default=0, nullable=False)

class Progress(Base):
    __tablename__ = "progress"
    student_id: Mapped[str] = mapped_column(ForeignKey("students.id", ondelete="CASCADE"), primary_key=True)
    mission_id: Mapped[str] = mapped_column(ForeignKey("missions.id", ondelete="CASCADE"), primary_key=True)
    completed: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    best_time: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    attempts: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    failed_runs: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    verified: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc), onupdate=lambda: datetime.now(timezone.utc), nullable=False)

class Achievement(Base):
    __tablename__ = "achievements"
    student_id: Mapped[str] = mapped_column(ForeignKey("students.id", ondelete="CASCADE"), primary_key=True)
    achievement_id: Mapped[str] = mapped_column(String(80), primary_key=True)
    unlocked_at: Mapped[int] = mapped_column(Integer, default=lambda: int(time.time()), nullable=False)

class Announcement(Base):
    __tablename__ = "announcements"
    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    text: Mapped[str] = mapped_column(Text, nullable=False)
    created_at: Mapped[int] = mapped_column(Integer, default=lambda: int(time.time()), nullable=False)
    actor_id: Mapped[str] = mapped_column(String(40), default="ADMIN", nullable=False)

class Setting(Base):
    __tablename__ = "settings"
    key: Mapped[str] = mapped_column(String(80), primary_key=True)
    value: Mapped[str] = mapped_column(Text, nullable=False)

class AuditLog(Base):
    __tablename__ = "audit_logs"
    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    actor_id: Mapped[str] = mapped_column(String(40), nullable=False)
    action: Mapped[str] = mapped_column(String(80), nullable=False)
    entity: Mapped[str] = mapped_column(String(100), nullable=False)
    details: Mapped[str] = mapped_column(Text, default="{}", nullable=False)
    created_at: Mapped[int] = mapped_column(Integer, default=lambda: int(time.time()), nullable=False)

# Alembic is the source of truth in production (AUTO_CREATE_SCHEMA=false).
# The automatic path exists only for throwaway preview databases and performs
# the same "create only missing" work as `Base.metadata.create_all`.
if os.environ.get("AUTO_CREATE_SCHEMA", "true").lower() in {"1", "true", "yes"}:
    Base.metadata.create_all(engine)

def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()

def _hash_code(code: str, salt: str) -> str:
    return hashlib.pbkdf2_hmac("sha256", code.encode(), salt.encode(), 150_000).hex()

def _verify_code(code: str, salt: str, expected: str) -> bool:
    return hmac.compare_digest(_hash_code(code, salt), expected)

def _new_student(db: Session, sid: str, name: str, code: str, role: str = "student", team: str = "Alpha", email: Optional[str] = None):
    salt = secrets.token_hex(8)
    db.add(Student(id=sid.upper(), name=name, email=email, team=team, salt=salt,
                   code_hash=_hash_code(code, salt), role=role))

def seed_db():
    # In a production migration workflow, the web process starts only after
    # `alembic upgrade head`. During Alembic autogeneration the schema is blank.
    if not inspect(engine).has_table("missions"):
        return
    with SessionLocal() as db:
        rows = [
                ("p1","01","HELLO PROTOCOL","PRINT",300,120),
                ("p2","02","MEMORY CORE","VARIABLES",400,150),
                ("p3","03","POWER MATH","ARITHMETIC",500,180),
                ("p4","04","CLONE LOOP","LOOPS",600,200),
                ("p5","05","THE MACHINE","FUNCTIONS",700,260),
                ("p6","06","TEXT SIGNAL","STRINGS",600,220),
                ("p7","07","THE DOOR","IF / ELSE",700,240),
                ("p8","08","RESTORE ORBIT-9","LISTS",1000,360),
        ]
        # Retire rows from a previous mission set so nothing stale is served.
        for stale in db.scalars(select(Mission)).all():
            if stale.id not in MISSION_IDS:
                db.delete(stale)
        # Idempotent: only insert mission rows that are missing, so an older
        # database (including one seeded with the previous m1-m8 ids) upgrades
        # cleanly and seeding can run twice without a UNIQUE violation.
        for order,(mid,num,title,concept,xp,target) in enumerate(rows):
            if not db.get(Mission, mid):
                db.add(Mission(id=mid,num=num,title=title,concept=concept,xp=xp,target=target,sort=order))
        if not db.get(Student, "ADMIN"):
            _new_student(db,"ADMIN","GAME MASTER","1337","admin","Staff")
        if not db.get(Student, "CB042"):
            _new_student(db,"CB042","TAWSIF","2026","student","Alpha")
        if not db.get(Student, "CB001"):
            _new_student(db,"CB001","Rahim","2026","student","Alpha")
        if not db.get(Student, "CB002"):
            _new_student(db,"CB002","Karim","2026","student","Beta")
        db.commit()
seed_db()

# JWT HS256 via stdlib
def _b64u(raw: bytes) -> str: return base64.urlsafe_b64encode(raw).rstrip(b"=").decode()
def _jwt_encode(payload: dict[str, Any]) -> str:
    head = _b64u(json.dumps({"alg":"HS256","typ":"JWT"}, separators=(",",":")).encode())
    body = _b64u(json.dumps(payload, separators=(",",":")).encode())
    sig = _b64u(hmac.new(SECRET_KEY.encode(), f"{head}.{body}".encode(), hashlib.sha256).digest())
    return f"{head}.{body}.{sig}"
def _jwt_decode(token: str) -> dict[str, Any]:
    try:
        head, body, sig = token.split(".")
        expected = _b64u(hmac.new(SECRET_KEY.encode(), f"{head}.{body}".encode(), hashlib.sha256).digest())
        if not hmac.compare_digest(sig, expected): raise ValueError("signature")
        payload = json.loads(base64.urlsafe_b64decode(body + "=" * (-len(body) % 4)))
        if payload.get("exp", 0) < time.time(): raise ValueError("expired")
        return payload
    except Exception:
        raise HTTPException(401, "Invalid or expired token")

def current_user(authorization: Optional[str] = Header(None), db: Session = Depends(get_db)) -> Student:
    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(401, "Authentication required")
    payload = _jwt_decode(authorization[7:])
    user = db.get(Student, payload.get("sub"))
    if not user or not user.active: raise HTTPException(401, "Account not found or deactivated")
    return user

def require_admin(user: Student = Depends(current_user)) -> Student:
    if user.role != "admin": raise HTTPException(403, "Admin access required")
    return user

def _audit(db: Session, actor: Student | str, action: str, entity: str, details: Any = None):
    actor_id = actor.id if isinstance(actor, Student) else actor
    db.add(AuditLog(actor_id=actor_id, action=action, entity=entity,
                    details=json.dumps(details or {}, ensure_ascii=False, default=str)))

def _student_dict(s: Student, include_private: bool = False) -> dict[str, Any]:
    d = {"id":s.id,"name":s.name,"email":s.email,"team":s.team,"xp":s.xp,
         "missions":s.missions,"bugs":s.bugs,"active":s.active,"role":s.role}
    if include_private: d["created_at"] = s.created_at.isoformat() if s.created_at else None
    return d

def _mission_dict(m: Mission) -> dict[str, Any]:
    return {"id":m.id,"num":m.num,"title":m.title,"concept":m.concept,"xp":m.xp,
            "target":m.target,"enabled":m.enabled,"sort":m.sort}

app = FastAPI(title="CODEBREAKERS: ORBIT-9 API", version="3.1.0",
              description="A safe, authenticated coding-game API. Submitted source is validated, never executed.")

class LoginIn(BaseModel): id: str; code: str
class CodeIn(BaseModel): mission_id: str; code: str = Field(max_length=12000)
class StudentIn(BaseModel): id: str = Field(min_length=2,max_length=40); name: str = Field(min_length=1,max_length=120); email: Optional[str] = None; team: Optional[str] = "Alpha"; code: Optional[str] = "2026"
class StudentPatch(BaseModel): name: Optional[str] = None; team: Optional[str] = None; active: Optional[bool] = None; reset_progress: Optional[bool] = None
class MissionPatch(BaseModel): title: Optional[str] = None; xp: Optional[int] = Field(default=None,ge=0,le=100000); target: Optional[int] = Field(default=None,ge=10,le=3600); enabled: Optional[bool] = None
class MissionOrder(BaseModel): ordered_ids: list[str]
class AnnounceIn(BaseModel): text: str = Field(min_length=1,max_length=500)
class GameControlIn(BaseModel): live: Optional[bool] = None; chaos: Optional[bool] = None
ACHIEVEMENT_IDS={"first_steps","bug_hunter","speedrunner","no_hints","chaos_agent","null_slayer","explorer","easter_egg","clean_code","team_player"}
class AchievementIn(BaseModel):
    achievement_id: str = Field(min_length=1,max_length=80)
    evidence: Optional[str] = Field(default=None,max_length=200)

CHALLENGE_RULES={  # achievements a Codebreaker can claim from coding evidence
    "speedrunner":lambda u,rows,evidence: (evidence or "") in {f"{m.mission_id}:fast" for m in rows if m.completed},
}
class CompleteIn(BaseModel): elapsed_seconds: Optional[int] = Field(default=None,ge=0,le=86400)
class BulkStudentsIn(BaseModel): students: list[StudentIn] = Field(max_length=500)

@app.post("/api/auth/login")
def login(body: LoginIn, db: Session = Depends(get_db)):
    user = db.get(Student, body.id.strip().upper())
    if not user or not user.active or not _verify_code(body.code, user.salt, user.code_hash):
        raise HTTPException(401,"ACCESS DENIED. The system does not know you.")
    token = _jwt_encode({"sub":user.id,"role":user.role,"exp":int(time.time())+12*3600})
    return {"access_token":token,"token_type":"bearer","student":{"id":user.id,"name":user.name,"role":user.role}}

@app.post("/api/auth/logout")
def logout(user: Student = Depends(current_user)):
    return {"ok":True}

@app.get("/api/auth/me")
def me(user: Student = Depends(current_user), db: Session = Depends(get_db)):
    # Count only the current mission set, so a retired mission row cannot
    # inflate a student's cleared-mission total.
    cleared = db.scalar(select(func.count()).select_from(Progress).where(
        Progress.student_id == user.id, Progress.completed == True,  # noqa: E712
        Progress.mission_id.in_(MISSION_IDS))) or 0
    return {"id":user.id,"name":user.name,"role":user.role,"xp":user.xp,"missions":int(cleared)}

@app.get("/api/students/me")
def student_me(user: Student = Depends(current_user)):
    return _student_dict(user)

@app.get("/api/students/me/progress")
def student_progress(user: Student = Depends(current_user), db: Session = Depends(get_db)):
    rows = db.scalars(select(Progress).where(Progress.student_id==user.id)).all()
    return {r.mission_id:{"mission_id":r.mission_id,"completed":r.completed,"best_time":r.best_time,"attempts":r.attempts,"failed_runs":r.failed_runs} for r in rows}

@app.get("/api/students/me/achievements")
def student_achievements(user: Student = Depends(current_user), db: Session = Depends(get_db)):
    rows = db.scalars(select(Achievement).where(Achievement.student_id==user.id)).all()
    return [{"achievement_id":r.achievement_id,"unlocked_at":r.unlocked_at} for r in rows]

@app.post("/api/students/me/achievements")
def unlock_achievement(body: AchievementIn, user: Student = Depends(current_user), db: Session = Depends(get_db)):
    if body.achievement_id not in ACHIEVEMENT_IDS:
        raise HTTPException(400,"Unknown achievement.")
    rule=CHALLENGE_RULES.get(body.achievement_id)
    if rule and not rule(user, db.scalars(select(Progress).where(Progress.student_id==user.id)).all(), body.evidence):
        raise HTTPException(403,"That achievement's challenge is not satisfied yet.")
    if not db.get(Achievement,(user.id,body.achievement_id)):
        db.add(Achievement(student_id=user.id,achievement_id=body.achievement_id,unlocked_at=int(time.time())))
        _audit(db,user,"achievement.unlocked",body.achievement_id,{})
        db.commit()
    return {"ok":True}

@app.get("/api/profile")
def profile(user: Student = Depends(current_user)):
    return _student_dict(user)

@app.patch("/api/profile")
def profile_patch(body: StudentPatch, user: Student = Depends(current_user), db: Session = Depends(get_db)):
    if body.name is not None: user.name = body.name[:120]
    if body.team is not None: user.team = body.team[:80]
    _audit(db,user,"profile.updated",user.id,{"name":body.name,"team":body.team})
    db.commit()
    return {"ok":True,"profile":_student_dict(user)}

@app.get("/api/missions")
def missions(db: Session = Depends(get_db)):
    """Only the current mission set is public. Rows left over from an older
    deployment (the retired m1-m8 ids) are never returned to the client."""
    rows = db.scalars(select(Mission).order_by(Mission.sort)).all()
    current = [m for m in rows if m.id in MISSION_IDS]
    return [_mission_dict(m) for m in current]

@app.get("/api/missions/{mission_id}")
def mission(mission_id: str, db: Session = Depends(get_db)):
    m = db.get(Mission, mission_id)
    if not m: raise HTTPException(404,"Mission not found")
    return _mission_dict(m)

@app.post("/api/missions/{mission_id}/start")
def mission_start(mission_id: str, user: Student = Depends(current_user), db: Session = Depends(get_db)):
    m=db.get(Mission,mission_id)
    if not m or not m.enabled: raise HTTPException(404,"Mission unavailable")
    p=db.get(Progress,(user.id,mission_id))
    if not p: db.add(Progress(student_id=user.id,mission_id=mission_id))
    db.commit()
    return {"ok":True}

# Server-side safe syntax policy. No submitted source reaches exec/eval/compile.
ALLOWED_CALLS={"print","input","capture","remember","range","len","abs","min","max","int","str","float","sum","round","sorted"}
ALLOWED_METHODS={"append","extend","pop","remove","insert","sort","count","index"}
ALLOWED_NODES=(ast.Module,ast.Expr,ast.Assign,ast.AugAssign,ast.If,ast.For,ast.While,ast.FunctionDef,ast.Return,ast.Break,ast.Continue,ast.Pass,ast.Call,ast.Name,ast.Load,ast.Store,ast.Constant,ast.JoinedStr,ast.FormattedValue,ast.BinOp,ast.UnaryOp,ast.BoolOp,ast.Compare,ast.List,ast.Subscript,ast.Attribute,ast.arguments,ast.arg,ast.Add,ast.Sub,ast.Mult,ast.Div,ast.FloorDiv,ast.Mod,ast.Pow,ast.USub,ast.UAdd,ast.Not,ast.And,ast.Or,ast.Eq,ast.NotEq,ast.Lt,ast.LtE,ast.Gt,ast.GtE)

def validate_code(code: str) -> dict[str,Any]:
    if len(code)>12000: return {"accepted":False,"errors":[{"line":None,"message":"Code size limit exceeded."}],"api_calls":[]}
    try: tree=ast.parse(code)
    except SyntaxError as e: return {"accepted":False,"errors":[{"line":e.lineno,"message":f"Syntax error: {e.msg}"}],"api_calls":[]}
    errors=[]; api_calls=[]
    user_funcs={n.name for n in ast.walk(tree) if isinstance(n,ast.FunctionDef)}
    for node in ast.walk(tree):
        if not isinstance(node,ALLOWED_NODES):
            errors.append({"line":getattr(node,"lineno",None),"message":f"Forbidden construct: {type(node).__name__}. The system blocks it."})
            continue
        if isinstance(node,ast.Call):
            fn=node.func
            if isinstance(fn,ast.Name):
                if fn.id not in ALLOWED_CALLS and fn.id not in user_funcs:
                    errors.append({"line":node.lineno,"message":f"Unknown function '{fn.id}()'. This sandbox allows print, len, range, abs, min, max, int, str, float, sum, round, sorted and any function you define with def."})
                elif fn.id in ALLOWED_CALLS: api_calls.append(fn.id)
            elif isinstance(fn,ast.Attribute):
                if fn.attr not in ALLOWED_METHODS: errors.append({"line":node.lineno,"message":f"Method '.{fn.attr}()' is not allowed."})
            else: errors.append({"line":node.lineno,"message":"That is not callable."})
    return {"accepted":not errors,"errors":errors,"api_calls":api_calls}

def validate_objective(mission_id: str, code: str) -> tuple[bool, str]:
    """Execute in the sandbox and grade the RESULTS, never the source text.

    Code missions (print / variables / maths / text / if-else / functions /
    lists) are judged on print() output and captured values. The two simulation
    missions are judged on the world state the interpreter produced.
    """
    passed, message, logs, world, answers = simulate_mission(mission_id, code, detail=True)
    return grade_code(mission_id, logs, answers, world.get("vars", {}))

@app.post("/api/missions/{mission_id}/submit")
def mission_submit(mission_id: str, body: CodeIn, user: Student = Depends(current_user), db: Session = Depends(get_db)):
    m=db.get(Mission,mission_id)
    if not m: raise HTTPException(404,"Mission not found")
    verdict=validate_code(body.code)
    objective_pass=False; objective_message="Code is safe to run."
    if verdict["accepted"]:
        objective_pass,objective_message=validate_objective(mission_id,body.code)
    p=db.get(Progress,(user.id,mission_id))
    if not p: p=Progress(student_id=user.id,mission_id=mission_id,attempts=0,failed_runs=0,verified=False,completed=False); db.add(p)
    p.attempts=(p.attempts or 0)+1
    if not verdict["accepted"] or not objective_pass: p.failed_runs+=1
    if not verdict["accepted"]: user.bugs+=1
    if objective_pass: p.verified=True
    verdict["objective_pass"]=objective_pass
    verdict["objective_message"]=objective_message
    _audit(db,user,"code.submitted",mission_id,{"accepted":verdict["accepted"],"objective_pass":objective_pass,"errors":len(verdict["errors"])})
    db.commit()
    return verdict

@app.post("/api/code/run")
def code_run(body: CodeIn, user: Student = Depends(current_user)):
    return validate_code(body.code)

@app.post("/api/code/submit")
def code_submit(body: CodeIn, user: Student = Depends(current_user)):
    return validate_code(body.code)

@app.post("/api/missions/{mission_id}/complete")
def mission_complete(mission_id: str, body: CompleteIn = CompleteIn(), user: Student = Depends(current_user), db: Session = Depends(get_db)):
    m=db.get(Mission,mission_id)
    if not m or not m.enabled: raise HTTPException(404,"Mission unavailable")
    p=db.get(Progress,(user.id,mission_id))
    if not p or not p.verified:
        raise HTTPException(409,"Mission objective has not been verified by a safe code submission")
    first=not p.completed
    p.completed=True
    if body.elapsed_seconds is not None and (p.best_time is None or body.elapsed_seconds<p.best_time): p.best_time=body.elapsed_seconds
    xp_gain=m.xp if first else 0
    if first: user.xp+=xp_gain; user.missions+=1
    _audit(db,user,"mission.completed" if first else "mission.replayed",mission_id,{"xp_gained":xp_gain,"elapsed_seconds":body.elapsed_seconds})
    db.commit()
    publish_event("mission_complete",{"student_id":user.id,"mission_id":mission_id,"xp_gained":xp_gain})
    return {"ok":True,"xp_gained":xp_gain,"first_completion":first}

@app.get("/api/leaderboard")
def leaderboard(db: Session = Depends(get_db)):
    rows=db.scalars(select(Student).where(Student.role=="student",Student.active==True).order_by(Student.xp.desc(),Student.id)).all()
    counts=dict(db.execute(select(Progress.student_id, func.count()).where(
        Progress.completed==True, Progress.mission_id.in_(MISSION_IDS)).group_by(Progress.student_id)).all())  # noqa: E712
    return [{"id":s.id,"name":s.name,"xp":s.xp,"missions":int(counts.get(s.id,0)),"bugs":s.bugs,"team":s.team} for s in rows]

DEVELOPER={"name":"Md Abu Tawsif","role":"AI Automation Developer / Software Builder","bio":"A young developer who looked at a boring coding class and decided it should feel like a mission.","skills":["AI Automation","Software Building","Python","JavaScript / TypeScript","Web Apps"],"projects":[{"name":"CODEBREAKERS: ORBIT-9","description":"A story-driven Python adventure for CodeBite Camp."},{"name":"Automation systems","description":"Practical workflows that make repetitive work disappear."}],"links":{"github":"https://github.com/","portfolio":"https://example.com/","contact":"https://example.com/"}}
@app.get("/api/developer")
def developer(): return DEVELOPER

@app.get("/api/admin/dashboard")
def admin_dashboard(admin: Student = Depends(require_admin), db: Session = Depends(get_db)):
    registered=db.scalar(select(func.count()).select_from(Student).where(Student.role=="student")) or 0
    active=db.scalar(select(func.count()).select_from(Student).where(Student.role=="student",Student.active==True)) or 0
    completed=db.scalar(select(func.count()).select_from(Progress).where(Progress.completed==True)) or 0
    total_xp=db.scalar(select(func.coalesce(func.sum(Student.xp),0))) or 0
    attempts=db.scalar(select(func.coalesce(func.sum(Progress.attempts),0))) or 0
    failures=db.scalar(select(func.coalesce(func.sum(Progress.failed_runs),0))) or 0
    return {"registered":registered,"active":active,"missions_completed":completed,"total_xp":total_xp,"avg_completion":round(completed/max(1,registered*8)*100),"total_attempts":attempts,"failed_runs":failures}

@app.get("/api/admin/students")
def admin_students(admin: Student = Depends(require_admin), db: Session = Depends(get_db)):
    return [_student_dict(s,True) for s in db.scalars(select(Student).where(Student.role=="student").order_by(Student.id)).all()]

@app.post("/api/admin/students")
def admin_create_student(body: StudentIn, admin: Student = Depends(require_admin), db: Session = Depends(get_db)):
    sid=body.id.strip().upper()
    if db.get(Student,sid): raise HTTPException(409,"Student already exists")
    _new_student(db,sid,body.name.strip(),body.code or "2026","student",body.team or "Alpha",body.email)
    _audit(db,admin,"student.created",sid,{"name":body.name,"team":body.team})
    db.commit()
    return {"ok":True,"student_id":sid,"access_code":body.code or "2026"}

@app.post("/api/admin/students/import")
def admin_import_students(body: BulkStudentsIn, admin: Student = Depends(require_admin), db: Session = Depends(get_db)):
    created=[]; skipped=[]
    for item in body.students:
        sid=item.id.strip().upper()
        if db.get(Student,sid): skipped.append(sid); continue
        _new_student(db,sid,item.name.strip(),item.code or "2026","student",item.team or "Alpha",item.email)
        created.append(sid)
    _audit(db,admin,"students.imported","students",{"created":created,"skipped":skipped})
    db.commit()
    return {"ok":True,"created":created,"skipped":skipped}

@app.patch("/api/admin/students/{student_id}")
def admin_patch_student(student_id: str, body: StudentPatch, admin: Student = Depends(require_admin), db: Session = Depends(get_db)):
    s=db.get(Student,student_id.upper())
    if not s or s.role!="student": raise HTTPException(404,"Student not found")
    if body.name is not None: s.name=body.name[:120]
    if body.team is not None: s.team=body.team[:80]
    if body.active is not None: s.active=body.active
    if body.reset_progress:
        s.xp=0;s.missions=0;s.bugs=0
        db.execute(delete(Progress).where(Progress.student_id==s.id))
        db.execute(delete(Achievement).where(Achievement.student_id==s.id))
    _audit(db,admin,"student.updated",s.id,body.model_dump(exclude_none=True))
    db.commit()
    return {"ok":True,"student":_student_dict(s)}

@app.delete("/api/admin/students/{student_id}")
def admin_delete_student(student_id: str, admin: Student = Depends(require_admin), db: Session = Depends(get_db)):
    s=db.get(Student,student_id.upper())
    if not s or s.role!="student": raise HTTPException(404,"Student not found")
    db.delete(s);_audit(db,admin,"student.deleted",student_id.upper(),{});db.commit()
    return {"ok":True}

@app.get("/api/admin/missions")
def admin_missions(admin: Student = Depends(require_admin), db: Session = Depends(get_db)):
    return [_mission_dict(m) for m in db.scalars(select(Mission).order_by(Mission.sort)).all()]

@app.patch("/api/admin/missions/{mission_id}")
def admin_patch_mission(mission_id: str, body: MissionPatch, admin: Student = Depends(require_admin), db: Session = Depends(get_db)):
    m=db.get(Mission,mission_id)
    if not m: raise HTTPException(404,"Mission not found")
    before=_mission_dict(m)
    for k,v in body.model_dump(exclude_none=True).items(): setattr(m,k,v)
    _audit(db,admin,"mission.updated",mission_id,{"before":before,"after":_mission_dict(m)})
    db.commit(); publish_event("mission_updated",_mission_dict(m))
    return {"ok":True,"mission":_mission_dict(m)}

@app.patch("/api/admin/mission-order")
def admin_reorder_missions(body: MissionOrder, admin: Student = Depends(require_admin), db: Session = Depends(get_db)):
    missions=db.scalars(select(Mission).order_by(Mission.sort)).all()
    ids=[m.id for m in missions]
    if len(body.ordered_ids)!=len(ids) or set(body.ordered_ids)!=set(ids): raise HTTPException(400,"ordered_ids must contain every mission exactly once")
    old=ids
    for index,mid in enumerate(body.ordered_ids): db.get(Mission,mid).sort=index
    _audit(db,admin,"missions.reordered","missions",{"before":old,"after":body.ordered_ids})
    db.commit();publish_event("mission_order",{"ordered_ids":body.ordered_ids})
    return {"ok":True,"ordered_ids":body.ordered_ids}

@app.get("/api/admin/analytics")
def admin_analytics(admin: Student = Depends(require_admin), db: Session = Depends(get_db)):
    missions=db.scalars(select(Mission).order_by(Mission.sort)).all()
    rows=[]
    for m in missions:
        ps=db.scalars(select(Progress).where(Progress.mission_id==m.id)).all()
        attempts=sum(p.attempts for p in ps); completed=sum(1 for p in ps if p.completed); failed=sum(p.failed_runs for p in ps)
        rows.append({"id":m.id,"num":m.num,"title":m.title,"concept":m.concept,"attempts":attempts,"completed":completed,"avg_attempts":round(attempts/max(1,len(ps)),2),"failed":failed,"completion_rate":round(100*completed/max(1,len(ps))),"enabled":m.enabled})
    return rows

@app.get("/api/admin/submissions")
def admin_submissions(admin: Student = Depends(require_admin), db: Session = Depends(get_db)):
    rows=db.scalars(select(Progress).order_by(Progress.updated_at.desc())).all()
    return [{"student_id":p.student_id,"mission_id":p.mission_id,"completed":p.completed,"best_time":p.best_time,"attempts":p.attempts,"failed_runs":p.failed_runs,"updated_at":p.updated_at.isoformat() if p.updated_at else None} for p in rows]

@app.get("/api/admin/audit-logs")
def admin_audit_logs(limit: int = 100, action: Optional[str] = None, admin: Student = Depends(require_admin), db: Session = Depends(get_db)):
    q=select(AuditLog).order_by(AuditLog.created_at.desc(),AuditLog.id.desc()).limit(max(1,min(limit,500)))
    if action: q=q.where(AuditLog.action==action)
    rows=db.scalars(q).all()
    return [{"id":r.id,"actor_id":r.actor_id,"action":r.action,"entity":r.entity,"details":json.loads(r.details or "{}"),"created_at":r.created_at} for r in rows]

@app.post("/api/admin/announcements")
def admin_announce(body: AnnounceIn, admin: Student = Depends(require_admin), db: Session = Depends(get_db)):
    a=Announcement(text=body.text.strip(),created_at=int(time.time()),actor_id=admin.id);db.add(a)
    _audit(db,admin,"announcement.created",str(a.id),{"text":body.text.strip()})
    db.commit()
    payload={"id":a.id,"text":a.text,"created_at":a.created_at,"actor_id":a.actor_id}
    publish_event("announcement",payload)
    return {"ok":True,"announcement":payload}

@app.get("/api/announcements")
def announcements(db: Session = Depends(get_db)):
    rows=db.scalars(select(Announcement).order_by(Announcement.id.desc()).limit(10)).all()
    return [{"id":a.id,"text":a.text,"created_at":a.created_at,"actor_id":a.actor_id} for a in rows]

@app.post("/api/admin/game-control")
def admin_game_control(body: GameControlIn, admin: Student = Depends(require_admin), db: Session = Depends(get_db)):
    changed={}
    for key,value in body.model_dump(exclude_none=True).items():
        s=db.get(Setting,key)
        val="1" if value else "0"
        if not s: db.add(Setting(key=key,value=val))
        else: s.value=val
        changed[key]=value
    _audit(db,admin,"game.control","settings",changed)
    db.commit();publish_event("game_control",changed)
    return {"ok":True,**changed}

@app.get("/api/game-status")
def game_status(db: Session = Depends(get_db)):
    rows={s.key:s.value for s in db.scalars(select(Setting)).all()}
    return {"live":rows.get("live","1")=="1","chaos":rows.get("chaos","0")=="1"}

# Server-push announcements and control changes (SSE). The frontend uses a
# same-origin Next.js proxy which forwards its HttpOnly auth cookie as bearer.
_subscribers: set[tuple[asyncio.AbstractEventLoop, asyncio.Queue]] = set()
def publish_event(event: str, payload: Any):
    message=(event,payload)
    for loop,queue in tuple(_subscribers):
        if loop.is_closed():
            _subscribers.discard((loop,queue)); continue
        def _put(q=queue,m=message):
            try:
                if q.full(): q.get_nowait()
                q.put_nowait(m)
            except Exception: pass
        try: loop.call_soon_threadsafe(_put)
        except RuntimeError: _subscribers.discard((loop,queue))

@app.get("/api/events")
async def events(request: Request, user: Student = Depends(current_user)):
    queue: asyncio.Queue=asyncio.Queue(maxsize=20); item=(asyncio.get_running_loop(),queue); _subscribers.add(item)
    async def stream():
        try:
            yield "event: connected\ndata: {\"ok\":true}\n\n"
            while True:
                if await request.is_disconnected(): break
                try: event,payload=await asyncio.wait_for(queue.get(),timeout=15)
                except asyncio.TimeoutError:
                    yield ": keepalive\n\n"; continue
                yield f"event: {event}\ndata: {json.dumps(payload,ensure_ascii=False,default=str)}\n\n"
        finally: _subscribers.discard(item)
    return StreamingResponse(stream(),media_type="text/event-stream",headers={"Cache-Control":"no-cache","X-Accel-Buffering":"no"})

@app.get("/health")
@app.get("/api/health")
def health(): return {"status":"SYSTEM READY","game":"CODEBREAKERS: ORBIT-9","database":"configured"}
