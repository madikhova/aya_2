# ==========================================
# QAMQOR 2.0
# SMART POLICE SYSTEM
# BACKEND SERVER
# ==========================================

from pathlib import Path
import secrets

from fastapi import FastAPI, HTTPException, Request, Response
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel


# ==========================================
# ЖОБА ПАПКАЛАРЫ
# ==========================================

BASE_DIR = Path(__file__).resolve().parent.parent

CSS_DIR = BASE_DIR / "css"
JS_DIR = BASE_DIR / "js"
IMAGES_DIR = BASE_DIR / "images"


# ==========================================
# FASTAPI
# ==========================================

app = FastAPI(
    title="QAMQOR 2.0",
    description="Smart Police System — оқу симуляциясы",
    version="2.0.0"
)


# ==========================================
# СТАТИКАЛЫҚ ФАЙЛДАР
# ==========================================

app.mount(
    "/css",
    StaticFiles(directory=CSS_DIR),
    name="css"
)

app.mount(
    "/js",
    StaticFiles(directory=JS_DIR),
    name="js"
)

app.mount(
    "/images",
    StaticFiles(directory=IMAGES_DIR),
    name="images"
)


# ==========================================
# РӨЛДЕР
# ==========================================

ROLES = {
    "citizen": "Азамат",
    "operator": "102 операторы",
    "police": "Патруль",
    "admin": "Әкімші"
}


# ==========================================
# ДЕМО СЕССИЯЛАР
# ==========================================

# Оқу жобасына арналған уақытша сақтау.
# Сервер қайта қосылса, сессиялар жойылады.

SESSIONS = {}


# ==========================================
# СҰРАНЫС МОДЕЛІ
# ==========================================

class DemoLoginRequest(BaseModel):
    role: str


class LoginRequest(BaseModel):
    email: str
    password: str


class RegisterRequest(BaseModel):
    full_name: str
    email: str
    phone: str
    password: str


# ==========================================
# СЕССИЯ ҚҰРУ
# ==========================================

def create_session(response: Response, user: dict):

    token = secrets.token_urlsafe(32)

    SESSIONS[token] = user

    response.set_cookie(
        key="qamqor_session",
        value=token,
        httponly=True,
        samesite="lax",
        max_age=60 * 60 * 8
    )


# ==========================================
# ПАЙДАЛАНУШЫНЫ АНЫҚТАУ
# ==========================================

def get_current_user(request: Request):

    token = request.cookies.get("qamqor_session")

    if not token:
        raise HTTPException(
            status_code=401,
            detail="Жүйеге кірмегенсіз"
        )

    user = SESSIONS.get(token)

    if not user:
        raise HTTPException(
            status_code=401,
            detail="Сессия аяқталды. Қайта кіріңіз."
        )

    return user


# ==========================================
# ДЕМО КІРУ
# ==========================================

@app.post("/api/auth/demo-login")
async def demo_login(
    data: DemoLoginRequest,
    response: Response
):

    role = data.role

    if role not in ROLES:
        raise HTTPException(
            status_code=400,
            detail="Мұндай рөл жоқ"
        )

    user = {
        "id": f"demo_{role}",
        "full_name": ROLES[role],
        "email": f"{role}@qamqor.demo",
        "role": role,
        "is_demo": True
    }

    create_session(response, user)

    return {
        "message": "Демо кіру сәтті орындалды",
        **user
    }


# ==========================================
# КІМ ЖҮЙЕГЕ КІРГЕНІН ТЕКСЕРУ
# ==========================================

@app.get("/api/auth/me")
async def auth_me(request: Request):

    return get_current_user(request)


# ==========================================
# ЖҮЙЕДЕН ШЫҒУ
# ==========================================

@app.post("/api/auth/logout")
async def auth_logout(
    request: Request,
    response: Response
):

    token = request.cookies.get("qamqor_session")

    if token:
        SESSIONS.pop(token, None)

    response.delete_cookie(
        key="qamqor_session"
    )

    return {
        "message": "Жүйеден сәтті шықтыңыз"
    }


# ==========================================
# ТІРКЕЛУ
# ==========================================

@app.post("/api/auth/register")
async def register(data: RegisterRequest):

    raise HTTPException(
        status_code=501,
        detail=(
            "Нақты тіркелу функциясы әлі қосылған жоқ. "
            "Әзірге демо аккаунттарды пайдаланыңыз."
        )
    )


# ==========================================
# EMAIL АРҚЫЛЫ КІРУ
# ==========================================

@app.post("/api/auth/login")
async def login(data: LoginRequest):

    raise HTTPException(
        status_code=501,
        detail=(
            "Email арқылы кіру функциясы әлі қосылған жоқ. "
            "Әзірге демо аккаунттарды пайдаланыңыз."
        )
    )


# ==========================================
# СЕРВЕРДІ ТЕКСЕРУ
# ==========================================

@app.get("/api/health")
async def health_check():

    return {
        "status": "online",
        "system": "QAMQOR 2.0",
        "version": "2.0.0",
        "message": "Сервер жұмыс істеп тұр"
    }


# ==========================================
# БАСТЫ БЕТ
# ==========================================

@app.get("/")
async def home():

    return FileResponse(
        BASE_DIR / "index.html"
    )




