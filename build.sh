#!/bin/sh
# src의 조각을 순서대로 이어 붙여 index.html을 만듦 (다른 도구 필요 없음)
cd "$(dirname "$0")/src" && cat head.html core.js io.js sync.js ui.js views.js actions.js gate.js boot.js > ../index.html
