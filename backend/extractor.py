import hashlib
import time
from datetime import date, timedelta

import requests

from llm import ask_json
from store import load_json, save_json
from timeutil import DAY_NAMES, norm_time, to_hhmm, to_min, valid_date

DEBUG = False

PROFILE = load_json("profile.json")

TYPES = ["assignment", "exam", "deadline", "meeting", "event", "competition", "social", "other"]

# Small models are shaky at judging importance, so we enforce simple rules in code.
MIN_IMPORTANCE = {"exam": 5, "assignment": 4, "deadline": 4}
MAX_IMPORTANCE = {"social": 2}


def build_calendar(today):
    """A list of the next 9 days. The AI must pick dates from this list."""
    lines = []
    for i in range(9):
        d = today + timedelta(days=i)
        if i == 0:
            label = "today"
        elif i == 1:
            label = "tomorrow"
        else:
            label = f"in {i} days"
        lines.append(f"{DAY_NAMES[d.weekday()]} {d.isoformat()} ({label})")
    return "\n".join(lines)


def build_system_prompt():
    interests = ", ".join(PROFILE.get("interests", []))
    return f"""You extract ONE commitment from ONE message received by an IIT Kharagpur student.
Reply with ONLY a JSON object with exactly these keys:
{{
  "relevant": true or false,
  "title": "short title, max 8 words",
  "type": one of assignment, exam, deadline, meeting, event, competition, social, other,
  "kind": "event" or "task",
  "date": "YYYY-MM-DD" or null,
  "time": "HH:MM" in 24-hour format, or null,
  "end": "HH:MM" in 24-hour format, or null,
  "duration_min": integer number of MINUTES (3 hours = 180),
  "importance": integer 1 to 5
}}

Rules:
- relevant = false for ads, free food, jokes, forwards, chit-chat: anything with nothing to do or attend.
- kind = "event" when the student must be somewhere at a fixed time (meeting, lecture, match, exam).
- kind = "task" when it is work to finish before a deadline (assignment, registration, form, submission).
- For an event: date and time are when it STARTS. end is the end time if the message says it. duration_min is how long it lasts.
- For a task: date and time are the DEADLINE. duration_min is how many minutes of work it needs (use the number in the message if given, otherwise estimate).
- Choose date ONLY from the calendar in the user message. 'this Friday' means the Friday in the calendar. 'in 2 days' means the date labelled 'in 2 days'.
- importance: 5 = exam or critical deadline, 4 = assignment or internship/placement deadline, 3 = useful meeting, lecture or contest, 2 = social or optional, 1 = almost irrelevant.
- The student is interested in: {interests}. Raise importance a little for things matching these interests.

Examples (the dates here are FAKE, always use the real calendar):
Message: "Lab report due this Monday 9 AM, will take about 2 hours"
Answer: {{"relevant": true, "title": "Lab report", "type": "assignment", "kind": "task", "date": "2000-01-03", "time": "09:00", "end": null, "duration_min": 120, "importance": 4}}
Message: "Robotics club orientation tomorrow 5pm-6pm in Main Building"
Answer: {{"relevant": true, "title": "Robotics club orientation", "type": "event", "kind": "event", "date": "2000-01-02", "time": "17:00", "end": "18:00", "duration_min": 60, "importance": 3}}
Message: "lol did you see that meme"
Answer: {{"relevant": false, "title": "", "type": "other", "kind": "task", "date": null, "time": null, "end": null, "duration_min": 0, "importance": 1}}
"""


