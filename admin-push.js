(() => {
  if (!('serviceWorker' in navigator) || !('PushManager' in window)) return;

  const btn = document.createElement('button');
  btn.className = 'btn btn--ghost btn--sm';
  btn.textContent = '🔔 Ativar';
  btn.hidden = true;
  $('#logout').before(btn);

  let reg, vapid;
  const toBytes = s => Uint8Array.from(
    atob((s + '='.repeat((4 - s.length % 4) % 4)).replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));

  async function register() {
    const sub = await reg.pushManager.getSubscription() ||
      await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: toBytes(vapid) });
    await api('/push/inscrever', { method: 'POST', body: sub.toJSON() });
    btn.hidden = true;
  }

  btn.onclick = async () => {
    if (await Notification.requestPermission() !== 'granted') return toast('Permissão negada nas configurações');
    try { await register(); toast('Notificações ativadas'); }
    catch (e) { toast(e.message); }
  };

  async function openFromLink() {
    const q = new URLSearchParams(location.search);
    const id = +q.get('msg');
    if (!id && !q.has('hoje')) return;
    history.replaceState(null, '', location.pathname);
    $('.tab[data-v="agenda"]').click();
    const a = APPTS.find(x => x.id === id);
    closeModal();
    await setDay(a ? a.date : todayK);
    if (a) openMsg(id);
    else if (id) toast('Agendamento não encontrado');
  }

  async function ready() {
    openFromLink();
    try {
      reg = await navigator.serviceWorker.register('/sw.js');
      await navigator.serviceWorker.ready;
      vapid = (await api('/push/chave')).key;
      if (Notification.permission === 'granted') await register();
      else btn.hidden = false;
    } catch (e) { console.error(e); }
  }

  navigator.serviceWorker.addEventListener('message', e => { location.href = e.data.url; });

  const app = $('#app');
  new MutationObserver(() => { if (!app.hidden) ready(); })
    .observe(app, { attributes: true, attributeFilter: ['hidden'] });
  if (!app.hidden) ready();
})();