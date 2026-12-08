# Diagnóstico — USAGI Audio Transcription (Fase 1)

Data: 2026-12-07 · Branch: `fix/firebase-upload-limits` (HEAD 2298b57)

Legenda: **[F]** fato (lido ou executado, com arquivo) · **[S]** suposição · **[O]** opinião.

## Resumo executivo

- [F] Não é um protótipo. São cerca de 370 commits e 32 PRs, com backend FastAPI (cerca de 11 mil linhas), worker RQ, PostgreSQL com 18 migrações, frontend React e aproximadamente 960 testes automatizados.
- [O] A **engenharia** está à frente do **produto**. O projeto tem governança sofisticada (beta, orçamentos, ledger de uso, auditoria e guest), mas faltam itens que vendem: pagamento, edição do texto, exportação DOCX/PDF e suporte a áudios longos (o limite atual é de 10 min).
- [F] A qualidade em **reunião real em português nunca foi medida**. Em áudio de 6 min, a configuração padrão do pipeline teve WER de 13,6%, contra 6 a 7% do mesmo modelo isolado (`experiments/transcription_benchmark/PIPELINE_REPORT.md:52,70`).
- [F] Não há base LGPD formal (DPA, ROPA, base legal, política publicada ou aceite registrado). O próprio `docs/privacy_beta.md` diz que não afirma conformidade.
- [F] A produção **não está homologada** (`README.md`, seção "Estado e limites").

## 1. O que o sistema faz e o fluxo do áudio

[F] Ele transcreve áudio e vídeo em pt-BR (Faster-Whisper local ou AssemblyAI), com separação de falantes opcional (pyannote 3.1). Organiza o resultado em "reuniões" e gera resumo, decisões e tarefas com Gemini ou Groq.

Fluxo [F], com arquivos em `modules/backend/src/`:
1. **Upload.** `POST /transcriptions/jobs` (`routers/transcriptions.py`, `create_transcription_job` → `enqueue_transcription`) aplica, nesta ordem:
   - rate limit no Redis;
   - validação do modelo;
   - plano e credencial (`resolve_transcription`);
   - validação de extensão, magic bytes e ffmpeg (`utils/uploads.py`).
2. **Armazenamento.** O arquivo vai para o storage (`services/audio_storage.py`, `object_storage.py`; local privado ou cloud).
3. **Cota.** Cria `Transcription`, `TranscriptionJob` e `Ownership` e reserva cota (`services/transcription_entitlements.py`).
4. **Fila.** Enfileira o job no RQ.
5. **Worker.** `workers/transcription_worker.py::process_transcription_job_sync` faz claim do job no banco e materializa o áudio. Decifra a chave do cliente se houver BYOK (`provider_credentials.py`, Fernet) e chama `TranscriptionProcessingService` → `processing_engines.py`, que usa Whisper + pyannote ou AssemblyAI.
6. **Persistência.** Segmentos com início, fim e falante vão para o PostgreSQL. O áudio original é apagado quando o job termina.
7. **Consulta.** O frontend acompanha por polling: status, depois `/meetings/{id}` (transcript, renomear falantes) e `POST /meetings/{id}/intelligence` (worker → Gemini/Groq).
8. **Exportação.** É feita no navegador: TXT, JSON, VTT e SRT da transcrição; Markdown e TXT da ata (`TranscriptionDetail.jsx`, `MeetingMinutes.jsx`).

## 2. O que funciona, o que está incompleto e o que está quebrado

**Executado nesta sessão [F]:**

| Suíte | Resultado |
|---|---|
| Backend `pytest -m "not postgres" --ignore=tests/integration` (Python 3.12 e 3.11) | 585 ok, 1 skip, **2 falhas**, 1 erro |
| Frontend `npm run test` | 372/372 ok |
| Frontend `npm run lint` | ok (0 warnings) |
| Frontend `npm run build` | ok, com aviso de bundle maior que 500 kB |

Não executado:
- Integração com PostgreSQL e Redis, e o sistema completo. Docker Desktop estava desligado e não o liguei. **Portanto não afirmo que o sistema roda ponta a ponta hoje.**
- Inferência de ML real e chamadas pagas.

**Falhas encontradas:**
- [F] `tests/test_public_guest.py:290` espera 413 e recebe 400.
  - [S] Causa forte: os dois últimos commits da branch mudaram os limites de upload para limites por conta Firebase (`utils/http_limits.py`), e o teste ficou desatualizado. Precisa ser corrigido antes do merge.
- [F] `test_ffmpeg_generated_formats_upload_and_normalize_in_worker` devolve 415 em um formato gerado pelo ffmpeg local.
  - [S] Provável diferença na build do ffmpeg do Windows em relação ao CI.
