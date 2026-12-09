# M4 Barbearia — site novo (pronto para publicar na Vercel)

Site completo e de verdade: página pública com agendamento online, painel do
administrador, barbeiros, serviços, bloqueios de horários e configurações
(WhatsApp, domingo e foto de fundo). Feito em Next.js, com os dados no
Supabase que a barbearia já usa.

> **Importante:** este site NÃO é o mesmo que aparece no aplicativo Muse.
> Ele é o código de verdade, para publicar no endereço da Vercel e os
> clientes usarem pelo celular.

---

## Antes de começar — o que você vai precisar

1. **Conta no Supabase** (a mesma do site atual) — para rodar o SQL e copiar
   2 chaves.
2. **Conta na Vercel** (a mesma que publicou o site atual) — para colocar o
   site no ar.
3. **Conta no GitHub** (grátis) — para guardar o código e a Vercel ler dele.
4. Este projeto (a pasta `vercel-site` ou o arquivo ZIP dela).

---

## Passo 1 — Preparar o Supabase (5 minutos)

1. Entre em [supabase.com](https://supabase.com) e abra o projeto da M4
   (o endereço dele é `https://ouvffbsyhqzxiizyxxec.supabase.co`).
2. No menu da esquerda, toque em **SQL Editor** > **New query**.
3. Abra o arquivo `supabase/schema.sql` deste projeto, copie TUDO e cole na
   janela do SQL Editor.
4. Toque em **RUN**. Pode rodar mais de uma vez: ele não apaga nada, só cria
   o que falta (fotos dos barbeiros, bloqueios, configurações e a proteção
   contra agendamento duplicado).
5. Agora copie as chaves: no menu, toque em **Settings** (engrenagem) >
   **API**. Anote:
   - **Project URL**: `https://ouvffbsyhqzxiizyxxec.supabase.co`
   - **anon public** (chave pública): começa com `eyJ...`
   - **service_role** (chave secreta): clique em **Reveal** e copie.
     ⚠️ Essa chave é secreta: nunca mande por mensagem nem coloque no
     GitHub. Ela só vai para a Vercel (passo 3).

## Passo 2 — Criar o usuário administrador

1. Ainda no Supabase, toque em **Authentication** > **Users** >
   **Add user** > **Create new user**.
2. Digite o e-mail e a senha que você quer usar no painel admin.
3. Deixe **Auto Confirm User** LIGADO e toque em **Create user**.
4. Guarde esse e-mail e senha: é o login do painel em `/admin`.

## Passo 3 — Colocar o código no GitHub

1. Entre em [github.com](https://github.com) e toque em **+** > **New repository**.
2. Nome: `m4-barbearia`. Deixe **Public** e toque em **Create repository**.
3. Toque em **uploading an existing file** (ou **Add file** > **Upload files**).
4. Envie TODOS os arquivos e pastas da pasta `vercel-site`
   (`package.json`, `src`, `public`, `supabase` etc.).
   - Se estiver no computador, dá para arrastar a pasta inteira.
   - Se estiver no celular, envie o arquivo ZIP do projeto e extraia no
     GitHub (ou peça ajuda para fazer pelo computador — é 1 vez só).
5. Toque em **Commit changes**.

## Passo 4 — Publicar na Vercel

1. Entre em [vercel.com](https://vercel.com) e toque em **Add New…** >
   **Project**.
2. Toque em **Import** ao lado do repositório `m4-barbearia`.
3. Em **Environment Variables**, adicione as 3 variáveis (uma por vez):
   - `NEXT_PUBLIC_SUPABASE_URL` = `https://ouvffbsyhqzxiizyxxec.supabase.co`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY` = a chave **anon public** copiada
   - `SUPABASE_SERVICE_ROLE_KEY` = a chave **service_role** copiada
4. Toque em **Deploy** e aguarde terminar (1 a 3 minutos).
5. Pronto! A Vercel mostra o endereço do site (ex.:
   `m4-barbearia.vercel.app`). Abra no celular e teste um agendamento.

> Se quiser usar o endereço antigo (`site-para-barbearia-m4.vercel.app`),
> dá para trocar depois em **Vercel > Settings > Domains**. Não apague o
> projeto antigo antes de confirmar que o novo está funcionando.

## Passo 5 — Testar e apagar o agendamento de teste do Gustavo

1. No site novo, faça um agendamento de teste e veja se ele aparece no
   painel: abra `seu-site.vercel.app/admin`, entre com o e-mail e a senha
   criados no passo 2.
2. Em **Agendamentos**, pesquise **Gustavo**. Vai aparecer o teste antigo
   (03/12/2026, 20h45, Marcos). Clique em **Excluir** somente nele.
3. Cancele/exclua também o seu agendamento de teste, se quiser.

---

## O que dá para mudar no painel (`/admin`)

- **Dashboard:** total de agendamentos, os de hoje, próximos, cancelamentos
  e quantidade de clientes.
- **Agendamentos:** pesquisar cliente, filtrar por data, confirmar,
  cancelar, remarcar (data, hora e barbeiro) e excluir.
- **Barbeiros:** cadastrar, editar nome/especialidade, ativar/desativar e
  **trocar a foto** de cada um (JPG/PNG/WebP, até 5 MB).
- **Serviços:** cadastrar, editar descrição e **preço**, ativar/desativar.
  Preço em branco aparece como “A definir” (hoje: Corte + Barba, Pezinho
  e Sobrancelha).
- **Bloqueios:** bloquear um horário ou **fechar o dia inteiro**, para um
  barbeiro ou para todos, e desbloquear quando voltar.
- **Ajustes:** número do WhatsApp, **liberar o domingo** (08h às 22h) e
  trocar a **foto de fundo** do site.

## Horários

- Segunda a sábado: 08h às 22h, sessões de 45 minutos.
- Domingo: fechado por padrão. Para abrir, ligue a opção em
  **Ajustes > Funcionamento aos domingos**.

## Se algo der errado

- **“Agendamento indisponível: falta configurar a chave SUPABASE_SERVICE_ROLE_KEY”**
  → volte ao passo 4 e confira se a variável está escrita exatamente
  `SUPABASE_SERVICE_ROLE_KEY` na Vercel, depois toque em **Redeploy**.
- **Site abre, mas não mostra barbeiros/serviços** → confira as 2 variáveis
  `NEXT_PUBLIC_...` na Vercel e faça **Redeploy**.
- **Não consigo entrar no `/admin`** → confira se o usuário foi criado no
  Supabase (passo 2) com **Auto Confirm** ligado; se a senha estiver
  errada, crie outro usuário.
- **Erro ao rodar o SQL** → confira se colou o arquivo inteiro e rode de
  novo; se o erro falar de algo que “já existe”, pode ignorar.

## Para rodar no computador (opcional, para testes)

```bash
cp .env.example .env.local   # e preencha as 3 chaves
npm install
npm run dev                  # abre em http://localhost:3000
npm run build                # confere se o projeto compila
```
