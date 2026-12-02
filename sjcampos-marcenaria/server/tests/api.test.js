import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, it, before, after } from 'node:test';
import { createApp } from '../src/app.js';
import { config } from '../src/config.js';
import { createDatabase } from '../src/db/index.js';

const valido = {
  nome: 'Maria Teste',
  telefone: '(12) 99999-0000',
  email: 'maria@exemplo.com',
  ambiente: 'Cozinha Planejada',
  descricao: "Cozinha em L, 3,20 x 2,40 m. Teste com aspas ' e ;",
};

for (const driver of ['sqlite', 'json']) {
  describe(`API de orçamentos (${driver})`, () => {
    let server, db, base, dataDir;

    before(async () => {
      dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sjc-'));
      db = await createDatabase({ dbDriver: driver, dataDir });
      const app = createApp({ db, config });
      await new Promise((ok) => { server = app.listen(0, '127.0.0.1', ok); });
      base = `http://127.0.0.1:${server.address().port}`;
    });

    after(() => {
      server.close();
      db.close();
      fs.rmSync(dataDir, { recursive: true, force: true });
    });

    const post = (body) => fetch(`${base}/api/orcamentos`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body,
    });

    it('salva um pedido válido e o devolve na listagem', async () => {
      const resposta = await post(JSON.stringify(valido));
      assert.equal(resposta.status, 201);
      const lista = await (await fetch(`${base}/api/orcamentos`)).json();
      assert.equal(lista.total, 1);
      assert.equal(lista.pedidos[0].descricao, valido.descricao);
    });

    it('recusa campos inválidos', async () => {
      const resposta = await post(JSON.stringify({ ...valido, email: 'x', nome: 123 }));
      assert.equal(resposta.status, 400);
      const { erros } = await resposta.json();
      assert.deepEqual(Object.keys(erros).sort(), ['email', 'nome']);
    });

    it('responde 400 para JSON malformado', async () => {
      assert.equal((await post('{ruim')).status, 400);
    });

    it('não expõe arquivos do servidor', async () => {
      assert.equal((await fetch(`${base}/server.js`)).status, 404);
    });
  });
}
