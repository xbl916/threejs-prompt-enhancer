#!/usr/bin/env bash
# Install only the reviewer. Usage: bash install.sh /path/to/skills [--update]
set -euo pipefail
[ "$#" -ge 1 ] && [ "$#" -le 2 ] && [[ ${2-} == "" || ${2-} == --update ]] && [ -n "$1" ] || {
  echo "Usage: bash install.sh /path/to/skills [--update]" >&2; exit 2; }
src=$(cd "$(dirname "$0")" && pwd -P)
name=threejs-visual-reviewer
node -e 'if (+process.versions.node.split(".")[0]<20) throw Error("Node >=20 required")'
mkdir -p -- "$1"
root=$(cd "$1" && pwd -P)
dest="$root/$name"
case "$src/" in "$dest/"*) echo '请从技能目录外的仓库安装' >&2; exit 1;; esac
[[ ! -L "$dest" ]] || { echo '目标是符号链接，停止安装' >&2; exit 1; }
files=(SKILL.md README.md package.json package-lock.json example.json LICENSE.upstream scripts/{review,metrics,regression,evidence,art,design,workflow,stage,scene-inspector,geometry-audit,spatial-audit,material-audit,render-audit,motion-audit,camera-planner,selftest}.cjs)
same=1
for f in "${files[@]}"; do
  [[ -s "$src/$f" && ! -L "$src/$f" ]] || { echo "缺少文件 $f" >&2; exit 1; }
  cmp -s "$src/$f" "$dest/$f" || same=0
done
if [[ -e "$dest" ]]; then
  grep -Fxq "name: $name" "$dest/SKILL.md" || { echo '目标不是同名技能' >&2; exit 1; }
  if [[ "$same" == 1 ]] && (cd "$dest" && npm test); then echo "已安装并验证 $dest"; exit 0; fi
  [[ ${2-} == --update ]] || { echo '已有版本，请检查后用 --update 备份更新' >&2; exit 1; }
fi
stage=$(mktemp -d "$root/../review-install.XXXXXXXX")
backup=''
cleanup(){
  if [[ -n "$backup" && -d "$backup" && ! -e "$dest" ]]; then mv -T "$backup" "$dest"; fi
  if [[ -d "$stage" ]]; then rm -rf -- "$stage"; fi
}
trap cleanup EXIT
mkdir "$stage/scripts"
for f in "${files[@]}"; do cp "$src/$f" "$stage/$f"; done
(
  cd "$stage"
  if [[ ${REVIEW_REUSE_DEPS:-0} == 1 ]]; then
    [[ -d "$dest/node_modules" && ! -L "$dest/node_modules" ]] && cmp -s package.json "$dest/package.json" && cmp -s package-lock.json "$dest/package-lock.json" || {
      echo '未找到匹配的旧依赖，已停止离线更新' >&2; exit 1; }
    cp -a "$dest/node_modules" .
    npm ls --offline --omit=dev --all >/dev/null
    if [[ -z ${REVIEW_CHROMIUM:-} && -f "$dest/.chromium-path" ]]; then
      export REVIEW_CHROMIUM="$(cat "$dest/.chromium-path")"
    fi
  else
    npm ci --ignore-scripts --no-audit --no-fund
  fi
  if [[ -n ${REVIEW_CHROMIUM:-} ]]; then
    [[ "$REVIEW_CHROMIUM" = /* && -x "$REVIEW_CHROMIUM" ]] || { echo 'REVIEW_CHROMIUM 必须是可执行文件绝对路径'; exit 1; }
    printf '%s' "$REVIEW_CHROMIUM" > .chromium-path
  elif [[ ${REVIEW_REUSE_DEPS:-0} != 1 ]]; then
    ./node_modules/.bin/playwright install chromium --only-shell
  fi
  npm test
)
if [[ -e "$dest" ]]; then
  backup=$(mktemp -d "$root/../review-backup.XXXXXXXX")/$name
  mv -T "$dest" "$backup"
  echo "旧版已备份至 $backup"
fi
mv -T "$stage" "$dest"
echo "已通过浏览器测试并安装 $dest"
