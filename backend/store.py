import json
from pathlib import Path

DATA = Path(__file__).resolve().parent / "data"


def load_json(name, default=None):
    path = DATA / name
    if not path.exists():
        return default
    with open(path, encoding="utf-8") as f:
        return json.load(f)


def save_json(name, obj):
    with open(DATA / name, "w", encoding="utf-8") as f:
        json.dump(obj, f, indent=2, ensure_ascii=False)