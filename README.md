# Pilot

An AI personal assistant for IIT Kharagpur students. It reads scattered messages
(Gmail, WhatsApp, LinkedIn), understands the commitments inside them, merges them
with the timetable and builds a personalised daily plan that re-adjusts when
something new comes up.

This is a 2-day proof of concept. The AI and the planner are real. The message
sources are simulated (see "What is real").

## How it works

```
sources.json (mock Gmail / WhatsApp / LinkedIn)
        |
        v
  Local LLM (Ollama, qwen2.5:3b)  -> reads one message -> raw JSON
        |
        v
  Validation layer (Python)       -> fixes times, checks dates, sets importance rules
        |
        v
  Scheduler (Python algorithm)    -> classes + events + deadlines + free gaps -> day plan
        |
        v
  FastAPI  <---- HTTP ---->  React Native app (Expo)  [Today | Inbox | Add]
```

Design decisions:
- The LLM only reads text. A plain algorithm builds the schedule, because small
  models double-book. The result is predictable and explainable.
- Model output is never trusted: dates, times, durations and importance are all
  validated or corrected in code.
- The model runs locally through Ollama, so student messages never leave the machine.
- Extraction results are cached, so the slow AI step runs once per day.

## Run it

Requirements: Python 3.12+, Node.js LTS, Ollama, Expo Go on an Android phone.

```
# 1. AI model
ollama pull qwen2.5:3b

# 2. Backend
cd backend
python -m venv venv
venv\Scripts\activate
pip install -r requirements.txt
uvicorn main:app --reload --host 0.0.0.0 --port 8000

# 3. App (new terminal)
cd mobile
npm install
# put your laptop's IPv4 address in mobile/config.js
npx expo start
```
Scan the QR code with Expo Go. Phone and laptop must be on the same network.

## What is real and what is simulated

| Real | Simulated |
|---|---|
| LLM extraction from messy text | Gmail / WhatsApp / LinkedIn messages (`backend/data/sources.json`) |
| Validation and importance rules | Timetable (`backend/data/timetable.json`) |
| Clash resolution and priority scheduling | |
| Live re-planning and diff | |
| Native Android UI (React Native) | |

## Not built yet
Real Gmail (OAuth), Google Calendar sync, WhatsApp/LinkedIn capture, push
notifications, a database, accounts, learning from completed tasks, travel time.