import express from 'express';
import cors from 'cors';
import bodyParser from 'body-parser';
import fs from 'fs';
import dotenv from 'dotenv';
import { startBot, stopBot, getPendingMail, clearPendingMail, confirmPendingMail } from './bot.js';

dotenv.config();
const app = express();
app.use(cors());
app.use(bodyParser.json());

const CREDENTIALS_FILE = './credentials.json';

// --- Загружаем креды ---
let credentials;
if (fs.existsSync(CREDENTIALS_FILE)) {
    credentials = JSON.parse(fs.readFileSync(CREDENTIALS_FILE, 'utf8'));
} else {
    credentials = {
        email: process.env.IMAP_USER,
        password: process.env.IMAP_PASS
    };
}

// --- API ---
app.get('/start', (req, res) => {
    stopBot();
    startBot(credentials);
    res.send('Бот запущен');
});

app.get('/stop', (req, res) => {
    stopBot();
    res.send('Бот остановлен');
});

app.get('/pending', (req, res) => {
    const pending = getPendingMail();
    res.json(pending ? { info: pending.info } : {});
});

app.get('/confirm', async (req, res) => {
    await confirmPendingMail();
    res.send('Подтверждено');
});

app.get('/cancel', (req, res) => {
    clearPendingMail();
    res.send('Отменено');
});

app.get('/credentials', (req, res) => {
    res.json({ email: credentials.email });
});

app.post('/credentials', (req, res) => {
    const { email, password } = req.body;
    if (!email || !password) return res.status(400).send('Нужен email и пароль');

    credentials = { email, password };

    // 💾 Сохраняем новые креды в файл
    fs.writeFileSync(CREDENTIALS_FILE, JSON.stringify(credentials));

    stopBot();
    startBot(credentials);
    res.send('Креды обновлены и бот перезапущен');
});

app.listen(3000, () => {
    console.log('🚀 Server running at http://localhost:3000');
    console.log(`📥 IMAP connected as ${credentials.email}`);
});
