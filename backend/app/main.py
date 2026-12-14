from contextlib import asynccontextmanager
from pathlib import Path
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

from .auth import router as auth_router
from .categories import CATEGORIES, COMMON_PACKAGES
from .database import init_db
from .routers.components import router as components_router
from .routers.locations import router as locations_router
from .routers.vision import router as vision_router


@asynccontextmanager
async def lifespan(_app: FastAPI):
    init_db()
    yield


app = FastAPI(
    title="PartBox 嵌入式元器件智能收录系统",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth_router)
app.include_router(locations_router)
app.include_router(components_router)
app.include_router(vision_router)


@app.get("/api/meta")
def get_meta():
    return {
        "categories": CATEGORIES,
        "common_packages": COMMON_PACKAGES,
        "sources": ["立创商城", "淘宝", "天猫", "咸鱼", "华强北/其他"],
    }


@app.get("/api/health")
def health_check():
    return {"status": "ok"}


# Production single-container static frontend hosting
FRONTEND_DIST = Path(__file__).resolve().parent.parent.parent / "frontend" / "dist"
if FRONTEND_DIST.exists():
    assets_dir = FRONTEND_DIST / "assets"
    if assets_dir.exists():
        app.mount("/assets", StaticFiles(directory=str(assets_dir)), name="assets")

    @app.get("/{full_path:path}")
    async def serve_spa(full_path: str):
        candidate = FRONTEND_DIST / full_path
        if full_path and candidate.exists() and candidate.is_file():
            return FileResponse(str(candidate))
        return FileResponse(str(FRONTEND_DIST / "index.html"))
