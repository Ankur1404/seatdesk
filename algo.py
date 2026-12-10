
def merge_sorted(a, b, key=lambda x: x):
    """Merge two sorted lists. Elements from a come first when keys tie."""
    i = j = 0
    result = []

    while i < len(a) and j < len(b):
        if key(a[i]) <= key(b[j]):
            result.append(a[i])
            i += 1
        else:
            result.append(b[j])
            j += 1

    result.extend(a[i:])
    result.extend(b[j:])
    return result


def second_highest_fare(fares):
    """Return the second-largest distinct fare, or None."""
    largest = second = None

    for fare in fares:
        if largest is None or fare > largest:
            second = largest
            largest = fare
        elif fare != largest and (second is None or fare > second):
            second = fare

    return second


def duplicate_bookings(bookings):
    """Return sorted passenger-trip pairs that occur more than once."""
    counts = {}

    for booking in bookings:
        pair = (booking["passenger_id"], booking["trip_id"])
        counts[pair] = counts.get(pair, 0) + 1

    return sorted(pair for pair, count in counts.items() if count > 1)


def pairs_for_budget_nested(fares, budget):
    """Find index pairs whose fares add up to budget using nested loops."""
    pairs = []
    comparisons = 0

    for i in range(len(fares)):
        for j in range(i + 1, len(fares)):
            comparisons += 1
            if fares[i] + fares[j] == budget:
                pairs.append((i, j))

    return pairs, comparisons

def pairs_for_budget_hashed(fares, budget):
    """Find index pairs using a hash map."""
    pairs = []
    seen = {}
    lookups = 0

    for i, fare in enumerate(fares):
        complement = budget - fare
        lookups += 1

        if complement in seen:
            for j in seen[complement]:
                pairs.append((j, i))

        seen.setdefault(fare, []).append(i)
    pairs.sort()
    return pairs, lookups
