#!/usr/bin/env python3
"""Click Book server.

Serves the site and gives it a small local preview backend:
  - saves student book requests locally (data/requests.json)
  - lets the creator sign in, read requests and upload books
  - optionally sends email notices when SMTP_USER, SMTP_PASS and MAIL_TO are set

Run:  python server.py
Then open http://127.0.0.1:5173
"""

import hashlib
import hmac
import json
import mimetypes
import os
import re
import secrets
import smtplib
import sys
import uuid
from datetime import datetime, timezone
from email.message import EmailMessage
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlparse

BASE_DIR = Path(__file__).resolve().parent
DATA_DIR = BASE_DIR / "data"
BOOKS_DIR = BASE_DIR / "books"
REQUESTS_FILE = DATA_DIR / "requests.json"
BOOKS_FILE = DATA_DIR / "books.json"
SECRET_FILE = DATA_DIR / "secret.txt"

HOST = "127.0.0.1"
PORT = int(os.environ.get("CLICKBOOK_PORT", "5173"))
MAX_UPLOAD = 25 * 1024 * 1024
COOKIE_NAME = "clickbook_session"

# Set CLICKBOOK_PASSWORD before starting the server to pick your own local password.
# Mail is optional. Gmail needs an "app password": Google Account -> Security -> App passwords.
_ENV_PASSWORD = os.environ.get("CLICKBOOK_PASSWORD", "").strip()
ADMIN_PASSWORD = _ENV_PASSWORD or secrets.token_urlsafe(12)
SMTP_HOST = os.environ.get("SMTP_HOST", "smtp.gmail.com")
SMTP_PORT = int(os.environ.get("SMTP_PORT", "587"))
SMTP_USER = os.environ.get("SMTP_USER", "").strip()
SMTP_PASS = os.environ.get("SMTP_PASS", "")
MAIL_TO = os.environ.get("MAIL_TO", "").strip()

ALLOWED_FILES = {".pdf", ".epub"}


# ---------------------------------------------------------------- storage
def load_json(path, default):
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except (FileNotFoundError, json.JSONDecodeError):
        return default


def save_json(path, value):
    DATA_DIR.mkdir(exist_ok=True)
    tmp = path.with_suffix(".tmp")
    tmp.write_text(json.dumps(value, indent=2, ensure_ascii=False), encoding="utf-8")
    tmp.replace(path)


def secret_key():
    DATA_DIR.mkdir(exist_ok=True)
    if not SECRET_FILE.exists():
        SECRET_FILE.write_text(secrets.token_hex(32), encoding="utf-8")
    return SECRET_FILE.read_text(encoding="utf-8").strip()


def session_token():
    return hmac.new(secret_key().encode(), b"librarian", hashlib.sha256).hexdigest()


def now_iso():
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


# ---------------------------------------------------------------- mail
def notify(subject, body):
    if not (SMTP_PASS and SMTP_USER and MAIL_TO):
        print(f"[mail skipped - set SMTP_USER, SMTP_PASS and MAIL_TO] {subject}")
        return
    message = EmailMessage()
    message["From"] = SMTP_USER
    message["To"] = MAIL_TO
    message["Subject"] = subject
    message.set_content(body)
    try:
        with smtplib.SMTP(SMTP_HOST, SMTP_PORT, timeout=20) as server:
            server.starttls()
            server.login(SMTP_USER, SMTP_PASS)
            server.send_message(message)
        print(f"[mail sent] {subject}")
    except Exception as error:  # never break the request because mail failed
        print(f"[mail failed] {error}")


# ---------------------------------------------------------------- helpers
BOUNDARY_RE = re.compile(r'boundary="?([^";]+)"?', re.IGNORECASE)


def parse_multipart(body, content_type):
    match = BOUNDARY_RE.search(content_type or "")
    if not match:
        return []
    boundary = ("--" + match.group(1)).encode()
    parts = []

    for chunk in body.split(boundary):
        if not chunk.strip(b"-\r\n"):
            continue
        chunk = chunk.split(b"\r\n\r\n", 1)
        if len(chunk) != 2:
            continue
        raw_headers, data = chunk
        headers = {}
        for line in raw_headers.decode("utf-8", "replace").split("\r\n"):
            if ":" in line:
                key, value = line.split(":", 1)
                headers[key.strip().lower()] = value.strip()

        disposition = headers.get("content-disposition", "")
        name_match = re.search(r'name="([^"]*)"', disposition)
        file_match = re.search(r'filename="([^"]*)"', disposition)
        parts.append(
            {
                "name": name_match.group(1) if name_match else None,
                "filename": file_match.group(1) if file_match else None,
                "type": headers.get("content-type"),
                "data": data.rstrip(b"\r\n"),
            }
        )
    return parts


