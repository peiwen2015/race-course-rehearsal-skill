#!/usr/bin/env python3
"""Sample a continuous GPX at race distances. Python 3.9+, standard library."""

import argparse
from bisect import bisect_left
import csv
from math import asin, atan2, cos, degrees, isfinite, radians, sin, sqrt
from pathlib import Path
import xml.etree.ElementTree as ET


def number(value):
    x = float(value)
    if not isfinite(x):
        raise ValueError(f"非有限數值 {value!r}")
    return x


def delta_lon(a, b):
    delta = b - a
    return delta if abs(delta) <= 180 else (delta + 180) % 360 - 180


def distance(a, b):
    phi, psi = radians(a[0]), radians(b[0])
    dl = radians(delta_lon(a[1], b[1]))
    h = sin((psi - phi) / 2) ** 2 + cos(phi) * cos(psi) * sin(dl / 2) ** 2
    return 2 * 6371008.8 * asin(sqrt(min(1, h)))


def bearing(a, b):
    phi, psi = radians(a[0]), radians(b[0])
    dl = radians(delta_lon(a[1], b[1]))
    y = sin(dl) * cos(psi)
    x = cos(phi) * sin(psi) - sin(phi) * cos(psi) * cos(dl)
    return round(degrees(atan2(y, x)), 2) % 360


def read_gpx(path):
    root = ET.parse(path).getroot()
    if root.tag.split("}")[-1] != "gpx":
        raise ValueError("需要 GPX 檔")
    segments = root.findall("{*}trk/{*}trkseg")
    tag = "{*}trkpt" if segments else "{*}rtept"
    points, distances = [], []
    for segment in segments or root.findall("{*}rte"):
        for i, node in enumerate(segment.findall(tag)):
            lat, lon = number(node.get("lat", "")), number(node.get("lon", ""))
            if abs(lat) > 90 or abs(lon) > 180:
                raise ValueError(f"經緯度超界 {lat}, {lon}")
            alt = node.findtext("{*}ele", "").strip()
            p = (lat, lon, number(alt) if alt else None)
            gap = distance(points[-1], p) if points else 0
            if points and gap < 0.001:
                if points[-1][2] is None:
                    points[-1] = p
                continue
            if points and i == 0:
                raise ValueError(f"不同 GPX 段相隔 {gap:.3f} m，請核對後分段處理")
            distances.append(distances[-1] + gap if points else 0)
            points.append(p)
    if len(points) < 2:
        raise ValueError("至少需要兩個相異的軌跡點或路線點")
    return points, distances


def sample(points, distances, stations):
    missing = [d for d, p in zip(distances, points) if p[2] is None]

    def at(d):
        j = bisect_left(distances, d)
        if distances[j] == d:
            return points[j]
        a, b = points[j - 1], points[j]
        t = (d - distances[j - 1]) / (distances[j] - distances[j - 1])
        lat = a[0] + t * (b[0] - a[0])
        lon = (a[1] + t * delta_lon(a[1], b[1]) + 180) % 360 - 180
        alt = None if None in (a[2], b[2]) else a[2] + t * (b[2] - a[2])
        return lat, lon, alt

    start, end = distances[0], distances[-1]
    for d in stations:
        p = at(d)
        ahead = at(min(d + 5, end))
        if d == end or distance(p, ahead) < 0.001:
            angle = bearing(at(max(start, d - 5)), p)
        else:
            angle = bearing(p, ahead)
        lo, hi = max(start, d - 200), min(end, d + 200)
        left, right = at(lo)[2], at(hi)[2]
        k = bisect_left(missing, lo)
        grade = ""
        if None not in (left, right) and (k == len(missing) or missing[k] > hi):
            grade = f"{100 * (right - left) / (hi - lo):.2f}"
        yield (f"{d:.15g}", f"{p[0]:.8f}", f"{p[1]:.8f}", f"{angle:.2f}",
               "" if p[2] is None else f"{p[2]:.2f}", grade)


def main():
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("gpx", type=Path)
    cli.add_argument("--out", required=True, type=Path, help="新建 CSV，拒絕覆寫")
    cli.add_argument("--offset-m", type=number, default=0, help="GPX 起點的全賽道里程")
    cli.add_argument("--start-m", type=number, help="全賽道里程，預設 GPX 起點")
    cli.add_argument("--end-m", type=number, help="全賽道里程，預設 GPX 終點")
    cli.add_argument("--step-m", type=number, default=50)
    cli.add_argument("--course-length-m", type=number, help="僅限核對過的全程 GPX，按比例校正")
    args = cli.parse_args()
    try:
        points, dist = read_gpx(args.gpx)
        offset, length, step = args.offset_m, args.course_length_m, args.step_m
        raw = dist[-1]
        if length is not None:
            if offset != 0 or length <= 0:
                cli.error("全程校正需 offset 為 0 且全長為正值")
            dist = [d / raw * length for d in dist]
        else:
            dist = [offset + d for d in dist]
        start = offset if args.start_m is None else args.start_m
        end = dist[-1] if args.end_m is None else args.end_m
        # Absorb sub-micrometre rounding error only. Never extend a short track.
        if 0 < end - dist[-1] < 1e-7 and start < dist[-1]:
            dist[-1] = end
        if not 0 <= offset <= start < end <= dist[-1] or step <= 0:
            cli.error(f"步距須為正值，起訖須遞增且介於 {offset:g} 至 {dist[-1]:.9f} m")
        if (end - start) / step > 1_000_000:
            cli.error("取樣超過一百萬段，請調整範圍或步距")
        stations = [start + i * step for i in range(int((end - start) / step) + 1)]
        if len(stations) > 1 and end - stations[-1] < 1e-8:
            stations.pop()
        stations.append(end)
        with args.out.open("x", encoding="utf-8", newline="") as stream:
            writer = csv.writer(stream)
            writer.writerow(("distance_m", "lat", "lon", "heading_deg", "elevation_m", "grade_pct"))
            writer.writerows(sample(points, dist, stations))
        print(f"GPX 水平長 {raw:.3f} m，里程比例 {(dist[-1]-offset)/raw:.9f}，輸出 {len(stations)} 點")
    except (OSError, ValueError, ET.ParseError) as exc:
        cli.error(str(exc))


if __name__ == "__main__":
    main()
