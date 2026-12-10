from advisories import ADVISORIES
from mock_llm import mock_embed
import math


def cosine_similarity(a, b):
    """Calculate cosine similarity between two vectors."""
    dot_product = sum(x * y for x, y in zip(a, b))

    magnitude_a = math.sqrt(sum(x * x for x in a))
    magnitude_b = math.sqrt(sum(y * y for y in b))

    if magnitude_a == 0 or magnitude_b == 0:
        return 0.0

    return dot_product / (magnitude_a * magnitude_b)



def search_advisories(query: str, top_k: int = 3):
    """Return the most relevant advisories for a search query."""
    query_embedding = mock_embed(query)

    results = []

    for advisory in ADVISORIES:
        advisory_text = advisory["title"] + " " + advisory["text"]
        advisory_embedding = mock_embed(advisory_text)

        score = cosine_similarity(query_embedding, advisory_embedding)

        results.append({
            "id": advisory["id"],
            "title": advisory["title"],
            "score": round(score, 4)
        })

    results.sort(key=lambda item: (-item["score"], item["id"]))

    return results[:top_k]
