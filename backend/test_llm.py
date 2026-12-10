from llm import ask_json

result = ask_json(
    "You reply only with JSON.",
    'Return {"greeting": "..."} with a one-line friendly greeting for an IIT Kharagpur student.',
)
print(result)
