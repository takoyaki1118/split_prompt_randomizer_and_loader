"""
Split Prompt Randomizer & Loader - ComfyUI Custom Node Package

V3 API entry point.
"""

from .nodes import (
    PromptJsonDict,
    PromptSelectList,
    SplitPromptRandomizerAndLoader,
    SplitPromptRandomizerExtension,
    comfy_entrypoint,
)

# フロントエンド拡張（セレクトメニュー）の読み込み元
WEB_DIRECTORY = "./web"

# Re-export for convenience / compatibility
__all__ = [
    "SplitPromptRandomizerAndLoader",
    "SplitPromptRandomizerExtension",
    "comfy_entrypoint",
    "PromptSelectList",
    "PromptJsonDict",
    "WEB_DIRECTORY",
]
