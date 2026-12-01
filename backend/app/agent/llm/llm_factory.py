from typing import Any
from loguru import logger
from langchain_groq import ChatGroq
from langchain_google_genai import ChatGoogleGenerativeAI
from app.core.config import settings


def extract_text_content(message_or_content: Any) -> str:
    """
    Normalizes an LLM response (AIMessage, str, or Gemini multimodal block list)
    into a plain Python str, discarding non-text blocks such as 'thinking'.
    """
    if message_or_content is None:
        return ""

    content = (
        message_or_content.content
        if hasattr(message_or_content, "content")
        else message_or_content
    )

    if isinstance(content, str):
        return str(content)

    if isinstance(content, list):
        parts = []
        for block in content:
            if isinstance(block, str):
                parts.append(block)
            elif isinstance(block, dict):
                block_type = block.get("type")
                text_val = block.get("text")
                if isinstance(text_val, str) and (block_type == "text" or block_type is None):
                    parts.append(text_val)
        return "".join(parts)

    return str(content)


def get_llm():
    """
    Returns the primary LLM (Groq Llama 3.3 70B) with automated fallback
    to Google Gemini 1.5 Flash.
    Configured with max_tokens=8192 to prevent mid-generation cutoffs on long technical blogs.
    """
    primary_llm = ChatGroq(
        model=settings.GROQ_MODEL,
        api_key=settings.GROQ_API_KEY,
        temperature=0.7,
        max_tokens=8192,         # Allows full long-form articles without truncation
        request_timeout=90.0,    # Generous timeout for long technical drafts
        max_retries=1,
    )

    fallback_llm = ChatGoogleGenerativeAI(
        model=settings.GEMINI_MODEL,
        google_api_key=settings.GEMINI_API_KEY,
        temperature=0.7,
        max_output_tokens=8192,  # Full token capacity on Gemini
        request_timeout=90.0,
    )

    return primary_llm.with_fallbacks([fallback_llm])
