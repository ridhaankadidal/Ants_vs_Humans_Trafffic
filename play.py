"""
play.py  -  starts the game on this computer.

    python play.py

It opens the game in your web browser. Nothing needs to be installed, and it works
without the internet. When you press "Save" in the game's code editor, your
code is saved into logic.py, and the old version is kept in logic_backup.py.
"""
import http.server
import pathlib
import sys
import webbrowser

FOLDER = pathlib.Path(__file__).resolve().parent


class Handler(http.server.SimpleHTTPRequestHandler):
    # Windows sometimes gets these file types wrong, so we list them here.
    extensions_map = {
        **http.server.SimpleHTTPRequestHandler.extensions_map,
        ".js": "text/javascript", ".mjs": "text/javascript", ".css": "text/css",
        ".wasm": "application/wasm", ".json": "application/json",
        ".py": "text/plain; charset=utf-8", ".woff2": "font/woff2",
    }

    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(FOLDER), **kwargs)

    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def do_POST(self):
        """Save the code from the game's editor. Only the game page may do this."""
        host = self.headers.get("Host", "")
        from_game = self.headers.get("X-Ants-Vs-Cars") == "save"
        size = int(self.headers.get("Content-Length", 0))
        if self.path != "/save" or not from_game or size > 500_000 \
                or host.split(":")[0] not in ("localhost", "127.0.0.1"):
            self.send_error(403)
            return
        code = self.rfile.read(size)
        logic = FOLDER / "logic.py"
        if logic.exists() and logic.read_bytes() != code:
            (FOLDER / "logic_backup.py").write_bytes(logic.read_bytes())
        logic.write_bytes(code)
        self.send_response(204)
        self.end_headers()

    def log_message(self, *args):
        pass


def main():
    missing = [name for name in ("index.html", "logic.py", "engine.py", "vendor") if not (FOLDER / name).exists()]
    if missing:
        sys.exit(f"Some files are missing: {', '.join(missing)}.\n"
                 "If you opened this from inside the zip, right-click the zip, choose Extract All, and try again.")
    for port in range(8000, 8020):
        try:
            server = http.server.ThreadingHTTPServer(("127.0.0.1", port), Handler)
            break
        except OSError:
            continue
    else:
        sys.exit("Couldn't start: ports 8000 to 8019 are all busy.")
    address = f"http://127.0.0.1:{port}/"
    print(f"Ants vs Cars is running at {address}\nKeep this window open while you play. Press Ctrl+C to stop.")
    if "--no-browser" not in sys.argv:
        webbrowser.open(address)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("Stopped.")


if __name__ == "__main__":
    main()
