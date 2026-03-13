# agents/archivist.py

import uuid
from supabase import create_client
import google.generativeai as genai
from utils.config import settings
from typing import List, Dict

SUPABASE_URL = settings.SUPABASE_URL
SUPABASE_KEY = settings.SUPABASE_KEY
GEMINI_API_KEY = settings.GEMINI_API_KEY

supabase = create_client(SUPABASE_URL, SUPABASE_KEY)

genai.configure(api_key=GEMINI_API_KEY)
model = genai.GenerativeModel("gemini-1.5-flash")


class ArchivistAgent:

    def __init__(self):
        self.table_name = "transcripts"

    # ==========================================
    # STORE MEETING (called by orchestrator)
    # ==========================================
    def store_meeting(self, data: dict) -> str:
        """
        Stores a meeting record in Supabase 'meetings' table.
        Returns the generated meeting_id.
        """
        meeting_id = str(uuid.uuid4())

        row = {
            "id": meeting_id,
            "title": data.get("title", "Untitled Meeting"),
            "status": "completed",
            "language": data.get("language", "en"),
            "language_name": data.get("language_name", "English"),
        }

        supabase.table("meetings").insert(row).execute()

        # Store transcript separately
        if data.get("transcript"):
            supabase.table(self.table_name).insert({
                "meeting_id": meeting_id,
                "speaker": "Full Transcript",
                "text": data["transcript"],
                "timestamp": "0",
                "language": data.get("language", "en"),
            }).execute()

        # Store English transcript if translated
        if data.get("english_transcript") and data.get("english_transcript") != data.get("transcript"):
            supabase.table(self.table_name).insert({
                "meeting_id": meeting_id,
                "speaker": "English Translation",
                "text": data["english_transcript"],
                "timestamp": "0",
                "language": "en",
            }).execute()

        # Store summary
        if data.get("summary"):
            supabase.table("summaries").insert({
                "meeting_id": meeting_id,
                "content": data["summary"],
                "language": data.get("language", "en"),
            }).execute()

        # Store native summary if different
        if data.get("native_summary") and data.get("native_summary") != data.get("summary"):
            supabase.table("summaries").insert({
                "meeting_id": meeting_id,
                "content": data["native_summary"],
                "language": data.get("language"),
                "is_native": True,
            }).execute()

        print(f"✅ Meeting stored with ID: {meeting_id}")
        return meeting_id

    # ==========================================
    # STORE TRANSCRIPT SEGMENTS
    # ==========================================
    def store_transcript(self, meeting_id: str, transcript: List[Dict]):
        rows = []
        for segment in transcript:
            rows.append({
                "meeting_id": meeting_id,
                "speaker": segment.get("speaker"),
                "text": segment.get("text"),
                "timestamp": segment.get("timestamp", "0"),
                "confidence": segment.get("confidence"),
                "language": segment.get("language"),
            })
        supabase.table(self.table_name).insert(rows).execute()
        return {"status": "stored", "segments": len(rows)}

    # ==========================================
    # GET MEETING TRANSCRIPT
    # ==========================================
    def get_meeting_transcript(self, meeting_id: str):
        response = (
            supabase.table(self.table_name)
            .select("*")
            .eq("meeting_id", meeting_id)
            .order("timestamp")
            .execute()
        )
        return response.data

    # ==========================================
    # GET MEETING HISTORY
    # ==========================================
    def get_meeting_history(self):
        response = supabase.table(self.table_name).select("meeting_id").execute()
        return list(set([row["meeting_id"] for row in response.data]))

    # ==========================================
    # BUILD CONTEXT FOR RAG
    # ==========================================
    def build_context(self, segments):
        return "\n".join(
            f"{s['speaker']}: {s['text']}" for s in segments
        )

    # ==========================================
    # GENERATE SUMMARY
    # Accepts: (meeting_id) OR (transcript_text, language)
    # ==========================================
    def generate_summary(self, transcript_or_id: str, language: str = "en") -> dict:
        """
        Flexible signature:
        - generate_summary(meeting_id)           → fetches from DB
        - generate_summary(transcript, language) → uses provided text
        """
        # Detect if it's a UUID (meeting_id) or raw text
        is_uuid = len(transcript_or_id) == 36 and transcript_or_id.count("-") == 4

        if is_uuid:
            segments = self.get_meeting_transcript(transcript_or_id)
            if not segments:
                return {"summary": "No transcript found.", "meeting_id": transcript_or_id}
            context = self.build_context(segments)
            meeting_id = transcript_or_id
        else:
            context = transcript_or_id
            meeting_id = None

        lang_note = ""
        if language and language != "en":
            lang_note = f"The meeting was originally in {language}. The transcript below may be translated to English."

        prompt = f"""You are a meeting intelligence assistant.
{lang_note}

Summarize the following meeting transcript clearly.

Transcript:
{context}

Provide:
- Key discussion points
- Important decisions
- Action items
"""
        response = model.generate_content(prompt)

        return {
            "meeting_id": meeting_id,
            "summary": response.text,
            "language": language,
        }

    # ==========================================
    # ASK AI ABOUT MEETING
    # ==========================================
    def ask_meeting(self, meeting_id: str, question: str):
        segments = self.get_meeting_transcript(meeting_id)
        context = self.build_context(segments)

        prompt = f"""Answer the question using the meeting transcript.

Transcript:
{context}

Question:
{question}
"""
        response = model.generate_content(prompt)
        return {"answer": response.text}

    # ==========================================
    # COMPARE TWO MEETINGS
    # ==========================================
    def compare_meetings(self, meeting1: str, meeting2: str):
        seg1 = self.get_meeting_transcript(meeting1)
        seg2 = self.get_meeting_transcript(meeting2)

        context1 = self.build_context(seg1)
        context2 = self.build_context(seg2)

        prompt = f"""Compare the following two meetings.

Meeting 1:
{context1}

Meeting 2:
{context2}

Provide:
- Differences
- Similar discussion topics
- New decisions in Meeting 2
"""
        response = model.generate_content(prompt)
        return {
            "meeting1": meeting1,
            "meeting2": meeting2,
            "comparison": response.text,
        }