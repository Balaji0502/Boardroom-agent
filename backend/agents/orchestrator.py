# backend/agents/orchestrator.py

from typing import TypedDict, Optional
from langgraph.graph import StateGraph, END

from agents.observer import ObserverAgent
from agents.translator import TranslatorAgent
from agents.archivist import ArchivistAgent


# -------------------- STATE --------------------

class MeetingState(TypedDict):
    # Inputs
    audio_path: str
    title: str

    # After Observer
    transcript: Optional[str]
    language: Optional[str]
    language_name: Optional[str]
    is_indian_language: Optional[bool]

    # After Translator
    english_transcript: Optional[str]
    translation_done: Optional[bool]

    # After Archivist
    summary: Optional[str]
    native_summary: Optional[str]
    meeting_id: Optional[str]


# -------------------- NODES --------------------

def observer_node(state: MeetingState) -> MeetingState:
    """
    Node 1 – ObserverAgent
    Transcribes audio with Whisper and auto-detects language.
    """
    observer = ObserverAgent()
    result = observer.run(state["audio_path"])

    return {
        **state,
        "transcript": result["transcript"],
        "language": result["language"],
        "language_name": result["language_name"],
        "is_indian_language": result["is_indian_language"],
    }


def translator_node(state: MeetingState) -> MeetingState:
    """
    Node 2 – TranslatorAgent
    If the meeting is in an Indian language, translates transcript to English.
    If already English, passes through unchanged.
    """
    translator = TranslatorAgent()
    result = translator.process(state["transcript"], state["language"])

    return {
        **state,
        "english_transcript": result["english_transcript"],
        "translation_done": result["translation_done"],
    }


def archivist_node(state: MeetingState) -> MeetingState:
    """
    Node 3 – ArchivistAgent
    Generates summary (from English transcript) and stores everything in Supabase.
    For Indian language meetings, also generates a summary in the native language.
    """
    archivist = ArchivistAgent()

    # Use English transcript for summary generation (better quality)
    transcript_for_summary = state.get("english_transcript") or state["transcript"]

    summary_data = archivist.generate_summary(transcript_for_summary, state["language"])
    english_summary = summary_data["summary"]

    # Generate native language summary for Indian languages
    native_summary = english_summary
    if state.get("is_indian_language") and state["language"] != "en":
        from agents.translator import TranslatorAgent as T
        t = T()
        native_summary = t.translate_summary_to_language(english_summary, state["language"])
        print(f"✅ Generated native summary in {state['language_name']}")

    meeting_id = archivist.store_meeting({
        "title": state["title"],
        "transcript": state["transcript"],
        "english_transcript": state.get("english_transcript"),
        "language": state["language"],
        "language_name": state.get("language_name"),
        "summary": english_summary,
        "native_summary": native_summary,
    })

    return {
        **state,
        "summary": english_summary,
        "native_summary": native_summary,
        "meeting_id": meeting_id,
    }


# -------------------- LANGGRAPH GRAPH --------------------

graph = StateGraph(MeetingState)

graph.add_node("observer", observer_node)
graph.add_node("translator", translator_node)
graph.add_node("archivist", archivist_node)

graph.set_entry_point("observer")
graph.add_edge("observer", "translator")
graph.add_edge("translator", "archivist")
graph.add_edge("archivist", END)

meeting_graph = graph.compile()

# Backward compat alias
orchestrator = graph


# -------------------- PUBLIC API --------------------

async def process_meeting(audio_path: str, title: str) -> MeetingState:
    """
    Entry point used by:
    - Recall webhook
    - Backend routes
    """
    initial_state: MeetingState = {
        "audio_path": audio_path,
        "title": title,
        "transcript": None,
        "language": None,
        "language_name": None,
        "is_indian_language": None,
        "english_transcript": None,
        "translation_done": None,
        "summary": None,
        "native_summary": None,
        "meeting_id": None,
    }

    final_state = meeting_graph.invoke(initial_state)
    return final_state