- [F] `test_diarization_filter.py` falha por falta do librosa. É esperado, porque o CI ignora esse arquivo.

**Funciona** (coberto por testes [F], mas não validado em produção):
- Upload, fila, transcrição e status;
- Reuniões, renomear falantes, inteligência e ações;
- Contas Firebase e JWT, planos e cotas, BYOK;
- Exclusão e exportação de dados da conta, painel admin do beta.

**Incompleto ou ausente [F]:**
- Pagamento e checkout. `docs/account_plans.md` diz: "não há checkout, cobrança nem preços". `PLAN_POLICIES_JSON` vem vazio por padrão, ou seja, admissão desabilitada.
- Edição do texto da transcrição. Só existem PATCH de título, falantes e ações (`routers/meetings.py:120,144`).
- Exportação DOCX e PDF.
- Áudio maior que 10 min nos planos público e AssemblyAI (`config.py:71,121`).
- Deploy de produção, TLS e backup de produção (`docs/security.md`, `docs/operations.md`).
- Scheduler de retenção. Os scripts são manuais.

## 3. Arquitetura, qualidade, testes e dívida

- [F] Arquitetura: React → FastAPI → PostgreSQL/Redis → Worker RQ supervisionado. A API não carrega ML (`README.md`, `docs/architecture.md`).
- [O] A arquitetura é adequada e defensiva: ownership por usuário, ledger de uso, retry de exclusão e limites aplicados antes do parse.
- [F] Funções longas e ramificadas:
  - `enqueue_transcription` tem cerca de 180 linhas, com caminhos guest, public, dev_local, beta e BYOK.
  - `process_transcription_job_sync` tem cerca de 200 linhas.
  - Maiores arquivos: `models.py` (737), `transcription_worker.py` (598) e `config.py` (513).
- [F] Legado ainda montado:
  - `/meeting-minutes`, que duplica parte de `meeting_intelligence` e `reviewed_meeting_minutes`;
  - `routers/api_keys.py`, cujo POST responde 410;
  - o frontend Streamlit `modules/frontend/app.py`.
- [F] Dependências antigas ou com risco: torch 2.2.2 (23 advisories registrados em `docs/security.md`) e PyJWT com 1 advisory. `google-generativeai>=0.3.0` não tem teto, e esse SDK é legado segundo o README. Os modelos não têm revisão fixada.
- [F] Testes: unidade e contrato fortes, com mocks e doubles. ML real só aparece em benchmarks manuais. CI em `.github/workflows/ci.yml`, com PRs para `dev`.
- [F] Git:
  - `main` local e `origin/main` estão em 6ba531b, de 2025-10. O trabalho todo está em `dev` e nas branches de feature.
  - Na raiz há `package.json` e `package-lock.json` não rastreados (firebase).
  - O `.gitignore` tem a linha `experiments/` adicionada, mas a pasta continua rastreada (40 arquivos), com os relatórios usados como evidência.
- [O] Há governança demais para o estágio. Guest, orçamentos de plataforma, permissões beta por provider e um ledger com journal custam manutenção antes de existir o primeiro cliente pagante. O root `package.json` parece acidental; a linha `experiments/` precisa ser decidida, porque hoje esconde arquivos novos de evidência.

## 4. Segurança, privacidade e LGPD

**Pontos fortes [F]:**
- JWT HMAC com algoritmo explícito, issuer e audience (`security.py:68-90`). Bcrypt com custo 12, recusando senhas acima de 72 bytes.
- CORS por allow-list, sem wildcard em produção. Headers nosniff, DENY, no-referrer e no-store (`main.py:44-93`). Erros 422 não ecoam o input. Logs com redação de tokens.
- Rate limit no Redis, que nega acesso se o Redis cair. Acesso entre contas devolve 404. O admin não lê conteúdo de outros.
- Nenhum `.env` real versionado. A varredura do histórico por padrões de chave achou só um placeholder (`Settings.jsx`).
- Exportação e exclusão de conta (`GET /account/data`, `DELETE /account` com reautenticação). O áudio é apagado após o processamento.
- Envio a terceiros só com opt-in explícito e aviso na UI.

**Lacunas [F]:**
- `jti` emitido mas não exigido nem revogável. Logout sem revogação global (`docs/authentication_audit.md`).
- Transcrições e áudio sem criptografia na aplicação. TLS e HSTS ficam a cargo do operador e não estão configurados.
- Transcrições sem expiração (`TRANSCRIPTION_RETENTION_DAYS=0`). Audit e usage sem TTL. Backups podem trazer de volta dados já excluídos.
- A exclusão não alcança cópias nos providers (AssemblyAI e Gemini).

