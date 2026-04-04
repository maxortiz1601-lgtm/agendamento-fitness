
const express = require('express');
const sqlite3 = require('sqlite3').verbose();
const bodyParser = require('body-parser');
const ExcelJS = require('exceljs');
const cors = require('cors');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');

const app = express();
app.use(cors());
app.use(bodyParser.json());
app.use(express.static('public'));

const SECRET = 'admin123';

const db = new sqlite3.Database('./database.db');

db.serialize(() => {
  db.run(`CREATE TABLE IF NOT EXISTS usuarios (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    email TEXT,
    senha TEXT
  )`);

  db.run(`CREATE TABLE IF NOT EXISTS agendamentos (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    nome TEXT,
    email TEXT,
    data TEXT,
    turma TEXT,
    horario TEXT
  )`);

  const senhaHash = bcrypt.hashSync('admin123', 8);
  db.get("SELECT * FROM usuarios WHERE email='admin@admin.com'", (err, row) => {
    if (!row) {
      db.run("INSERT INTO usuarios (email, senha) VALUES (?, ?)", ['admin@admin.com', senhaHash]);
    }
  });
});

const turmas = {
  '2026-04-14': [
    { turma: 'Turma 1', horario: '11:00 às 11:20' },
    { turma: 'Turma 2', horario: '11:40 às 12:00' }
  ],
  '2026-04-15': [
    { turma: 'Turma 1', horario: '15:00 às 15:20' },
    { turma: 'Turma 2', horario: '15:40 às 16:00' }
  ]
};

app.post('/login', (req, res) => {
  const { email, senha } = req.body;
  db.get("SELECT * FROM usuarios WHERE email=?", [email], (err, user) => {
    if (!user) return res.status(404).send('Usuário não encontrado');
    const valid = bcrypt.compareSync(senha, user.senha);
    if (!valid) return res.status(401).send('Senha inválida');
    const token = jwt.sign({ id: user.id }, SECRET);
    res.json({ token });
  });
});

function verificarToken(req, res, next) {
  const token = req.headers['authorization'];
  if (!token) return res.status(403).send('Token necessário');
  jwt.verify(token, SECRET, (err) => {
    if (err) return res.status(401).send('Token inválido');
    next();
  });
}

app.post('/agendar', (req, res) => {
  const { nome, email, data, turma } = req.body;
  const turmaSelecionada = turmas[data]?.find(t => t.turma === turma);
  if (!turmaSelecionada) return res.status(400).send('Erro');

  db.get("SELECT * FROM agendamentos WHERE email=? AND data=?", [email, data], (err, row) => {
    if (row) return res.send('Você já agendou neste dia');

    db.run(
      "INSERT INTO agendamentos (nome,email,data,turma,horario) VALUES (?,?,?,?,?)",
      [nome, email, data, turma, turmaSelecionada.horario],
      () => res.send('Agendado com sucesso')
    );
  });
});

app.get('/admin/agendamentos', verificarToken, (req, res) => {
  db.all("SELECT * FROM agendamentos", [], (err, rows) => {
    res.json(rows);
  });
});

app.delete('/admin/agendamento/:id', verificarToken, (req, res) => {
  db.run("DELETE FROM agendamentos WHERE id=?", [req.params.id], () => {
    res.send('Cancelado');
  });
});

app.get('/', (req, res) => {
  res.sendFile(__dirname + '/public/index.html');
});

app.get('/admin/exportar', verificarToken, async (req, res) => {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet('Agendamentos');

  sheet.columns = [
    { header: 'Nome', key: 'nome' },
    { header: 'Email', key: 'email' },
    { header: 'Data', key: 'data' },
    { header: 'Turma', key: 'turma' },
    { header: 'Horário', key: 'horario' }
  ];

  db.all("SELECT * FROM agendamentos", [], async (err, rows) => {
    rows.forEach(r => sheet.addRow(r));
    res.setHeader('Content-Disposition', 'attachment; filename=agendamentos.xlsx');
    await workbook.xlsx.write(res);
    res.end();
  });
});

app.listen(3000, () => console.log('Rodando em http://localhost:3000'));
