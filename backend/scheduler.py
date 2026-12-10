import math
from datetime import date

from timeutil import DAY_ABBR, to_hhmm, to_min

MIN_CHUNK = 30          # no work block shorter than this (unless the task itself is shorter)
MAX_HORIZON_DAYS = 14   # ignore deadlines further away than this


def overlaps(a, b):
    """True if two time ranges share any time."""
    return a["start"] < b["end"] and b["start"] < a["end"]


def collect_fixed_items(plan_date, commitments, timetable, profile):
    """Everything that has a fixed time on this day: classes, events, meals."""
    items = []
    day = DAY_ABBR[plan_date.weekday()]

    for c in timetable:
        if c["day"] == day:
            items.append({
                "start": to_min(c["start"]), "end": to_min(c["end"]),
                "title": c["title"], "kind": "class",
                "priority": 1000, "note": c.get("venue", ""),
            })

    for c in commitments:
        if c["kind"] == "event" and c["date"] == plan_date.isoformat():
            items.append({
                "start": to_min(c["start"]), "end": to_min(c["end"]),
                "title": c["title"], "kind": "event",
                "priority": 2000 if c["importance"] >= 5 else c["importance"] * 10,
                "note": f"via {c['source']}", "importance": c["importance"], "ref": c["id"],
            })

    for m in profile.get("meals", []):
        items.append({
            "start": to_min(m["start"]), "end": to_min(m["end"]),
            "title": m["title"], "kind": "meal", "priority": 5, "note": "",
        })
    return items


def resolve_clashes(items):
    """Highest priority first. If something overlaps a block already placed, it is dropped."""
    placed, dropped = [], []
    for item in sorted(items, key=lambda x: -x["priority"]):
        clash = None
        for p in placed:
            if overlaps(item, p):
                clash = p
                break
        if clash is None:
            placed.append(item)
        else:
            dropped.append({
                "title": item["title"],
                "kind": item["kind"],
                "reason": f"Clashes with {clash['title']} ({to_hhmm(clash['start'])}-{to_hhmm(clash['end'])})",
                "ref": item.get("ref"),
            })
    return placed, dropped


def find_free_slots(window_start, window_end, placed):
    """The gaps between the placed blocks, inside the waking window."""
    slots = []
    cursor = window_start
    for p in sorted(placed, key=lambda x: x["start"]):
        if p["start"] > cursor:
            slots.append((cursor, p["start"]))
        cursor = max(cursor, p["end"])
    if cursor < window_end:
        slots.append((cursor, window_end))
    return slots


def tasks_for_day(plan_date, commitments):
    """For each task: how many minutes to work on it today, and how urgent it is."""
    tasks = []
    for c in commitments:
        if c["kind"] != "task":
            continue
        due = date.fromisoformat(c["date"])
        days_left = (due - plan_date).days
        if days_left < 0 or days_left > MAX_HORIZON_DAYS:
            continue

        total = c["duration_min"]
        if days_left == 0:
            share = total
        else:
            share = math.ceil(total / (days_left + 1) / 15) * 15   # round up to 15 min
            share = max(share, min(total, MIN_CHUNK))
        share = min(share, total)

        urgency = 5 / (days_left + 1)
        tasks.append({
            "c": c, "due": due, "days_left": days_left,
            "share": share, "score": round(c["importance"] + urgency, 2),
        })
    tasks.sort(key=lambda t: -t["score"])
    return tasks


def place_work(slots, minutes, max_block, break_min, min_chunk, limit=None):
    """Take `minutes` of work out of the free slots (the list is changed in place).
    Returns (chunks, minutes_that_did_not_fit)."""
    chunks = []
    remaining = minutes
    i = 0
    while remaining > 0 and i < len(slots):
        start, end = slots[i]
        usable_end = min(end, limit) if limit is not None else end
        room = usable_end - start
        if room < min(min_chunk, remaining):
            i += 1
            continue

        length = min(remaining, room, max_block)
        chunks.append((start, start + length))
        remaining -= length

        new_start = start + length + break_min
        if end - new_start >= 15:
            slots[i] = (new_start, end)   # keep what is left of this gap
        else:
            slots.pop(i)                  # gap used up; next gap is now at index i
    return chunks, remaining


def build_plan(plan_date, commitments, timetable, profile, from_min=None):
    window_start = to_min(profile["day_start"])
    window_end = to_min(profile["day_end"])
    if from_min is not None:
        window_start = max(window_start, from_min)

    # 1 + 2: fixed things, and who wins a clash
    items = collect_fixed_items(plan_date, commitments, timetable, profile)
    placed, dropped = resolve_clashes(items)

    # 3: free gaps
    slots = [s for s in find_free_slots(window_start, window_end, placed) if s[1] - s[0] >= 15]
    free_before = [f"{to_hhmm(s)}-{to_hhmm(e)}" for s, e in slots]

    blocks = []
    for p in placed:
        if from_min is not None and p["end"] <= from_min:
            continue
        blocks.append({
            "start": to_hhmm(p["start"]), "end": to_hhmm(p["end"]),
            "title": p["title"], "kind": p["kind"], "note": p.get("note", ""),
            "importance": p.get("importance"), "ref": p.get("ref"),
        })

    # 4 + 5: work blocks, most urgent first
    unscheduled = []
    for t in tasks_for_day(plan_date, commitments):
        c = t["c"]
        limit = to_min(c["due_time"]) if t["days_left"] == 0 else None
        chunks, left = place_work(
            slots, t["share"],
            profile.get("study_block_max_min", 90), profile.get("break_min", 10),
            MIN_CHUNK, limit,
        )

        due_word = "today" if t["days_left"] == 0 else DAY_ABBR[t["due"].weekday()]
        for n, (s, e) in enumerate(chunks, start=1):
            part = f" (part {n}/{len(chunks)})" if len(chunks) > 1 else ""
            blocks.append({
                "start": to_hhmm(s), "end": to_hhmm(e),
                "title": f"Work: {c['title']}{part}", "kind": "work",
                "note": f"Due {due_word} {c['due_time']} | priority {t['score']}",
                "importance": c["importance"], "ref": c["id"],
            })
        if left > 0:
            unscheduled.append({
                "title": c["title"], "minutes_left": left, "ref": c["id"],
                "reason": "No free time left before the deadline" if limit else "No free time left today",
            })

    blocks.sort(key=lambda b: b["start"])
    stats = {
        "classes": sum(1 for b in blocks if b["kind"] == "class"),
        "events": sum(1 for b in blocks if b["kind"] == "event"),
        "work_minutes": sum(to_min(b["end"]) - to_min(b["start"]) for b in blocks if b["kind"] == "work"),
        "clashes": len(dropped),
        "unscheduled": len(unscheduled),
    }
    return {
        "date": plan_date.isoformat(),
        "weekday": DAY_ABBR[plan_date.weekday()],
        "blocks": blocks,
        "conflicts": dropped,
        "unscheduled": unscheduled,
        "free_slots_before_work": free_before,
        "stats": stats,
    }