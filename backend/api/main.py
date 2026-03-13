import os
from dotenv import load_dotenv 
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from api.routes import meetings, health, auth, recall
from api.ws import transcript
from api.routes import recall_audio
from api.routes import archive

import torchaudio
# This prevents the error by creating a 'fake' attribute if it's missing
if not hasattr(torchaudio, 'set_audio_backend'):
    torchaudio.set_audio_backend = lambda x: None

load_dotenv()

app = FastAPI(
    title="BoardRoom Agent API",
    version="1.0.0"
)


app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(health.router)
app.include_router(auth.router)
app.include_router(meetings.router)
app.include_router(recall.router)   
app.include_router(transcript.router)
app.include_router(recall_audio.router)
app.include_router(archive.router)

@app.get("/")
async def root():
    return {"message": "BoardRoom Agent API"}