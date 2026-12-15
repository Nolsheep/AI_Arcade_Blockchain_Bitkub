#!/usr/bin/env bash
# เปิดเกมโหมดเดโม (เวอร์ชัน build ลื่นกว่าโหมดพัฒนา): ./demo.sh   → http://localhost:8002
cd "$(dirname "$0")"
fuser -k 8002/tcp >/dev/null 2>&1
echo "กำลัง build..." && npx vite build >/dev/null 2>&1 || { echo "build ล้มเหลว"; exit 1; }
PORT=8002 node server/index.js &
SRV=$!
sleep 2
echo "เกมพร้อมที่ http://localhost:8002 (กด Ctrl+C เพื่อปิด)"
(google-chrome --app=http://localhost:8002 --start-fullscreen --autoplay-policy=no-user-gesture-required >/dev/null 2>&1 || xdg-open http://localhost:8002 >/dev/null 2>&1) &
trap 'kill $SRV 2>/dev/null' EXIT
wait $SRV
