import express from 'express';
import cors from 'cors';
import bodyParser from 'body-parser';
import fs from 'fs';
import dotenv from 'dotenv';
import {
    startBot,
    stopBotByUser,
    getBot
} from './bot.js';

dotenv.config();
const app = express();
app.use(cors());
app.use(bodyParser.json());

const CREDENTIALS_FILE = './credentials.json';

// --- Загружаем креды всех пользователей ---
let allCredentials = {};
if (fs.existsSync(CREDENTIALS_FILE)) {
    allCredentials = JSON.parse(fs.readFileSync(CREDENTIALS_FILE, 'utf8'));
}

// --- API ---
// Старт бота для конкретного userId
app.post('/start', (req, res) => {
    const { userId } = req.body;
    if (!userId || !allCredentials[userId]) {
        return res.status(400).send('Не указан userId или нет сохранённых кредов');
    }
    startBot(allCredentials[userId], userId);
    res.send(`Бот запущен для ${userId}`);
});

// Стоп бота для userId
app.post('/stop', (req, res) => {
    const { userId } = req.body;
    if (!userId) return res.status(400).send('Не указан userId');

    stopBotByUser(userId);
    res.send(`Бот остановлен для ${userId}`);
});

// Получить pending mail для userId
app.get('/pending', (req, res) => {
    const userId = req.query.userId;
    if (!userId) return res.status(400).send('Не указан userId');

    const bot = getBot(userId);
    if (!bot) return res.json({});

    const pending = bot.getPendingMail();
    res.json(pending ? { info: pending.info } : {});
});

// Подтверждение письма для userId
app.post('/confirm', async (req, res) => {
    const { userId } = req.body;
    if (!userId) return res.status(400).send('Не указан userId');

    const bot = getBot(userId);
    if (!bot) return res.status(400).send('Бот не запущен для этого userId');

    await bot.confirmPendingMail();
    res.send('Подтверждено');
});

// Отмена письма для userId
app.post('/cancel', (req, res) => {
    const { userId } = req.body;
    if (!userId) return res.status(400).send('Не указан userId');

    const bot = getBot(userId);
    if (!bot) return res.status(400).send('Бот не запущен для этого userId');

    bot.clearPendingMail();
    res.send('Отменено');
});

// Получить credentials конкретного userId
app.get('/credentials', (req, res) => {
    const userId = req.query.userId;
    if (!userId) return res.status(400).send('Не указан userId');

    const creds = allCredentials[userId];
    if (!creds) return res.status(404).send('Нет сохранённых кредов');

    res.json({ email: creds.email });
});

// Добавление/обновление credentials для userId
app.post('/credentials', (req, res) => {
    const { userId, email, password } = req.body;
    if (!userId || !email || !password) return res.status(400).send('Нужны userId, email и пароль');

    allCredentials[userId] = { email, password };
    fs.writeFileSync(CREDENTIALS_FILE, JSON.stringify(allCredentials, null, 2));

    // Перезапуск бота если он уже был запущен
    stopBotByUser(userId);
    startBot(allCredentials[userId], userId);

    res.send(`Креды обновлены и бот перезапущен для ${userId}`);
});

app.listen(3000, () => {
    console.log('🚀 Server running ');
});

