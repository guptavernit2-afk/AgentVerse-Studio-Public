"""Optional offline comparison using an existing FLAN-T5 snapshot."""
import os
import sys

os.environ.update(HF_HUB_OFFLINE="1", TRANSFORMERS_OFFLINE="1", HF_HUB_DISABLE_TELEMETRY="1")
from pathlib import Path
import torch
from transformers import AutoModelForSeq2SeqLM, AutoTokenizer

snapshot = Path(sys.argv[1]).resolve(strict=True)
torch.set_num_threads(4)
tokenizer = AutoTokenizer.from_pretrained(snapshot, local_files_only=True, trust_remote_code=False)
model = AutoModelForSeq2SeqLM.from_pretrained(
    snapshot, local_files_only=True, trust_remote_code=False, use_safetensors=True
).eval()
inputs = tokenizer(sys.stdin.read(), return_tensors="pt")
with torch.inference_mode():
    output = model.generate(**inputs, do_sample=False, max_new_tokens=192)
print(tokenizer.decode(output[0], skip_special_tokens=True))
