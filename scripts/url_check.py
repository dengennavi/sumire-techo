#!/usr/bin/env python3
"""すみれ手帖の URL の点検（毎朝の報告用）。標準ライブラリだけで動く。

Search Console で「重複」「未登録」になる原因を毎朝見つけるための点検：
  1. サイトマップが 200 の XML で読め、載っているURLが全部 200・canonical がちょうど1つで自分自身を指す
  2. 重複URL（http・www付き・/index.html・末尾スラッシュなし・.html なし など）が 200 で別ページとして開けない
  3. 存在しないURLが 404（または 410）を返す

使い方：python3 scripts/url_check.py
出力（そのまま毎朝の報告に貼れる形）：
  1行目  「OK URLの点検（重複URL・canonical・サイトマップ）」か「NG …」か「確認できず …」
  2行目〜 NG のときだけ「  - <URL>: <どうなっているか>」を1件1行（■ 要確認に貼る）
終了コード：0=OK、1=NG、2=確認できず（実行環境から接続できない）
外へのアクセスはこのサイトだけ。1件 TIMEOUT 秒、全体で MAX_REQUESTS 件まで。
"""
import re
import ssl
import sys
import time
import urllib.error
import urllib.request
import xml.etree.ElementTree as ET
from html.parser import HTMLParser

# ===== 点検の対象と期待値（ここだけ直せばよい） =====
BASE = "https://dengennavi.github.io/sumire-techo/"  # 本番のURL（canonical の基準）
SITEMAP = BASE + "sitemap.xml"
NOT_FOUND = BASE + "__url_check_404__"  # 404 か 410 を返すべきURL
TIMEOUT = 10  # 1件あたりの秒数
MAX_REQUESTS = 150  # 1回の点検で送る上限（1ページにつき約2件。70ページを超えたら上げる）
TITLE = "URLの点検（重複URL・canonical・サイトマップ）"

# 重複URL → 期待のしかた
#   ("redirect", 移り先)  : 301/308 でその本番URLへ移ればOK（404・410 でもOK）
#   ("gone", None)        : 404・410、または開けない（証明書が合わない・つながらない）ならOK
#   ("canonical", 本番URL): GitHub Pages の仕組みで 200 になるのは止められないので、
#                           canonical がちょうど1つでその本番URLを指していればOK（301/404 でもOK）
# 「○○.php/何か」は PHP のサイトではないので対象外。古い仮アドレス・別ドメインは記録に無い（独自ドメインなし）。
DUPLICATES = [
    ("http://dengennavi.github.io/sumire-techo/", "redirect", BASE),
    ("http://dengennavi.github.io/sumire-techo/takarat.html", "redirect", BASE + "takarat.html"),
    ("https://dengennavi.github.io/sumire-techo", "redirect", BASE),
    ("http://www.dengennavi.github.io/sumire-techo/", "gone", None),
    ("https://www.dengennavi.github.io/sumire-techo/", "gone", None),
    (BASE + "index.html", "canonical", BASE),
]
# サイトマップの .html ページは「.html なし」のURLも 200 で開ける（GitHub Pages の仕様）ので、
# canonical で本番URLを指しているかを自動で足して点検する。
CHECK_EXTENSIONLESS = True
# ===== ここまで =====


class _NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None


_opener = urllib.request.build_opener(_NoRedirect())
_count = 0


class EnvBlocked(Exception):
    """実行環境のプロキシなどで接続そのものが拒否された"""


def fetch(url):
    """(status, location, body) を返す。開けないときは status=None, body=理由。"""
    global _count
    _count += 1
    if _count > MAX_REQUESTS:
        raise RuntimeError(f"点検の件数が上限（{MAX_REQUESTS}件）を超えた")
    req = urllib.request.Request(url, headers={"User-Agent": "sumire-techo-url-check"})
    try:
        with _opener.open(req, timeout=TIMEOUT) as r:
            return r.status, r.headers.get("Location"), r.read(2_000_000).decode("utf-8", "replace")
    except urllib.error.HTTPError as e:
        body = ""
        try:
            body = e.read(2_000_000).decode("utf-8", "replace")
        except Exception:
            pass
        return e.code, e.headers.get("Location"), body
    except urllib.error.URLError as e:
        reason = e.reason
        if isinstance(reason, ssl.SSLError):
            return None, None, "証明書が合わず開けない"
        text = str(reason)
        if "Tunnel connection failed" in text or ("403" in text and "proxy" in text.lower()):
            raise EnvBlocked(text)
        return None, None, f"つながらない（{text}）"
    except (TimeoutError, OSError) as e:
        return None, None, f"つながらない（{e}）"


