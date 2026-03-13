import whisper
from utils.config import settings
from api.ws.manager import manager

# Supported Indian languages by Whisper language code
INDIAN_LANGUAGES = {
    "hi": "Hindi",
    "ta": "Tamil",
    "te": "Telugu",
    "kn": "Kannada",
    "ml": "Malayalam",
    "mr": "Marathi",
    "bn": "Bengali",
    "gu": "Gujarati",
    "pa": "Punjabi",
    "ur": "Urdu",
}


class ObserverAgent:
    def __init__(self):
        print("🎧 Loading Whisper model...")
        self.model = whisper.load_model(settings.WHISPER_MODEL)
        print("✅ Whisper loaded")

        self.speaker_map = {}
        self.speaker_count = 0

    def map_speaker(self, raw_speaker: str) -> str:
        if raw_speaker not in self.speaker_map:
            self.speaker_count += 1
            self.speaker_map[raw_speaker] = f"Person {self.speaker_count}"
        return self.speaker_map[raw_speaker]

    # =============================================
    # PRIMARY ENTRY POINT  (used by orchestrator)
    # =============================================
    def run(self, audio_path: str) -> dict:
        """
        Transcribe audio and return:
        {
            "transcript": str,
            "language": str,          # e.g. "hi", "en", "ta"
            "language_name": str,     # e.g. "Hindi", "English"
            "is_indian_language": bool
        }
        """
        print(f"🎙️ ObserverAgent: transcribing {audio_path}")

        result = self.model.transcribe(
            audio_path,
            language=None,   # auto-detect
            fp16=False,
            temperature=(0.0, 0.2, 0.4, 0.6, 0.8),
            compression_ratio_threshold=2.4,
            logprob_threshold=-1.0,
            no_speech_threshold=0.6,
        )

        detected_lang = result.get("language", "unknown")
        language_name = INDIAN_LANGUAGES.get(detected_lang, detected_lang.upper())
        is_indian = detected_lang in INDIAN_LANGUAGES

        print(f"🌍 Detected language: {detected_lang} ({language_name})")

        return {
            "transcript": result.get("text", ""),
            "language": detected_lang,
            "language_name": language_name,
            "is_indian_language": is_indian,
        }

    # =============================================
    # LIVE TRANSCRIPTION  (used by WebSocket route)
    # =============================================
    async def transcribe_audio(self, audio_path: str, raw_speaker: str):
        result = self.model.transcribe(audio_path)

        speaker = self.map_speaker(raw_speaker)
        detected_lang = result.get("language", "unknown")

        payload = {
            "speaker": speaker,
            "language": detected_lang,
            "language_name": INDIAN_LANGUAGES.get(detected_lang, detected_lang.upper()),
            "text": result.get("text", ""),
        }

        # Send to frontend via WebSocket
        await manager.broadcast(payload)
        return payload
