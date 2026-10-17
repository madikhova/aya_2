
# ==========================================
# QAMQOR 2.0 — BACKEND
# 1-БӨЛІМ: ДЕРЕКҚОР ЖӘНЕ АВТОРИЗАЦИЯ
# ==========================================

from fastapi import (
    FastAPI,
    HTTPException,
    Request,
    Response,
    Depends,
    WebSocket,
    WebSocketDisconnect,
    UploadFile,
    File,
    Form,
)
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, Field
from pathlib import Path
from datetime import datetime, timezone
from typing import Optional
import sqlite3
import hashlib
import hmac
import secrets
import json
import uuid


# ------------------------------------------
# НЕГІЗГІ БАПТАУЛАР
# ------------------------------------------

BASE_DIR = Path(__file__).resolve().parent.parent
DB_PATH = BASE_DIR / "qamqor.db"

app = FastAPI(
    title="QAMQOR 2.0 API",
    description="Оқу мақсатындағы қауіпсіздік платформасы",
    version="2.0.0",
)

SESSION_COOKIE = "qamqor_session"
SESSION_SECONDS = 60 * 60 * 12


def now_iso():
    return datetime.now(timezone.utc).isoformat()


def get_db():
    connection = sqlite3.connect(
        str(DB_PATH),
        timeout=15,
        check_same_thread=False
    )
    connection.row_factory = sqlite3.Row
    connection.execute("PRAGMA foreign_keys = ON")
    return connection


def fetch_one(query, params=()):
    with get_db() as db:
        row = db.execute(query, params).fetchone()
        return dict(row) if row else None


def fetch_all(query, params=()):
    with get_db() as db:
        rows = db.execute(query, params).fetchall()
        return [dict(row) for row in rows]


# ------------------------------------------
# ҚҰПИЯСӨЗДІ ҚОРҒАУ
# ------------------------------------------

def hash_password(password: str) -> str:
    salt = secrets.token_bytes(16)

    password_hash = hashlib.pbkdf2_hmac(
        "sha256",
        password.encode("utf-8"),
        salt,
        200_000
    )

    return f"{salt.hex()}${password_hash.hex()}"


def verify_password(password: str, stored: str) -> bool:
    try:
        salt_hex, hash_hex = stored.split("$", 1)

        calculated = hashlib.pbkdf2_hmac(
            "sha256",
            password.encode("utf-8"),
            bytes.fromhex(salt_hex),
            200_000
        )

        return hmac.compare_digest(
            calculated,
            bytes.fromhex(hash_hex)
        )
    except (ValueError, TypeError):
        return False


# ------------------------------------------
# ДЕРЕКҚОР КЕСТЕЛЕРІ
# ------------------------------------------

def init_database():
    with get_db() as db:
        db.executescript("""
        CREATE TABLE IF NOT EXISTS users (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            full_name TEXT NOT NULL,
            email TEXT NOT NULL UNIQUE,
            phone TEXT DEFAULT '',
            password_hash TEXT NOT NULL,
            role TEXT NOT NULL DEFAULT 'citizen',
            created_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS sessions (
            token_hash TEXT PRIMARY KEY,
            user_id INTEGER NOT NULL,
            expires_at INTEGER NOT NULL,
            FOREIGN KEY (user_id) REFERENCES users(id)
        );

        CREATE TABLE IF NOT EXISTS incidents (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER NOT NULL,
            title TEXT NOT NULL,
            type TEXT NOT NULL,
            description TEXT NOT NULL,
            address TEXT NOT NULL,
            latitude REAL,
            longitude REAL,
            status TEXT NOT NULL DEFAULT 'new',
            created_at TEXT NOT NULL,
            FOREIGN KEY (user_id) REFERENCES users(id)
        );

        CREATE TABLE IF NOT EXISTS patrols (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT NOT NULL,
            region TEXT NOT NULL,
            city TEXT NOT NULL,
            area TEXT DEFAULT '',
            status TEXT NOT NULL DEFAULT 'free',
            user_id INTEGER,
            FOREIGN KEY (user_id) REFERENCES users(id)
        );

        CREATE TABLE IF NOT EXISTS tasks (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            incident_id INTEGER NOT NULL,
            patrol_id INTEGER NOT NULL,
            description TEXT NOT NULL,
            priority TEXT NOT NULL DEFAULT 'normal',
            status TEXT NOT NULL DEFAULT 'new',
            created_at TEXT NOT NULL,
            updated_at TEXT NOT NULL,
            FOREIGN KEY (incident_id) REFERENCES incidents(id),
            FOREIGN KEY (patrol_id) REFERENCES patrols(id)
        );

        CREATE TABLE IF NOT EXISTS messages (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            incident_id INTEGER,
            sender_id INTEGER NOT NULL,
            receiver_id INTEGER,
            text TEXT NOT NULL,
            created_at TEXT NOT NULL,
            FOREIGN KEY (incident_id) REFERENCES incidents(id),
            FOREIGN KEY (sender_id) REFERENCES users(id)
        );

        CREATE TABLE IF NOT EXISTS ratings (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            user_id INTEGER NOT NULL,
            incident_id INTEGER,
            score INTEGER NOT NULL CHECK(score BETWEEN 1 AND 5),
            comment TEXT DEFAULT '',
            created_at TEXT NOT NULL,
            FOREIGN KEY (user_id) REFERENCES users(id)
        );

        CREATE TABLE IF NOT EXISTS incident_files (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            incident_id INTEGER NOT NULL,
            filename TEXT NOT NULL,
            stored_name TEXT NOT NULL,
            content_type TEXT,
            created_at TEXT NOT NULL,
            FOREIGN KEY (incident_id) REFERENCES incidents(id)
        );
        """)

        db.commit()


init_database()


# ------------------------------------------
# ДЕМО ПАЙДАЛАНУШЫЛАР
# ------------------------------------------

DEMO_USERS = {
    "citizen": {
        "name": "Демо азамат",
        "email": "citizen@qamqor.demo",
    },
    "operator": {
        "name": "Демо оператор",
        "email": "operator@qamqor.demo",
    },
    "police": {
        "name": "Демо патруль",
        "email": "police@qamqor.demo",
    },
    "admin": {
        "name": "Демо әкімші",
        "email": "admin@qamqor.demo",
    },
}


def create_demo_users():
    with get_db() as db:
        for role, details in DEMO_USERS.items():
            existing = db.execute(
                "SELECT id FROM users WHERE email = ?",
                (details["email"],)
            ).fetchone()

            if existing:
                continue

            # Демо аккаунттар тек оқу ортасына арналған.
            random_password = secrets.token_urlsafe(32)

            db.execute("""
                INSERT INTO users (
                    full_name,
                    email,
                    phone,
                    password_hash,
                    role,
                    created_at
                )
                VALUES (?, ?, ?, ?, ?, ?)
            """, (
                details["name"],
                details["email"],
                "",
                hash_password(random_password),
                role,
                now_iso()
            ))

        db.commit()


create_demo_users()


# ------------------------------------------
# PYDANTIC МОДЕЛЬДЕРІ
# ------------------------------------------

class RegisterData(BaseModel):
    full_name: str = Field(min_length=2, max_length=120)
    email: str
    phone: str = ""
    password: str = Field(min_length=8, max_length=128)


class LoginData(BaseModel):
    email: str
    password: str


class DemoLoginData(BaseModel):
    role: str


# ------------------------------------------
# СЕССИЯЛАР
# ------------------------------------------

def token_digest(token: str) -> str:
    return hashlib.sha256(
        token.encode("utf-8")
    ).hexdigest()


def public_user(user: dict) -> dict:
    return {
        "id": user["id"],
        "full_name": user["full_name"],
        "email": user["email"],
        "phone": user.get("phone", ""),
        "role": user["role"],
    }


def start_session(response: Response, user_id: int):
    token = secrets.token_urlsafe(48)

    expires_at = int(
        datetime.now(timezone.utc).timestamp()
    ) + SESSION_SECONDS

    with get_db() as db:
        db.execute("""
            INSERT INTO sessions (
                token_hash,
                user_id,
                expires_at
            )
            VALUES (?, ?, ?)
        """, (
            token_digest(token),
            user_id,
            expires_at
        ))
        db.commit()

    response.set_cookie(
        key=SESSION_COOKIE,
        value=token,
        httponly=True,
        samesite="lax",
        secure=False,  # HTTPS серверде True ету керек
        max_age=SESSION_SECONDS,
        path="/"
    )


