@echo off
cd /d "%~dp0"
where claude >nul 2>nul
if errorlevel 1 (
  echo Claude Code not found. Install: npm install -g @anthropic-ai/claude-code  or open this folder in the Claude desktop app, Code tab.
  pause
  exit /b 1
)
claude "Read CLAUDE.md fully. It is the brief for this project. Start with step 1 of the work order. Reply in Russian."
