"""Download the pinned SigLIP2 image-text matching model into models/siglip2."""
from pathlib import Path

REPO = "google/siglip2-base-patch16-256"
REVISION = "3f9f96cb90da5dbc758b01813f2f6f1aee24c1ab"
TARGET = Path(__file__).resolve().parents[1] / "models/siglip2"
FILES = ["config.json", "model.safetensors", "preprocessor_config.json", "special_tokens_map.json",
         "tokenizer.json", "tokenizer.model", "tokenizer_config.json"]

if __name__ == "__main__":
    from huggingface_hub import snapshot_download
    snapshot_download(REPO, revision=REVISION, local_dir=TARGET, allow_patterns=FILES)
    print("Ready:", TARGET)
