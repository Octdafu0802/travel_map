#!/bin/zsh
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
APP_DIR="$SCRIPT_DIR/route-map-studio"
URL="http://localhost:5173/"

clear
echo "========================================"
echo "  RouteMap Studio · 有机旅行路线图工坊"
echo "========================================"
echo ""

# 如果服务已经在 5173 端口运行，直接打开浏览器并允许按回车关闭
if lsof -i :5173 -sTCP:LISTEN >/dev/null 2>&1; then
  echo "检测到路线图工坊已经在运行，正在为你打开浏览器..."
  open "$URL"
  echo ""
  echo "访问地址：$URL"
  echo "提示：如需彻底停止当前后台运行的服务，可按 s 后回车；直接关闭窗口则保持运行。"
  read -r choice
  if [[ "$choice" == "s" || "$choice" == "S" ]]; then
    lsof -ti :5173 | xargs kill 2>/dev/null
    echo "服务已停止。"
  fi
  exit 0
fi

if [ ! -d "$APP_DIR" ]; then
  echo "未找到项目目录：$APP_DIR"
  exit 1
fi

cd "$APP_DIR" || exit 1

echo "正在启动本地服务，请稍候..."

# 后台等待端口就绪后自动打开浏览器
(
  for _ in {1..40}; do
    if lsof -i :5173 -sTCP:LISTEN >/dev/null 2>&1; then
      open "$URL"
      break
    fi
    sleep 0.25
  done
) &

echo "启动完成后将自动打开浏览器：$URL"
echo "用完后直接关闭此窗口（或按 Control + C）即可停止服务。"
echo ""

exec npm run dev -- --port 5173 --strictPort
