#!/usr/bin/env bash
# Optional, repo-local setup. No global hooks, API keys or logins.
set -euo pipefail
cd "$(dirname "$0")/.."
umask 077
mkdir -p .superpowers/tools .claude/skills
root="$PWD/.superpowers/tools"
if [[ "$(uname -sm)" != "Linux x86_64" ]]; then
  echo "Este instalador usa a distribuição Linux x86_64 do RTK." >&2
  exit 1
fi
npm install --prefix "$root" --no-audit --no-fund --save-exact @anthropic-ai/claude-code@2.1.358
curl -fsSL https://github.com/rtk-ai/rtk/releases/download/v1.4.0/rtk-oss-x86_64-unknown-linux-musl.tar.gz -o "$root/rtk.tgz"
echo "73a40ba6c7a1c4d2dc92f59976dfb043203e52d714d20efc906297a254a7a838  $root/rtk.tgz" | sha256sum -c -
tar xzf "$root/rtk.tgz" -C "$root" rtk LICENSE
sp=522986dabe61efd8bee711a6ffe30df679cf6195
curl -fsSL "https://codeload.github.com/obra/superpowers/tar.gz/$sp" -o "$root/sp.tar.gz"
tar xzf "$root/sp.tar.gz" -C "$root" "superpowers-$sp/skills/test-driven-development" \
  "superpowers-$sp/skills/verification-before-completion" "superpowers-$sp/LICENSE"
for skill in test-driven-development verification-before-completion; do
  cp -Rn "$root/superpowers-$sp/skills/$skill" .claude/skills/
done
name=claude-automation-recommender
ref=c9308d8f85c0dd11919e9c9620743e5246980241
base="https://raw.githubusercontent.com/anthropics/claude-plugins-official/$ref/plugins/claude-code-setup/skills/$name"
mkdir -p "$root/$name/references"
for path in SKILL.md references/{hooks-patterns,mcp-servers,plugins-reference,skills-reference,subagent-templates}.md; do
  curl -fsSL "$base/$path" -o "$root/$name/$path"
done
cp -Rn "$root/$name" .claude/skills/
printf 'export PATH="%s:%s/node_modules/.bin:$PATH"\nexport RTK_NO_TELEMETRY=1\n' "$root" "$root" > "$root/activate.sh"
"$root/rtk" --version
"$root/node_modules/.bin/claude" --version
echo 'Ative com source .superpowers/tools/activate.sh'
