# Baseline com reuniões reais em pt-BR (2026-12-07)

Primeira medição em reuniões reais. Antes dela, todas as medições eram de fala lida (FLEURS) ou em inglês (AMI).

## Método

- **Áudio:** 3 reuniões de trabalho reais, privadas, gravadas pelo dono do projeto. Duração de 9,1, 30,3 e 63,3 min, com 3 a 4 falantes, português coloquial e termos técnicos fiscais.
- **AssemblyAI:** `universal-3-5-pro`, `language_code=pt`, `speaker_labels=true`, a mesma configuração de `assemblyai_engine.py`.
- **Whisper local:** faster-whisper 1.2.1 com ctranslate2 4.9.2 (o produto fixa 4.8.2), `large-v3` float16 numa RTX 3060. O modelo foi carregado uma vez, antes da medição. Foram testadas duas políticas:
  - **produto:** a política atual (`faster_whisper_engine.py`), com janelas de 300 s, `condition_on_previous_text=False`, sem VAD e beam 1;
  - **contexto:** o áudio inteiro, com `condition_on_previous_text=True`, VAD ligado e beam 1.
- **Sem referência humana:** a "discordância" é o WER do Whisper tomando o AssemblyAI como base, depois de normalizar caixa e pontuação. **Não é WER contra a verdade.**
- **Repetição:** fração de 6-gramas que aparecem 3 ou mais vezes. É um sinal de loop ou alucinação.
- **Scripts:** `modules/backend/benchmarks/real_audio/`. Os dados ficaram fora do repositório.

## Resultados

| Áudio | Motor | Palavras/min | Discordância vs AAI | Repetição | Tempo total | RTF |
|---|---|---:|---:|---:|---:|---:|
| 9 min | AssemblyAI | 167 | — | 0% | 13 s | 0,024 |
| 9 min | Whisper produto | 165 | 17,3% | 0% | 35 s | 0,065 |
| 9 min | Whisper contexto | 178 | 18,8% | 0% | 38 s | 0,070 |
| 30 min | AssemblyAI | 171 | — | 0% | 15 s | 0,008 |
| 30 min | Whisper produto | 165 | 18,4% | 0% | 109 s | 0,060 |
| 30 min | Whisper contexto | 154 | 58,4% | **49,8%** | 119 s | 0,066 |
| 63 min | AssemblyAI | 126 | — | 0% | 25 s | 0,007 |
| 63 min | Whisper produto | 125 | 15,5% | 0,3% | 187 s | 0,049 |
| 63 min | Whisper contexto | **278** | 192,5% | **86,2%** | 386 s | 0,102 |

- **Custo no AssemblyAI:** 1,71 h de áudio a US$0,23/h dá cerca de **US$0,39**, estimado pelo preço de tabela, não pela fatura.
- **Tempo:** o AssemblyAI levou de 13 a 25 s por arquivo, do envio até o resultado, mesmo no áudio de 63 min.

## Conclusões

1. **A política atual do Whisper (janelas de 300 s, sem contexto) está correta para reuniões reais e não deve ser trocada.** Com contexto ligado, o Whisper entra em loop de alucinação em áudio longo: metade a 86% do texto fica repetida. Isso corrige a recomendação do `DIAGNOSTICO.md` §5, que tinha se baseado em fala lida do FLEURS.
2. **Whisper (política do produto) e AssemblyAI ficam próximos.** A discordância de 15 a 18% é, em boa parte, de forma (pra e para, tá e está, palavras de preenchimento). Na leitura de 5 trechos de 45 s, o AssemblyAI errou menos nomes e termos comuns, e o Whisper acertou algumas siglas que o AssemblyAI errou. Isso é **avaliação qualitativa, não estatística**.
3. **Só o AssemblyAI entregou falantes neste teste**: 3 a 4, plausível para as reuniões. O pyannote não foi executado.
4. **Para o produto online, o AssemblyAI é a escolha certa.** Ele é de 4 a 7 vezes mais rápido que a GPU local, separa falantes e custa cerca de US$0,23/h. O Whisper local fica para a versão local, onde a política atual é a segura.

## Limites

- Não há referência humana. Falta um trecho de 5 a 10 min transcrito à mão para medir o WER de verdade.
- São só 3 reuniões, de um único contexto (trabalho técnico e fiscal).
- O DER (separação de falantes) não foi medido, porque não há anotação de quem fala quando.
