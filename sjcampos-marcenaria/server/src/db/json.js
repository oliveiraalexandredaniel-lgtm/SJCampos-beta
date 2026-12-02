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
      const registro = {
        id: banco.ultimoId + 1,
        ...dados,
        status: 'novo',
        criadoEm: new Date().toISOString(),
      };
      banco.ultimoId = registro.id;
      banco.orcamentos.push(registro);
      gravar(banco);
      return { id: registro.id, criadoEm: registro.criadoEm };
    },
    listar: () => ler().orcamentos.slice().reverse(),
    close() {},
  };
}
