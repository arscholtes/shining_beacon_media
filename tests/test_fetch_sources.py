import http.server
import os
import shutil
import subprocess
import threading

from conftest import ROOT

CURL_SHIM = """#!/bin/bash
# Sends the script's own curl flags to a local server, so the test exercises them.
args=()
for a in "$@"; do
  case "$a" in https://*) args+=("$TEST_URL") ;; *) args+=("$a") ;; esac
done
exec /usr/bin/curl "${args[@]}"
"""
GIT_SHIM = "#!/bin/bash\nexit 0\n"


def test_fetch_fails_when_a_download_is_not_found(tmp_path):
    (tmp_path / "scripts").mkdir()
    (tmp_path / "served").mkdir()
    (tmp_path / "data" / "raw").mkdir(parents=True)
    shutil.copy(ROOT / "scripts" / "fetch_sources.sh", tmp_path / "scripts")
    shims = tmp_path / "bin"
    shims.mkdir()
    for name, body in (("curl", CURL_SHIM), ("git", GIT_SHIM)):
        (shims / name).write_text(body)
        (shims / name).chmod(0o755)

    handler = lambda *a: http.server.SimpleHTTPRequestHandler(*a, directory=str(tmp_path / "served"))
    server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), handler)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    try:
        result = subprocess.run(
            ["bash", "scripts/fetch_sources.sh"], cwd=tmp_path, capture_output=True, text=True,
            env={**os.environ, "PATH": f"{shims}:{os.environ['PATH']}",
                 "TEST_URL": f"http://127.0.0.1:{server.server_port}/missing.csv"},
        )
    finally:
        server.shutdown()

    assert result.returncode != 0
    assert "sources ready" not in result.stdout