def current_user(request: Request) -> dict:
    token = request.cookies.get(SESSION_COOKIE)

    if not token:
        raise HTTPException(
            status_code=401,
            detail="Жүйеге кіру қажет"
        )

    user = fetch_one("""
        SELECT
            users.id,
            users.full_name,
            users.email,
            users.phone,
            users.role
        FROM sessions
        JOIN users ON users.id = sessions.user_id
        WHERE sessions.token_hash = ?
          AND sessions.expires_at > ?
    """, (
        token_digest(token),
        int(datetime.now(timezone.utc).timestamp())
    ))

    if not user:
        raise HTTPException(
            status_code=401,
            detail="Сессия жарамсыз немесе аяқталған"
        )

    return user


def require_role(*allowed_roles):
    def checker(user: dict = Depends(current_user)):
        if user["role"] not in allowed_roles:
            raise HTTPException(
                status_code=403,
                detail="Бұл бөлімге кіруге рұқсат жоқ"
            )
        return user

    return checker


# ------------------------------------------
# ТІРКЕЛУ
# ------------------------------------------

@app.post("/api/auth/register")
def register(data: RegisterData, response: Response):
    email = data.email.strip().lower()
    full_name = data.full_name.strip()

    if "@" not in email or not full_name:
        raise HTTPException(
            status_code=400,
            detail="Аты-жөні немесе email дұрыс емес"
        )

    if fetch_one(
        "SELECT id FROM users WHERE email = ?",
        (email,)
    ):
        raise HTTPException(
            status_code=409,
            detail="Бұл email тіркелген"
        )

    try:
        with get_db() as db:
            cursor = db.execute("""
                INSERT INTO users (
                    full_name,
                    email,
                    phone,
                    password_hash,
                    role,
                    created_at
                )
                VALUES (?, ?, ?, ?, 'citizen', ?)
            """, (
                full_name,
                email,
                data.phone.strip(),
                hash_password(data.password),
                now_iso()
            ))

            user_id = cursor.lastrowid
            db.commit()

    except sqlite3.IntegrityError:
        raise HTTPException(
            status_code=409,
            detail="Бұл email тіркелген"
        )

    start_session(response, user_id)

    user = fetch_one(
        "SELECT * FROM users WHERE id = ?",
        (user_id,)
    )

    return {
        "message": "Тіркелу сәтті аяқталды",
        "user": public_user(user)
    }


# ------------------------------------------
# ЖҮЙЕГЕ КІРУ
# ------------------------------------------

@app.post("/api/auth/login")
def login(data: LoginData, response: Response):
    user = fetch_one(
        "SELECT * FROM users WHERE email = ?",
        (data.email.strip().lower(),)
    )

    if not user or not verify_password(
        data.password,
        user["password_hash"]
    ):
        raise HTTPException(
            status_code=401,
            detail="Email немесе құпиясөз қате"
        )

    start_session(response, user["id"])

    return {
        "message": "Кіру сәтті орындалды",
        "user": public_user(user)
    }


# ------------------------------------------
# ДЕМО РӨЛЬМЕН КІРУ
# ------------------------------------------

@app.post("/api/auth/demo-login")
def demo_login(data: DemoLoginData, response: Response):
    role = data.role.strip().lower()

    if role not in DEMO_USERS:
        raise HTTPException(
            status_code=400,
            detail="Белгісіз рөл"
        )

    email = DEMO_USERS[role]["email"]

    user = fetch_one(
        "SELECT * FROM users WHERE email = ?",
        (email,)
    )

    if not user:
        raise HTTPException(
            status_code=404,
            detail="Демо аккаунт табылмады"
        )

    start_session(response, user["id"])

    return {
        "message": "Демо жүйеге кіру сәтті",
        "user": public_user(user)
    }


# ------------------------------------------
# АҒЫМДАҒЫ ПАЙДАЛАНУШЫ
# ------------------------------------------

@app.get("/api/auth/me")
def get_me(user: dict = Depends(current_user)):
    return {
        "user": public_user(user)
    }


# ------------------------------------------
# ЖҮЙЕДЕН ШЫҒУ
# ------------------------------------------

@app.post("/api/auth/logout")
def logout_user(request: Request, response: Response):
    token = request.cookies.get(SESSION_COOKIE)

    if token:
        with get_db() as db:
            db.execute(
                "DELETE FROM sessions WHERE token_hash = ?",
                (token_digest(token),)
            )
            db.commit()

    response.delete_cookie(
        SESSION_COOKIE,
        path="/"
    )

    return {
        "message": "Жүйеден шықтыңыз"
    }

# ==========================================
# QAMQOR 2.0 — BACKEND
# 2-БӨЛІМ: АЗАМАТТЫҢ ӨТІНІШТЕРІ
# ==========================================

from fastapi import Query
from fastapi.responses import StreamingResponse
import shutil
import mimetypes


# ------------------------------------------
# ФАЙЛДАРДЫ САҚТАУ ПАПКАСЫ
# ------------------------------------------

UPLOAD_DIR = BASE_DIR / "uploads"
UPLOAD_DIR.mkdir(parents=True, exist_ok=True)

MAX_FILE_SIZE = 25 * 1024 * 1024
MAX_FILES = 5

ALLOWED_CONTENT_TYPES = {
    "image/jpeg",
    "image/png",
    "image/webp",
    "image/gif",
    "video/mp4",
    "video/webm",
    "audio/mpeg",
    "audio/mp4",
    "audio/wav",
    "audio/webm",
    "audio/ogg",
}

EXTENSIONS = {
    "image/jpeg": ".jpg",
    "image/png": ".png",
    "image/webp": ".webp",
    "image/gif": ".gif",
    "video/mp4": ".mp4",
    "video/webm": ".webm",
    "audio/mpeg": ".mp3",
    "audio/mp4": ".m4a",
    "audio/wav": ".wav",
    "audio/webm": ".webm",
    "audio/ogg": ".ogg",
}


# ------------------------------------------
# ӨТІНІШТЕРДІҢ МӘРТЕБЕСІ
# ------------------------------------------

INCIDENT_STATUSES = {
    "new": "Жаңа",
    "active": "Орындалуда",
    "success": "Аяқталды",
    "cancelled": "Бас тартылды",
}

INCIDENT_TYPES = {
    "traffic": "Жол-көлік оқиғасы",
    "theft": "Ұрлық",
    "fight": "Төбелес",
    "fire": "Өрт",
    "suspicious": "Күдікті жағдай",
    "other": "Басқа",
}


# ------------------------------------------
# АЗАМАТТЫҢ СТАТИСТИКАСЫ
# ------------------------------------------

@app.get("/api/citizen/dashboard")
def citizen_dashboard(
    user: dict = Depends(require_role("citizen"))
):
    rows = fetch_all("""
        SELECT status, COUNT(*) AS total
        FROM incidents
        WHERE user_id = ?
        GROUP BY status
    """, (user["id"],))

    counts = {
        row["status"]: row["total"]
        for row in rows
    }

    return {
        "total": sum(counts.values()),
        "new": counts.get("new", 0),
        "active": counts.get("active", 0),
        "success": counts.get("success", 0),
        "completed": counts.get("success", 0),
        "cancelled": counts.get("cancelled", 0),
        "total_requests": sum(counts.values()),
        "new_requests": counts.get("new", 0),
        "active_requests": counts.get("active", 0),
        "completed_requests": counts.get("success", 0),
    }


# ------------------------------------------
# ЖАҢА ӨТІНІШ ЖІБЕРУ
# ------------------------------------------

