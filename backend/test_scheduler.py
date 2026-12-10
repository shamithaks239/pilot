from datetime import date, timedelta

from extractor import extract_all
from scheduler import build_plan
from store import load_json


def show(plan):
    print(f"\n=== {plan['weekday']} {plan['date']} ===")
    for b in plan["blocks"]:
        note = f"  | {b['note']}" if b["note"] else ""
        print(f"{b['start']}-{b['end']}  [{b['kind'].upper():5}] {b['title']}{note}")
    for c in plan["conflicts"]:
        print("  CLASH:", c["title"], "->", c["reason"])
    for u in plan["unscheduled"]:
        print("  NO TIME:", u["title"], f"({u['minutes_left']} min left)", u["reason"])
    print("  free slots before work:", plan["free_slots_before_work"])
    print("  stats:", plan["stats"])


today = date.today()
tomorrow = today + timedelta(days=1)
profile = load_json("profile.json")
timetable = load_json("timetable.json")
messages = load_json("sources.json")

results = extract_all(messages, today)  # uses the cache from Part 3 if it exists
commitments = [r["commitment"] for r in results if r["commitment"]]
print("Commitments found:", len(commitments))

show(build_plan(today, commitments, timetable, profile))
show(build_plan(tomorrow, commitments, timetable, profile))

# --- Live re-plan demo: a surprise important event appears tomorrow ---
commitments.append({
    "id": "manual-test", "source": "manual", "sender": "You",
    "title": "Surprise Quiz - Engineering Economics", "type": "exam", "kind": "event",
    "date": tomorrow.isoformat(), "start": "14:00", "end": "15:00",
    "due_time": None, "duration_min": 60, "importance": 5,
})
print("\n######## AFTER ADDING A SURPRISE QUIZ TOMORROW 14:00 ########")
show(build_plan(tomorrow, commitments, timetable, profile))