def clean(raw, msg, today):
    """Check and fix what the AI said. Returns (commitment, reason)."""
    if isinstance(raw, list):
        raw = raw[0] if raw else {}
    if not isinstance(raw, dict):
        return None, "Model returned something unexpected"
    if str(raw.get("relevant")).lower() != "true":
        return None, "Not relevant (ad, chit-chat or nothing to do)"

    title = str(raw.get("title") or "").strip()[:60]
    if not title:
        return None, "No title found"

    ctype = raw.get("type") if raw.get("type") in TYPES else "other"
    kind = raw.get("kind") if raw.get("kind") in ("event", "task") else "task"
    # Obvious cases: we decide in code instead of trusting the model
    if ctype in ("exam", "meeting"):
        kind = "event"
    if ctype in ("assignment", "deadline"):
        kind = "task"

    d = raw.get("date")
    if not valid_date(d) or not (today <= date.fromisoformat(d) <= today + timedelta(days=60)):
        return None, f"Date missing or not in the next 60 days: {d}"

    start = norm_time(raw.get("time"))
    end = norm_time(raw.get("end"))

    try:
        duration = int(float(raw.get("duration_min")))
    except (TypeError, ValueError):
        duration = 60
    if duration < 10:  # model probably said hours instead of minutes
        duration *= 60
    duration = max(15, min(duration, 480))

    try:
        importance = int(float(raw.get("importance")))
    except (TypeError, ValueError):
        importance = 3
    importance = max(1, min(importance, 5))
    importance = max(importance, MIN_IMPORTANCE.get(ctype, 1))
    importance = min(importance, MAX_IMPORTANCE.get(ctype, 5))

    commitment = {
        "id": f"{msg['source']}-{msg['id']}",
        "source": msg["source"],
        "sender": msg.get("sender", ""),
        "title": title,
        "type": ctype,
        "kind": kind,
        "date": d,
        "importance": importance,
    }

    if kind == "event":
        if not start:
            return None, "Event has no start time"
        if end and to_min(end) > to_min(start):
            duration = to_min(end) - to_min(start)
        else:
            end = to_hhmm(to_min(start) + duration)
        commitment.update(start=start, end=end, due_time=None, duration_min=duration)
    else:
        commitment.update(start=None, end=None, due_time=start or "23:59", duration_min=duration)

    return commitment, "OK"


def process_message(msg, today):
    """One message in, one result out: extracted / ignored / error."""
    user_prompt = (
        f"Today is {DAY_NAMES[today.weekday()]} {today.isoformat()}.\n"
        f"Calendar (choose dates ONLY from this list):\n{build_calendar(today)}\n\n"
        f"Message source: {msg['source']}\n"
        f"Sender: {msg.get('sender', 'unknown')}\n"
        f"Message:\n{msg['text']}"
    )
    result = {"message": msg, "status": "error", "reason": "", "commitment": None}
    try:
        raw = ask_json(build_system_prompt(), user_prompt)
        if DEBUG:
            print("RAW MODEL OUTPUT:", raw)
        commitment, reason = clean(raw, msg, today)
    except requests.exceptions.ConnectionError:
        result["reason"] = "Cannot reach Ollama - is it running?"
        return result
    except Exception as e:
        result["reason"] = f"Extraction failed: {e}"[:200]
        return result

    if commitment:
        result.update(status="extracted", reason="OK", commitment=commitment)
    else:
        result.update(status="ignored", reason=reason)
    return result


def extract_all(messages, today, use_cache=True):
    """Run process_message on every message. Results are cached so the AI only runs once per day."""
    cache = load_json("cache.json", {})
    cache = {k: v for k, v in cache.items() if k.startswith(today.isoformat())}  # drop old days

    results = []
    for msg in messages:
        digest = hashlib.md5(msg["text"].encode("utf-8")).hexdigest()[:8]
        key = f"{today.isoformat()}|{msg['source']}-{msg['id']}|{digest}"
        if use_cache and key in cache:
            results.append(cache[key])
            continue
        started = time.time()
        res = process_message(msg, today)
        print(f"  [{msg['source']}-{msg['id']}] {res['status']} in {time.time() - started:.1f}s")
        if res["status"] != "error":
            cache[key] = res
        results.append(res)

    save_json("cache.json", cache)
    return results


def extract_from_text(text, today, source="manual"):
    """Used by the 'Add' screen: the student types a sentence, the AI turns it into a commitment."""
    msg = {"id": int(time.time() * 1000), "source": source, "sender": "You", "text": text}
    return process_message(msg, today)