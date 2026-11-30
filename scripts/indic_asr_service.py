"""
Optional AI4Bharat IndicConformerASR microservice for Mor (মোড়).
Accepts 16 kHz mono WAV audio (base64 JSON) from server/index.js (/api/asr)
and returns Bengali ('bn') or English ('en') transcripts.

Setup (Python 3.10+):
  pip install fastapi uvicorn torch torchaudio transformers onnxruntime
  huggingface-cli login   # or set HF_TOKEN for gated ai4bharat/indic-conformer-600m-multilingual

Run:
  uvicorn scripts.indic_asr_service:app --host 127.0.0.1 --port 8001
Then start Mor backend with:
  INDIC_ASR_URL=http://127.0.0.1:8001/transcribe npm run dev
"""

import base64
import io
import os

from fastapi import FastAPI, HTTPException
from pydantic import BaseModel
import torch
import torchaudio
from transformers import AutoModel

MODEL_ID = os.environ.get(
    "INDIC_ASR_MODEL", "ai4bharat/indic-conformer-600m-multilingual"
)

app = FastAPI(title="Mor IndicConformerASR Service")
_model = None


def get_model():
    global _model
    if _model is None:
        _model = AutoModel.from_pretrained(MODEL_ID, trust_remote_code=True)
    return _model


class TranscribeRequest(BaseModel):
    audioBase64: str
    lang: str = "bn"
    decoding: str = "ctc"


@app.get("/health")
def health():
    return {"ok": True, "model": MODEL_ID}


@app.post("/transcribe")
def transcribe(payload: TranscribeRequest):
    try:
        wav_bytes = base64.b64decode(payload.audioBase64)
        wav, sr = torchaudio.load(io.BytesIO(wav_bytes))
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"Invalid WAV audio: {exc}") from exc

    if wav.shape[0] > 1:
        wav = torch.mean(wav, dim=0, keepdim=True)
    if sr != 16000:
        wav = torchaudio.transforms.Resample(orig_freq=sr, new_freq=16000)(wav)

    lang_code = "bn" if payload.lang.startswith("bn") else "en"
    decoding = "rnnt" if payload.decoding == "rnnt" else "ctc"

    model = get_model()
    text = model(wav, lang_code, decoding)
    return {"transcript": str(text).strip(), "lang": lang_code, "decoding": decoding}
