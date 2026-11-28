#!/usr/bin/env bash
# ============================================================
# CI 脚本：一键测试 + 部署游戏 repo
# 用法：./ci.sh [test|deploy|all]
# ============================================================
set -euo pipefail

REPO_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../repo" && pwd)"
BASE_URL="${ATLAS_BASE_URL:-http://127.0.0.1:8099}"
FN_HOST="fn.localhost"

run_tests() {
  echo "── 引擎单测 ──"
  cd "$REPO_DIR"
  node --test test/engine.test.mjs 2>&1 | grep -E '^. (pass|fail)|# (pass|fail|tests)'
}

run_elyfn_ci() {
  echo "── elyfn CI 函数 ──"
  curl -s --noproxy '*' -m 20 -X POST "$BASE_URL/game/ci" \
    -H "Host: $FN_HOST" -H "Content-Type: application/json" -d '{}' 2>&1 | \
    node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{try{const j=JSON.parse(s);console.log("elyfn CI:",j.summary||j.error)}catch{console.log("elyfn CI: (无响应)")}})'
}

verify_endpoints() {
  echo "── harness 端点验证 ──"
  for p in / /api/health /repos /pi/health; do
    printf '%-12s -> ' "$p"
    curl -s --noproxy '*' -m 5 -o /dev/null -w '%{http_code}\n' "$BASE_URL$p"
  done
  printf '%-12s -> ' "fn.localhost"
  curl -s --noproxy '*' -m 5 -o /dev/null -w '%{http_code}\n' -H "Host: $FN_HOST" "$BASE_URL/"
}

deploy() {
  echo "── 部署 elyfn CI 函数 ──"
  curl -s --noproxy '*' -m 30 -X PUT "$BASE_URL/game/ci.js" \
    -H "Authorization: Bearer ${ELYFN_ADMIN_KEY:-change-me-elyfn-admin-key}" \
    -H "Host: $FN_HOST" \
    -F "file=@$(dirname "${BASH_SOURCE[0]}")/elyfn-ci.js;filename=ci.js" 2>&1 | grep -oE '"success":true|"error":"[^"]*"'
  echo "── 部署完成，跑 CI ──"
  run_elyfn_ci
}

case "${1:-all}" in
  test) run_tests; run_elyfn_ci ;;
  verify) verify_endpoints ;;
  deploy) deploy ;;
  all) run_tests; verify_endpoints; deploy ;;
  *) echo "用法: $0 [test|verify|deploy|all]"; exit 1 ;;
esac
