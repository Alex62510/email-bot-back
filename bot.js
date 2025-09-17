import Imap from 'imap';
import { simpleParser } from 'mailparser';
import nodemailer from 'nodemailer';
import fs from 'fs';
import mammoth from 'mammoth';
import dotenv from 'dotenv';
import { extractNeededInfo } from './parser.js';

dotenv.config();

let imap;
let interval;
let _pendingMail = null;
let currentCreds = null;

export function startBot(creds) {
    if (imap) return;
    currentCreds = creds;

    imap = new Imap({
        user: creds.email,
        password: creds.password,
        host: process.env.IMAP_HOST,
        port: process.env.IMAP_PORT,
        tls: true
    });

    imap.once('ready', () => {
        console.log('📥 IMAP connected as', creds.email);
        checkMail();
        interval = setInterval(checkMail, 60_000);
    });

    imap.once('error', err => console.error('IMAP error:', err));
    imap.connect();
}

export function stopBot() {
    if (imap) {
        clearInterval(interval);
        imap.end();
        imap = null;
        console.log('🛑 Bot stopped');
    }
}

export function getPendingMail() {
    return _pendingMail;
}

export function clearPendingMail() {
    _pendingMail = null;
}

function openInbox(cb) {
    imap.openBox('INBOX', false, cb);
}

function markAsSeen(uid) {
    imap.addFlags(uid, '\\Seen', err => {
        if (err) console.error('Ошибка при пометке письма как прочитанного:', err);
        else console.log(`✅ Письмо ${uid} помечено как прочитанное`);
    });
}

function checkMail() {
    if (_pendingMail) return;

    openInbox(err => {
        if (err) return console.error('Ошибка открытия INBOX:', err);

        imap.search(['UNSEEN', ['FROM', process.env.TARGET_SENDER]], (err, results) => {
            if (err) return console.error('Ошибка поиска писем:', err);
            if (!results || !results.length) return;

            const f = imap.fetch(results, { bodies: '', struct: true });
            f.on('message', msg => {
                let uid;

                msg.on('attributes', attrs => uid = attrs.uid);

                msg.on('body', async (stream) => {
                    const parsed = await simpleParser(stream);
                    for (const att of parsed.attachments || []) {
                        if (att.filename.endsWith('.docx')) {
                            fs.writeFileSync('temp.docx', att.content);
                            const result = await mammoth.extractRawText({ path: 'temp.docx' });
                            const info = extractNeededInfo(result.value);

                            _pendingMail = { uid, info, attachment: att };
                            markAsSeen(uid);
                            console.log('ℹ️ Найдено письмо, ожидаем подтверждения');
                        }
                    }
                });
            });
        });
    });
}

export async function sendReply(info, attachment) {
    const transporter = nodemailer.createTransport({
        host: process.env.SMTP_HOST,
        port: process.env.SMTP_PORT,
        secure: true,
        auth: {
            user: currentCreds.email,
            pass: currentCreds.password
        }
    });

    await transporter.sendMail({
        from: currentCreds.email,
        to: process.env.TARGET_SENDER,
        subject: 'Ответ на ваше письмо',
        text: info,
        attachments: [
            {
                filename: attachment.filename,
                content: Buffer.isBuffer(attachment.content)
                    ? attachment.content
                    : Buffer.from(attachment.content)
            }
        ]
    });

    console.log('📤 Ответ отправлен');
}

export async function confirmPendingMail() {
    const pending = getPendingMail();
    if (!pending) return false;

    const { uid, attachment } = pending;

    await sendReply("Отчет подписываю", attachment);
    markAsSeen(uid);
    clearPendingMail();
    return true;
}


