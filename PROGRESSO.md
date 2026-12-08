# Progresso

Documentos: [DIAGNOSTICO.md](DIAGNOSTICO.md) (Fase 1) · [PLANO.md](PLANO.md) (Fase 4, aprovado em 2026-12-07).

Decisões do usuário (2026-12-07):
- Nicho aberto, com modelos de saída por nicho.
- Testadores: designer, gestor de tráfego e advogada.
- Orçamento de cerca de R$0, com um pequeno investimento no beta.
- Transcrição via API até alugar uma GPU.
- Versão online e versão local.
- Execução de todas as tarefas do plano autorizada em sequência.

## Tarefas

| # | Tarefa | Estado | Branch / PR |
|---|---|---|---|
| 0 | Fechar a branch atual | feito | `fix/firebase-upload-limits` · PR #35 → dev |
| 1 | Medir a linha de base com gravações reais | feito; falta referência humana opcional | `docs/real-audio-baseline` · PR #36 |
| 2 | Worker leve sem ML | feito; falta job real (vai na tarefa 3) | `feat/cloud-worker` · PR #37 |
| 3 | Áudio longo no AssemblyAI e cota em horas | pendente | — |
| 4 | Editor de segmentos | pendente | — |
| 5 | Modelos de saída por nicho | pendente | — |
| 6 | Exportação DOCX | pendente | — |
| 7 | Cortes de legado | pendente | — |
| 8 | Termos, privacidade e aceite | pendente | — |
| 9 | Deploy na VPS | pendente; precisa de conta e VPS do usuário | — |
| 10 | Beta | pendente | — |
| 11 | Decisão pós-beta | pendente | — |

## Registro

### Tarefa 0 (2026-12-07)
- **Causa raiz das 2 falhas da suíte leve:** os testes liam o `.env` local. O `LARGE_UPLOAD_USER_IDS` da máquina coincidia com o id do usuário de teste. Não era bug de produção.
- **Correção:** `tests/conftest.py` aponta `SETTINGS_ENV_FILE` para um arquivo inexistente.
- **Resultado:** 587 testes passaram e 1 foi pulado. `test_diarization_filter.py` continua ignorado (exige librosa, como no CI).
- **Pendente de decisão do usuário:**
  - a linha `experiments/` no `.gitignore`, que está sem commit;
  - o `package.json` e o `package-lock.json` não rastreados na raiz.

  Nenhum dos dois foi alterado.

### Tarefa 1 (2026-12-07)
- **Medição:** 3 reuniões reais (9, 30 e 63 min) com AssemblyAI (cerca de US$0,39, autorizado) e Whisper large-v3 local, em duas políticas. Resultados em `docs/real_audio_baseline.md`.
- **Achado principal:** a política atual do Whisper é a correta. Ligar o contexto gera loop de alucinação em áudio longo.
- **Escolha:** AssemblyAI para o online. É mais rápido, separa falantes e tem qualidade próxima ou melhor.
- **Dados privados:** áudio, transcrições e `TRECHOS.md` ficam fora do repositório, no scratchpad da sessão, que é temporário.
- **Opcional:** o usuário transcrever 5 a 10 min à mão para calcular o WER real.

### Tarefa 2 (2026-12-07)
- **Arquivos:** `Dockerfile.worker.cloud`, `compose.cloud.yaml` e `requirements.worker-cloud.txt`. O `requirements.test.txt` agora depende deste último.
- **Guarda:** `tests/test_cloud_worker_imports.py` bloqueia imports de ML.
- **Validação:**
  - venv limpa com Python 3.11 e 588 testes ok;
  - imagem de 1,32 GB;
  - stack isolada `-p usagicloud` saudável.

  A stack foi parada, com os volumes de teste preservados. O Docker Desktop foi ligado nesta sessão.
- **PRs abertos aguardando merge do usuário:** #35, #36 e #37, todos para `dev`. As branches seguintes partem de `origin/dev`.
