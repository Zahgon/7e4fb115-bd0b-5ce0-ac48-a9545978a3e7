#!/usr/bin/env python3
"""Local HTTPS server for the FPF pages the app reads (stdlib + the openssl CLI).

backend/fpf.py fetches the hardcoded hosts resultados.fpf.pt (club, association, team, competition, fixture and match
pages) and www.fpf.pt (club contact pages) with curl_cffi, which checks certificates against the system CA store. Run
this server in the same container as the backend, make those hostnames resolve to 127.0.0.1 and start the backend.

  python3 fpf_site.py [--dir DIR] [--port 443] [--ca-cert CA.crt --ca-key CA.key]

DIR holds site.json and pages/. site.json maps, per host, a request path with its query string (parameters sorted by
name) to the file under pages/ that holds that page, so

  GET https://resultados.fpf.pt/Competition/Details?seasonId=106&competitionId=90009

answers pages/resultados/competition-90009.html. An entry whose value is a number instead of a file name answers that
HTTP status, the way the site answers when it is unavailable. A resultados.fpf.pt page that is not in site.json
answers the site's empty result page (200, no games); anything else that is not in site.json answers 404.
imagehandler.fpf.pt (crests) has no pages. Every request is logged on stdout.

The pages were written for this task in the format backend/fpf.py reads; they are not captures of the real site.

At start-up the server makes a certificate for resultados.fpf.pt, www.fpf.pt and imagehandler.fpf.pt signed by the CA
given with --ca-cert/--ca-key (the image installs that CA in the system store); without a CA the certificate is
self-signed and clients that verify certificates refuse it.
"""
import argparse, json, ssl, subprocess, sys, tempfile
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qsl, urlencode, urlsplit

HOSTS = ("resultados.fpf.pt", "www.fpf.pt", "imagehandler.fpf.pt")
EMPTY = ("<!DOCTYPE html>\n<html lang=\"pt\">\n<head><meta charset=\"utf-8\"><title>Resultados FPF</title></head>\n"
         "<body>\n<main><p class=\"no-results\">Não existem resultados.</p></main>\n</body>\n</html>\n")


def request_key(target: str) -> str:
    parts = urlsplit(target)
    query = sorted(parse_qsl(parts.query, keep_blank_values=True))
    return parts.path + ("?" + urlencode(query) if query else "")


class Site:
    def __init__(self, root: Path) -> None:
        self.root = root
        index = json.loads((root / "site.json").read_text("utf-8"))
        self.index = {host: {request_key(k): v for k, v in pages.items()} for host, pages in index.items()}

    def lookup(self, host: str, target: str) -> tuple[int, bytes]:
        name = self.index.get(host, {}).get(request_key(target))
        if isinstance(name, int):
            return name, b"Service Unavailable\n" if name == 503 else b"Error\n"
        if name:
            return 200, (self.root / "pages" / name).read_bytes()
        if host == "resultados.fpf.pt":
            return 200, EMPTY.encode()
        return 404, b"Not Found\n"


def make_handler(site: Site):
    class Handler(BaseHTTPRequestHandler):
        protocol_version = "HTTP/1.1"
        server_version = "Microsoft-IIS/10.0"
        sys_version = ""

        def do_GET(self) -> None:
            host = (self.headers.get("Host") or "").split(":")[0].lower()
            status, body = site.lookup(host, self.path)
            self.send_response(status)
            self.send_header("Content-Type", "text/html; charset=utf-8")
            self.send_header("Content-Length", str(len(body)))
            self.end_headers()
            self.wfile.write(body)

        def do_HEAD(self) -> None:
            self.do_GET()

        def log_message(self, fmt: str, *args) -> None:
            print(f"{(self.headers.get('Host') if self.headers else '') or '-'} {fmt % args}", flush=True)

    return Handler


def certificate(tmp: str, ca_cert: str | None, ca_key: str | None) -> tuple[str, str]:
    key, crt = f"{tmp}/site.key", f"{tmp}/site.crt"
    san = ",".join(f"DNS:{h}" for h in HOSTS)
    if not ca_cert:
        subprocess.run(["openssl", "req", "-x509", "-newkey", "rsa:2048", "-nodes", "-days", "825", "-subj", f"/CN={HOSTS[0]}",
                        "-addext", f"subjectAltName={san}", "-keyout", key, "-out", crt], check=True, capture_output=True)
        return crt, key
    Path(f"{tmp}/ext.cnf").write_text(f"subjectAltName={san}\nextendedKeyUsage=serverAuth\nbasicConstraints=CA:FALSE\n")
    subprocess.run(["openssl", "req", "-newkey", "rsa:2048", "-nodes", "-subj", f"/CN={HOSTS[0]}", "-keyout", key,
                    "-out", f"{tmp}/site.csr"], check=True, capture_output=True)
    subprocess.run(["openssl", "x509", "-req", "-in", f"{tmp}/site.csr", "-CA", ca_cert, "-CAkey", ca_key,
                    "-CAcreateserial", "-CAserial", f"{tmp}/ca.srl", "-days", "825", "-extfile", f"{tmp}/ext.cnf",
                    "-out", crt], check=True, capture_output=True)
    return crt, key


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("--dir", default=str(Path(__file__).resolve().parent))
    ap.add_argument("--port", type=int, default=443)
    ap.add_argument("--host", default="0.0.0.0")
    ap.add_argument("--ca-cert")
    ap.add_argument("--ca-key")
    args = ap.parse_args()
    site = Site(Path(args.dir))
    tmp = tempfile.mkdtemp(prefix="fpf-site-")
    crt, key = certificate(tmp, args.ca_cert, args.ca_key)
    ctx = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
    ctx.load_cert_chain(crt, key)
    ctx.set_alpn_protocols(["http/1.1"])
    server = ThreadingHTTPServer((args.host, args.port), make_handler(site))
    server.daemon_threads = True
    server.socket = ctx.wrap_socket(server.socket, server_side=True, do_handshake_on_connect=False)
    print(f"serving {sum(len(v) for v in site.index.values())} pages from {args.dir} on :{args.port}", flush=True)
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        pass
    return 0


if __name__ == "__main__":
    sys.exit(main())
