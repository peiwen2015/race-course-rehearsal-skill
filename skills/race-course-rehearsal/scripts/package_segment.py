"""Embed a self-contained navigation controller into ONE prepared race HTML."""
import argparse
import json
import os
from pathlib import Path
import re
from tempfile import NamedTemporaryFile

ASSETS = Path(__file__).resolve().parents[1] / "assets"
STEP_M = 2000
RACE_ID = re.compile(r"[a-z0-9]+(?:-[a-z0-9]+)*-[0-9]{4}-[a-z0-9]+(?:-[a-z0-9]+)*")


def decimetres(value):
    # Decimal text, no rounding. Half marathons finish at 21097.5 m.
    raw = str(value)
    if not re.fullmatch(r"[0-9]{1,5}(?:\.[0-9])?", raw):
        raise ValueError("里程限 0 至 99999.9 公尺，可含一位小數")
    integer, _, frac = raw.partition(".")
    return int(integer) * 10 + int(frac or 0)


def metres(dm, *, padded=False):
    integer, frac = divmod(dm, 10)
    field = f"{integer:05d}" if padded else str(integer)
    return field if not frac else field + ("p" if padded else ".") + str(frac)


def km(dm):
    return f"{dm//10000}.{dm%10000:04d}".rstrip("0").rstrip(".")


def parts(race, total_m, final_start_m=None):
    if not RACE_ID.fullmatch(race) or len(race) > 96:
        raise ValueError("賽事代碼須為英文小寫或數字的 賽事-四位年份-組別")
    total = decimetres(total_m)
    if total <= 0:
        raise ValueError("總里程須大於 0")
    final = decimetres(final_start_m) if final_start_m is not None else None
    if final is not None and (final>=total or final%(STEP_M*10)):
        raise ValueError("指定末段起點須低於終點且為 2000 公尺整數倍")
    rows = []
    for a in range(0, total, STEP_M * 10):
        b = total if a==final else min(a + STEP_M * 10, total)
        rows.append(dict(
            name=f"{race}-{metres(a, padded=True)}-{metres(b, padded=True)}.html",
            tag=f"rr1|{race}|{metres(a)}|{metres(b)}|{metres(total)}",
            range=f"{km(a)}–{km(b)} km", start_m=metres(a), end_m=metres(b)))
        if b==total: break
    return rows


def render(html, race, total_m, start_m, final_start_m=None):
    rows = parts(race, total_m) if final_start_m is None else parts(race, total_m, final_start_m)
    start = decimetres(start_m)
    index, rem = divmod(start, STEP_M * 10)
    if rem or index >= len(rows):
        raise ValueError("起點須在全程以內，且為 2000 公尺的整數倍")
    part = rows[index]
    following = rows[index+1] if index+1 < len(rows) else None
    config = dict(tag=part["tag"], next=following)
    charset = '<meta charset="utf-8">'
    if not 0 <= html.find(charset) <= 220 or html.count(charset) != 1:
        raise ValueError("請將唯一的 UTF-8 宣告移至檔頭")
    if '<meta name="race-segment"' in html or html.count("</head>") != 1:
        raise ValueError("應輸入尚未分段封裝、具有單一 head 的 HTML")
    if "globalThis.RaceSegment?.sync(" not in html or "if(globalThis.__raceProbe)return;" not in html:
        raise ValueError("播放器缺少段末事件或本機檔案探測防護")
    if not html.rstrip().endswith("</html>"):
        raise ValueError("不完整的 HTML")
    js = (ASSETS / "segment-link.js").read_text(encoding="utf-8")
    css = (ASSETS / "segment-link.css").read_text(encoding="utf-8")
    if js.count("__RACE_PART__") != 1 or "</script" in js.lower():
        raise ValueError("接續程式模板錯誤")
    js = js.replace("__RACE_PART__", json.dumps(config, ensure_ascii=False, separators=(",", ":")))
    meta = f'<meta name="race-segment" content="{part["tag"]}">'
    header = charset + "\n" + meta + "\n<script data-race-controller>\n" + js + "</script>"
    html = html.replace(charset, header, 1)
    if meta.encode() not in html[:512].encode()[:512]:
        raise ValueError("接續識別超出檔頭 512 bytes")
    html = html.replace("</head>", "<style>\n" + css + "</style>\n</head>", 1)
    return part["name"], html + f'\n<!--end:{part["tag"]}-->\n'


def write_segment(html, out_dir, *, replace=False, **kwargs):
    name, page = render(html, **kwargs)
    path = Path(out_dir) / name
    path.parent.mkdir(parents=True, exist_ok=True)
    with NamedTemporaryFile(dir=path.parent, delete=False) as f:
        pending = Path(f.name)
        try:
            f.write(page.encode("utf-8"))
            f.close()
            pending.chmod(0o644)
            if replace:
                os.replace(pending, path)
            else:
                os.link(pending, path)
        finally:
            pending.unlink(missing_ok=True)
    return path


if __name__ == "__main__":
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("--race", required=True)
    cli.add_argument("--total-m", required=True)
    cli.add_argument("--start-m", required=True)
    cli.add_argument("--final-start-m", help="選填：將指定 2000m 整數倍起點至終點合併為末段；同場所有檔使用一致設定")
    cli.add_argument("--input", type=Path, required=True)
    cli.add_argument("--out-dir", type=Path, required=True)
    cli.add_argument("--replace", action="store_true", help="覆蓋同名的已封裝賽段")
    args = cli.parse_args()
    print(write_segment(args.input.read_text(encoding="utf-8"), args.out_dir,
                        race=args.race, total_m=args.total_m, start_m=args.start_m,
                        replace=args.replace, final_start_m=args.final_start_m))