@app.post("/api/citizen/incidents")
async def create_citizen_incident(
    title: str = Form(...),
    type: str = Form(...),
    description: str = Form(...),
    address: str = Form(...),
    latitude: Optional[float] = Form(None),
    longitude: Optional[float] = Form(None),
    files: Optional[list[UploadFile]] = File(None),
    user: dict = Depends(require_role("citizen")),
):
    title = title.strip()
    description = description.strip()
    address = address.strip()
    type = type.strip()

    if not 3 <= len(title) <= 200:
        raise HTTPException(
            status_code=400,
            detail="Тақырып 3–200 таңба болуы керек"
        )

    if not 5 <= len(description) <= 5000:
        raise HTTPException(
            status_code=400,
            detail="Сипаттама 5–5000 таңба болуы керек"
        )

    if not 3 <= len(address) <= 300:
        raise HTTPException(
            status_code=400,
            detail="Мекенжай дұрыс енгізілмеген"
        )

    if type not in INCIDENT_TYPES:
        raise HTTPException(
            status_code=400,
            detail="Оқиға түрі дұрыс емес"
        )

    if latitude is not None and not -90 <= latitude <= 90:
        raise HTTPException(
            status_code=400,
            detail="Ендік дұрыс емес"
        )

    if longitude is not None and not -180 <= longitude <= 180:
        raise HTTPException(
            status_code=400,
            detail="Бойлық дұрыс емес"
        )

    incoming_files = files or []

    if len(incoming_files) > MAX_FILES:
        raise HTTPException(
            status_code=400,
            detail=f"Ең көбі {MAX_FILES} файл тіркеуге болады"
        )

    prepared_files = []

    try:
        # Алдымен файлдарды тексереміз.
        for uploaded in incoming_files:
            content_type = (
                uploaded.content_type or ""
            ).lower()

            if content_type not in ALLOWED_CONTENT_TYPES:
                raise HTTPException(
                    status_code=400,
                    detail="Файл форматына рұқсат жоқ"
                )

            content = await uploaded.read(
                MAX_FILE_SIZE + 1
            )

            if len(content) > MAX_FILE_SIZE:
                raise HTTPException(
                    status_code=413,
                    detail="Файл көлемі 25 МБ-тан аспауы керек"
                )

            extension = EXTENSIONS[content_type]
            stored_name = uuid.uuid4().hex + extension

            prepared_files.append({
                "original_name": (
                    Path(uploaded.filename or "file").name
                )[:255],
                "stored_name": stored_name,
                "content_type": content_type,
                "content": content,
            })

        saved_paths = []

        with get_db() as db:
            cursor = db.execute("""
                INSERT INTO incidents (
                    user_id,
                    title,
                    type,
                    description,
                    address,
                    latitude,
                    longitude,
                    status,
                    created_at
                )
                VALUES (?, ?, ?, ?, ?, ?, ?, 'new', ?)
            """, (
                user["id"],
                title,
                type,
                description,
                address,
                latitude,
                longitude,
                now_iso()
            ))

            incident_id = cursor.lastrowid

            for item in prepared_files:
                path = UPLOAD_DIR / item["stored_name"]

                path.write_bytes(item["content"])
                saved_paths.append(path)

                db.execute("""
                    INSERT INTO incident_files (
                        incident_id,
                        filename,
                        stored_name,
                        content_type,
                        created_at
                    )
                    VALUES (?, ?, ?, ?, ?)
                """, (
                    incident_id,
                    item["original_name"],
                    item["stored_name"],
                    item["content_type"],
                    now_iso()
                ))

            db.commit()

    except Exception:
        for path in locals().get("saved_paths", []):
            path.unlink(missing_ok=True)
        raise

    finally:
        for uploaded in incoming_files:
            await uploaded.close()

    return {
        "message": "Өтініш сәтті жіберілді",
        "id": incident_id,
        "incident_id": incident_id,
        "status": "new",
        "files_count": len(prepared_files)
    }


# ------------------------------------------
# МЕНІҢ ӨТІНІШТЕРІМ
# ------------------------------------------

@app.get("/api/citizen/incidents")
def citizen_incidents(
    page: int = Query(1, ge=1),
    limit: int = Query(10, ge=1, le=100),
    user: dict = Depends(require_role("citizen")),
):
    offset = (page - 1) * limit

    total_row = fetch_one("""
        SELECT COUNT(*) AS total
        FROM incidents
        WHERE user_id = ?
    """, (user["id"],))

    items = fetch_all("""
        SELECT
            id,
            title,
            type,
            description,
            address,
            latitude,
            longitude,
            status,
            created_at
        FROM incidents
        WHERE user_id = ?
        ORDER BY id DESC
        LIMIT ? OFFSET ?
    """, (
        user["id"],
        limit,
        offset
    ))

    return {
        "items": items,
        "total": total_row["total"],
        "page": page,
        "limit": limit,
        "pages": (
            total_row["total"] + limit - 1
        ) // limit
    }


# ------------------------------------------
# БІР ӨТІНІШТІҢ ТОЛЫҚ АҚПАРАТЫ
# ------------------------------------------

@app.get("/api/citizen/incidents/{incident_id}")
def citizen_incident_details(
    incident_id: int,
    user: dict = Depends(require_role("citizen")),
):
    incident = fetch_one("""
        SELECT *
        FROM incidents
        WHERE id = ? AND user_id = ?
    """, (
        incident_id,
        user["id"]
    ))

    if not incident:
        raise HTTPException(
            status_code=404,
            detail="Өтініш табылмады"
        )

    attachments = fetch_all("""
        SELECT
            id,
            filename,
            content_type,
            created_at
        FROM incident_files
        WHERE incident_id = ?
        ORDER BY id DESC
    """, (incident_id,))

    incident["files"] = attachments
    incident["status_label"] = INCIDENT_STATUSES.get(
        incident["status"],
        incident["status"]
    )

    return incident


# ------------------------------------------
# ФАЙЛДЫ ҚАУІПСІЗ АШУ
# ------------------------------------------

@app.get("/api/citizen/files/{file_id}")
def citizen_download_file(
    file_id: int,
    user: dict = Depends(require_role("citizen")),
):
    attachment = fetch_one("""
        SELECT
            f.id,
            f.filename,
            f.stored_name,
            f.content_type
        FROM incident_files AS f
        JOIN incidents AS i
            ON i.id = f.incident_id
        WHERE f.id = ?
          AND i.user_id = ?
    """, (
        file_id,
        user["id"]
    ))

    if not attachment:
        raise HTTPException(
            status_code=404,
            detail="Файл табылмады"
        )

    path = UPLOAD_DIR / attachment["stored_name"]

    if not path.is_file():
        raise HTTPException(
            status_code=404,
            detail="Файл серверде жоқ"
        )

    return FileResponse(
        path=path,
        media_type=attachment["content_type"],
        filename=attachment["filename"]
    )


# ------------------------------------------
# ҚЫЗМЕТТІ БАҒАЛАУ
# ------------------------------------------

class CitizenRatingData(BaseModel):
    score: int = Field(ge=1, le=5)
    comment: str = Field(default="", max_length=2000)
    incident_id: Optional[int] = None


@app.post("/api/citizen/ratings")
def citizen_submit_rating(
    data: CitizenRatingData,
    user: dict = Depends(require_role("citizen")),
):
    if data.incident_id is not None:
        incident = fetch_one("""
            SELECT id
            FROM incidents
            WHERE id = ? AND user_id = ?
        """, (
            data.incident_id,
            user["id"]
        ))

        if not incident:
            raise HTTPException(
                status_code=404,
                detail="Өтініш табылмады"
            )

    with get_db() as db:
        cursor = db.execute("""
            INSERT INTO ratings (
                user_id,
                incident_id,
                score,
                comment,
                created_at
            )
            VALUES (?, ?, ?, ?, ?)
        """, (
            user["id"],
            data.incident_id,
            data.score,
            data.comment.strip(),
            now_iso()
        ))

        db.commit()

    return {
        "message": "Бағалауыңыз сақталды",
        "id": cursor.lastrowid,
        "score": data.score
    }


# ------------------------------------------
# АЗАМАТТЫҢ БАҒАЛАУЛАРЫ
# ------------------------------------------

@app.get("/api/citizen/ratings")
def citizen_my_ratings(
    user: dict = Depends(require_role("citizen")),
):
    return {
        "items": fetch_all("""
            SELECT
                id,
                incident_id,
                score,
                comment,
                created_at
            FROM ratings
            WHERE user_id = ?
            ORDER BY id DESC
        """, (user["id"],))
    }

# ==========================================
# QAMQOR 2.0 — BACKEND
# 3-БӨЛІМ: 102 ОПЕРАТОРЫ ЖӘНЕ ПАТРУЛЬДЕР
# ==========================================

