/* ════ 16. 시작 ════
   로그인이 확인된 뒤에만 불러서, 그 전에는 IndexedDB를 열지 않음 */
async function openApp() {
  try { db = await openDB(); await reload(); await loadBase(); } catch (e) { console.warn(e); $('#page').innerHTML = '<div class="empty"><h2>저장 공간을 열 수 없어요</h2><p class="sub">개인정보 보호 모드를 끄거나 다른 브라우저에서 열어 주세요. 저장할 수 없는 상태라 입력을 막아 두었어요.</p></div>'; return; }
  try { bc = new BroadcastChannel('lotmaker'); bc.onmessage = async () => { await reload(); await loadBase(); refresh(); }; } catch {}
  render(); document.body.dataset.ready = 1;
  sweepPhotos().catch(() => {});
  const d = await kvGet('draft:recipe'); if (d) { if (await ask('작성하던 레시피가 있어요', `<p><b>${esc(d.ed.name || '이름 없는 레시피')}</b><br>이어서 쓸까요?</p>`, '이어서 쓰기', false, '버리기')) recipeForm(d.key ? get('recipes', d.key) || null : null, d.ed); else await kvDel('draft:recipe'); }
}
if ('serviceWorker' in navigator && isSecureContext && !window.claude) navigator.serviceWorker.register('./sw.js', { scope: './', updateViaCache: 'none' }).catch(() => {});
Gate.start({ cfg: K_SB, open: openApp });
</script>
</body>
</html>
