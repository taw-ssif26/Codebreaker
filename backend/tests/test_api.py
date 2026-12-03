"""Regression/security tests for CODEBREAKERS API (run: pytest -q)."""
import os
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
DB_FILE = Path(__file__).parent / "_test.db"
if DB_FILE.exists(): DB_FILE.unlink()
os.environ["DATABASE_URL"] = f"sqlite:///{DB_FILE}"
os.environ["SECRET_KEY"] = "test-key-not-for-production"
os.environ["AUTO_CREATE_SCHEMA"] = "true"

from fastapi.testclient import TestClient
from app.main import app, Base, engine, seed_db

client = TestClient(app)


def token_for(sid="CB042", code="2026"):
    res = client.post("/api/auth/login", json={"id": sid, "code": code})
    assert res.status_code == 200, res.text
    return res.json()["access_token"]


def auth(token):
    return {"Authorization": f"Bearer {token}"}


def setup_function():
    Base.metadata.drop_all(engine)
    Base.metadata.create_all(engine)
    seed_db()


def test_health_and_eight_missions():
    assert client.get("/health").json()["status"] == "SYSTEM READY"
    data = client.get("/api/missions").json()
    assert len(data) == 8
    assert data[0]["id"] == "m1" and data[-1]["id"] == "m8"


def test_admin_provisioned_login_and_no_public_registration():
    assert client.post("/api/auth/login", json={"id":"CB042","code":"wrong"}).status_code == 401
    assert client.post("/api/auth/login", json={"id":"NEWBIE","code":"2026"}).status_code == 401
    assert client.post("/api/auth/register", json={"id":"NEWBIE"}).status_code in (404,405)
    good = client.post("/api/auth/login", json={"id":"CB042","code":"2026"})
    assert good.status_code == 200
    assert client.get("/api/auth/me", headers=auth(good.json()["access_token"])).json()["id"] == "CB042"


def test_ast_validator_never_accepts_imports_or_arbitrary_calls():
    token = token_for()
    safe = client.post("/api/code/run", headers=auth(token), json={"mission_id":"m1","code":"for i in range(3):\n    forward()\n"})
    assert safe.status_code == 200 and safe.json()["accepted"] is True
    unsafe = client.post("/api/code/run", headers=auth(token), json={"mission_id":"m1","code":"import os\nos.system('echo bad')"})
    assert unsafe.status_code == 200 and unsafe.json()["accepted"] is False
    assert unsafe.json()["errors"]
    assert client.post("/api/code/run", headers=auth(token), json={"mission_id":"m1","code":"while True:\n    forward()"}).json()["accepted"] is True
    # It is only parsed and statically checked; runtime loops are never entered.


def test_completion_requires_server_verified_objective_and_awards_xp_once():
    token=token_for(); headers=auth(token)
    denied=client.post("/api/missions/m1/complete",headers=headers,json={"elapsed_seconds":20})
    assert denied.status_code == 409
    code="forward()\nforward()\nforward()\nforward()\nforward()\n"
    result=client.post("/api/missions/m1/submit",headers=headers,json={"mission_id":"m1","code":code})
    assert result.status_code == 200 and result.json()["objective_pass"] is True
    first=client.post("/api/missions/m1/complete",headers=headers,json={"elapsed_seconds":20})
    second=client.post("/api/missions/m1/complete",headers=headers,json={"elapsed_seconds":15})
    assert first.json()["xp_gained"] == 300 and first.json()["first_completion"] is True
    assert second.json()["xp_gained"] == 0 and second.json()["first_completion"] is False
    assert client.get("/api/auth/me",headers=headers).json()["xp"] == 300


def test_student_is_forbidden_from_admin_routes():
    assert client.get("/api/admin/dashboard",headers=auth(token_for())).status_code == 403
    assert client.get("/api/admin/students",headers=auth(token_for())).status_code == 403


def test_admin_reorder_analytics_and_audit_log():
    headers=auth(token_for("ADMIN","1337"))
    order=["m8","m1","m2","m3","m4","m5","m6","m7"]
    res=client.patch("/api/admin/mission-order",headers=headers,json={"ordered_ids":order})
    assert res.status_code == 200
    assert [m["id"] for m in client.get("/api/missions").json()] == order
    analytics=client.get("/api/admin/analytics",headers=headers).json()
    assert len(analytics)==8 and "completion_rate" in analytics[0]
    logs=client.get("/api/admin/audit-logs",headers=headers).json()
    assert any(row["action"]=="missions.reordered" for row in logs)


def test_student_import_announcement_and_management_are_audited():
    headers=auth(token_for("ADMIN","1337"))
    created=client.post("/api/admin/students/import",headers=headers,json={"students":[{"id":"CB777","name":"Test Student","code":"letmein","team":"Beta"}]})
    assert created.status_code==200 and created.json()["created"]==["CB777"]
    assert client.post("/api/auth/login",json={"id":"CB777","code":"letmein"}).status_code==200
    announcement=client.post("/api/admin/announcements",headers=headers,json={"text":"Camp starts at 10."})
    assert announcement.status_code==200
    assert client.get("/api/announcements").json()[0]["text"]=="Camp starts at 10."
    logs=client.get("/api/admin/audit-logs",headers=headers).json()
    actions={row["action"] for row in logs}
    assert "students.imported" in actions and "announcement.created" in actions


def test_mission_objective_static_checks_cover_loop_and_lists():
    token=token_for(); headers=auth(token)
    loop=client.post("/api/missions/m4/submit",headers=headers,json={"mission_id":"m4","code":"for i in range(3):\n    attack()\n    forward()\nforward()\nforward()\n"})
    assert loop.json()["objective_pass"] is True
    list_code="weapons = []\ncollect()\nforward()\ncollect()\nforward()\ncollect()\nforward()\nforward()\nopen_door()\nforward()\nforward()\n"
    lists=client.post("/api/missions/m5/submit",headers=headers,json={"mission_id":"m5","code":list_code})
    assert lists.json()["objective_pass"] is True
    cheat=client.post("/api/missions/m5/submit",headers=headers,json={"mission_id":"m5","code":"weapons = []\nweapons.append('a')\nweapons.append('b')\nweapons.append('c')\nopen_door()\n"})
    assert cheat.json()["objective_pass"] is False

def test_unknown_achievement_rejected():
    headers=auth(token_for())
    bad=client.post("/api/students/me/achievements",headers=headers,json={"achievement_id":"free_xp"})
    assert bad.status_code==400
    ok=client.post("/api/students/me/achievements",headers=headers,json={"achievement_id":"first_steps"})
    assert ok.status_code==200

def test_speedrunner_requires_evidence():
    headers=auth(token_for())
    denied=client.post("/api/students/me/achievements",headers=headers,json={"achievement_id":"speedrunner","evidence":"nope"})
    assert denied.status_code==403
