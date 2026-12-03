"""Contract checks that matter for deployment: migrations, schema parity and
the production guards that keep student code non-executable."""
import os, pathlib, subprocess, sys
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[1]))

BACKEND = pathlib.Path(__file__).resolve().parents[1]

def _alembic(url: str, *args: str):
    env = {**os.environ, "DATABASE_URL": url, "AUTO_CREATE_SCHEMA": "false"}
    return subprocess.run(["alembic", *args], cwd=BACKEND, env=env, capture_output=True, text=True)

def test_migrations_build_and_match_models(tmp_path):
    url = f"sqlite:///{tmp_path/'fresh.db'}"
    up = _alembic(url, "upgrade", "head")
    assert up.returncode == 0, up.stderr
    check = _alembic(url, "check")
    assert check.returncode == 0, check.stdout + check.stderr
    assert "No new upgrade operations detected" in check.stdout + check.stderr

def test_migration_is_idempotent_on_preview_schema(tmp_path, monkeypatch):
    monkeypatch.setenv("DATABASE_URL", f"sqlite:///{tmp_path/'preview.db'}")
    monkeypatch.setenv("AUTO_CREATE_SCHEMA", "true")
    for name in [m for m in list(sys.modules) if m == "app"]:
        sys.modules.pop(name)
    import importlib
    import app.main as app_module
    importlib.reload(app_module)  # preview path creates the schema
    result = _alembic(f"sqlite:///{tmp_path/'preview.db'}", "upgrade", "head")
    assert result.returncode == 0, result.stderr

def test_app_importable_as_package_entrypoint():
    """Render boots `uvicorn app.main:app`; the package layout must expose it."""
    sys.path.insert(0, str(BACKEND))
    import importlib
    module = importlib.import_module("app.main")
    assert hasattr(module, "app"), "app.main must expose the ASGI `app` object"
    assert callable(getattr(module.app, "__call__")), "app must be an ASGI callable"
    import app as package
    assert hasattr(package, "app"), "the app package must re-export `app`"


def test_render_start_script_present_and_executable():
    script = BACKEND / "start.sh"
    assert script.exists(), "backend/start.sh is the documented Render start command"
    assert os.access(script, os.X_OK), "start.sh must be executable in git"
    body = script.read_text()
    assert "app.main:app" in body
    assert "alembic upgrade head" in body


def test_runtime_never_calls_python_execution_builtins():
    import ast
    tree = ast.parse((BACKEND / "game_runtime.py").read_text())
    banned = {"exec", "eval", "compile", "__import__", "open", "globals", "locals", "vars"}
    for node in ast.walk(tree):
        if isinstance(node, ast.Call) and isinstance(node.func, ast.Name):
            assert node.func.id not in banned, f"game_runtime.py calls {node.func.id}()"
        if isinstance(node, (ast.Import, ast.ImportFrom)):
            names = [a.name for a in node.names] + [getattr(node, "module", None) or ""]
            for name in names:
                assert not name.startswith(("subprocess", "os", "socket", "shutil")), f"imports {name}"
    assert "import ast" in (BACKEND / "game_runtime.py").read_text()
