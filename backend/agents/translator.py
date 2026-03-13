# agents/translator.py
# New LangGraph node: Translates non-English transcripts to English
# and generates multilingual summaries for Indian languages.

import google.generativeai as genai
from utils.config import settings

genai.configure(api_key=settings.GEMINI_API_KEY)
model = genai.GenerativeModel("gemini-1.5-flash")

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


class TranslatorAgent:

    # =============================================
    # TRANSLATE to English (for processing)
    # =============================================
    def translate_to_english(self, text: str, source_language: str) -> str:
        """
        Translates transcript text to English for downstream processing.
        Returns original text if already English.
        """
        if source_language == "en" or source_language not in INDIAN_LANGUAGES:
            return text

        lang_name = INDIAN_LANGUAGES[source_language]
        print(f"🔄 Translating {lang_name} → English...")

        prompt = f"""You are a professional translator.
Translate the following {lang_name} meeting transcript to English accurately.
Preserve speaker names, technical terms, and meaning.
Return ONLY the translated text, nothing else.

{lang_name} Transcript:
{text}
"""
        response = model.generate_content(prompt)
        translated = response.text.strip()
        print(f"✅ Translation complete ({len(translated)} chars)")
        return translated

    # =============================================
    # TRANSLATE summary back to original language
    # =============================================
    def translate_summary_to_language(self, summary: str, target_language: str) -> str:
        """
        Translates the English summary back to the meeting's original language.
        Returns original summary if target is English.
        """
        if target_language == "en" or target_language not in INDIAN_LANGUAGES:
            return summary

        lang_name = INDIAN_LANGUAGES[target_language]
        print(f"🔄 Translating summary → {lang_name}...")

        prompt = f"""Translate the following meeting summary from English to {lang_name}.
Keep the formatting (bullet points, sections) intact.
Return ONLY the translated summary.

English Summary:
{summary}
"""
        response = model.generate_content(prompt)
        translated = response.text.strip()
        return translated

    # =============================================
    # FULL PIPELINE: translate transcript + summary
    # =============================================
    def process(self, transcript: str, language: str) -> dict:
        """
        Full translation pipeline:
        - Translates transcript to English for processing
        - Returns both original-language and English versions

        Returns:
        {
            "original_transcript": str,
            "english_transcript": str,
            "language": str,
            "language_name": str,
            "translation_done": bool,
        }
        """
        is_indian = language in INDIAN_LANGUAGES
        lang_name = INDIAN_LANGUAGES.get(language, language.upper())

        english_transcript = self.translate_to_english(transcript, language)

        return {
            "original_transcript": transcript,
            "english_transcript": english_transcript,
            "language": language,
            "language_name": lang_name,
            "translation_done": is_indian and language != "en",
        }