import torch
import torchaudio
from pyannote.audio import Pipeline
from huggingface_hub import login
import requests
import tempfile
import os
import ffmpeg
from utils.config import settings


# Authenticate with HuggingFace (works across all pyannote versions)
login(token=settings.HUGGINGFACE_TOKEN)

# Load pipeline ONCE at module level (avoid reloading on every request)
print("🎧 Loading Pyannote pipeline...")
_pipeline = Pipeline.from_pretrained(
    "pyannote/speaker-diarization-3.1"
    # No token argument needed — login() above handles auth
)

if torch.cuda.is_available():
    _pipeline.to(torch.device("cuda"))
    print("⚡ Using GPU for diarization")
else:
    print("🖥️ Using CPU for diarization")


def diarize_audio(audio_url: str, min_speakers: int = None, max_speakers: int = None) -> dict:
    """
    Run speaker diarization using Pyannote.

    Returns:
        {
            speaker_id: [(start_sec, end_sec), ...]
        }
    """

    try:
        print("🎤 Downloading audio for diarization...")

        audio_response = requests.get(audio_url, timeout=60)
        if not audio_response.ok:
            raise RuntimeError(f"Failed to download audio: HTTP {audio_response.status_code}")

        temp_dir = tempfile.gettempdir()

        input_path = os.path.join(temp_dir, "input_meeting_audio.mp4")
        with open(input_path, "wb") as f:
            f.write(audio_response.content)

        wav_path = os.path.join(temp_dir, "converted_meeting_audio.wav")

        print("🔄 Converting audio to 16kHz mono WAV...")
        (
            ffmpeg
            .input(input_path)
            .output(wav_path, ac=1, ar=16000)
            .overwrite_output()
            .run(quiet=True)
        )

        print("🔄 Loading waveform...")
        waveform, sample_rate = torchaudio.load(wav_path)
        audio_input = {"waveform": waveform, "sample_rate": sample_rate}

        # Pass speaker count hints if provided
        kwargs = {}
        if min_speakers is not None:
            kwargs["min_speakers"] = min_speakers
        if max_speakers is not None:
            kwargs["max_speakers"] = max_speakers

        print("🔄 Running diarization...")
        diarization = _pipeline(audio_input, **kwargs)

        speaker_segments = {}

        for turn, _, speaker in diarization.itertracks(yield_label=True):
            speaker_id = int(speaker.split("_")[-1])

            if speaker_id not in speaker_segments:
                speaker_segments[speaker_id] = []

            speaker_segments[speaker_id].append(
                (float(turn.start), float(turn.end))
            )

        print(f"✅ Found {len(speaker_segments)} speakers")
        return speaker_segments

    except Exception as e:
        print(f"⚠️ Diarization error: {e}")
        return {}

    finally:
        # Always clean up temp files even if an error occurs
        for path in [input_path, wav_path]:
            try:
                if os.path.exists(path):
                    os.remove(path)
            except Exception:
                pass


def match_utterance_to_speaker(
    utterance_start: float,
    utterance_end: float,
    speaker_segments: dict
) -> int:
    """
    Match a transcript segment to a speaker using timestamp overlap.
    """

    best_speaker = None
    best_overlap = 0.0

    for speaker_id, segments in speaker_segments.items():
        for seg_start, seg_end in segments:
            overlap_start = max(utterance_start, seg_start)
            overlap_end = min(utterance_end, seg_end)
            overlap = max(0.0, overlap_end - overlap_start)

            if overlap > best_overlap:
                best_overlap = overlap
                best_speaker = speaker_id

    return best_speaker if best_speaker is not None else 0