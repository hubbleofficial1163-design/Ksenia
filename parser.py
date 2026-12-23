#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
messages*.html -> data.json
Склейка альбомов: соседние joined-сообщения, разница во времени <= 2 сек.
"""
import json, re, glob
from datetime import datetime
from bs4 import BeautifulSoup


def parse_date(s):
    m = re.match(r"(\d{2}\.\d{2}\.\d{4}) (\d{2}:\d{2}:\d{2})", s or "")
    if not m:
        return None
    return datetime.strptime(m.group(1) + " " + m.group(2), "%d.%m.%Y %H:%M:%S")


def text_of(el):
    if el is None:
        return ""
    for sp in el.select(".spoiler"):
        sp.replace_with(sp.get_text())
    return el.get_text("\n", strip=True).strip()


def parse_file(path):
    with open(path, encoding="utf-8") as f:
        soup = BeautifulSoup(f, "html.parser")

    out = []
    for div in soup.select("div.message.default"):
        mid = div.get("id", "").replace("message", "")
        date_el = div.select_one(".date.details")
        dt = parse_date(date_el.get("title")) if date_el else None
        if not dt:
            continue

        fwd = div.select_one(".forwarded")
        author = None
        if fwd:
            fn = fwd.select_one(".from_name")
            if fn:
                author = fn.get_text(" ", strip=True).split("  ")[0].strip()

        media = []
        for a in div.select("a.photo_wrap"):
            img = a.select_one("img.photo")
            media.append({"type": "photo", "src": a.get("href", ""),
                          "thumb": img.get("src") if img else a.get("href", "")})
        for a in div.select("a.video_file_wrap"):
            img = a.select_one("img.video_file")
            dur = a.select_one(".video_duration")
            media.append({"type": "video", "src": a.get("href", ""),
                          "thumb": img.get("src") if img else "",
                          "duration": dur.get_text(strip=True) if dur else ""})
        for a in div.select("a.media_video"):
            img = a.select_one("img.thumb")
            dur = a.select_one(".status.details")
            media.append({"type": "round", "src": a.get("href", ""),
                          "thumb": img.get("src") if img else "",
                          "duration": dur.get_text(strip=True) if dur else ""})
        for a in div.select("a.media_voice_message"):
            dur = a.select_one(".status.details")
            media.append({"type": "voice", "src": a.get("href", ""),
                          "duration": dur.get_text(strip=True) if dur else ""})
        for a in div.select("a.sticker_wrap"):
            img = a.select_one("img.sticker")
            media.append({"type": "sticker", "src": a.get("href", ""),
                          "thumb": img.get("src") if img else a.get("href", "")})

        text_el = div.select_one(".body > .text") or div.select_one(".forwarded .text")
        text = text_of(text_el)

        reactions = []
        for r in div.select(".reactions .reaction"):
            em = r.select_one(".emoji")
            cnt = r.select_one(".count")
            if em and cnt:
                reactions.append({"emoji": em.get_text(strip=True),
                                  "count": int(cnt.get_text(strip=True))})

        out.append({
            "id": mid,
            "dt": dt,
            "ts": dt.isoformat(),
            "author": author,
            "text": text,
            "media": media,
            "reactions": reactions,
            "joined": "joined" in div.get("class", []),
        })
    return out


def group_albums(msgs):
    """Склейка: соседние сообщения, где второе имеет joined и разница <= 2 сек."""
    res = []
    for m in msgs:
        if (res and m["joined"] and m["media"] and res[-1]["media"]
                and abs((m["dt"] - res[-1]["dt"]).total_seconds()) <= 2):
            res[-1]["media"].extend(m["media"])
            if m["text"]:
                res[-1]["text"] = (res[-1]["text"] + "\n" + m["text"]).strip()
            for r in m["reactions"]:
                for x in res[-1]["reactions"]:
                    if x["emoji"] == r["emoji"]:
                        x["count"] += r["count"]
                        break
                else:
                    res[-1]["reactions"].append(r)
            continue
        res.append(m)
    return res


def main():
    files = sorted(glob.glob("messages*.html"))
    if not files:
        print("messages*.html не найдены")
        return

    all_msgs, seen = [], set()
    for f in files:
        print("parsing", f)
        for m in parse_file(f):
            if m["id"] in seen:
                continue
            seen.add(m["id"])
            all_msgs.append(m)

    all_msgs.sort(key=lambda x: x["dt"])
    posts = group_albums(all_msgs)

    # убрать служебное поле
    for p in posts:
        p.pop("dt", None)
        p.pop("joined", None)

    stats = {"photo": 0, "video": 0, "round": 0, "voice": 0, "sticker": 0}
    for p in posts:
        for md in p["media"]:
            stats[md["type"]] = stats.get(md["type"], 0) + 1

    out = {
        "chat_name": "Ksenifiiil",
        "generated": datetime.now().isoformat(),
        "stats": {
            "photos": stats["photo"],
            "videos": stats["video"] + stats["round"],
            "voices": stats["voice"],
            "stickers": stats["sticker"],
            "posts": len(posts),
            "first": posts[0]["ts"] if posts else None,
            "last": posts[-1]["ts"] if posts else None,
        },
        "messages": posts,
    }
    with open("data.json", "w", encoding="utf-8") as f:
        json.dump(out, f, ensure_ascii=False, separators=(",", ":"))
    print(f"OK: {len(posts)} posts -> data.json")
    print("stats:", out["stats"])
    # диагностика: сколько постов с альбомами
    albums = sum(1 for p in posts if len(p["media"]) > 1)
    print(f"albums (2+ media): {albums}")


if __name__ == "__main__":
    main()