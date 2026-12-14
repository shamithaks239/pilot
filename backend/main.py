import hashlib
import threading
from datetime import date, datetime
from typing import Optional

from fastapi import FastAPI, HTTPException, Query
from pydantic import BaseModel

import extractor
from llm import ask_text
from scheduler import build_plan
from store import load_json

app = FastAPI(title="KGP Secretary")

# The server's memory (it resets when the server restarts)
STATE = {
    "extracted": [],   # commitments the AI found in messages
    "manual": [],      # commitments the student typed in the app
    "inbox": None,     # last extraction results, for the Inbox screen
    "synced": False,
}
SYNC_LOCK = threading.Lock()
EXPLAIN_CACHE = {}


# ---------- helpers ----------

def all_commitments():
    return STATE["extracted"] + STATE["manual"]


def parse_date(value):
    if not value:
        return date.today()
    try:
        return date.fromisoformat(value)
    except ValueError:
        raise HTTPException(status_code=400, detail="date must look like 2026-12-11")


def make_plan(plan_date, from_now=False):
    from_min = None
    if from_now and plan_date == date.today():
        now = datetime.now()
        from_min = now.hour * 60 + now.minute
    return build_plan(
        plan_date,
        all_commitments(),
        load_json("timetable.json", []),
        load_json("profile.json", {}),
        from_min,
    )


def plan_diff(before, after):
    """What changed between two plans of the same day."""
    b = {(x["title"], x["start"], x["end"]) for x in before["blocks"]}
    a = {(x["title"], x["start"], x["end"]) for x in after["blocks"]}
    return {
        "added": [f"{s}-{e}  {t}" for (t, s, e) in sorted(a - b, key=lambda k: k[1])],
        "removed": [f"{s}-{e}  {t}" for (t, s, e) in sorted(b - a, key=lambda k: k[1])],
    }


def inbox_payload():
    results = STATE["inbox"]
    if results is None:
        messages = load_json("sources.json", [])
        results = [
            {"message": m, "status": "pending", "reason": "Not synced yet", "commitment": None}
            for m in messages
        ]
    count = lambda s: sum(1 for r in results if r["status"] == s)
    return {
        "synced": STATE["synced"],
        "items": results,
        "summary": {
            "messages": len(results),
            "extracted": count("extracted"),
            "ignored": count("ignored"),
            "errors": count("error"),
        },
    }


def plan_facts(plan):
    """The facts we hand to the AI. It may only talk about these."""
    s = plan["stats"]
    lines = [
        f"Day: {plan['weekday']} {plan['date']}",
        f"Classes: {s['classes']}, events: {s['events']}, focused work: {s['work_minutes']} minutes",
    ]
    for b in plan["blocks"]:
        if b["kind"] in ("work", "event"):
            lines.append(f"{b['kind']}: {b['start']}-{b['end']} {b['title']} ({b['note']})")
    for c in plan["conflicts"]:
        lines.append(f"Dropped because of a clash: {c['title']} ({c['reason']})")
    for u in plan["unscheduled"]:
        lines.append(f"Not enough time for: {u['title']} ({u['minutes_left']} min left)")
    return "\n".join(lines)


def fallback_text(plan):
    """Used if the AI is slow or down, so the app never shows an empty box."""
    s = plan["stats"]
    text = f"{s['classes']} classes, {s['events']} events and {s['work_minutes']} minutes of focused work are planned."
    if s["clashes"]:
        text += f" {s['clashes']} item(s) clash with something more important."
    if s["unscheduled"]:
        text += f" {s['unscheduled']} task(s) did not fully fit, so consider moving something."
    return text


# ---------- endpoints ----------

class NewItem(BaseModel):
    text: str


@app.get("/api/health")
def health():
    return {"status": "ok", "synced": STATE["synced"], "commitments": len(all_commitments())}


@app.post("/api/sync")
def sync():
    with SYNC_LOCK:
        messages = load_json("sources.json", [])
        results = extractor.extract_all(messages, date.today())
        if results and all(r["status"] == "error" for r in results):
            raise HTTPException(status_code=503, detail=results[0]["reason"])
        STATE["inbox"] = results
        STATE["extracted"] = [r["commitment"] for r in results if r["commitment"]]
        STATE["synced"] = True
    return inbox_payload()


@app.get("/api/inbox")
def inbox():
    return inbox_payload()


@app.get("/api/commitments")
def list_commitments():
    return {"items": all_commitments()}


@app.post("/api/commitments")
def add_commitment(item: NewItem):
    text = item.text.strip()
    if len(text) < 5:
        raise HTTPException(status_code=400, detail="Type a bit more, e.g. 'Quiz tomorrow 10 AM for 1 hour'")

    res = extractor.extract_from_text(text, date.today())
    if res["status"] != "extracted":
        raise HTTPException(status_code=422, detail=f"Could not understand that: {res['reason']}")

    c = res["commitment"]
    # Events change the plan of their own day. Tasks change today (work starts today).
    plan_date = date.fromisoformat(c["date"]) if c["kind"] == "event" else date.today()

    before = make_plan(plan_date)
    STATE["manual"].append(c)
    after = make_plan(plan_date)

    return {
        "added": c,
        "plan_date": plan_date.isoformat(),
        "diff": plan_diff(before, after),
        "plan": after,
    }


@app.delete("/api/commitments/{cid}")
def delete_commitment(cid: str):
    count_before = len(STATE["manual"])
    STATE["manual"] = [c for c in STATE["manual"] if c["id"] != cid]
    if len(STATE["manual"]) == count_before:
        raise HTTPException(status_code=404, detail="Only items you added yourself can be removed")
    return {"deleted": cid}


@app.post("/api/reset")
def reset():
    STATE["manual"] = []
    return {"status": "items you added were cleared"}


@app.get("/api/plan")
def get_plan(date_str: Optional[str] = Query(None, alias="date"), from_now: bool = False):
    return make_plan(parse_date(date_str), from_now)


@app.get("/api/plan/explain")
def explain_plan(date_str: Optional[str] = Query(None, alias="date")):
    plan = make_plan(parse_date(date_str))
    facts = plan_facts(plan)
    key = hashlib.md5(facts.encode("utf-8")).hexdigest()
    if key in EXPLAIN_CACHE:
        return {"text": EXPLAIN_CACHE[key], "ai": True}

    system = (
        "You are a friendly personal secretary for an IIT Kharagpur student. "
        "Write 2 or 3 short sentences about the day using ONLY the facts given. "
        "Mention the most important thing first. Do not invent tasks or times. No lists."
    )
    try:
        text = ask_text(system, facts)
        ai = True
    except Exception:
        text = fallback_text(plan)
        ai = False
    EXPLAIN_CACHE[key] = text
    return {"text": text, "ai": ai}

def _warm_up():
    try:
        sync()
    except Exception as e:
        print("Auto-sync skipped:", e)
    try:
        ask_text("Reply with the single word OK.", "OK")
        print("Model warmed up")
    except Exception as e:
        print("Warm-up skipped:", e)


@app.on_event("startup")
def startup():
    threading.Thread(target=_warm_up, daemon=True).start()