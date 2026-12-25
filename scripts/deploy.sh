#!/usr/bin/env bash
# Publica o jogo em https://chicobento.dev/shooting-barrel/ (GitHub Pages, branch gh-pages).
# Publica só o que já está na main do GitHub, nunca arquivos locais. Não troca de branch.
set -euo pipefail

source_dir=prototypes/partida
git fetch -q origin main
git fetch -q origin gh-pages 2>/dev/null && parent=$(git rev-parse FETCH_HEAD) || parent=
commit=$(git rev-parse origin/main)

GIT_INDEX_FILE=$(mktemp -u)
export GIT_INDEX_FILE
trap 'rm -f "$GIT_INDEX_FILE"' EXIT

# Fora do ar ficam testes, robôs e documentação.
git ls-tree --name-only "$commit:$source_dir" | grep -E '\.(html|js)$' | grep -vE '\.test\.js$|^bots\.js$' |
while read -r file; do
  git update-index --add --cacheinfo "100644,$(git rev-parse "$commit:$source_dir/$file"),$file"
done
git update-index --add --cacheinfo "100644,$(git hash-object -w /dev/null),.nojekyll"
tree=$(git write-tree)

if [ -n "$parent" ] && [ "$(git rev-parse "$parent^{tree}")" = "$tree" ]; then
  echo "Nada novo para publicar."
  exit 0
fi

new=$(git commit-tree "$tree" ${parent:+-p "$parent"} -m "deploy: ${commit:0:7}")
if [ "${1:-}" = "--dry-run" ]; then
  git ls-tree --name-only "$new"
  exit 0
fi
git push -q origin "$new:refs/heads/gh-pages"
echo "Enviado: main ${commit:0:7}. Entra no ar em cerca de um minuto."
