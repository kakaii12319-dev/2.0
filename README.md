# Novo AI Studio

Plataforma web para criação de vídeos, animações de imagens, avatares falantes e histórias com IA.

## Stack
- Next.js 15 / React 19 / TypeScript
- Supabase (planejado: autenticação, banco e storage)
- Provedores de geração de vídeo (integração pendente)
- Render (deploy planejado)

## Rodar localmente
```bash
npm install
npm run dev
```

Abra http://localhost:3000.

## Estado atual
A primeira entrega contém a interface responsiva do estúdio e os quatro fluxos de criação em modo de demonstração. Nenhuma geração é simulada como concluída: para gerar mídia real, configure um provedor de IA e suas credenciais no servidor.

## Variáveis
Copie `.env.example` para `.env.local` e preencha somente quando os serviços forem configurados. Nunca exponha chaves secretas no navegador.

## Próximas etapas
1. Supabase Auth, tabelas e políticas RLS.
2. Upload seguro de imagens e armazenamento de resultados.
3. Adaptador de provedor de vídeo com fila, webhook e estados de geração.
4. Créditos transacionais e prevenção de saldo negativo.
5. Assinaturas e webhooks de pagamento.
6. Painel administrativo e implantação.


## Autenticação e banco de dados
Consulte [SUPABASE_SETUP.md](./SUPABASE_SETUP.md) para configurar cadastro, login, perfil e créditos iniciais. Execute a migração SQL antes de testar o login.
