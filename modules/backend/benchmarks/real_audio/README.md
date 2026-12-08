# Benchmark com reuniões reais (sem referência humana)

Estes scripts comparam o AssemblyAI e o Whisper local em gravações privadas. O áudio, as transcrições e os trechos ficam em `BENCH_DIR`, **fora do repositório**. Só números agregados podem ser versionados.

```bash
export BENCH_DIR=/caminho/privado/bench      # deve conter audio/r1.wav, r2.wav, ... (16 kHz, mono, PCM)
python aai.py            # PAGO: cerca de US$0,23 por hora de áudio; lê AAI_API_KEY de modules/backend/.env
python whisper_local.py  # GPU local; precisa de faster-whisper e de nvidia-cublas-cu12/nvidia-cudnn-cu12 no Windows
python compare.py        # discordância, repetição, RTF e custo → BENCH_DIR/results.json
python excerpts.py       # trechos lado a lado para avaliação humana → BENCH_DIR/TRECHOS.md
```

Para extrair o áudio: `ffmpeg -i entrada.mp4 -vn -ac 1 -ar 16000 -c:a pcm_s16le r1.wav`.

**Discordância não é WER.** Ela mede a diferença entre os dois motores, não o erro em relação à verdade. Parte dela é só forma ("pra" e "para", "tá" e "está").

Resultados: [docs/real_audio_baseline.md](../../../../docs/real_audio_baseline.md).
