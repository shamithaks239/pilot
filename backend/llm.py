import json
import requests

OLLAMA_URL = "http://localhost:11434/api/chat"
MODEL = "qwen2.5-coder:3b"


def _chat(system_prompt, user_prompt, as_json):
    payload = {
        "model": MODEL,
        "stream": False,
        "keep_alive": "20m",
        "options": {"temperature": 0.1},
        "messages": [
            {"role": "system", "content": system_prompt},
            {"role": "user", "content": user_prompt},
        ],
    }
    if as_json:
        payload["format"] = "json"

    r = requests.post(OLLAMA_URL, json=payload, timeout=180)
    r.raise_for_status()
    return r.json()["message"]["content"]


def ask_json(system_prompt, user_prompt):
    text = _chat(system_prompt, user_prompt, as_json=True)
    try:
        return json.loads(text)
    except json.JSONDecodeError:
        raise ValueError("Model did not return valid JSON: " + text)


def ask_text(system_prompt, user_prompt):
    return _chat(system_prompt, user_prompt, as_json=False).strip()