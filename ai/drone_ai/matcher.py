"""Natural-language and reference-photo matching with SigLIP2 (multilingual).

Scores say how well a detected object's crop fits the operator's description
or reference photo. They are uncalibrated similarity scores, not probabilities.
"""
from pathlib import Path
import threading

import numpy as np
from PIL import Image

ASSETS = Path(__file__).resolve().parents[1] / 'models/siglip2'
SIZE = 256
# 코사인 유사도를 0~1 점수로 바꾸는 값. sample.jpg 한 장(사람 4명·버스·운동화, 한국어 설명 16개)으로
# 정했을 뿐 검증된 보정이 아니다. 맞는 설명은 0.09~0.16, 틀린 설명은 대체로 0.08 이하였다.
TEXT_CENTER, TEXT_SLOPE = .085, 80.
PHOTO_CENTER, PHOTO_SLOPE = .84, 40.  # 같은 사람 0.86~0.95, 다른 사람 0.52~0.84


def sigmoid(value):
    return float(1 / (1 + np.exp(-value)))


class Matcher:
    def __init__(self, device):
        import torch
        from transformers import AutoModel, AutoTokenizer
        if not (ASSETS / 'model.safetensors').exists():
            raise FileNotFoundError('매칭 모델이 없습니다. scripts/download_matcher.py를 먼저 실행하세요.')
        self.torch = torch
        self.device = device
        self.dtype = torch.float32 if device == 'cpu' else torch.float16
        self.tokenizer = AutoTokenizer.from_pretrained(ASSETS, local_files_only=True)
        self.model = AutoModel.from_pretrained(ASSETS, local_files_only=True, torch_dtype=self.dtype).to(device).eval()
        self.lock = threading.Lock()  # chat requests and the analysis thread share the model

    def _unit(self, output):
        output = getattr(output, 'pooler_output', output)
        return self.torch.nn.functional.normalize(output.float(), dim=-1).cpu().numpy()

    def embed_texts(self, texts):
        tokens = self.tokenizer(texts, padding='max_length', max_length=64, truncation=True, return_tensors='pt')
        with self.lock, self.torch.inference_mode():
            return self._unit(self.model.get_text_features(input_ids=tokens['input_ids'].to(self.device)))

    def embed_images(self, images):
        pixels = np.stack([np.asarray(image.convert('RGB').resize((SIZE, SIZE), Image.BILINEAR)) for image in images])
        with self.lock, self.torch.inference_mode():
            tensor = self.torch.from_numpy(pixels).to(self.device).permute(0, 3, 1, 2).to(self.dtype)
            return self._unit(self.model.get_image_features(pixel_values=(tensor / 255 - .5) / .5))

    def score(self, crops, text_embeddings, photo_embeddings):
        """One dict per crop: text, photo and combined score (None where there is no query)."""
        results = []
        for image in self.embed_images(crops):
            text = photo = None
            if len(text_embeddings):
                text = float(np.mean([sigmoid((float(image @ t) - TEXT_CENTER) * TEXT_SLOPE)
                                      for t in text_embeddings]))
            if len(photo_embeddings):
                photo = max(sigmoid((float(image @ p) - PHOTO_CENTER) * PHOTO_SLOPE) for p in photo_embeddings)
            parts = [value for value in (text, photo) if value is not None]
            results.append(dict(text=text, photo=photo, score=float(np.mean(parts)) if parts else None))
        return results
