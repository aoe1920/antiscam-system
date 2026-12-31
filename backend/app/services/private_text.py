import re

KEPT_LENGTH = 120
_LONG_NUMBER = re.compile(r"(?<!\d)\+?\d(?:[\s.\-]?\d){7,}(?!\d)")
_AMOUNT = re.compile(r"[1-9]\d{0,2}(?:\.\d{3}){1,3}")
_DATE = re.compile(r"[0-3]?\d([.\-])[01]?\d\1(?:19|20)\d{2}")


def _hide(match: "re.Match[str]") -> str:
    number = match.group(0)
    if _DATE.fullmatch(number) or (_AMOUNT.fullmatch(number) and number.endswith("000")):
        return number
    return f"***{re.sub(r'[^0-9]', '', number)[-3:]}"


def shorten(text: str) -> str:
    """What is kept of a message someone checked: its beginning, with phone and account numbers hidden."""
    hidden = _LONG_NUMBER.sub(_hide, " ".join(text.split()))
    return hidden if len(hidden) <= KEPT_LENGTH else f"{hidden[: KEPT_LENGTH - 1]}…"