# ==========================================
# API АҚПАРАТЫ
# ==========================================

@app.get("/api")
async def api_info():

    return {
        "project": "QAMQOR 2.0",
        "type": "Educational simulation",
        "roles": list(ROLES.keys()),
        "status": "Demo authentication enabled"
    }
# ==========================================
# QAMQOR 2.0 — ӨТІНІШТЕР API
# ==========================================

from datetime import datetime, timezone
from fastapi import Form, File, UploadFile
from typing import List

# Әзірге өтініштер жедел жадта сақталады.
# Сервер қайта қосылғанда олар өшеді.
incidents = []


@app.post("/api/incidents")
async def create_incident(
    title: str = Form(...),
    type: str = Form(...),
    address: str = Form(...),
    description: str = Form(...),
    files: List[UploadFile] = File(default=[])
):
    incident = {
        "id": len(incidents) + 1,
        "title": title,
        "type": type,
        "address": address,
        "description": description,
        "status": "new",
        "created_at": datetime.now(timezone.utc).isoformat(),
        "files": [file.filename for file in files]
    }

    incidents.append(incident)

    return {
        "message": "Өтініш қабылданды",
        "incident": incident
    }


@app.get("/api/incidents/my")
async def my_incidents(
    page: int = 1,
    limit: int = 10,
    search: str = "",
    status: str = ""
):
    filtered = incidents

    if search:
        filtered = [
            item for item in filtered
            if search.lower() in item["title"].lower()
        ]

    if status:
        filtered = [
            item for item in filtered
            if item["status"] == status
        ]

    start = (page - 1) * limit
    end = start + limit

    return {
        "items": filtered[start:end],
        "total": len(filtered)
    }


@app.get("/api/citizen/dashboard")
async def citizen_dashboard():
    return {
        "total": len(incidents),
        "new": sum(
            item["status"] == "new"
            for item in incidents
        ),
        "active": sum(
            item["status"] == "active"
            for item in incidents
        ),
        "completed": sum(
            item["status"] == "success"
            for item in incidents
        )
    }
# ==========================================
# QAMQOR 2.0 — OPERATOR API
# ==========================================

@app.get("/api/operator/dashboard")
async def operator_dashboard(request: Request):

    user = get_current_user(request)

    if user["role"] != "operator":
        raise HTTPException(
            status_code=403,
            detail="Рұқсат жоқ"
        )

    return {
        "total": len(incidents),

        "new": sum(
            item["status"] == "new"
            for item in incidents
        ),

        "active": sum(
            item["status"] == "active"
            for item in incidents
        ),

        "completed": sum(
            item["status"] == "success"
            for item in incidents
        ),

        "latest_incidents": sorted(
            incidents,
            key=lambda item: item["id"],
            reverse=True
        )[:5]
    }


@app.get("/api/operator/incidents")
async def operator_incidents(
    request: Request,
    page: int = 1,
    limit: int = 10,
    search: str = "",
    status: str = "",
    sort: str = "newest"
):

    user = get_current_user(request)

    if user["role"] != "operator":
        raise HTTPException(
            status_code=403,
            detail="Рұқсат жоқ"
        )

    filtered = incidents.copy()

    if search:
        filtered = [
            item for item in filtered
            if search.lower() in item["title"].lower()
            or search.lower() in item["address"].lower()
        ]

    if status:
        filtered = [
            item for item in filtered
            if item["status"] == status
        ]

    filtered.sort(
        key=lambda item: item["id"],
        reverse=(sort != "oldest")
    )

    start = (page - 1) * limit

    return {
        "items": filtered[start:start + limit],
        "total": len(filtered)
    }


@app.get("/api/operator/incidents/{incident_id}")
async def operator_incident_details(
    incident_id: int,
    request: Request
):

    user = get_current_user(request)

    if user["role"] != "operator":
        raise HTTPException(
            status_code=403,
            detail="Рұқсат жоқ"
        )

    for item in incidents:

        if item["id"] == incident_id:
            return item

    raise HTTPException(
        status_code=404,
        detail="Шақырту табылмады"
    )


@app.post("/api/operator/incidents/{incident_id}/accept")
async def operator_accept_incident(
    incident_id: int,
    request: Request
):

    user = get_current_user(request)

    if user["role"] != "operator":
        raise HTTPException(
            status_code=403,
            detail="Рұқсат жоқ"
        )

    for item in incidents:

        if item["id"] == incident_id:

            if item["status"] != "new":
                raise HTTPException(
                    status_code=409,
                    detail="Бұл шақырту бұрын өңделген"
                )

            item["status"] = "active"

            return {
                "message": "Шақырту қабылданды",
                "incident": item
            }

    raise HTTPException(
        status_code=404,
        detail="Шақырту табылмады"
    )
# ==========================================
# HTML БЕТТЕР
# ==========================================

PAGES = {
    "index.html",
    "citizen.html",
    "operator.html",
    "police.html",
    "admin.html"
}


@app.get("/{page_name}")
async def open_page(page_name: str):

    if page_name not in PAGES:

        raise HTTPException(
            status_code=404,
            detail="Бет табылмады"
        )

    file_path = BASE_DIR / page_name

    if not file_path.is_file():

        raise HTTPException(
            status_code=404,
            detail="Файл табылмады"
        )

    return FileResponse(file_path)