# Қазақстанның облыстары мен республикалық
# маңызы бар қалалары.
# Қалалар тізімі — оқу жобасына арналған
# кеңейтілген анықтамалық, толық ресми
# елді мекендер тізілімі емес.

KZ_REGIONS = {
    "Абай облысы": [
        "Семей", "Курчатов", "Аягөз", "Шар"
    ],
    "Ақмола облысы": [
        "Көкшетау", "Степногорск", "Қосшы",
        "Щучинск", "Атбасар", "Ерейментау",
        "Ақкөл", "Есіл", "Державинск"
    ],
    "Ақтөбе облысы": [
        "Ақтөбе", "Алға", "Қандыағаш",
        "Хромтау", "Шалқар", "Ембі",
        "Темір", "Жем"
    ],
    "Алматы облысы": [
        "Қонаев", "Қаскелең", "Талғар",
        "Есік", "Алатау"
    ],
    "Атырау облысы": [
        "Атырау", "Құлсары"
    ],
    "Батыс Қазақстан облысы": [
        "Орал", "Ақсай"
    ],
    "Жамбыл облысы": [
        "Тараз", "Қаратау", "Жаңатас", "Шу"
    ],
    "Жетісу облысы": [
        "Талдықорған", "Текелі", "Үшарал",
        "Үштөбе", "Жаркент", "Сарқан"
    ],
    "Қарағанды облысы": [
        "Қарағанды", "Теміртау", "Балқаш",
        "Саран", "Шахтинск", "Абай",
        "Приозерск", "Қарқаралы"
    ],
    "Қостанай облысы": [
        "Қостанай", "Рудный", "Лисаковск",
        "Арқалық", "Тобыл", "Жітіқара"
    ],
    "Қызылорда облысы": [
        "Қызылорда", "Байқоңыр",
        "Арал", "Қазалы"
    ],
    "Маңғыстау облысы": [
        "Ақтау", "Жаңаөзен", "Форт-Шевченко"
    ],
    "Павлодар облысы": [
        "Павлодар", "Екібастұз", "Ақсу"
    ],
    "Солтүстік Қазақстан облысы": [
        "Петропавл", "Булаев", "Мамлют",
        "Тайынша", "Сергеев"
    ],
    "Түркістан облысы": [
        "Түркістан", "Кентау", "Арыс",
        "Сарыағаш", "Жетісай", "Леңгір",
        "Шардара"
    ],
    "Ұлытау облысы": [
        "Жезқазған", "Сәтбаев", "Қаражал"
    ],
    "Шығыс Қазақстан облысы": [
        "Өскемен", "Риддер", "Алтай",
        "Серебрянск", "Зайсан",
        "Шемонаиха"
    ],
    "Алматы қаласы": ["Алматы"],
    "Астана қаласы": ["Астана"],
    "Шымкент қаласы": ["Шымкент"]
}


# ------------------------------------------
# ДЕМО ПАТРУЛЬДЕРДІ ҚҰРУ
# ------------------------------------------

def create_demo_patrols():
    with get_db() as db:
        police_user = db.execute("""
            SELECT id FROM users
            WHERE role = 'police'
            ORDER BY id
            LIMIT 1
        """).fetchone()

        police_id = police_user["id"] if police_user else None

        for region, cities in KZ_REGIONS.items():
            for city in cities:
                for number in (1, 2):
                    patrol_name = (
                        f"{city} — Патруль {number}"
                    )

                    existing = db.execute("""
                        SELECT id
                        FROM patrols
                        WHERE name = ?
                          AND region = ?
                          AND city = ?
                    """, (
                        patrol_name,
                        region,
                        city
                    )).fetchone()

                    if existing:
                        continue

                    # Демо патруль аккаунтын тек
                    # Алматыдағы бірінші патрульге
                    # байланыстырамыз.
                    assigned_user_id = None

                    if city == "Алматы" and number == 1:
                        assigned_user_id = police_id

                    db.execute("""
                        INSERT INTO patrols (
                            name,
                            region,
                            city,
                            area,
                            status,
                            user_id
                        )
                        VALUES (?, ?, ?, ?, 'free', ?)
                    """, (
                        patrol_name,
                        region,
                        city,
                        city,
                        assigned_user_id
                    ))

        db.commit()


create_demo_patrols()


# ------------------------------------------
# ОБЛЫСТАР ТІЗІМІ
# ------------------------------------------

@app.get("/api/operator/regions")
def operator_regions(
    user: dict = Depends(require_role("operator", "admin"))
):
    return {
        "regions": list(KZ_REGIONS.keys())
    }


# ------------------------------------------
# ОБЛЫС БОЙЫНША ҚАЛАЛАР
# ------------------------------------------

@app.get("/api/operator/cities")
def operator_cities(
    region: str,
    user: dict = Depends(require_role("operator", "admin"))
):
    if region not in KZ_REGIONS:
        raise HTTPException(
            status_code=404,
            detail="Облыс табылмады"
        )

    return {
        "region": region,
        "cities": KZ_REGIONS[region]
    }


# ------------------------------------------
# ПАТРУЛЬДЕР ТІЗІМІ
# ------------------------------------------

@app.get("/api/operator/patrols")
def operator_patrols(
    region: Optional[str] = None,
    city: Optional[str] = None,
    user: dict = Depends(require_role("operator", "admin"))
):
    query = """
        SELECT
            id,
            name,
            region,
            city,
            area,
            status,
            user_id
        FROM patrols
        WHERE 1 = 1
    """

    params = []

    if region:
        query += " AND region = ?"
        params.append(region)

    if city:
        query += " AND city = ?"
        params.append(city)

    query += " ORDER BY region, city, name"

    items = fetch_all(query, tuple(params))

    return {
        "items": items,
        "total": len(items)
    }


# ------------------------------------------
# ОПЕРАТОР СТАТИСТИКАСЫ
# ------------------------------------------

@app.get("/api/operator/dashboard")
def operator_dashboard(
    user: dict = Depends(require_role("operator", "admin"))
):
    total_incidents = fetch_one("""
        SELECT COUNT(*) AS total FROM incidents
    """)["total"]

    new_incidents = fetch_one("""
        SELECT COUNT(*) AS total
        FROM incidents
        WHERE status = 'new'
    """)["total"]

    active_incidents = fetch_one("""
        SELECT COUNT(*) AS total
        FROM incidents
        WHERE status = 'active'
    """)["total"]

    completed_incidents = fetch_one("""
        SELECT COUNT(*) AS total
        FROM incidents
        WHERE status = 'success'
    """)["total"]

    free_patrols = fetch_one("""
        SELECT COUNT(*) AS total
        FROM patrols
        WHERE status = 'free'
    """)["total"]

    return {
        "total_incidents": total_incidents,
        "new_incidents": new_incidents,
        "active_incidents": active_incidents,
        "completed_incidents": completed_incidents,
        "free_patrols": free_patrols
    }


# ------------------------------------------
# ШАҚЫРТУЛАР ТІЗІМІ
# ------------------------------------------

@app.get("/api/operator/incidents")
def operator_incidents(
    page: int = Query(1, ge=1),
    limit: int = Query(20, ge=1, le=100),
    status: Optional[str] = None,
    user: dict = Depends(require_role("operator", "admin"))
):
    conditions = []
    params = []

    if status:
        if status not in INCIDENT_STATUSES:
            raise HTTPException(
                status_code=400,
                detail="Мәртебе дұрыс емес"
            )

        conditions.append("i.status = ?")
        params.append(status)

    where_clause = (
        "WHERE " + " AND ".join(conditions)
        if conditions else ""
    )

    total = fetch_one(
        f"""
        SELECT COUNT(*) AS total
        FROM incidents AS i
        {where_clause}
        """,
        tuple(params)
    )["total"]

    offset = (page - 1) * limit

    items = fetch_all(
        f"""
        SELECT
            i.*,
            u.full_name AS citizen_name,
            u.phone AS citizen_phone
        FROM incidents AS i
        JOIN users AS u ON u.id = i.user_id
        {where_clause}
        ORDER BY i.id DESC
        LIMIT ? OFFSET ?
        """,
        tuple(params + [limit, offset])
    )

    return {
        "items": items,
        "total": total,
        "page": page,
        "limit": limit
    }


