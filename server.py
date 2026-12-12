from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import json
from pathlib import Path
from urllib.parse import parse_qs, urlparse

BASE_DIR = Path(__file__).parent.resolve()
VAULT_DIR = (BASE_DIR / "vault").resolve()
VAULT_DIR.mkdir(exist_ok=True)

# Seed a starter note on first run if vault is empty
STARTER_FILE = VAULT_DIR / "boot-log.txt"
if not any(VAULT_DIR.iterdir()):
    STARTER_FILE.write_text(
        "LVL.01 // BOOT\nMessy organization is still organization if you know where to look.",
        encoding="utf-8",
    )


def resolve_vault_path(filename: str) -> Path | None:
    """Keep all file operations strictly inside VAULT_DIR."""
    cleaned = Path(filename).name
    if not cleaned or cleaned in (".", ".."):
        return None
    target = (VAULT_DIR / cleaned).resolve()
    if VAULT_DIR not in target.parents:
        return None
    return target


class MindHandler(SimpleHTTPRequestHandler):
    def _send_json(self, code: int, data: dict):
        raw = json.dumps(data).encode("utf-8")
        self.send_response(code)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(raw)))
        self.end_headers()
        self.wfile.write(raw)

    def do_GET(self):
        parsed = urlparse(self.path)

        if parsed.path == "/api/files":
            files = sorted(
                [p.name for p in VAULT_DIR.iterdir() if p.is_file()],
                key=str.lower,
            )
            self._send_json(200, {"files": files})
            return

        if parsed.path == "/api/files/open":
            params = parse_qs(parsed.query)
            name = params.get("name", [""])[0]
            target = resolve_vault_path(name)
            if not target or not target.exists() or not target.is_file():
                self._send_json(404, {"error": "File not found in vault."})
                return
            content = target.read_text(encoding="utf-8", errors="replace")
            self._send_json(200, {"name": target.name, "content": content})
            return

        super().do_GET()

    def do_POST(self):
        parsed = urlparse(self.path)
        length = int(self.headers.get("Content-Length", "0"))
        body = self.rfile.read(length).decode("utf-8") if length > 0 else "{}"

        try:
            payload = json.loads(body)
        except json.JSONDecodeError:
            self._send_json(400, {"error": "Invalid JSON payload."})
            return

        if not isinstance(payload, dict):
            self._send_json(400, {"error": "JSON body must be an object."})
            return

        if parsed.path == "/api/files/create":
            name = str(payload.get("name", "")).strip()
            content = str(payload.get("content", ""))

            # Default to .txt if no extension is typed
            if name and "." not in Path(name).name:
                name = f"{name}.txt"

            target = resolve_vault_path(name)
            if not target:
                self._send_json(400, {"error": "Enter a valid file name."})
                return

            target.write_text(content, encoding="utf-8")
            self._send_json(201, {"status": "SAVED", "name": target.name})
            return

        if parsed.path == "/api/files/update":
            name = str(payload.get("name", "")).strip()
            content = str(payload.get("content", ""))
            target = resolve_vault_path(name)
            if target is None or not target.is_file():
                self._send_json(404, {"error": "File not found in vault."})
                return

            target.write_text(content, encoding="utf-8")
            self._send_json(200, {"status": "UPDATED", "name": target.name})
            return

        if parsed.path == "/api/files/delete":
            name = str(payload.get("name", "")).strip()
            target = resolve_vault_path(name)
            if target is None or not target.is_file():
                self._send_json(404, {"error": "File not found in vault."})
                return

            target.unlink()
            self._send_json(200, {"status": "DELETED", "name": target.name})
            return

        self._send_json(404, {"error": "Unknown endpoint."})


if __name__ == "__main__":
    server = ThreadingHTTPServer(("0.0.0.0", 8000), MindHandler)
    print("VIRTUAL MIND VAULT ONLINE -> http://127.0.0.1:8000")
    server.serve_forever()