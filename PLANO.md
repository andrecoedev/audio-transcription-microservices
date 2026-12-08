# Plano — USAGI (Fase 4)

Data: 2026-12-07 · Base: [DIAGNOSTICO.md](DIAGNOSTICO.md) e pesquisa da Fase 3.
Premissas:
- Orçamento de cerca de R$0, com um pequeno investimento no beta.
- Cerca de 10 h/semana (suposição; você não informou).
- 3 testadores: designer, gestor de tráfego e advogada.
- Nicho aberto.

## Decisão de produto

**Um produto genérico de "áudio → documento útil", com modelos de saída por nicho.**

[O] Expandir nichos é viável **só** se cada nicho for um *modelo de saída*, ou seja, prompt, campos e layout de exportação. Não pode virar uma funcionalidade nova. O motor, a fila, as contas e a cobrança são os mesmos para todos. Como os três testadores são de nichos diferentes, isso também é o que permite testar com eles.

Modelos iniciais, um por testador:

| Modelo | Para quem | Saída |
|---|---|---|
| Ata de reunião | todos (já existe) | resumo, decisões, tarefas |
| Briefing de cliente | designer e tráfego pago | objetivo, público, referências, prazos, orçamento, pendências |
| Degravação jurídica | advogada | texto integral com falantes e tempos em DOCX, mais resumo de pedidos e prazos |

Depois do beta, o nicho que mais usar ganha foco: landing page, preço e marketing próprios.

## Arquitetura alvo

- Mantém: React, FastAPI, PostgreSQL, Redis e worker RQ. A base é sólida e testada (DIAGNOSTICO §3). Reescrever seria desperdício.
- **Transcrição: API (AssemblyAI), não modelo local, até cerca de 1.000 h/mês.**
  - Custo de cerca de US$0,25/h sem servidor GPU fixo. Uma GEX44 custa cerca de US$283/mês.
  - O AssemblyAI aceita áudio longo, que é um gargalo do pipeline local.
  - O Whisper local continua existindo para a "versão local" futura e para medições.
- **Worker leve para nuvem:** uma imagem sem torch, CUDA nem pyannote, só com AssemblyAI e Gemini. Assim ela roda numa VPS barata sem GPU.
  - [S] Hoje o `Dockerfile.worker` é CUDA e pesado. Vou verificar se os imports de ML já são opcionais.
- **Resumo:** Gemini 2.5 Flash, a cerca de US$0,01 por hora de áudio. O Groq sai.
- **Hospedagem do beta:** uma VPS pequena (por exemplo Hetzner CX23, cerca de US$6,49/mês, preço registrado no repositório e a reconfirmar). Docker Compose, Caddy com TLS automático, disco local criptografado e backup diário do Postgres.
- **Auth:** Firebase, que já existe e tem plano gratuito.
- **Pagamento:** **no beta, nenhum.** Os testadores usam de graça, com créditos dados pelo admin (o sistema de planos já existe). A cobrança automática vem só depois de validar o produto.
- **Versão local, no futuro:** o mesmo Compose com o worker GPU (Whisper e pyannote) na máquina do cliente. A política atual do Whisper ficou próxima do AssemblyAI em reuniões reais ([docs/real_audio_baseline.md](docs/real_audio_baseline.md)). Ainda falta validar o pyannote em pt-BR.

## Funcionalidades

**MVP para o beta (os 3 testadores):**
1. Upload de áudio e vídeo de até 3 h via AssemblyAI. Hoje o limite é 10 min.
2. Separação de falantes, com timestamps e renomeação de falantes (já existe).
3. **Editor do texto da transcrição** (corrigir palavras e trocar falante de um trecho).
4. Os 3 modelos de saída citados acima.
5. Exportação **DOCX** da transcrição e do resumo. TXT e SRT já existem. PDF fica para a 1.0.
6. Contas Firebase, cota em horas dada pelo admin, e exclusão e exportação de dados (já existem).
7. Termos de uso e política de privacidade, com aceite registrado.
8. Deploy com TLS, backup e um alerta de erro simples (e-mail ou log).

**Versão 1.0 (se o beta validar):**
- Pagamento por créditos e assinatura, com Pix e nota fiscal. O gateway ainda está por decidir (Asaas, Mercado Pago ou Stripe; pesquisar na época).
- Exportação PDF, landing page do nicho vencedor e onboarding.
- Monitoramento: uptime e taxa de falha de jobs.
- Retenção automática configurável, com agendador.