# ------------------------------------------
# ШАҚЫРТУ ТУРАЛЫ АҚПАРАТ
# ------------------------------------------

@app.get("/api/operator/incidents/{incident_id}")
def operator_incident_details(
    incident_id: int,
    user: dict = Depends(require_role("operator", "admin"))
):
    incident = fetch_one("""
        SELECT
            i.*,
            u.full_name AS citizen_name,
            u.phone AS citizen_phone
        FROM incidents AS i
        JOIN users AS u ON u.id = i.user_id
        WHERE i.id = ?
    """, (incident_id,))

    if not incident:
        raise HTTPException(
            status_code=404,
            detail="Шақырту табылмады"
        )

    incident["files"] = fetch_all("""
        SELECT id, filename, content_type
        FROM incident_files
        WHERE incident_id = ?
    """, (incident_id,))

    return incident


# ------------------------------------------
# ТАПСЫРМА ЖІБЕРУ МОДЕЛІ
# ------------------------------------------

class DispatchData(BaseModel):
    incident_id: int
    patrol_id: int
    description: str = Field(
        min_length=3,
        max_length=3000
    )
    priority: str = "normal"


# ------------------------------------------
# ПАТРУЛЬГЕ ТАПСЫРМА БЕРУ
# ------------------------------------------

@app.post("/api/operator/dispatch")
def operator_dispatch(
    data: DispatchData,
    user: dict = Depends(require_role("operator", "admin"))
):
    if data.priority not in (
        "normal", "high", "critical"
    ):
        raise HTTPException(
            status_code=400,
            detail="Басымдық деңгейі дұрыс емес"
        )

    with get_db() as db:
        # Бір уақытта екі оператор бір патрульді
        # тағайындамауы үшін жазу транзакциясы.
        db.execute("BEGIN IMMEDIATE")

        incident = db.execute("""
            SELECT id, status
            FROM incidents
            WHERE id = ?
        """, (data.incident_id,)).fetchone()

        if not incident:
            raise HTTPException(
                status_code=404,
                detail="Шақырту табылмады"
            )

        if incident["status"] in (
            "success", "cancelled"
        ):
            raise HTTPException(
                status_code=409,
                detail="Бұл шақырту аяқталған"
            )

        existing_task = db.execute("""
            SELECT id
            FROM tasks
            WHERE incident_id = ?
              AND status != 'success'
        """, (data.incident_id,)).fetchone()

        if existing_task:
            raise HTTPException(
                status_code=409,
                detail="Бұл шақыртуға тапсырма берілген"
            )

        patrol = db.execute("""
            SELECT id, name, status
            FROM patrols
            WHERE id = ?
        """, (data.patrol_id,)).fetchone()

        if not patrol:
            raise HTTPException(
                status_code=404,
                detail="Патруль табылмады"
            )

        if patrol["status"] != "free":
            raise HTTPException(
                status_code=409,
                detail="Патруль бос емес"
            )

        timestamp = now_iso()

        cursor = db.execute("""
            INSERT INTO tasks (
                incident_id,
                patrol_id,
                description,
                priority,
                status,
                created_at,
                updated_at
            )
            VALUES (?, ?, ?, ?, 'new', ?, ?)
        """, (
            data.incident_id,
            data.patrol_id,
            data.description.strip(),
            data.priority,
            timestamp,
            timestamp
        ))

        task_id = cursor.lastrowid

        db.execute("""
            UPDATE patrols
            SET status = 'busy'
            WHERE id = ?
        """, (data.patrol_id,))

        db.execute("""
            UPDATE incidents
            SET status = 'active'
            WHERE id = ?
        """, (data.incident_id,))

        db.commit()

    return {
        "message": "Тапсырма патрульге жіберілді",
        "task_id": task_id,
        "incident_id": data.incident_id,
        "patrol_id": data.patrol_id,
        "patrol_name": patrol["name"],
        "priority": data.priority,
        "status": "new"
    }


# ------------------------------------------
# ОПЕРАТОР ЖІБЕРГЕН ТАПСЫРМАЛАР
# ------------------------------------------

@app.get("/api/operator/tasks")
def operator_tasks(
    user: dict = Depends(require_role("operator", "admin"))
):
    items = fetch_all("""
        SELECT
            t.*,
            i.title AS incident_title,
            i.address,
            p.name AS patrol_name,
            p.city AS patrol_city
        FROM tasks AS t
        JOIN incidents AS i
            ON i.id = t.incident_id
        JOIN patrols AS p
            ON p.id = t.patrol_id
        ORDER BY t.id DESC
    """)

    return {
        "items": items,
        "total": len(items)
    }

# ==========================================
# QAMQOR 2.0 — BACKEND
# 4-БӨЛІМ: ПАТРУЛЬ ҚЫЗМЕТКЕРІ
# ==========================================


# ------------------------------------------
# ПАТРУЛЬГЕ ТИІСТІ ТАПСЫРМАНЫ ТЕКСЕРУ
# ------------------------------------------

def get_police_task(task_id: int, user_id: int):
    task = fetch_one("""
        SELECT
            t.*,
            i.title AS incident_title,
            i.type AS incident_type,
            i.address,
            i.latitude,
            i.longitude,
            i.description AS incident_description,
            i.status AS incident_status,
            p.name AS patrol_name,
            p.city AS patrol_city,
            p.region AS patrol_region
        FROM tasks AS t
        JOIN patrols AS p
            ON p.id = t.patrol_id
        JOIN incidents AS i
            ON i.id = t.incident_id
        WHERE t.id = ?
          AND p.user_id = ?
    """, (task_id, user_id))

    if not task:
        raise HTTPException(
            status_code=404,
            detail="Тапсырма табылмады немесе сізге тиесілі емес"
        )

    return task


# ------------------------------------------
# ПАТРУЛЬ СТАТИСТИКАСЫ
# ------------------------------------------

@app.get("/api/police/dashboard")
def police_dashboard(
    user: dict = Depends(require_role("police"))
):
    rows = fetch_all("""
        SELECT
            t.status,
            COUNT(*) AS total
        FROM tasks AS t
        JOIN patrols AS p
            ON p.id = t.patrol_id
        WHERE p.user_id = ?
        GROUP BY t.status
    """, (user["id"],))

    counts = {
        row["status"]: row["total"]
        for row in rows
    }

    total = sum(counts.values())

    return {
        "total_tasks": total,
        "new_tasks": counts.get("new", 0),
        "accepted_tasks": counts.get("accepted", 0),
        "active_tasks": counts.get("active", 0),
        "completed_tasks": counts.get("success", 0),
        "total": total,
        "new": counts.get("new", 0),
        "active": counts.get("active", 0),
        "success": counts.get("success", 0)
    }


# ------------------------------------------
# МЕНІҢ ТАПСЫРМАЛАРЫМ
# ------------------------------------------

@app.get("/api/police/tasks")
def police_tasks(
    page: int = Query(1, ge=1),
    limit: int = Query(20, ge=1, le=100),
    user: dict = Depends(require_role("police"))
):
    total = fetch_one("""
        SELECT COUNT(*) AS total
        FROM tasks AS t
        JOIN patrols AS p
            ON p.id = t.patrol_id
        WHERE p.user_id = ?
    """, (user["id"],))["total"]

    offset = (page - 1) * limit

    items = fetch_all("""
        SELECT
            t.*,
            i.title AS incident_title,
            i.type AS incident_type,
            i.address,
            i.latitude,
            i.longitude,
            p.name AS patrol_name,
            p.city AS patrol_city
        FROM tasks AS t
        JOIN patrols AS p
            ON p.id = t.patrol_id
        JOIN incidents AS i
            ON i.id = t.incident_id
        WHERE p.user_id = ?
        ORDER BY t.id DESC
        LIMIT ? OFFSET ?
    """, (
        user["id"],
        limit,
        offset
    ))

    return {
        "items": items,
        "total": total,
        "page": page,
        "limit": limit,
        "pages": (total + limit - 1) // limit
    }


# ------------------------------------------
# ТАПСЫРМАНЫҢ ТОЛЫҚ АҚПАРАТЫ
# ------------------------------------------

@app.get("/api/police/tasks/{task_id}")
def police_task_details(
    task_id: int,
    user: dict = Depends(require_role("police"))
):
    return get_police_task(task_id, user["id"])


