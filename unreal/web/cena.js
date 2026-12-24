// Carregado antes do motor: lê do navegador a cena que o Tour virtual deixou (?cena=…) e a entrega ao jogo em globalThis.ifcTour.
(() => {
  const id = new URLSearchParams(location.search).get("cena"), t = (globalThis.ifcTour = { estado: "lendo", bytes: null, titulo: "", avisar: null });
  let caixa = null;
  t.avisar = (texto, erro) => {
    if (!texto) { caixa?.remove(); caixa = null; return; }
    if (!caixa) { caixa = document.createElement("div"); caixa.setAttribute("role", "status"); caixa.style.cssText = "position:fixed;left:50%;bottom:32px;transform:translateX(-50%);z-index:9999;padding:12px 18px;border-radius:12px;background:#14181fdd;color:#fff;font:15px system-ui,sans-serif;max-width:90vw;text-align:center"; (document.body ?? document.documentElement).append(caixa); }
    caixa.textContent = texto; if (erro) caixa.style.background = "#8a1f1fee";
  };
  const falha = (m) => { t.estado = "falhou"; t.erro = m; addEventListener("DOMContentLoaded", () => t.avisar(m, true)); if (document.body) t.avisar(m, true); };
  if (!id || !/^cena:[a-z0-9]+$/.test(id)) { falha("Abra o Unreal pelo botão do Tour virtual: esta página precisa de uma cena."); return; }
  const r = indexedDB.open("ifc-tour", 1);
  r.onupgradeneeded = () => r.result.createObjectStore("tours", { keyPath: "id" });
  r.onerror = () => falha("O navegador não deixou ler a cena.");
  r.onsuccess = () => {
    const g = r.result.transaction("tours", "readonly").objectStore("tours").get(id);
    g.onerror = () => falha("O navegador não deixou ler a cena.");
    g.onsuccess = async () => {
      if (!g.result) { falha("Esta cena não está mais neste navegador. Volte ao Tour virtual e abra o Unreal de novo."); return; }
      try { t.bytes = new Uint8Array(await g.result.bytes.arrayBuffer()); t.titulo = g.result.title; t.estado = "pronta"; if (t.titulo) document.title = `${t.titulo} · Unreal`; } catch { falha("Não foi possível ler a cena."); } finally { r.result.close(); }
    };
  };
})();
