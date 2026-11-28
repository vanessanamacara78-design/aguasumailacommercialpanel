# Água Sumaila — Painel Comercial

Repositório independente para o painel central de gestão comercial.

## Separação de ambientes

- Aplicação operacional: `vanessanamacara78-design/remix-of-agua-sumaila` (não alterar neste projeto).
- Supabase operacional: `yejxruifrkpnijdpkdxj` (não utilizar neste painel).
- Supabase comercial: `hlpqfmszmfmkrecnqvzl`.

Este painel utiliza exclusivamente o Supabase comercial. Nunca copiar para cá clientes, facturas, leituras, pagamentos, dívidas ou outros dados operacionais.

## Segurança

- Autenticação por convite; não existe registo público.
- Autorização baseada exclusivamente em `app_metadata.commercial_role` e nas políticas RLS do Supabase.
- Apenas a chave publishable pode ser enviada ao navegador. Nunca colocar `service_role` ou chaves secretas no repositório ou no frontend.
- O primeiro utilizador proprietário deve ser provisionado pelo fluxo seguro de administração do Supabase Auth.

## Publicação

O site será publicado como serviço estático independente no Render, ligado a este repositório. As variáveis `VITE_SUPABASE_URL` e `VITE_SUPABASE_PUBLISHABLE_KEY` serão configuradas no Render, não no Git.

O domínio definitivo será associado posteriormente, quando for adquirido.
