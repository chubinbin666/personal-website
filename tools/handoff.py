"""Generate a local handoff snapshot from a full Git checkout, without network access."""
from pathlib import Path
import subprocess
import sys


def git(*args):
    return subprocess.check_output(["git", *args], text=True).strip()


def snapshot():
    if git("rev-parse", "--is-shallow-repository") == "true":
        raise SystemExit("浅克隆无法可靠比较历史，请先获取完整历史。")
    base = "refs/remotes/origin/main"
    sha = git("rev-parse", "--verify", base)
    branch = git("branch", "--show-current") or "分离 HEAD"
    print("# 本地交接快照（未联网，需另查开放 PR 和部署）")
    print(f"基线 origin/main {sha}")
    print(f"工作区 {branch} {git('rev-parse', 'HEAD')}，" +
          ("有未提交内容" if git("status", "--porcelain") else "干净"))
    refs = git("for-each-ref", "--format=%(refname)", "refs/remotes/origin/", "refs/heads/")
    print("\n## 含主线之外提交的分支")
    for ref in refs.splitlines():
        if ref in (base, "refs/remotes/origin/HEAD"):
            continue
        tip = git("rev-parse", ref)
        behind, ahead = map(int, git("rev-list", "--left-right", "--count",
                                     sha + "..." + tip).split())
        if not ahead:
            continue
        print(f"- {ref} @ {tip[:12]}，独有 {ahead}，落后 {behind}")
        common = subprocess.run(["git", "merge-base", sha, tip],
                                capture_output=True, text=True, check=False)
        if common.returncode:
            print("  无法确定共同基线，请人工核查")
            continue
        def changed(end):
            return set(git("-c", "core.quotePath=false", "diff", "--name-only",
                           common.stdout.strip(), end).splitlines())
        overlap = sorted(changed(sha) & changed(tip))
        if overlap:
            print("  双方改动（需复核，并非确定冲突）：" + "、".join(overlap))
    print("\n## 主线交接入口")
    for path in ["AGENTS.md", "docs/PROGRESS.md", "docs/DECISIONS.md",
                 "docs/REQUIREMENTS.md"]:
        git("cat-file", "-e", sha + ":" + path)
        print("- " + path)


if __name__ == "__main__":
    try:
        snapshot()
    except subprocess.CalledProcessError:
        sys.exit("交接检查未完成，请检查 Git 工作区、origin/main 和入口文件。")