**LGPD [F]:**
- Sem DPA com os providers, ROPA, base legal, encarregado (DPO), política de privacidade publicada, aceite versionado ou cláusulas de transferência internacional.
- AssemblyAI e Gemini/Groq são fora do Brasil, e o serviço não verifica retenção nem treinamento nesses providers (`docs/privacy_beta.md`).

**Para verificar:**
- [S] O commit antigo `0549b56` ("Removendo senha") pode ter exposto uma senha. Não foi inspecionado. **Ação sugerida:** ver o diff e, se havia senha real, trocar essa senha.

[O] Para vender a advogados ou clínicas (dados sensíveis, inclusive de saúde), as lacunas de LGPD e a ausência de criptografia e de retenção definida bloqueiam a venda mais do que qualquer funcionalidade.

## 5. Qualidade da transcrição, velocidade e custo

**Configuração padrão [F]** (`config.py`):
- Whisper `large-v3`, idioma `pt` forçado, beam 1, `condition_on_previous_text=False`, sem VAD, janelas de 300 s.
- Diarização com pyannote 3.1.
- AssemblyAI `universal-3-5-pro`.

**Qualidade [F]**, todos os números de `experiments/transcription_benchmark/REPORT.md` e `PIPELINE_REPORT.md`:

| Aspecto | Evidência | Limite |
|---|---|---|
| Português, fala lida | FLEURS pt-BR, 77 s: WER 3,7 a 5,9% (small/large-v3) | fala lida, não é reunião |
| Áudio de 6 min, pipeline padrão | **WER 13,6%**. Sem o corte em 300 s, 10,9%; com contexto ligado, 5,8% | 1 execução por caso, não estatístico |
| Vários falantes | DER (erro de separação de falantes) 12 a 37% no AMI, **em inglês**. Conta errado o número de falantes (2 em vez de 4) | sem DER em pt-BR |
| Ruído | só AMI far-field: DER 33,7% | sem WER com ruído |
| Áudio longo | testado até 900 s; 30 e 60 min nunca cronometrados | limite de produto em 600 s |
| AssemblyAI | **nunca medido** | — |

- [F] **O `large-v3` padrão nunca foi medido no pipeline completo.** Os testes ponta a ponta usaram o `small`.
- ~~[O] O padrão atual (corte de 300 s com contexto desligado) piora a qualidade.~~ **Corrigido em 2026-12-07** ([docs/real_audio_baseline.md](docs/real_audio_baseline.md)). Em reuniões reais de 30 e 63 min, ligar o contexto gerou loop de alucinação, com 50 a 86% de texto repetido. A política atual é a segura. O ganho visto no FLEURS não se transfere para reunião real.

**Velocidade [F]** (Ryzen 7600X e RTX 3060 de desenvolvimento; nunca em servidor):
- Whisper small: cerca de 32× tempo real na GPU e 5,5× na CPU.
- Pyannote na CPU: 63 s de áudio levaram 115 s (RTF 1,8). Na GPU fica em cerca de 40× tempo real.

**Custo por hora de áudio**:
- Preços registrados em 2026-10-08 (`prices.example.json`; **a reconfirmar na Fase 3**):
  - AssemblyAI: US$0,17/h (Universal-2 + falantes) a US$0,23/h (Universal-3.5 Pro + falantes).
  - Servidor GPU Hetzner GEX44: cerca de US$283/mês.
- Cálculo meu, a partir desses preços, para o servidor GPU:
  - [O] US$2,83/h com 100 h/mês.
  - [O] US$0,28/h com 1.000 h/mês.
- O servidor próprio só empata com o AssemblyAI entre 1.200 e 1.700 h/mês. A capacidade real desse servidor não foi medida.
- [F] Gemini e Groq não têm preço registrado. O consumo medido foi de cerca de 3 mil tokens de entrada e 1 mil de saída por resumo.
- [O] **Até cerca de 1.000 h/mês, a API externa sai mais barata e dá menos trabalho que GPU própria.** O custo direto fica em cerca de US$0,25/h de áudio com resumo, a confirmar.

## O que nunca foi medido (lacunas que afetam o plano)

1. Reunião natural em pt-BR com referência humana (ruído, sotaque, overlap).
2. Separação de falantes (DER) em pt-BR.
3. Qualidade do AssemblyAI comparada ao Whisper.
4. Áudio de 30 a 60 min ou mais.
5. Desempenho em servidor real e concorrência na GPU.
6. Custo real de Gemini e Groq.
