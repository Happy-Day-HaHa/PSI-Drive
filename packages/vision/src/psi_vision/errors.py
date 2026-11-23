"""사용자에게 원인을 설명할 수 있는 분석 오류.

code는 API와 화면이 분기에 쓰는 고정 문자열이고, message·hint는 사용자에게 그대로 보여 준다.
"""

from __future__ import annotations


class VisionError(Exception):
    def __init__(self, code: str, message: str, hint: str | None = None):
        super().__init__(message)
        self.code = code
        self.message = message
        self.hint = hint

    def to_dict(self) -> dict[str, str | None]:
        return {"code": self.code, "message": self.message, "hint": self.hint}
