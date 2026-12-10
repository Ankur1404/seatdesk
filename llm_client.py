
import os

from schemas import TripQuery
from mock_llm import mock_parse_trip_request


def extract_trip_query(text: str) -> TripQuery:
    """Convert natural-language input into a validated trip query."""

    llm_mode = os.getenv("LLM_MODE", "mock").lower()

    if llm_mode == "mock":
        response = mock_parse_trip_request(text)

        if not response:
            raise ValueError("The model returned an empty response")

        return TripQuery.model_validate_json(response)

    raise ValueError(f"Unsupported LLM mode: {llm_mode}")
