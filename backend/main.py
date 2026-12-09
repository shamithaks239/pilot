from fastapi import FastAPI

app = FastAPI(title="KGP Secretary")


@app.get("/api/health")
def health():
    return {"status": "ok"}