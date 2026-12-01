# Feed Público de Notícias Jurídicas (`noticias-juridicas-feed`)

Repositório independente e público destinado exclusivamente à coleta automática e distribuição em JSON das notícias oficiais do **TRF3**, **STJ** e **STF**, sem dados privados, fotografias ou credenciais.

## Como publicar (100% gratuito)

1. Crie um repositório **público** no GitHub com o nome `noticias-juridicas-feed`.
2. Copie o conteúdo desta pasta (junto com `scripts/news/` e `src/lib/news/` do projeto principal) para o novo repositório e faça `git push`.
3. No GitHub, acesse **Settings → Pages → Build and deployment → Source** e selecione **GitHub Actions**.
4. Em **Settings → Actions → General → Workflow permissions**, selecione **Read and write permissions**.
5. Na aba **Actions**, execute manualmente o workflow **Sincronizar e Publicar Feed de Notícias Jurídicas** (`workflow_dispatch`).
6. Ao concluir, acesse a URL gerada pelo GitHub Pages:
   `https://<SEU-USUARIO>.github.io/noticias-juridicas-feed/news.json`
7. No repositório principal (`vania-vazarin-endo`), informe essa URL em `site.news.remoteFeedUrl` no arquivo `src/config/site.ts` e gere o build do site.

## Observações sobre limites gratuitos e agendamento

- **GitHub Actions**: minutos ilimitados em repositórios públicos. Execuções agendadas (`cron: '0 11,21 * * *'`, ~08h e ~18h BRT) podem sofrer atrasos de fila do provedor e são pausadas após 60 dias sem commits no repositório; caso ocorra, reative o workflow pela aba **Actions**.
- **GitHub Pages**: gratuito para repositórios públicos, serve HTTPS com CORS (`Access-Control-Allow-Origin: *`) liberado por padrão (limite de uso recomendado de 1 GB de site e 100 GB/mês de banda).
