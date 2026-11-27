#!/usr/bin/env bash
# Cài đặt một lần trên máy EC2 mới (Ubuntu 24.04, ARM64): swap 2 GB, Docker, múi giờ,
# khóa SSH chỉ đọc để máy kéo code từ repo private.
# Chạy: bash setup-server.sh   (user ubuntu, có sudo)
set -euo pipefail

echo "== Múi giờ Asia/Ho_Chi_Minh"
sudo timedatectl set-timezone Asia/Ho_Chi_Minh

echo "== Swap 2 GB"
if ! swapon --show | grep -q '/swapfile'; then
  sudo fallocate -l 2G /swapfile
  sudo chmod 600 /swapfile
  sudo mkswap /swapfile
  sudo swapon /swapfile
  echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab >/dev/null
  echo 'vm.swappiness=10' | sudo tee /etc/sysctl.d/99-swappiness.conf >/dev/null
  sudo sysctl --system >/dev/null
fi
free -h

echo "== Docker"
if ! command -v docker >/dev/null; then
  sudo apt-get update -y
  sudo apt-get install -y docker.io docker-compose-v2 git
  sudo systemctl enable --now docker
  sudo usermod -aG docker "$USER"
fi
docker --version || true

echo "== Giới hạn log của Docker để không đầy ổ"
sudo tee /etc/docker/daemon.json >/dev/null <<'JSON'
{ "log-driver": "json-file", "log-opts": { "max-size": "10m", "max-file": "3" } }
JSON
sudo systemctl restart docker

echo "== Khóa SSH để kéo code từ GitHub (deploy key chỉ đọc)"
KEY="$HOME/.ssh/github_deploy"
if [ ! -f "$KEY" ]; then
  ssh-keygen -t ed25519 -N "" -C "momo-antiscam-ec2" -f "$KEY" >/dev/null
  cat >> "$HOME/.ssh/config" <<CFG
Host github.com
  IdentityFile $KEY
  IdentitiesOnly yes
CFG
  chmod 600 "$HOME/.ssh/config"
fi
ssh-keyscan -t ed25519 github.com >> "$HOME/.ssh/known_hosts" 2>/dev/null
sort -u -o "$HOME/.ssh/known_hosts" "$HOME/.ssh/known_hosts"

echo
echo "Thêm khóa công khai dưới đây vào GitHub: repo > Settings > Deploy keys > Add deploy key"
echo "(để trống ô Allow write access):"
echo
cat "$KEY.pub"
echo
echo "Xong thì đăng xuất rồi SSH lại để nhóm docker có hiệu lực, sau đó clone repo:"
echo "  git clone git@github.com:IkenUyh/ag.md-momocontest-2026.git ~/app"
