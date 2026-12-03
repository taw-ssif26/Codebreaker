"""Compatibility shim.

The application lives in ``app/main.py`` (package layout), which is what
Render/Vercel deployments run via ``uvicorn app.main:app``. This module keeps
the older ``uvicorn app:app`` invocation working from the ``backend/`` folder.
"""
from app.main import *  # noqa: F401,F403
from app.main import app  # noqa: F401