# ------------------------------------------
# ТАПСЫРМА МӘРТЕБЕСІН ӨЗГЕРТУ
# ------------------------------------------

def change_police_task_status(
    task_id: int,
    user_id: int,
    expected_status: str,
    new_status: str
):
    with get_db() as db:
        db.execute("BEGIN IMMEDIATE")

        task = db.execute("""
            SELECT
                t.id,
                t.incident_id,
                t.patrol_id,
                t.status
            FROM tasks AS t
            JOIN patrols AS p
                ON p.id = t.patrol_id
            WHERE t.id = ?
              AND p.user_id = ?
        """, (task_id, user_id)).fetchone()

        if not task:
            raise HTTPException(
                status_code=404,
                detail="Тапсырма табылмады"
            )

        if task["status"] != expected_status:
            raise HTTPException(
                status_code=409,
                detail=(
                    f"Тапсырманың қазіргі мәртебесі: "
                    f"{task['status']}. "
                    f"Күтілген мәртебе: {expected_status}"
                )
            )

        db.execute("""
            UPDATE tasks
            SET status = ?,
                updated_at = ?
            WHERE id = ?
        """, (
            new_status,
            now_iso(),
            task_id
        ))

        if new_status == "success":
            db.execute("""
                UPDATE incidents
                SET status = 'success'
                WHERE id = ?
            """, (task["incident_id"],))

            db.execute("""
                UPDATE patrols
                SET status = 'free'
                WHERE id = ?
            """, (task["patrol_id"],))

        db.commit()

    return {
        "message": "Тапсырма мәртебесі жаңартылды",
        "task_id": task_id,
        "status": new_status
    }


# ------------------------------------------
# ТАПСЫРМАНЫ ҚАБЫЛДАУ
# ------------------------------------------

@app.post("/api/police/tasks/{task_id}/accept")
def police_accept_task(
    task_id: int,
    user: dict = Depends(require_role("police"))
):
    return change_police_task_status(
        task_id=task_id,
        user_id=user["id"],
        expected_status="new",
        new_status="accepted"
    )


# ------------------------------------------
# ТАПСЫРМАНЫ ОРЫНДАУДЫ БАСТАУ
# ------------------------------------------

@app.post("/api/police/tasks/{task_id}/start")
def police_start_task(
    task_id: int,
    user: dict = Depends(require_role("police"))
):
    return change_police_task_status(
        task_id=task_id,
        user_id=user["id"],
        expected_status="accepted",
        new_status="active"
    )


# ------------------------------------------
# ТАПСЫРМАНЫ АЯҚТАУ
# ------------------------------------------

@app.post("/api/police/tasks/{task_id}/complete")
def police_complete_task(
    task_id: int,
    user: dict = Depends(require_role("police"))
):
    return change_police_task_status(
        task_id=task_id,
        user_id=user["id"],
        expected_status="active",
        new_status="success"
    )


# ------------------------------------------
# ПАТРУЛЬ ПРОФИЛІ
# ------------------------------------------

@app.get("/api/police/profile")
def police_profile(
    user: dict = Depends(require_role("police"))
):
    patrols = fetch_all("""
        SELECT
            id,
            name,
            region,
            city,
            area,
            status
        FROM patrols
        WHERE user_id = ?
        ORDER BY id
    """, (user["id"],))

    return {
        "user": public_user(user),
        "patrols": patrols,
        "full_name": user["full_name"],
        "email": user["email"],
        "phone": user["phone"],
        "role": user["role"]
    }


# ------------------------------------------
# ПАТРУЛЬДІҢ ӨЗ МӘРТЕБЕСІ
# ------------------------------------------

@app.get("/api/police/status")
def police_my_status(
    user: dict = Depends(require_role("police"))
):
    patrols = fetch_all("""
        SELECT
            id,
            name,
            region,
            city,
            status
        FROM patrols
        WHERE user_id = ?
    """, (user["id"],))

    return {
        "patrols": patrols,
        "total": len(patrols)
    }

# ==========================================
# QAMQOR 2.0 — BACKEND
# 5-БӨЛІМ: WEBSOCKET, ЧАТ ЖӘНЕ ҚОҢЫРАУ
# ==========================================

from collections import defaultdict
from fastapi import WebSocket, WebSocketDisconnect
import asyncio
import time


# ------------------------------------------
# WEBSOCKET БАЙЛАНЫСТАРЫН САҚТАУ
# ------------------------------------------

class ConnectionManager:
    def __init__(self):
        self.connections = defaultdict(dict)

    async def connect(self, websocket, user):
        await websocket.accept()

        user_id = user["id"]
        connection_id = uuid.uuid4().hex

        self.connections[user_id][connection_id] = websocket

        return connection_id

    def disconnect(self, user_id, connection_id):
        user_connections = self.connections.get(user_id)

        if not user_connections:
            return

        user_connections.pop(connection_id, None)

        if not user_connections:
            self.connections.pop(user_id, None)

    async def send_to_user(self, user_id, data):
        connections = list(
            self.connections.get(user_id, {}).items()
        )

        for connection_id, websocket in connections:
            try:
                await websocket.send_json(data)
            except Exception:
                self.disconnect(user_id, connection_id)

    async def send_to_many(self, user_ids, data):
        for user_id in set(user_ids):
            await self.send_to_user(user_id, data)


chat_manager = ConnectionManager()


# ------------------------------------------
# WEBSOCKET АВТОРИЗАЦИЯСЫ
# ------------------------------------------

def websocket_current_user(websocket):
    token = websocket.cookies.get(SESSION_COOKIE)

    if not token:
        return None

    return fetch_one("""
        SELECT
            u.id,
            u.full_name,
            u.email,
            u.phone,
            u.role
        FROM sessions AS s
        JOIN users AS u ON u.id = s.user_id
        WHERE s.token_hash = ?
          AND s.expires_at > ?
    """, (
        token_digest(token),
        int(datetime.now(timezone.utc).timestamp())
    ))


# ------------------------------------------
# ОҚИҒАҒА ҚАТЫСУ ҚҰҚЫҒЫН ТЕКСЕРУ
# ------------------------------------------

def can_access_incident(user, incident_id):
    incident = fetch_one("""
        SELECT id, user_id
        FROM incidents
        WHERE id = ?
    """, (incident_id,))

    if not incident:
        return False

    if user["role"] == "citizen":
        return incident["user_id"] == user["id"]

    if user["role"] in ("operator", "admin"):
        return True

    if user["role"] == "police":
        task = fetch_one("""
            SELECT t.id
            FROM tasks AS t
            JOIN patrols AS p
                ON p.id = t.patrol_id
            WHERE t.incident_id = ?
              AND p.user_id = ?
            LIMIT 1
        """, (incident_id, user["id"]))

        return task is not None

    return False


def incident_participants(incident_id):
    incident = fetch_one("""
        SELECT user_id
        FROM incidents
        WHERE id = ?
    """, (incident_id,))

    if not incident:
        return []

    participants = {incident["user_id"]}

    operators = fetch_all("""
        SELECT id FROM users
        WHERE role IN ('operator', 'admin')
    """)

    participants.update(
        item["id"] for item in operators
    )

    patrol_users = fetch_all("""
        SELECT DISTINCT p.user_id
        FROM tasks AS t
        JOIN patrols AS p
            ON p.id = t.patrol_id
        WHERE t.incident_id = ?
          AND p.user_id IS NOT NULL
    """, (incident_id,))

    participants.update(
        item["user_id"] for item in patrol_users
    )

    return list(participants)


# ------------------------------------------
# ХАБАРЛАМАНЫ ДЕРЕКҚОРҒА САҚТАУ
# ------------------------------------------

def save_chat_message(
    sender_id,
    incident_id,
    text,
    receiver_id=None
):
    with get_db() as db:
        cursor = db.execute("""
            INSERT INTO messages (
                incident_id,
                sender_id,
                receiver_id,
                text,
                created_at
            )
            VALUES (?, ?, ?, ?, ?)
        """, (
            incident_id,
            sender_id,
            receiver_id,
            text,
            now_iso()
        ))

        message_id = cursor.lastrowid
        db.commit()

    return fetch_one("""
        SELECT
            m.id,
            m.incident_id,
            m.sender_id,
            m.receiver_id,
            m.text,
            m.created_at,
            u.full_name AS sender_name,
            u.role AS sender_role
        FROM messages AS m
        JOIN users AS u ON u.id = m.sender_id
        WHERE m.id = ?
    """, (message_id,))


