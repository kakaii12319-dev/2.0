# Configuração do Supabase — Novo AI Studio

## 1. Criar o projeto
1. Acesse https://supabase.com/dashboard e crie um projeto.
2. Guarde a senha do banco em local seguro.
3. Em **SQL Editor**, abra uma consulta nova.
4. Copie e execute todo o conteúdo de `supabase/migrations/202612020001_initial_schema.sql`.

## 2. Configurar as chaves
Em **Project Settings → API** (ou **API Keys**), copie:
- Project URL
- Publishable/anon key (chave pública)

No Render, abra o serviço **novo-ai-studio → Environment** e configure:
- `NEXT_PUBLIC_SUPABASE_URL` = Project URL
- `NEXT_PUBLIC_SUPABASE_ANON_KEY` = Publishable/anon key

Salve e aguarde o deploy. A chave pública pode ser usada no navegador porque as tabelas estão protegidas por RLS. **Nunca** coloque a `service_role` key no navegador, no GitHub ou em variáveis `NEXT_PUBLIC_`.

## 3. Testar
1. Abra https://novo-ai-studio.onrender.com/login
2. Crie uma conta com e-mail e senha.
3. Se a confirmação de e-mail estiver ativa, confirme pelo e-mail recebido.
4. Entre com a conta. O trigger cria o perfil com 30 créditos iniciais.

## O que esta etapa entrega
- Cadastro e login com Supabase Auth.
- Perfil individual com 30 créditos de boas-vindas.
- Histórico de gerações isolado por usuário.
- Histórico de movimentações de créditos.
- Função SQL de débito atômico, sem permitir saldo negativo.

A geração de vídeo e pagamentos ainda exigem integrações próprias. Não cadastre chaves de provedores no frontend.
