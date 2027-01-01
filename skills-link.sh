#!/usr/bin/env bash
set -euo pipefail

# Claude Code only reads .claude/skills, so each shared skill gets a symlink there.
# Only links that point to .agents/skills are created, changed or removed.

cd "$(dirname "${BASH_SOURCE[0]}")"

source_dir=".agents/skills"
links_dir=".claude/skills"
target_prefix="../../.agents/skills/"

if [[ ! -d "$source_dir" ]]; then
    echo "Missing $source_dir. Run ./skills-init.sh first." >&2
    exit 1
fi

mkdir -p "$links_dir"

# Remove links to skills that no longer exist.
for link in "$links_dir"/*; do
    [[ -L "$link" && "$(readlink "$link")" == "$target_prefix"* ]] || continue
    if [[ ! -f "$link/SKILL.md" ]]; then
        rm "$link"
        git rm -q --cached --ignore-unmatch -- "$link"
        echo "Removed $link"
    fi
done

for skill in "$source_dir"/*/; do
    [[ -f "${skill}SKILL.md" ]] || continue
    name="$(basename "$skill")"
    link="$links_dir/$name"
    if [[ -L "$link" && "$(readlink "$link")" == "$target_prefix$name" ]]; then
        git add -- "$link"
        continue
    fi
    if [[ -e "$link" || -L "$link" ]]; then
        echo "Skipped $link: it already exists and is not a shared skill link." >&2
        continue
    fi
    ln -s "$target_prefix$name" "$link"
    git add -- "$link"
    echo "Linked $link"
done
