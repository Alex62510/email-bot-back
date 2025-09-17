import Imap from 'imap';
import { simpleParser } from 'mailparser';
import nodemailer from 'nodemailer';
import fs from 'fs';
import mammoth from 'mammoth';
import { extractNeededInfo } from './parser.js';

const botInstances = new Map();
// Структура: botInstances.set(userId, { imap, interval, pendingMail })

// --- Создание и запуск бота для конкретного пользователя ---
export function startBot(credentials, userId) {
    if (botInstances.has(userId)) return botInstances.get(userId); // Уже запущен

    const imap = new Imap({
        user: credentials.email,
        password: credentials.password,
        host: process.env.IMAP_HOST,
        port: process.env.IMAP_PORT,
        tls: true
    });

    let interval;
    let _pendingMail = null;

    function openInbox(cb) {
        imap.openBox('INBOX', false, cb);
    }

    function markAsSeen(uid) {
        imap.addFlags(uid, '\\Seen', err => {
            if (err) console.error('Ошибка при пометке письма как прочитанного:', err);
            else console.log(`✅ Письмо ${uid} помечено как прочитанное`);
        });
    }

    async function checkMail() {
        if (_pendingMail) return;

        openInbox(err => {
            if (err) return console.error('Ошибка открытия INBOX:', err);

            imap.search(['UNSEEN'], (err, results) => {
                if (err) return console.error('Ошибка поиска писем:', err);
                if (!results || !results.length) return;

                const f = imap.fetch(results, { bodies: '', struct: true });
                f.on('message', msg => {
                    let uid;

                    msg.on('attributes', attrs => uid = attrs.uid);

                    msg.on('body', async stream => {
                        const parsed = await simpleParser(stream);
                        for (const att of parsed.attachments || []) {
                            if (att.filename.endsWith('.docx')) {
                                fs.writeFileSync('temp.docx', att.content);
                                const result = await mammoth.extractRawText({ path: 'temp.docx' });
                                const info = extractNeededInfo(result.value);

                                _pendingMail = { uid, info, attachment: att };
                                markAsSeen(uid);
                                console.log(`ℹ️ [${userId}] Найдено письмо, ожидаем подтверждения`);
                            }
                        }
                    });
                });
            });
        });
    }

    imap.once('ready', () => {
        console.log(`📥 IMAP connected as ${credentials.email}`);
        checkMail();
        interval = setInterval(checkMail, 60_000);
    });

    imap.once('error', err => console.error(`IMAP error [${credentials.email}]:`, err));
    imap.connect();

    // --- Методы бота ---
    const bot = {
        stop: () => {
            clearInterval(interval);
            imap.end();
        },
        getPendingMail: () => _pendingMail,
        clearPendingMail: () => { _pendingMail = null; },
        confirmPendingMail: async () => {
            if (!_pendingMail) return false;
            const { uid, attachment } = _pendingMail;

            // Отправка письма
            const transporter = nodemailer.createTransport({
                host: process.env.SMTP_HOST,
                port: process.env.SMTP_PORT,
                secure: true,
                auth: { user: credentials.email, pass: credentials.password }
            });

            await transporter.sendMail({
                from: credentials.email,
                to: credentials.email, // можно изменить на TARGET_SENDER
                subject: 'Ответ на письмо',
                text: 'Письмо подписываю',
                attachments: [
                    {
                        filename: attachment.filename,
                        content: Buffer.isBuffer(attachment.content)
                            ? attachment.content
                            : Buffer.from(attachment.content)
                    }
                ]
            });

            markAsSeen(uid);
            _pendingMail = null;
            return true;
        }
    };

    botInstances.set(userId, bot);
    return bot;
}

// --- Остановить конкретного бота ---
export function stopBotByUser(userId) {
    const bot = botInstances.get(userId);
    if (!bot) return;
    bot.stop();
    botInstances.delete(userId);
}

// --- Получить бота ---
export function getBot(userId) {
    return botInstances.get(userId);
}



