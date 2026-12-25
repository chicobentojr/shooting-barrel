#!/usr/bin/env bash
# Publica o jogo em https://chicobento.dev/shooting-barrel/ (GitHub Pages, branch gh-pages).
# Publica só o que já está na main do GitHub, nunca arquivos locais. Não troca de branch.
set -euo pipefail

source_dir=prototypes/partida
image=preview.png
git fetch -q origin main
git fetch -q origin gh-pages 2>/dev/null && parent=$(git rev-parse FETCH_HEAD) || parent=
commit=$(git rev-parse origin/main)

GIT_INDEX_FILE=$(mktemp -u)
export GIT_INDEX_FILE
work=$(mktemp -d)
trap 'rm -rf "$GIT_INDEX_FILE" "$work"' EXIT

# Fora do ar ficam testes, robôs, documentação e a fonte da prévia.
git ls-tree --name-only "$commit:$source_dir" | grep -E '\.(html|js|svg)$' | grep -vE '\.test\.js$|^bots\.js$|^og\.html$' |
while read -r file; do
  git update-index --add --cacheinfo "100644,$(git rev-parse "$commit:$source_dir/$file"),$file"
done
git update-index --add --cacheinfo "100644,$(git hash-object -w /dev/null),.nojekyll"

# A imagem de prévia é gerada aqui e só existe no gh-pages: binário não entra na main.
git show "$commit:$source_dir/og.html" > "$work/og.html"
google-chrome --headless --disable-gpu --hide-scrollbars --user-data-dir="$work/chrome" \
  --window-size=1200,630 --screenshot="$work/$image" "file://$work/og.html" 2>/dev/null
size=$(stat -c %s "$work/$image")
if [ "$size" -gt 300000 ]; then
  echo "Prévia com $size bytes: acima de 300 KB o WhatsApp pode ignorar a imagem." >&2
  exit 1
fi
git update-index --add --cacheinfo "100644,$(git hash-object -w "$work/$image"),$image"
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
