"""Download small OSM extracts around featured gardens and save static map data."""
import datetime
import json
import math
import re
import time
import urllib.request
import xml.etree.ElementTree as ET
from pathlib import Path

GARDENS = [
    ("Biergarten am Viktualienmarkt", 48.1352755, 11.5764257),
    ("Hofbräukeller", 48.1345189, 11.5948857),
    ("Augustiner-Keller", 48.1435031, 11.5515657),
    ("Biergarten am Chinesischen Turm", 48.1524402, 11.5923606),
    ("Seehaus", 48.1602815, 11.5979418),
    ("Königlicher Hirschgarten", 48.1494400, 11.5110544),
]


def height(tags):
    match = re.match(r"^\s*(\d+(?:[.,]\d+)?)\s*(?:m|metres?|meters?)?\s*$", tags.get("height", ""), re.I)
    if match:
        return max(2, min(80, float(match[1].replace(",", "."))))
    levels = re.match(r"^\s*(\d+(?:\.\d+)?)", tags.get("building:levels", ""))
    return max(3, min(80, float(levels[1]) * 3 + 2)) if levels else 12


def main():
    scenes = []
    for name, lat, lon in GARDENS:
        box = f"{lon - .0042},{lat - .0032},{lon + .0042},{lat + .0032}"
        url = "https://api.openstreetmap.org/api/0.6/map?bbox=" + box
        print("Fetching", name, flush=True)
        request = urllib.request.Request(url, headers={"User-Agent": "SonnenplatzGPT/1.0 (static Munich beer garden map)"})
        root = ET.fromstring(urllib.request.urlopen(request, timeout=90).read())
        nodes = {n.get("id"): (float(n.get("lat")), float(n.get("lon"))) for n in root.findall("node")}
        scale_x = 111320 * math.cos(math.radians(lat))

        def xy(point):
            return [round((point[1] - lon) * scale_x, 1), round((lat - point[0]) * 111320, 1)]

        buildings, land, roads, trees = [], [], [], []
        for node in root.findall("node"):
            tags = {t.get("k"): t.get("v") for t in node.findall("tag")}
            if tags.get("natural") == "tree":
                trees.append(xy(nodes[node.get("id")]))

        for way in root.findall("way"):
            tags = {t.get("k"): t.get("v") for t in way.findall("tag")}
            points = [xy(nodes[ref.get("ref")]) for ref in way.findall("nd") if ref.get("ref") in nodes]
            if len(points) < 2:
                continue
            if "building" in tags and tags["building"] != "no" and len(points) >= 4:
                buildings.append([points[:-1] if points[0] == points[-1] else points, round(height(tags), 1)])
            elif tags.get("natural") == "water" or tags.get("waterway") == "riverbank":
                land.append([points, "water"])
            elif tags.get("leisure") in ("park", "garden", "playground") or tags.get("landuse") in ("grass", "forest", "meadow"):
                land.append([points, "green"])
            elif tags.get("amenity") == "biergarten" and len(points) >= 4:
                land.append([points, "garden"])
            if "highway" in tags and tags["highway"] not in ("footway", "path", "steps", "cycleway", "service", "track"):
                roads.append([points, 8 if tags["highway"] in ("primary", "secondary") else 5])
            elif tags.get("highway") in ("footway", "path", "cycleway"):
                roads.append([points, 2])

        scenes.append({"name": name, "lat": lat, "lon": lon, "buildings": buildings, "land": land, "roads": roads, "trees": trees})
        print(f"  {len(buildings)} buildings, {len(land)} land areas, {len(roads)} ways, {len(trees)} trees", flush=True)
        time.sleep(1)

    output = {"source": "© OpenStreetMap contributors (ODbL)", "fetched": datetime.date.today().isoformat(), "scenes": scenes}
    Path(__file__).resolve().parent.parent.joinpath("public/munich.json").write_text(json.dumps(output, separators=(",", ":")))


if __name__ == "__main__":
    main()