**Futuro:**
- Versão local (instalação no cliente com GPU).
- Novos modelos por nicho.
- Equipes com vários usuários.
- Integração com Google Drive e Meet.

**Cortar** (não ajudam a vender e custam manutenção):
- Frontend Streamlit, `/meeting-minutes` legado e `api_keys` (que responde 410).
- Groq.
- Modo convidado: trocar por uma página de demonstração estática ou pelo teste grátis de 1 h.
- Orçamento por provider e permissões de beta por provider: simplificar para "cota de horas por conta".
- BYOK: manter congelado, sem investir. Ele já implementa a sua ideia de "o cliente paga só a API", mas eu não venderia esse modelo (sem margem).

## Tarefas, em ordem

Esforço em horas de trabalho meu, mais revisão sua.

| # | Tarefa | Esforço | Critério de pronto |
|---|---|---|---|
| 0 | Fechar a branch atual: corrigir o teste desatualizado (413/400), resolver a linha `experiments/` do `.gitignore` e o `package.json` da raiz | 1 h | suíte leve sem falhas, exceto librosa; PR aberto para `dev` |
| 1 | Medir a linha de base em 3 gravações suas: Whisper local na GPU (grátis) e AssemblyAI (cerca de US$1, **com sua autorização**). Comparar por amostragem com correção manual sua | 3 h | tabela de qualidade, tempo e custo em `docs/` |
| 2 | Worker leve sem ML, para nuvem | 3 h | imagem sobe sem torch; teste do caminho AssemblyAI com mock passa |
| 3 | Limite de áudio longo para o AssemblyAI (até 3 h) e cota em horas | 2 h | upload de 1 h processa (teste real autorizado); limites testados |
| 4 | Editor de segmentos: endpoint PATCH e UI | 6 h | editar e salvar com histórico mínimo; testes de API e frontend |
| 5 | Modelos de saída: estrutura e os 3 modelos | 6 h | o usuário escolhe o modelo no upload e na reunião; testes com Gemini mockado; 1 execução real por modelo |
| 6 | Exportação DOCX | 3 h | DOCX abre no Word com falantes e tempos; teste gera o arquivo |
| 7 | Cortes: Streamlit, minutes legado, api_keys, Groq e guest | 4 h | suítes passam; documentação atualizada |
| 8 | Termos, privacidade e aceite registrado (texto-base; **revisão jurídica sua ou da advogada**) | 3 h | aceite versionado no banco; página pública |
| 9 | Deploy na VPS: Caddy com TLS, backup diário, alerta de erro | 5 h | URL HTTPS acessível; restore testado; alerta disparado num teste |
| 10 | Beta com os 3 testadores, mais um formulário de feedback | 2 h, depois 2 a 4 semanas de uso | 3 contas ativas; feedback registrado em PROGRESSO.md |
| 11 | Decisão: nicho, preço e gateway de pagamento (só se o beta validar) | — | decisão escrita; plano da 1.0 |

Total até o beta: cerca de 38 h, ou cerca de 4 semanas a 10 h/semana.
Custo estimado do beta:
- VPS: cerca de R$40/mês.
- APIs: 3 testadores com cerca de 10 h cada dão 30 h a US$0,25, cerca de **R$45**.
- Domínio: cerca de R$40/ano.

## Riscos principais

1. **Mercado commodity.** O TurboScribe é ilimitado por cerca de US$10. *Mitigação:* vender o documento final do nicho, não a transcrição.
2. **Falta de foco**, com muitos nichos para uma pessoa. *Mitigação:* nichos só como modelos de saída; após o beta, escolher um para marketing.
3. **LGPD e dados sensíveis**, especialmente no jurídico. *Mitigação:* termos e aceite, contratos com os fornecedores, retenção curta e revisão jurídica antes de cobrar.
4. **Qualidade em reunião real ainda não medida.** *Mitigação:* tarefa 1 antes de prometer qualquer coisa.
5. **Dependência de fornecedor** (AssemblyAI e Gemini): preço ou API podem mudar. *Mitigação:* a interface de engines já existe; Deepgram serve como alternativa.
6. **Tempo e orçamento zero.** *Mitigação:* beta enxuto, sem pagamento automatizado, e decisão de continuar ou parar na tarefa 11.
7. **Complexidade herdada** (governança, legado). *Mitigação:* tarefa 7.
