from datetime import date

import extractor
from store import load_json

extractor.DEBUG = True  # prints what the AI really answered

messages = load_json("sources.json")
print("Today:", date.today())
results = extractor.extract_all(messages, date.today(), use_cache=True)

for r in results:
    m = r["message"]
    print("-" * 60)
    print(f"[{m['source']}] {m['text'][:70]!r}")
    print("  status:", r["status"], "|", r["reason"])
    if r["commitment"]:
        print("  ->", r["commitment"])