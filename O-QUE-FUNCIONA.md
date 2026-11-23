# O que funciona

- 2026-11-23 · Instalar e correr com a versão do pnpm do projeto: `npx -y pnpm@11.5.3 install --frozen-lockfile` (e `npx -y pnpm@11.5.3 <comando>`) · o `pnpm` global falha com "Failed to switch pnpm to v11.5.3"
- 2026-11-23 · Verificação completa: `npx -y pnpm@11.5.3 -r typecheck`, `... --filter @stratforge/engine smoke`, `... --filter @stratforge/web smoke`, `py -3 tools/kronos-server/test_stratforge_server.py`, `... audit --prod` · tudo verde em 2026-11-23 (zod 4.6.7, 0 vulnerabilidades)
- 2026-11-23 · CSP só no build (plugin `cspMeta` com `apply: "build"` no `vite.config.ts`) · no `pnpm dev` o Vite injeta scripts inline (React refresh) que a CSP bloquearia; no `vite preview` a app abre, carrega a Binance e o modo live sem nenhuma violação
- 2026-11-23 · Testar o cofre no browser: os campos são React controlados, `form_input` não muda o estado; usar o setter nativo de `value` + evento `input` · o "save" via form_input gravava a frase-passe vazia
- 2026-11-23 · Editar ficheiros com Python no Windows: abrir com `newline=''` · em modo texto o Python grava CRLF e o git mostra o ficheiro inteiro alterado (o repositório usa LF)