def safe_filename(name):
    name = os.path.basename(name or "book.pdf")
    name = re.sub(r"[^A-Za-z0-9._-]", "-", name)
    return name or "book.pdf"


class Handler(BaseHTTPRequestHandler):
    server_version = "ClickBook/1.0"

    # ------------------------------------------------------------ responses
    def send_json(self, status, payload, extra_headers=None):
        body = json.dumps(payload).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        for key, value in (extra_headers or []):
            self.send_header(key, value)
        self.end_headers()
        self.wfile.write(body)

    def read_body(self):
        length = int(self.headers.get("Content-Length") or 0)
        if length > MAX_UPLOAD + 1024 * 1024:
            raise ValueError("Request is too large.")
        return self.rfile.read(length)

    def is_librarian(self):
        cookies = self.headers.get("Cookie", "")
        for item in cookies.split(";"):
            if "=" not in item:
                continue
            name, value = item.strip().split("=", 1)
            if name == COOKIE_NAME and hmac.compare_digest(value, session_token()):
                return True
        return False

    def require_librarian(self):
        if self.is_librarian():
            return True
        self.send_json(401, {"error": "Please sign in again."})
        return False

    # ------------------------------------------------------------ GET
    def do_GET(self):
        path = urlparse(self.path).path

        if path == "/api/books":
            self.send_json(200, {"books": load_json(BOOKS_FILE, [])})
            return

        if path == "/api/requests":
            if not self.require_librarian():
                return
            self.send_json(200, {"requests": load_json(REQUESTS_FILE, [])})
            return

        if path == "/api/session":
            self.send_json(200, {"signedIn": self.is_librarian()})
            return

        if path.startswith("/books/"):
            self.send_book_file(path[len("/books/"):])
            return

        self.serve_static(path)

    def serve_static(self, path):
        if path in ("/", ""):
            path = "/index.html"
        target = (BASE_DIR / path.lstrip("/")).resolve()
        if not str(target).startswith(str(BASE_DIR)) or not target.is_file():
            self.send_error(404, "Not found")
            return
        data = target.read_bytes()
        kind = mimetypes.guess_type(str(target))[0] or "application/octet-stream"
        if kind.startswith("text/") or kind in ("application/javascript", "application/json"):
            kind += "; charset=utf-8"
        self.send_response(200)
        self.send_header("Content-Type", kind)
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def send_book_file(self, name):
        name = safe_filename(name)
        target = BOOKS_DIR / name
        if not target.is_file():
            self.send_error(404, "Book file not found")
            return
        data = target.read_bytes()
        self.send_response(200)
        self.send_header("Content-Type", "application/pdf")
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Content-Disposition", f'inline; filename="{name}"')
        self.end_headers()
        self.wfile.write(data)

    # ------------------------------------------------------------ POST
    def do_POST(self):
        path = urlparse(self.path).path
        try:
            if path == "/api/requests":
                self.handle_request_create()
            elif path == "/api/login":
                self.handle_login()
            elif path == "/api/logout":
                self.handle_logout()
            elif path == "/api/books":
                self.handle_book_create()
            else:
                self.send_json(404, {"error": "Unknown address."})
        except ValueError as error:
            self.send_json(400, {"error": str(error)})

    def handle_request_create(self):
        payload = json.loads(self.read_body() or b"{}")
        name = str(payload.get("name", "")).strip()[:120]
        standard = str(payload.get("standard", "")).strip()[:60]
        purpose = str(payload.get("purpose", "")).strip()[:60]
        book_title = str(payload.get("book_title", "")).strip()[:160]

        if not (name and standard and purpose):
            self.send_json(400, {"error": "Name, standard and purpose are required."})
            return

        requests = load_json(REQUESTS_FILE, [])
        entry = {
            "id": uuid.uuid4().hex,
            "name": name,
            "standard": standard,
            "purpose": purpose,
            "book_title": book_title,
            "status": "new",
            "created_at": now_iso(),
        }
        requests.insert(0, entry)
        save_json(REQUESTS_FILE, requests)

        notify(
            f"Click Book: new request from {name}",
            f"Student: {name}\nStandard: {standard}\nPurpose: {purpose}\n"
            f"Book asked: {book_title or 'not given'}\nTime: {entry['created_at']}\n\n"
            "Open the librarian desk to see all requests.",
        )
        self.send_json(201, {"ok": True, "id": entry["id"]})

    def handle_login(self):
        payload = json.loads(self.read_body() or b"{}")
        password = str(payload.get("password", ""))
        if not hmac.compare_digest(password, ADMIN_PASSWORD):
            self.send_json(401, {"error": "Wrong password."})
            return
        cookie = (
            f"{COOKIE_NAME}={session_token()}; Path=/; HttpOnly; SameSite=Lax; Max-Age=604800"
        )
        self.send_json(200, {"ok": True}, [("Set-Cookie", cookie)])

    def handle_logout(self):
        self.send_json(
            200, {"ok": True}, [("Set-Cookie", f"{COOKIE_NAME}=; Path=/; Max-Age=0")]
        )

    def handle_book_create(self):
        if not self.require_librarian():
            return

        body = self.read_body()
        parts = parse_multipart(body, self.headers.get("Content-Type"))
        fields = {}
        uploaded = None

        for part in parts:
            if part["filename"]:
                uploaded = part
            elif part["name"]:
                fields[part["name"]] = part["data"].decode("utf-8", "replace").strip()

        title = fields.get("title", "")[:160]
        standard = fields.get("standard", "")[:60]
        note = fields.get("note", "")[:200]
        cover = fields.get("cover_color", "cover-1")

        if not (title and standard):
            self.send_json(400, {"error": "Title and standard are required."})
            return

        file_url = None
        if uploaded and uploaded["data"]:
            original = safe_filename(uploaded["filename"])
            suffix = Path(original).suffix.lower()
            if suffix not in ALLOWED_FILES:
                self.send_json(400, {"error": "Only PDF and EPUB files are allowed."})
                return
            BOOKS_DIR.mkdir(exist_ok=True)
            stored = f"{uuid.uuid4().hex[:8]}-{original}"
            (BOOKS_DIR / stored).write_bytes(uploaded["data"])
            file_url = f"/books/{stored}"

        books = load_json(BOOKS_FILE, [])
        entry = {
            "id": uuid.uuid4().hex,
            "title": title,
            "standard": standard,
            "note": note,
            "cover_color": cover,
            "file_url": file_url,
            "created_at": now_iso(),
        }
        books.insert(0, entry)
        save_json(BOOKS_FILE, books)

        notify(
            f"Click Book: book added - {title}",
            f"Title: {title}\nStandard: {standard}\nNote: {note or '-'}\n"
            f"File: {file_url or 'no file'}\nAdded: {entry['created_at']}",
        )
        self.send_json(201, {"ok": True, "book": entry})

    # ------------------------------------------------------------ DELETE
    def do_DELETE(self):
        path = urlparse(self.path).path
        if not path.startswith("/api/books/"):
            self.send_json(404, {"error": "Unknown address."})
            return
        if not self.require_librarian():
            return

        book_id = path.rsplit("/", 1)[-1]
        books = load_json(BOOKS_FILE, [])
        found = next((b for b in books if b["id"] == book_id), None)
        if not found:
            self.send_json(404, {"error": "Book not found."})
            return

        if found.get("file_url"):
            (BOOKS_DIR / safe_filename(found["file_url"].replace("/books/", ""))).unlink(
                missing_ok=True
            )
        save_json(BOOKS_FILE, [b for b in books if b["id"] != book_id])
        self.send_json(200, {"ok": True})

    def log_message(self, fmt, *args):
        print(f"{self.address_string()} - {fmt % args}")


def main():
    DATA_DIR.mkdir(exist_ok=True)
    BOOKS_DIR.mkdir(exist_ok=True)
    if not REQUESTS_FILE.exists():
        save_json(REQUESTS_FILE, [])
    if not BOOKS_FILE.exists():
        save_json(BOOKS_FILE, [])

    if not _ENV_PASSWORD:
        print(f"No CLICKBOOK_PASSWORD set. Generated one-time local desk password: {ADMIN_PASSWORD}")
    if not (SMTP_PASS and SMTP_USER and MAIL_TO):
        print("Mail is off. Set SMTP_USER, SMTP_PASS and MAIL_TO to get email notices.")

    server = ThreadingHTTPServer((HOST, PORT), Handler)
    print(f"Click Book is running at http://{HOST}:{PORT}")
    print(f"Librarian desk: http://{HOST}:{PORT}/admin.html")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nStopped.")
        server.server_close()


if __name__ == "__main__":
    try:
        main()
    except OSError as error:
        if "10048" in str(error) or "address already in use" in str(error).lower():
            print(f"Port {PORT} is busy. Stop the other server, or run with CLICKBOOK_PORT=5174.")
        else:
            print(f"Could not start: {error}")
        sys.exit(1)