# ------------------------------------------
# ЧАТ ТАРИХЫ
# ------------------------------------------

@app.get("/api/chat/messages")
def get_chat_messages(
    incident_id: int,
    limit: int = Query(100, ge=1, le=200),
    user: dict = Depends(current_user)
):
    if not can_access_incident(user, incident_id):
        raise HTTPException(
            status_code=403,
            detail="Бұл чатқа кіруге рұқсат жоқ"
        )

    items = fetch_all("""
        SELECT
            m.id,
            m.incident_id,
            m.sender_id,
            m.receiver_id,
            m.text,
            m.created_at,
            u.full_name AS sender_name,
            u.role AS sender_role
        FROM messages AS m
        JOIN users AS u ON u.id = m.sender_id
        WHERE m.incident_id = ?
          AND (
              m.receiver_id IS NULL
              OR m.sender_id = ?
              OR m.receiver_id = ?
          )
        ORDER BY m.id DESC
        LIMIT ?
    """, (
        incident_id,
        user["id"],
        user["id"],
        limit
    ))

    items.reverse()

    return {
        "items": items,
        "total": len(items)
    }


# ------------------------------------------
# REST АРҚЫЛЫ ХАБАРЛАМА ЖІБЕРУ
# ------------------------------------------

class ChatMessageData(BaseModel):
    incident_id: int
    text: str = Field(min_length=1, max_length=3000)
    receiver_id: Optional[int] = None


@app.post("/api/chat/messages")
async def post_chat_message(
    data: ChatMessageData,
    user: dict = Depends(current_user)
):
    if not can_access_incident(
        user,
        data.incident_id
    ):
        raise HTTPException(
            status_code=403,
            detail="Хабарлама жіберуге рұқсат жоқ"
        )

    text = data.text.strip()

    if not text:
        raise HTTPException(
            status_code=400,
            detail="Хабарлама бос болмауы керек"
        )

    participants = incident_participants(
        data.incident_id
    )

    if data.receiver_id is not None:
        if data.receiver_id not in participants:
            raise HTTPException(
                status_code=403,
                detail="Алушы бұл оқиғаға қатыспайды"
            )

        recipients = [
            user["id"],
            data.receiver_id
        ]
    else:
        recipients = participants

    message = save_chat_message(
        sender_id=user["id"],
        incident_id=data.incident_id,
        text=text,
        receiver_id=data.receiver_id
    )

    await chat_manager.send_to_many(
        recipients,
        {
            "type": "chat",
            "message": message,
            "incident_id": data.incident_id,
            "sender_id": user["id"],
            "text": text
        }
    )

    return {
        "message": "Хабарлама жіберілді",
        "data": message
    }


# ------------------------------------------
# ҚОҢЫРАУ СИГНАЛЫН БАҒЫТТАУ
# ------------------------------------------

async def route_call_signal(user, data):
    receiver_id = data.get("receiver_id")

    try:
        receiver_id = int(receiver_id)
    except (TypeError, ValueError):
        return {
            "type": "error",
            "message": "Қоңырау алушысы көрсетілмеген"
        }

    incident_id = data.get("incident_id")

    try:
        incident_id = int(incident_id)
    except (TypeError, ValueError):
        return {
            "type": "error",
            "message": "Қоңырауға қатысты оқиға көрсетілмеген"
        }

    if not can_access_incident(user, incident_id):
        return {
            "type": "error",
            "message": "Бұл оқиғаға рұқсат жоқ"
        }

    participants = incident_participants(incident_id)

    if (
        receiver_id not in participants
        or receiver_id == user["id"]
    ):
        return {
            "type": "error",
            "message": "Қоңырау алушысы жарамсыз"
        }

    # SDP және ICE сигналдарын өзгеріссіз
    # алушыға бағыттаймыз.
    allowed_fields = {
        "signal",
        "offer",
        "answer",
        "candidate",
        "call_id",
        "with_video"
    }

    payload = {
        key: value
        for key, value in data.items()
        if key in allowed_fields
    }

    payload.update({
        "type": "call_signal",
        "sender_id": user["id"],
        "receiver_id": receiver_id,
        "incident_id": incident_id
    })

    await chat_manager.send_to_user(
        receiver_id,
        payload
    )

    return {
        "type": "signal_sent",
        "receiver_id": receiver_id
    }


# ------------------------------------------
# НЕГІЗГІ WEBSOCKET
# ------------------------------------------

@app.websocket("/ws/chat")
async def websocket_chat(websocket: WebSocket):
    user = websocket_current_user(websocket)

    if not user:
        await websocket.close(code=1008)
        return

    connection_id = await chat_manager.connect(
        websocket,
        user
    )

    await websocket.send_json({
        "type": "connected",
        "user_id": user["id"],
        "role": user["role"],
        "message": "WebSocket байланысы орнатылды"
    })

    try:
        while True:
            data = await websocket.receive_json()

            if not isinstance(data, dict):
                await websocket.send_json({
                    "type": "error",
                    "message": "Деректер форматы қате"
                })
                continue

            message_type = data.get("type")

            # ------------------------------
            # ЧАТ ХАБАРЛАМАСЫ
            # ------------------------------

            if message_type == "chat":
                try:
                    incident_id = int(
                        data.get("incident_id")
                    )
                except (TypeError, ValueError):
                    await websocket.send_json({
                        "type": "error",
                        "message": "incident_id қажет"
                    })
                    continue

                if not can_access_incident(
                    user,
                    incident_id
                ):
                    await websocket.send_json({
                        "type": "error",
                        "message": "Бұл чатқа рұқсат жоқ"
                    })
                    continue

                message_text = str(
                    data.get("text", "")
                ).strip()

                if not message_text or len(message_text) > 3000:
                    await websocket.send_json({
                        "type": "error",
                        "message": "Хабарлама ұзындығы дұрыс емес"
                    })
                    continue

                receiver_id = data.get("receiver_id")

                if receiver_id is not None:
                    try:
                        receiver_id = int(receiver_id)
                    except (TypeError, ValueError):
                        await websocket.send_json({
                            "type": "error",
                            "message": "receiver_id дұрыс емес"
                        })
                        continue

                participants = incident_participants(
                    incident_id
                )

                if receiver_id is not None:
                    if receiver_id not in participants:
                        await websocket.send_json({
                            "type": "error",
                            "message": "Алушы табылмады"
                        })
                        continue

                    recipients = [
                        user["id"],
                        receiver_id
                    ]
                else:
                    recipients = participants

                saved_message = save_chat_message(
                    sender_id=user["id"],
                    incident_id=incident_id,
                    text=message_text,
                    receiver_id=receiver_id
                )

                await chat_manager.send_to_many(
                    recipients,
                    {
                        "type": "chat",
                        "message": saved_message,
                        "incident_id": incident_id,
                        "sender_id": user["id"],
                        "text": message_text
                    }
                )

            # ------------------------------
            # АУДИО / БЕЙНЕ СИГНАЛЫ
            # ------------------------------

            elif message_type == "call_signal":
                result = await route_call_signal(
                    user,
                    data
                )

                await websocket.send_json(result)

            # ------------------------------
            # БАЙЛАНЫСТЫ ТЕКСЕРУ
            # ------------------------------

            elif message_type == "ping":
                await websocket.send_json({
                    "type": "pong"
                })

            else:
                await websocket.send_json({
                    "type": "error",
                    "message": "Белгісіз хабарлама түрі"
                })

    except WebSocketDisconnect:
        pass

    except Exception:
        try:
            await websocket.close(code=1011)
        except Exception:
            pass

    finally:
        chat_manager.disconnect(
            user["id"],
            connection_id
        )

# ==========================================
# QAMQOR 2.0 — BACKEND
# 6-БӨЛІМ: ADMIN API + STATIC FILES
# ==========================================

import csv
import io

from fastapi.responses import StreamingResponse
from fastapi.staticfiles import StaticFiles

# ------------------------------------------
# ӘКІМШІ СТАТИСТИКАСЫ
# ------------------------------------------

