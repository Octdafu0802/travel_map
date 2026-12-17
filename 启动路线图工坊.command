#!/bin/zsh
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"

SCRIPT_DIR="$(cd "$(dirname "$0")" && pwd)"
APP_DIR="$SCRIPT_DIR/route-map-studio"
PORT=5174
URL="http://localhost:$PORT/"

clear
echo "=============================================="
echo "  RouteMap Studio v2.2 · 有机旅行路线图工坊"
echo "=============================================="
echo ""

if ! command -v npm >/dev/null 2>&1; then
  echo "未检测到 Node.js / npm，请先安装 Node.js (https://nodejs.org/)"
  read -r "?按回车键退出..."
  exit 1
fi

if lsof -i :$PORT -sTCP:LISTEN >/dev/null 2>&1; then
  echo "检测到路线图工坊已经在运行，正在为你打开浏览器..."
  open "$URL"
  echo ""
  echo "访问地址：$URL"
  echo "提示：如需彻底停止当前后台运行的服务，可按 s 后回车；直接关闭窗口则保持运行。"
  read -r choice
  if [[ "$choice" == "s" || "$choice" == "S" ]]; then
    lsof -ti :$PORT | xargs kill 2>/dev/null
    echo "服务已停止。"
  fi
  exit 0
fi

if [ ! -d "$APP_DIR" ]; then
  echo "未找到项目目录：$APP_DIR"
  exit 1
fi

cd "$APP_DIR" || exit 1

if [ ! -d "node_modules" ]; then
  echo "首次运行，正在自动安装依赖（约需 20 秒）..."
  npm install || exit 1
  echo ""
fi

echo "正在启动本地服务 (端口 $PORT)，请稍候..."

(
  for _ in {1..40}; do
    if lsof -i :$PORT -sTCP:LISTEN >/dev/null 2>&1; then
      open "$URL"
      break
    fi
    sleep 0.25
  done
) &

echo "启动完成后将自动打开浏览器：$URL"
echo "用完后直接关闭此窗口（或按 Control + C）即可停止服务。"
echo ""

exec npm run dev -- --port $PORT --strictPort
