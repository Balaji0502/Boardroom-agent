import time
import requests
from typing import Dict, Any
from utils.config import settings
from difflib import SequenceMatcher

ASSEMBLYAI_BASE_URL = "https://api.assemblyai.com/v2"


def _headers() -> Dict[str, str]:
    return {
        "authorization": settings.ASSEMBLYAI_API_KEY,
        "content-type": "application/json",
    }


def is_similar(a, b, threshold=0.85):
    return SequenceMatcher(None, a, b).ratio() > threshold


def transcribe_meeting_with_assembly(
    audio_url: str,
    participants_map: dict,
    speaker_segments: dict = None   # kept for backward compatibility, no longer used
) -> Dict[str, Any]:

    if not settings.ASSEMBLYAI_API_KEY:
        raise RuntimeError("ASSEMBLYAI_API_KEY is not configured")

    print("🎤 Starting AssemblyAI transcription with built-in speaker diarization...")
    print(f"📊 Participants map: {participants_map}")

    # ---------------------------------------------------
    # 1️⃣ Create transcript job
    # ✅ speaker_labels: True → AssemblyAI detects speakers
    #    speakers_expected → helps AssemblyAI know how many
    # ---------------------------------------------------
    num_speakers = len(participants_map) if participants_map else 2

    create_res = requests.post(
        f"{ASSEMBLYAI_BASE_URL}/transcript",
        json={
            "audio_url": audio_url,
            "speaker_labels": True,              # ✅ Built-in diarization
            "speakers_expected": num_speakers,   # ✅ Tell AssemblyAI how many speakers
            "punctuate": True,
            "format_text": True,
        },
        headers=_headers(),
    )

    if not create_res.ok:
        raise RuntimeError(f"AssemblyAI create error: {create_res.text}")

    job = create_res.json()
    transcript_id = job.get("id")

    if not transcript_id:
        raise RuntimeError("AssemblyAI did not return transcript id")

    print(f"✅ Transcript job created: {transcript_id}")

    # ---------------------------------------------------
    # 2️⃣ Poll until completed
    # ---------------------------------------------------
    data = None
    poll_count = 0

    while True:
        res = requests.get(
            f"{ASSEMBLYAI_BASE_URL}/transcript/{transcript_id}",
            headers=_headers(),
        )

        if not res.ok:
            raise RuntimeError(f"AssemblyAI polling error: {res.text}")

        data = res.json()
        status = data.get("status")

        if status == "completed":
            print("✅ Transcription completed!")
            break

        if status == "error":
            raise RuntimeError(f"AssemblyAI failed: {data.get('error')}")

        poll_count += 1
        print(f"⏳ Processing ({poll_count*3}s): {status}")
        time.sleep(3)

    # ---------------------------------------------------
    # 3️⃣ Use utterances (AssemblyAI speaker-labeled segments)
    # ---------------------------------------------------
    utterances = data.get("utterances", [])

    if not utterances:
        print("⚠️ No utterances returned, falling back to words...")
        # Fallback: use words if utterances are empty
        words = data.get("words", [])
        if not words:
            return {
                "language": data.get("language_code"),
                "segments_count": 0,
                "transcript": []
            }
        # Build simple transcript from words without speaker labels
        return {
            "language": data.get("language_code"),
            "segments_count": 1,
            "transcript": [{"speaker": "Speaker 1", "text": data.get("text", "")}]
        }

    print(f"📝 Got {len(utterances)} utterances with speaker labels")

    # ---------------------------------------------------
    # 4️⃣ Map AssemblyAI speaker labels → participant names
    #
    # AssemblyAI returns speakers as "A", "B", "C"...
    # We map: A → participants_map[0], B → participants_map[1]
    # ---------------------------------------------------

    # Build speaker label → name mapping
    # AssemblyAI uses "A", "B", "C"... we map to index 0, 1, 2...
    speaker_label_to_name = {}
    speaker_labels_seen = []

    for utt in utterances:
        label = utt.get("speaker")  # "A", "B", "C"...
        if label and label not in speaker_labels_seen:
            speaker_labels_seen.append(label)

    print(f"🎤 AssemblyAI detected speakers: {speaker_labels_seen}")

    for idx, label in enumerate(sorted(speaker_labels_seen)):
        name = participants_map.get(idx, f"Speaker {idx + 1}")
        speaker_label_to_name[label] = name
        print(f"  {label} → {name}")

    # ---------------------------------------------------
    # 5️⃣ Build final transcript from utterances
    # ---------------------------------------------------
    final_transcript = []
    last_text = ""

    for utt in utterances:
        label = utt.get("speaker", "A")
        text = (utt.get("text") or "").strip()

        if not text:
            continue

        # Remove repetition loops
        if is_similar(text, last_text):
            continue

        last_text = text

        speaker_name = speaker_label_to_name.get(label, f"Speaker {label}")

        final_transcript.append({
            "speaker": speaker_name,
            "text": text
        })

    language = data.get("language_code")

    print(f"🌍 Detected language: {language}")
    print(f"✅ Built {len(final_transcript)} transcript blocks")

    # Print speaker summary
    speakers_in_transcript = set(b["speaker"] for b in final_transcript)
    print(f"👥 Speakers in transcript: {speakers_in_transcript}")

    return {
        "language": language,
        "segments_count": len(final_transcript),
        "transcript": final_transcript,
    }