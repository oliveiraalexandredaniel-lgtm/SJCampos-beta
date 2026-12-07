import fs from 'node:fs';
import path from 'node:path';

/**
 * Fallback em arquivo, para um único processo. As operações são síncronas,
 * então duas requisições não se sobrepõem durante a escrita.
 */
export function createJsonDatabase(dataDir) {
  const location = path.join(dataDir, 'orcamentos.json');

  function ler() {
    if (!fs.existsSync(location)) return { ultimoId: 0, orcamentos: [] };
    // Um arquivo corrompido gera erro, para não sobrescrever pedidos existentes.
    return JSON.parse(fs.readFileSync(location, 'utf8'));
  }

  function gravar(conteudo) {
    const temporario = `${location}.tmp`;
    fs.writeFileSync(temporario, JSON.stringify(conteudo, null, 2));
    fs.renameSync(temporario, location);
  }

  return {
    driver: 'json',
    location,
    criar(dados) {
      const banco = ler();
      const agora = new Date().toISOString();
      const registro = {
        id: banco.ultimoId + 1,
        ...dados,
        status: 'novo',
        criadoEm: agora,
        consentimentoEm: dados.aceite_privacidade ? agora : null,
        emailEnviado: false,
      };
      banco.ultimoId = registro.id;
      banco.orcamentos.push(registro);
      gravar(banco);
      return { id: registro.id, criadoEm: registro.criadoEm };
    },
    listar: ({ limite = 100, deslocamento = 0 } = {}) =>
      ler().orcamentos.slice().reverse().slice(deslocamento, deslocamento + limite),
    marcarEmailEnviado(id) {
      const banco = ler();
      const registro = banco.orcamentos.find((pedido) => pedido.id === id);
      if (registro) {
        registro.emailEnviado = true;
        gravar(banco);
      }
    },
    listarPendentesEmail: ({ limite = 100, deslocamento = 0 } = {}) =>
      ler().orcamentos.filter((pedido) => !pedido.emailEnviado).reverse().slice(deslocamento, deslocamento + limite),
    close() {},
  };
}
