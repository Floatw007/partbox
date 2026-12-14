@echo off
chcp 65001 >nul
echo ============================================
echo   正在启动 PartBox 嵌入式元器件管理系统...
echo   启动后请在浏览器访问: http://127.0.0.1:8000
echo   初始默认密码: admin123
echo ============================================
cd /d "%~dp0backend"
if exist ".venv\Scripts\python.exe" (
    ".venv\Scripts\python.exe" -m uvicorn app.main:app --host 127.0.0.1 --port 8000
) else (
    python -m uvicorn app.main:app --host 127.0.0.1 --port 8000
)
pause
