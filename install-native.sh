#!/usr/bin/env bash
set -euo pipefail
src=$(cd "$(dirname "$0")" && pwd -P)
home=${DSH_HOME:-$HOME/.dsh}
root=${DSH_THREE_SKILLS:-$home/skills}
target=${1:-$home}
[[ $# -le 1 && -n "$target" && "$target" != -* && -n "$root" ]] || exit 2
mkdir -p "$target" "$root"
root=$(cd "$root" && pwd -P)
dest="$root/threejs-director"
[[ ! -L "$dest" && ! -L "$target/AGENTS.md" && "$dest" != "$src/threejs-director" ]] || exit 1
if [[ -e "$dest" ]]; then grep -qx 'name: threejs-director' "$dest/SKILL.md"; fi
bash "$src/install.sh" "$root" --update
bash "$src/threejs-visual-reviewer/install.sh" "$root" --update
tmp=$(mktemp -d "$root/.native.XXXXXXXX")
trap 'rm -rf -- "$tmp"' EXIT
cp "$src"/threejs-director/{SKILL.md,director.cjs,entry.md} "$tmp/"
node --check "$tmp/director.cjs"
if [[ ! -e "$dest" ]] || ! diff -qr "$dest" "$tmp" >/dev/null; then
  bak=''
  if [[ -e "$dest" ]]; then
    bak=$(mktemp -d "$root/../director-backup.XXXXXXXX")/threejs-director
    mv -T "$dest" "$bak"
    echo "备份 $bak"
  fi
  mv -T "$tmp" "$dest" || { if [[ -n "$bak" ]]; then mv -T "$bak" "$dest"; fi; exit 1; }
fi
node - "$target/AGENTS.md" "$dest/entry.md" <<'JS'
const fs=require('node:fs'),assert=require('node:assert/strict')
const [p,entry]=process.argv.slice(2)
const old=fs.existsSync(p)?fs.readFileSync(p,'utf8'):'',rule=fs.readFileSync(entry,'utf8').trim()
const begin='<!-- threejs-director:start -->',end='<!-- threejs-director:end -->'
const a=old.indexOf(begin),b=old.indexOf(end)
assert((a===-1&&b===-1)||(a>=0&&b>a&&a===old.lastIndexOf(begin)&&b===old.lastIndexOf(end)),'已有标记异常，未改 AGENTS.md')
const next=a<0?old+(old?'\n\n':'')+rule+'\n':old.slice(0,a)+rule+old.slice(b+end.length)
if(next!==old){
 if(fs.existsSync(p)){const backup=p+'.backup-'+Date.now();fs.copyFileSync(p,backup,fs.constants.COPYFILE_EXCL);console.log('备份',backup)}
 const tmp=p+'.tmp-'+process.pid
 fs.writeFileSync(tmp,next,{flag:'wx',mode:fs.existsSync(p)?fs.statSync(p).mode:0o600})
 fs.renameSync(tmp,p)
}
console.log('自然语言入口',p,'请新开 DSH 标准会话')
JS