@app.get("/api/admin/dashboard")
def admin_dashboard(
    user: dict = Depends(require_role("admin"))
):
    total_users = fetch_one("""
        SELECT COUNT(*) AS total
        FROM users
    """)["total"]

    total_incidents = fetch_one("""
        SELECT COUNT(*) AS total
        FROM incidents
    """)["total"]

    total_patrols = fetch_one("""
        SELECT COUNT(*) AS total
        FROM patrols
    """)["total"]

    active_incidents = fetch_one("""
        SELECT COUNT(*) AS total
        FROM incidents
        WHERE status = 'active'
    """)["total"]

    new_incidents = fetch_one("""
        SELECT COUNT(*) AS total
        FROM incidents
        WHERE status = 'new'
    """)["total"]

    completed_incidents = fetch_one("""
        SELECT COUNT(*) AS total
        FROM incidents
        WHERE status = 'success'
    """)["total"]

    users_by_role = fetch_all("""
        SELECT role, COUNT(*) AS total
        FROM users
        GROUP BY role
    """)

    return {
        "total_users": total_users,
        "total_incidents": total_incidents,
        "total_patrols": total_patrols,
        "active_incidents": active_incidents,
        "new_incidents": new_incidents,
        "completed_incidents": completed_incidents,
        "users_by_role": users_by_role
    }


# ------------------------------------------
# ПАЙДАЛАНУШЫЛАР ТІЗІМІ
# ------------------------------------------

@app.get("/api/admin/users")
def admin_users(
    page: int = Query(1, ge=1),
    limit: int = Query(100, ge=1, le=200),
    search: str = "",
    user: dict = Depends(require_role("admin"))
):
    search = search.strip()

    where = ""
    params = []

    if search:
        where = """
            WHERE full_name LIKE ?
               OR email LIKE ?
               OR phone LIKE ?
        """

        pattern = f"%{search}%"
        params = [pattern, pattern, pattern]

    total = fetch_one(
        f"""
        SELECT COUNT(*) AS total
        FROM users
        {where}
        """,
        tuple(params)
    )["total"]

    offset = (page - 1) * limit

    items = fetch_all(
        f"""
        SELECT
            id,
            full_name,
            email,
            phone,
            role,
            created_at
        FROM users
        {where}
        ORDER BY id DESC
        LIMIT ? OFFSET ?
        """,
        tuple(params + [limit, offset])
    )

    return {
        "items": items,
        "total": total,
        "page": page,
        "limit": limit
    }


# ------------------------------------------
# БАРЛЫҚ ӨТІНІШТЕР
# ------------------------------------------

@app.get("/api/admin/incidents")
def admin_incidents(
    page: int = Query(1, ge=1),
    limit: int = Query(100, ge=1, le=200),
    search: str = "",
    user: dict = Depends(require_role("admin"))
):
    search = search.strip()

    where = ""
    params = []

    if search:
        where = """
            WHERE i.title LIKE ?
               OR i.description LIKE ?
               OR i.address LIKE ?
        """

        pattern = f"%{search}%"
        params = [pattern, pattern, pattern]

    total = fetch_one(
        f"""
        SELECT COUNT(*) AS total
        FROM incidents AS i
        {where}
        """,
        tuple(params)
    )["total"]

    offset = (page - 1) * limit

    items = fetch_all(
        f"""
        SELECT
            i.id,
            i.title,
            i.type,
            i.description,
            i.address,
            i.status,
            i.created_at,
            i.latitude,
            i.longitude,
            u.full_name AS citizen_name,
            u.email AS citizen_email
        FROM incidents AS i
        JOIN users AS u
            ON u.id = i.user_id
        {where}
        ORDER BY i.id DESC
        LIMIT ? OFFSET ?
        """,
        tuple(params + [limit, offset])
    )

    return {
        "items": items,
        "total": total,
        "page": page,
        "limit": limit
    }


# ------------------------------------------
# БАРЛЫҚ ПАТРУЛЬДЕР
# ------------------------------------------

@app.get("/api/admin/patrols")
def admin_patrols(
    region: Optional[str] = None,
    city: Optional[str] = None,
    user: dict = Depends(require_role("admin"))
):
    query = """
        SELECT
            p.id,
            p.name,
            p.region,
            p.city,
            p.area,
            p.status,
            p.user_id,
            u.full_name AS officer_name
        FROM patrols AS p
        LEFT JOIN users AS u
            ON u.id = p.user_id
        WHERE 1 = 1
    """

    params = []

    if region:
        query += " AND p.region = ?"
        params.append(region)

    if city:
        query += " AND p.city = ?"
        params.append(city)

    query += " ORDER BY p.region, p.city, p.name"

    items = fetch_all(query, tuple(params))

    return {
        "items": items,
        "total": len(items)
    }


# ------------------------------------------
# ӨТІНІШТЕРДІ CSV ФАЙЛҒА ШЫҒАРУ
# ------------------------------------------

@app.get("/api/admin/export/incidents")
def admin_export_incidents(
    user: dict = Depends(require_role("admin"))
):
    incidents = fetch_all("""
        SELECT
            i.id,
            i.title,
            i.type,
            i.description,
            i.address,
            i.status,
            i.created_at,
            u.full_name AS citizen_name
        FROM incidents AS i
        JOIN users AS u
            ON u.id = i.user_id
        ORDER BY i.id DESC
    """)

    output = io.StringIO()

    writer = csv.writer(output)

    writer.writerow([
        "ID",
        "Тақырып",
        "Оқиға түрі",
        "Сипаттама",
        "Мекенжай",
        "Мәртебе",
        "Күні",
        "Азамат"
    ])

    for incident in incidents:
        writer.writerow([
            incident["id"],
            incident["title"],
            incident["type"],
            incident["description"],
            incident["address"],
            incident["status"],
            incident["created_at"],
            incident["citizen_name"]
        ])

    # UTF-8 BOM — Excel-де қазақша әріптер
    # дұрыс ашылуы үшін.
    content = "\ufeff" + output.getvalue()

    return StreamingResponse(
        iter([content.encode("utf-8")]),
        media_type="text/csv; charset=utf-8",
        headers={
            "Content-Disposition":
                'attachment; filename="qamqor_incidents.csv"',
            "Cache-Control": "no-store"
        }
    )


# ------------------------------------------
# ЖҮЙЕНІҢ ЖҰМЫСЫН ТЕКСЕРУ
# ------------------------------------------

@app.get("/api/health")
def health_check():
    return {
        "status": "ok",
        "project": "QAMQOR 2.0",
        "database": "SQLite",
        "server_time": now_iso()
    }


# ------------------------------------------
# HTML БЕТТЕРІ
# ------------------------------------------

PAGES = {
    "/": "index.html",
    "/index.html": "index.html",
    "/citizen.html": "citizen.html",
    "/operator.html": "operator.html",
    "/police.html": "police.html",
    "/admin.html": "admin.html"
}


def serve_page(filename: str):
    file_path = BASE_DIR / filename

    if not file_path.is_file():
        raise HTTPException(
            status_code=404,
            detail=f"{filename} файлы табылмады"
        )

    return FileResponse(
        path=file_path,
        media_type="text/html",
        headers={
            "Cache-Control": "no-store"
        }
    )


@app.get("/")
def index_page():
    return serve_page("index.html")


@app.get("/index.html")
def index_html():
    return serve_page("index.html")


@app.get("/citizen.html")
def citizen_page(
    user: dict = Depends(require_role("citizen"))
):
    return serve_page("citizen.html")


@app.get("/operator.html")
def operator_page(
    user: dict = Depends(require_role("operator"))
):
    return serve_page("operator.html")


@app.get("/police.html")
def police_page(
    user: dict = Depends(require_role("police"))
):
    return serve_page("police.html")


@app.get("/admin.html")
def admin_page(
    user: dict = Depends(require_role("admin"))
):
    return serve_page("admin.html")


# ------------------------------------------
# CSS, JS ЖӘНЕ СУРЕТТЕР
# ------------------------------------------

STATIC_FOLDERS = (
    "css",
    "js",
    "images"
)

for folder_name in STATIC_FOLDERS:
    folder_path = BASE_DIR / folder_name

    if folder_path.is_dir():
        app.mount(
            f"/{folder_name}",
            StaticFiles(directory=str(folder_path)),
            name=f"static_{folder_name}"
        )
