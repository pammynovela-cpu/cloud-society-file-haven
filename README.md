# Cloud Society File Haven

Crie um novo projeto chamado Cloud Society, reconstruindo o aplicativo de armazenamento em nuvem que a usuária descreveu anteriormente. Importante: esta é uma reconstrução a partir dos requisitos, não uma cópia do código do projeto antigo.

Objetivo: um app web responsivo inspirado na organização e facilidade de uso do Google Drive, com identidade própria. Nome: Cloud Society. Slogan: “Seus arquivos. Seu espaço. Sua nuvem.”

VISUAL: interface moderna, simples, minimalista e aconchegante. Fundo creme/off-white, neutros quentes, rosé queimado apenas como detalhe e pequenos detalhes dourados. Evitar excesso de rosa e evitar tons azuis estilo Windows/MSN. Layout limpo, elegante, legível e adaptado para celular e desktop.

FUNCIONALIDADES PRINCIPAIS:
1. Autenticação: cadastro, login, logout, recuperação de senha e perfil do usuário.
2. Área “Meu espaço”: listar arquivos e pastas do usuário; criar, renomear, mover e excluir pastas; upload de arquivos; navegação por pastas e breadcrumbs; busca por nome; ordenação por nome, data e tamanho; visualizações em lista e grade.
3. Categorias/atalhos: Recentes, Favoritos, Compartilhados comigo, Compartilhados por mim, Lixeira e Meu espaço.
4. Visualização/preview de formatos comuns quando possível: imagens, PDFs, áudio e vídeo; download de arquivos.
5. Compartilhamento: gerar compartilhamento com permissões de visualização ou edição; permitir revogar compartilhamento; não expor arquivos privados de outros usuários.
6. Lixeira: exclusão lógica, restaurar e exclusão permanente com confirmação.
7. Segurança: cada usuário só acessa seus próprios arquivos, exceto os explicitamente compartilhados. Aplicar autorização no servidor/banco e políticas de acesso; nunca confiar apenas em esconder botões na interface. Validar tamanho, tipo e nome dos arquivos. Não expor chaves secretas no frontend.
8. Interface de armazenamento: mostrar uso/capacidade apenas quando houver dados reais do provedor; não anunciar armazenamento infinito ou ilimitado. A visão do produto é não impor uma cota fixa artificial por usuário, mas a capacidade real depende do serviço de armazenamento e dos custos/limites configurados. Preparar uma camada de serviço de storage para permitir trocar/provisionar o provedor depois.

PÁGINAS: landing/login, painel principal, Meu espaço, Recentes, Favoritos, Compartilhados, Lixeira, Configurações e Perfil.

Comece com uma implementação funcional e consistente, com estados vazios, carregamento, erros e mensagens em português do Brasil. Se algum serviço externo de armazenamento ou configuração de backend exigir credenciais, crie a integração de forma segura e indique claramente o que falta configurar; não invente credenciais nem simule upload persistente como se estivesse funcionando. Priorize primeiro autenticação, estrutura de pastas/arquivos, permissões e interface responsiva.

This project was built with [Lovable](https://lovable.dev).

**Live app**: https://cloud-society-file-haven.lovable.app

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/16efd918-14b0-4350-997c-4be900d49a60).

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: every change made in Lovable is committed straight to this repository.
- **Full ownership**: this code is yours. Push to `main` on GitHub and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```
