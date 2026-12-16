#!/usr/bin/env python3
"""Check station spacing, optional seam and optional per-metre local route. Python 3.9+."""
import argparse
import csv
from math import atan2, degrees, hypot, isclose
from pathlib import Path
from sample_route import number, distance


def require(ok, reason):
    if not ok:
        raise ValueError(reason)


def rows(path, columns):
    with path.open(encoding="utf-8-sig", newline="") as f:
        reader = csv.DictReader(f)
        missing = set(columns.split()) - set(reader.fieldnames or ())
        require(not missing, f"{path} 缺少欄位 {sorted(missing)}")
        for line, row in enumerate(reader, 2):
            require(None not in row and None not in row.values(), f"{path} 第 {line} 行欄位數錯誤")
            yield row


def angle_diff(a, b):
    return abs((a - b + 180) % 360 - 180)


def stations(path):
    result = []
    for row in rows(path, "distance_m lat lon heading_deg elevation_m grade_pct"):
        m, lat, lon, heading = (number(row[k]) for k in ("distance_m", "lat", "lon", "heading_deg"))
        require(abs(lat) <= 90 and abs(lon) <= 180 and 0 <= heading < 360, f"{m} m 座標或方位超界")
        require(m >= 0 and (not result or m > result[-1][0]), f"{m} m 重複或倒退")
        for k in ("elevation_m", "grade_pct", "surface_m", "model_grade_pct"):
            if row.get(k):
                number(row[k])
        result.append((m, (lat, lon), heading, row))
    require(len(result) >= 2, "定位表至少需要兩個點")
    return result


def model(path, start, end, points):
    prior = None
    wanted = {m: (hd, row) for m, _, hd, row in points}
    count = 0
    for row in rows(path, "distance_m east_m north_m surface_m tangent_e tangent_n slope_ratio role"):
        m, x, y, z, e, n, slope = (number(row[k]) for k in
            ("distance_m", "east_m", "north_m", "surface_m", "tangent_e", "tangent_n", "slope_ratio"))
        require(prior is None or m == prior + 1, f"{m} m 模型取樣不連續")
        prior = m
        require(abs(hypot(e, n) - 1) < .005, f"{m} m 切向量長度錯誤")
        expected = "lead_in" if m < start else "look_ahead" if m > end else "playable"
        require(row["role"] == expected, f"{m} m 模型範圍錯誤")
        if expected == "playable":
            count += 1
        if m in wanted:
            heading, info = wanted.pop(m)
            if info.get("surface_m"):
                require(abs(z - number(info["surface_m"])) <= .051, f"{m} m 模型高度不符")
            if info.get("model_grade_pct"):
                require(abs(slope * 100 - number(info["model_grade_pct"])) <= .051, f"{m} m 模型坡度不符")
            if info.get("surface_m"):
                require(angle_diff(degrees(atan2(e, n)), heading) <= .051, f"{m} m 模型方向不符")
    require(not wanted and count == end - start + 1, "逐公尺模型未涵蓋完整區間或定位點")
    print(f"模型可跑區 {count} 筆，起跑前及前望區不計入")


def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("csv", type=Path)
    p.add_argument("--start-m", required=True, type=number)
    p.add_argument("--end-m", required=True, type=number)
    p.add_argument("--step-m", type=number, default=50)
    p.add_argument("--previous", type=Path, help="上一段定位表，末點應等於本段首點")
    p.add_argument("--centerline", type=Path, help="選用整公尺的模型 CSV")
    a = p.parse_args()
    try:
        pts = stations(a.csv)
        start, end, step = a.start_m, a.end_m, a.step_m
        require(0 <= start < end and step > 0, "指定範圍或步距有誤")
        require(pts[0][0] == start and pts[-1][0] == end, "定位表首尾與指定里程不符")
        for i, (m, _, _, _) in enumerate(pts[1:], 1):
            require(isclose(m, min(start+i*step, end), abs_tol=1e-7, rel_tol=0), f"{m} m 間距不符")
        if a.previous:
            last = stations(a.previous)[-1]
            require(last[0] == start, "前後段里程未銜接")
            gap = distance(last[1], pts[0][1])
            diff = angle_diff(last[2], pts[0][2])
            print(f"接點平距 {gap:.3f} m，方向差 {diff:.2f}°，請另核對道路層級、切線和橋面")
            require(gap <= 0.2, "端點超出座標捨入容差，查明落差後再合併")
        if a.centerline:
            model(a.centerline, start, end, pts)
        print(f"結構通過：{start:g}–{end:g} m，{len(pts)} 點，缺高程 {sum(not r[3]['elevation_m'] for r in pts)} 點。仍須核對賽道。")
    except (OSError, csv.Error, ValueError) as exc:
        p.error(str(exc))


if __name__ == "__main__":
    main()