class _Canon(HTMLParser):
    def __init__(self):
        super().__init__()
        self.canonicals = []
        self.noindex = False

    def handle_starttag(self, tag, attrs):
        a = {k.lower(): (v or "") for k, v in attrs}
        if tag == "link" and "canonical" in a.get("rel", "").lower().split():
            self.canonicals.append(a.get("href", ""))
        if tag == "meta" and a.get("name", "").lower() == "robots" and "noindex" in a.get("content", "").lower():
            self.noindex = True


def parse_page(body):
    p = _Canon()
    try:
        p.feed(body)
    except Exception:
        pass
    return p


def describe(status, location, canon):
    s = f"HTTP {status}" if status else "開けない"
    if location:
        s += f"・移り先 {location}"
    if canon is not None:
        s += "・canonical " + ("なし" if not canon else "／".join(canon))
    return s


def check_canonical_page(url, expect, ng):
    """200 なら canonical が expect ちょうど1つか。301/308 で expect へ・404/410 も OK。"""
    status, loc, body = fetch(url)
    if status in (301, 308) and loc == expect:
        return
    if status in (404, 410):
        return
    if status != 200:
        ng.append(f"{url}: {describe(status, loc, None) if status else body}（期待：200 で canonical が {expect}）")
        return
    p = parse_page(body)
    if p.canonicals != [expect]:
        ng.append(f"{url}: {describe(status, loc, p.canonicals)}（期待：canonical が {expect} の1つだけ）")


def run():
    ng = []
    # 1. サイトマップ
    status, loc, body = fetch(SITEMAP)
    urls = []
    if status != 200:
        ng.append(f"{SITEMAP}: {describe(status, loc, None) if status else body}（期待：200 の XML）")
    else:
        try:
            root = ET.fromstring(body.encode("utf-8"))
            urls = [e.text.strip() for e in root.iter() if e.tag.endswith("}loc") or e.tag == "loc"]
            if not urls:
                ng.append(f"{SITEMAP}: URLが1つも載っていない")
        except ET.ParseError as e:
            ng.append(f"{SITEMAP}: XML として読めない（{e}）")
    for u in urls:
        if not u.startswith(BASE):
            ng.append(f"{SITEMAP}: 本番URL以外が載っている（{u}）")
            continue
        status, loc, body = fetch(u)
        if status != 200:
            ng.append(f"{u}: {describe(status, loc, None) if status else body}（サイトマップに載っているのに 200 でない）")
            continue
        p = parse_page(body)
        if p.noindex:
            continue
        if p.canonicals != [u]:
            ng.append(f"{u}: {describe(status, loc, p.canonicals)}（期待：canonical が自分自身の1つだけ）")
        if CHECK_EXTENSIONLESS and u.endswith(".html"):
            check_canonical_page(u[: -len(".html")], u, ng)

    # 2. 重複URL
    for url, rule, expect in DUPLICATES:
        if rule == "canonical":
            check_canonical_page(url, expect, ng)
            continue
        status, loc, body = fetch(url)
        if status in (404, 410) or (status is None and rule == "gone"):
            continue
        if rule == "redirect" and status in (301, 308) and loc == expect:
            continue
        want = f"301 で {expect} へ移る" if rule == "redirect" else "404・410 か開けない"
        canon = parse_page(body).canonicals if status == 200 else None
        ng.append(f"{url}: {describe(status, loc, canon) if status else body}（期待：{want}）")

    # 3. 存在しないURL
    status, loc, body = fetch(NOT_FOUND)
    if status not in (404, 410):
        ng.append(f"{NOT_FOUND}: {describe(status, loc, None) if status else body}（期待：404 か 410）")
    return ng


def main():
    started = time.time()
    try:
        ng = run()
    except EnvBlocked as e:
        print(f"確認できず {TITLE}（実行環境の接続許可がない：{e}）")
        return 2
    except Exception as e:  # 点検が途中で失敗しても、報告には NG と理由を出す
        print(f"NG {TITLE}")
        print(f"  - URLの点検が途中で失敗した（{type(e).__name__}: {e}）")
        return 1
    if ng:
        print(f"NG {TITLE}")
        for line in ng:
            print(f"  - {line}")
        return 1
    print(f"OK {TITLE}")
    print(f"  （{_count}件を点検、{time.time() - started:.1f}秒）", file=sys.stderr)
    return 0


if __name__ == "__main__":
    sys.exit(main())
