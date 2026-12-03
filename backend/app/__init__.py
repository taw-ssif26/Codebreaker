"""CODEBREAKERS: NULL PROTOCOL backend package.

The implementation intentionally lives in a single module, ``app/main.py``.
This package re-exports everything so both import styles work:

    uvicorn app.main:app        # production (Render start command)
    uvicorn app:app             # legacy / local convenience
    from app.main import app    # tests
"""
from app.main import *  # noqa: F401,F403
from app.main import app, Base, engine, seed_db  # noqa: F401
