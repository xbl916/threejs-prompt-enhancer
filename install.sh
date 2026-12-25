#!/usr/bin/env bash
# Bash + Linux coreutils. Only copy Markdown, no network or service changes.
set -eu
src=$(cd "$(dirname "$0")" && pwd -P)
name=threejs-prompt-enhancer
root=${1:-"$PWD/.dsh/skills"}
if [ "$#" -gt 2 ] || { [ "${2:-}" != "" ] && [ "${2:-}" != "--update" ]; }; then
  echo 'Usage: bash install.sh [skills-directory] [--update]' >&2
  exit 2
fi
case "$root" in /*) ;; *) root="$PWD/$root";; esac
files=(SKILL.md)
for f in "${files[@]}"; do
  [ -f "$src/$f" ] && [ -s "$src/$f" ] && [ ! -L "$src/$f" ] || { echo "无效源文件 $f" >&2; exit 1; }
done
grep -qx "name: $name" "$src/SKILL.md"
mapfile -t chapters < <(grep -E '^# [0-9]+ · .+' "$src/SKILL.md")
[[ ${#chapters[@]} == 26 ]] || { echo "应有 26 章" >&2; exit 1; }
for i in "${!chapters[@]}"; do
  printf -v n '%02d' "$((i+1))"
  [[ ${chapters[i]} == "# $n · "* ]] || { echo "章节顺序异常 $n" >&2; exit 1; }
done
tail -n 1 "$src/SKILL.md" | grep -Fxq '<!-- threejs-prompt-enhancer:single-file:end -->' || { echo '文件不完整' >&2; exit 1; }
mkdir -p "$root"
root=$(cd "$root" && pwd -P)
dest="$root/$name"
case "$src/" in "$dest/"*) echo '请在目标目录外解压后安装' >&2; exit 1;; esac
[ ! -L "$dest" ] || { echo '跳过符号链接目标' >&2; exit 1; }
tmp=$(mktemp -d "$root/.threejs-stage.XXXXXXXX")
backup=''
cleanup() {
  if [ -n "$backup" ] && [ -d "$backup" ] && [ ! -e "$dest" ]; then mv -T "$backup" "$dest"; fi
  if [ -d "$tmp" ]; then rm -rf -- "$tmp"; fi
}
trap cleanup EXIT
for f in "${files[@]}"; do
  cp "$src/$f" "$tmp/$f"
  cmp "$src/$f" "$tmp/$f"
done
if [ -e "$dest" ]; then
  [ -d "$dest" ] && [ -f "$dest/SKILL.md" ] && grep -qx "name: $name" "$dest/SKILL.md" || { echo "目标不是同名技能 $dest" >&2; exit 1; }
  if diff -qr "$tmp" "$dest" >/dev/null; then echo "内容一致 $dest"; exit 0; fi
  [ "${2:-}" = "--update" ] || { echo '已有不同内容。检查后使用 --update 备份升级' >&2; exit 1; }
  parent=$(mktemp -d "$root/../threejs-backup.XXXXXXXX")
  backup="$parent/$name"
  mv -T "$dest" "$backup"
  echo "旧目录已备份 $backup"
fi
mv -T "$tmp" "$dest"
echo "已安装 $dest，需在 DSH 中验证加载"
