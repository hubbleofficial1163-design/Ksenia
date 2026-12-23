import json, os, re, glob

with open("data.json", encoding="utf-8") as f:
    d = json.load(f)

# соберём все реальные файлы в video_files и round_video_messages
real = {}
for folder in ("video_files", "round_video_messages"):
    if os.path.isdir(folder):
        for name in os.listdir(folder):
            full = os.path.join(folder, name).replace("\\", "/")
            real[full] = True
            real[name] = full  # по имени без папки

def find(src):
    if not src:
        return src
    if os.path.exists(src):
        return src

    folder = os.path.dirname(src).replace("\\", "/")
    base = os.path.basename(src)
    stem, ext = os.path.splitext(base)

    # варианты имён
    cands = []
    # 1) stem + _compross + .mp4
    cands.append(f"{folder}/{stem}_compross.mp4")
    # 2) stem + .mp4 (если было .MOV)
    cands.append(f"{folder}/{stem}.mp4")
    # 3) stem + _compross + .MP4
    cands.append(f"{folder}/{stem}_compross.MP4")
    # 4) stem с заменой .MOV/.MP4 на .mp4
    for e in (".MOV", ".MP4", ".mov", ".mp4"):
        if base.endswith(e):
            cands.append(f"{folder}/{base[:-len(e)]}_compross.mp4")
            cands.append(f"{folder}/{base[:-len(e)]}.mp4")
    # 5) реальные имена, начинающиеся с stem (без учёта расширения)
    for name in os.listdir(folder) if os.path.isdir(folder) else []:
        if name.startswith(stem) and name.lower().endswith((".mp4", ".mov")):
            cands.append(f"{folder}/{name}")

    for c in cands:
        if os.path.exists(c):
            return c
    return src

fixed = 0
for m in d["messages"]:
    for md in m.get("media", []):
        if md.get("type") in ("video", "round") and md.get("src"):
            new = find(md["src"])
            if new != md["src"]:
                md["src"] = new
                fixed += 1

with open("data.json", "w", encoding="utf-8") as f:
    json.dump(d, f, ensure_ascii=False, separators=(",", ":"))

print("fixed:", fixed)