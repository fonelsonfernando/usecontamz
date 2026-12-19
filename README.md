# ContaMZ

Ferramenta web (PWA) em português de Moçambique (`pt-MZ`) para ajudar pequenos negócios a registar vendas e despesas, simular IVA incluído (16% ou isento) e organizar movimentos localmente com funcionamento offline.

## Estrutura do projeto

Os ficheiros publicáveis estão na pasta `contamz-site/`:

- `index.html` — Página inicial com simulador interativo de IVA e roadmap.
- `app.html` / `app.js` — Aplicação de registo, edição, pesquisa, filtros por período/tipo/pagamento, pré-visualização de IVA, saldo do período, exportação CSV, cópia de segurança JSON e armazenamento em `localStorage`.
- `contamz-core.js` — Módulo partilhado (browser e Node.js) com formatação monetária, cálculo de IVA, normalização, filtros, resumo, CSV e importação/exportação de backups.
- `styles.css` — Estilos responsivos com contraste WCAG AA, tipografia local sem dependências bloqueantes e suporte a movimento reduzido.
- `manifest.webmanifest`, `sw.js`, `pwa.js`, `icons/` — Suporte PWA (instalável e offline).
- `robots.txt`, `sitemap.xml` — Indexação para motores de busca.
- `vercel.json` / `netlify.toml` — Configurações de publicação e cabeçalhos HTTP de segurança.

## Testes automatizados

Com Node.js instalado (sem dependências externas):

```bash
node --test tests/contamz-core.test.js
```

## Publicar no GitHub e Vercel

1. Crie um repositório no GitHub e faça push deste projeto.
2. Na Vercel, importe o repositório e defina **Root Directory** como `contamz-site` (ou mantenha a raiz, usando `vercel.json` com `outputDirectory`).
3. Após o primeiro deploy, caso o seu endereço seja diferente de `https://usecontamz.vercel.app`, atualize o domínio em:
   - `contamz-site/sitemap.xml`
   - `contamz-site/robots.txt`
   - `<link rel="canonical">` e `og:url` / `og:image` em `contamz-site/index.html` e `contamz-site/app.html` (recomendado usar URLs absolutos no Open Graph para WhatsApp/Facebook).
