#!/bin/bash
# ==============================================================
# CodeMind — GitHub Push Script
# Run this script from the codemind/ directory
# ==============================================================

set -e

echo "🚀 Initializing Git repository..."
git init

echo "📝 Adding all files..."
git add -A

echo "💬 Creating initial commit..."
git commit -m "🎉 Initial release: CodeMind AI Programming Assistant

- Full-stack AI programming assistant powered by Xiaomi MiMo-V2.5-Pro
- Python FastAPI backend with async streaming support
- Glassmorphism dark/light theme frontend
- Real-time SSE streaming for instant code generation
- Multi-language support (Python, JS, TS, Java, C++, Go, Rust, etc.)
- Code explanation, review, and optimization features

Built for the MiMo Orbit 100T Token Creator Incentive Program 🧠"

echo "🔗 Adding remote..."
git remote add origin https://github.com/hhdxh1/codemind.git

echo "📤 Pushing to GitHub..."
git branch -M main
git push -u origin main

echo "✅ Done! Visit: https://github.com/hhdxh1/codemind"
